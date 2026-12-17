//! Multi-room SSE backend for **Ghét Nhau Ném Đá — Party Animals × Gunny Edition** (`/nemda`).
//!
//! Features:
//! - **1 vs 1** (2 players) and **2 vs 2** (4 players) with **shared team skills** & team heal (`+30 HP` each in 2v2).
//! - **Anti-wall-camp physics**: safe wall buffer zone, **destructible brick wall** that crumbles lower on impact,
//!   **high-angle "Siêu Cao" shots up to `85°` (`+20% DMG`)**, and **Bomb splash penetrating the wall**.
//! - **Sky Supply Balloons** (`+1 Bom`, `+1 Ném Đôi`, `+1 Cỡ Đại`, `+30 HP`, `☠️ Bẫy Nổ`), **Golden Power Ring (`+35% DMG`)**,
//!   **Sudden Death (`×1.5 DMG` after turn 10)**, **synced Neural Voice Taunts**, and **End-of-Match MVP Awards**.

use std::collections::HashMap;
use std::convert::Infallible;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use askama::Template;
use axum::Json;
use axum::extract::{Query, State};
use axum::http::header;
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{Html, IntoResponse, Response};
use futures_util::stream::{self, Stream, StreamExt};
use rand::RngExt;
use serde::{Deserialize, Serialize};
use tokio::sync::broadcast;

use crate::AppState;

// ---------------------------------------------------------------------------
// Shared Arena Physics Constants (mirrored identically in static/nemda.js)
// ---------------------------------------------------------------------------
const GROUND_Y: f64 = 442.0;
const FENCE_X: f64 = 480.0;
const FENCE_HALF_W: f64 = 17.0;
const FENCE_TOP_Y_INIT: f64 = 258.0;
const FENCE_TOP_Y_MIN: f64 = 384.0;

// Anti-wall-camp buffer: keeps 88px clearance from wall center (480)
const LEFT_MIN_X: f64 = 52.0;
const LEFT_MAX_X: f64 = 392.0;
const RIGHT_MIN_X: f64 = 568.0;
const RIGHT_MAX_X: f64 = 908.0;

const CHAR_HEAD_Y: f64 = 358.0;
const CHAR_HEAD_R: f64 = 24.0;
const CHAR_BODY_Y: f64 = 406.0;
const CHAR_BODY_HALF_W: f64 = 25.0;
const CHAR_BODY_HALF_H: f64 = 35.0;

const LAUNCH_OFFSET_X: f64 = 26.0;
const LAUNCH_Y: f64 = 368.0;
const MIN_SPEED: f64 = 340.0;
const MAX_SPEED: f64 = 960.0;
const GRAVITY: f64 = 690.0;
const WIND_ACCEL_PER_LEVEL: f64 = 38.0;
const SIM_DT: f64 = 1.0 / 120.0;
const MAX_SIM_STEPS: usize = 1140; // extended for 85-degree high-angle arcs!

const MAX_HP: u8 = 250;
const HEAL_SOLO: u8 = 60;
const HEAL_TEAM_2V2: u8 = 60;
const BALLOON_HEAL: u8 = 50;
const SUDDEN_DEATH_TURN: u16 = 12;

const VALID_ANIMALS: [&str; 18] = [
    "nemo",
    "macchiato",
    "tiagra",
    "underbite",
    "coco",
    "carrot",
    "harry",
    "bacon",
    "barbie",
    "valiente",
    "sahur",
    "otter",
    "wolf",
    "unicorn",
    "owl",
    "redpanda",
    "panda",
    "shark",
];

const VALID_WEAPONS: [&str; 17] = [
    "pan",
    "bone",
    "ball",
    "gold",
    "diamond",
    "fish",
    "carrot",
    "rock",
    "duck",
    "banana",
    "bat",
    "freshfish",
    "meat",
    "rainbow",
    "letter",
    "bamboo",
    "sharkfin",
];

const BALLOON_KINDS: [&str; 5] = ["bomb", "double", "heavy", "heal", "trap"];

const fn default_x_for(team_size: u8, slot: u8) -> f64 {
    if team_size <= 1 {
        if slot == 0 { 142.0 } else { 818.0 }
    } else {
        match slot {
            0 => 104.0, // Team Left — Back
            1 => 718.0, // Team Right — Front
            2 => 242.0, // Team Left — Front
            _ => 856.0, // Team Right — Back
        }
    }
}

const fn clamp_x_for_team(team: u8, x: f64) -> f64 {
    if team == 0 {
        x.clamp(LEFT_MIN_X, LEFT_MAX_X)
    } else {
        x.clamp(RIGHT_MIN_X, RIGHT_MAX_X)
    }
}

fn sanitize_animal(raw: &str, fallback_slot: u8) -> String {
    let lower = raw.trim().to_lowercase();
    if VALID_ANIMALS.contains(&lower.as_str()) {
        return lower;
    }
    let idx = usize::from(fallback_slot)
        .checked_rem(VALID_ANIMALS.len())
        .unwrap_or(0);
    VALID_ANIMALS
        .get(idx)
        .copied()
        .unwrap_or("nemo")
        .to_string()
}

fn default_weapon_for_animal(animal: &str) -> &'static str {
    match animal {
        "macchiato" => "fish",
        "tiagra" | "bacon" => "pan",
        "underbite" => "rock",
        "coco" | "valiente" => "gold",
        "carrot" => "carrot",
        "harry" => "duck",
        "barbie" => "banana",
        "sahur" => "bat",
        "otter" => "freshfish",
        "wolf" => "meat",
        "unicorn" => "rainbow",
        "owl" => "letter",
        "redpanda" | "panda" => "bamboo",
        "shark" => "sharkfin",
        _ => "bone",
    }
}

fn sanitize_weapon(raw: &str, animal: &str) -> String {
    let lower = raw.trim().to_lowercase();
    if VALID_WEAPONS.contains(&lower.as_str()) {
        return lower;
    }
    default_weapon_for_animal(animal).to_string()
}

fn sanitize_outfit(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .take(20)
        .collect();
    if cleaned.is_empty() {
        "default".to_string()
    } else {
        cleaned
    }
}

/// Apply integer-safe percentage damage scaling (avoids float-to-int truncation lints).
fn scale_damage(base: u8, high_angle: bool, ring_boosted: bool, sudden_death: bool) -> u8 {
    let mut val = u32::from(base);
    if high_angle {
        val = val.saturating_mul(120) / 100;
    }
    if ring_boosted {
        val = val.saturating_mul(135) / 100;
    }
    if sudden_death {
        val = val.saturating_mul(150) / 100;
    }
    u8::try_from(val.min(u32::from(MAX_HP))).unwrap_or(MAX_HP)
}

// ---------------------------------------------------------------------------
// Askama shell template for `/nemda`
// ---------------------------------------------------------------------------

#[derive(Template)]
#[template(path = "nem_da.html")]
struct NemDaShellTemplate {
    asset_version: &'static str,
}

/// Serve the standalone **Ghét Nhau Ném Đá** lobby & canvas page (`GET /nemda`).
pub async fn nem_da_shell() -> Response {
    match (NemDaShellTemplate {
        asset_version: env!("POKER_CACHE_VERSION"),
    })
    .render()
    {
        Ok(html) => (
            [
                (header::CACHE_CONTROL, "no-cache, must-revalidate"),
                (
                    header::CONTENT_SECURITY_POLICY,
                    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'self'",
                ),
            ],
            Html(html),
        )
            .into_response(),
        Err(err) => {
            tracing::error!("Failed to render nem_da.html: {err}");
            axum::http::StatusCode::INTERNAL_SERVER_ERROR.into_response()
        }
    }
}

// ---------------------------------------------------------------------------
// Data Model
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NemSkill {
    Normal,
    Double,
    Heavy,
    Bomb,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SkillCounts {
    pub double: u8,
    pub heavy: u8,
    pub bomb: u8,
    pub heal: u8,
}

impl SkillCounts {
    const fn for_team_size(team_size: u8) -> Self {
        if team_size >= 2 {
            // Shared team pool for 2 vs 2!
            Self {
                double: 3,
                heavy: 3,
                bomb: 2,
                heal: 3,
            }
        } else {
            Self {
                double: 2,
                heavy: 2,
                bomb: 1,
                heal: 2,
            }
        }
    }
}

impl Default for SkillCounts {
    fn default() -> Self {
        Self::for_team_size(1)
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct FighterStats {
    pub damage_dealt: u32,
    pub damage_taken: u32,
    pub headshots: u8,
    pub misses: u8,
    pub wall_hits: u8,
    pub balloons: u8,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct NemAward {
    pub icon: String,
    pub title: String,
    pub player: String,
    pub detail: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SkyBalloon {
    pub x: f64,
    pub y: f64,
    pub kind: String, // "bomb" | "double" | "heavy" | "heal" | "trap"
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SkyRing {
    pub x: f64,
    pub y: f64,
    pub r: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct NemFighterView {
    pub id: String,
    pub slot: u8,
    pub team: u8, // 0 = Left, 1 = Right
    pub name: String,
    pub animal: String,
    pub weapon: String,
    pub outfit: String,
    pub x: f64,
    pub hp: u8,
    pub skills: SkillCounts,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct NemRoomState {
    pub room_id: String,
    pub team_size: u8, // 1 = 1v1, 2 = 2v2
    pub phase: String, // "waiting" | "playing" | "finished"
    pub host_id: Option<String>,
    pub turn_slot: u8,
    pub wind: i8,
    pub round: u32,
    pub turn_count: u16,
    pub sudden_death: bool,
    pub wall_top_y: f64,
    pub balloon: Option<SkyBalloon>,
    pub ring: Option<SkyRing>,
    pub seq: u64,
    pub winner_team: Option<u8>,
    pub team_wins: [u32; 2],
    pub team_skills: [SkillCounts; 2],
    pub fighters: Vec<Option<NemFighterView>>,
    pub awards: Vec<NemAward>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct HitEntry {
    pub slot: u8,
    pub hit_kind: String, // "head" | "body" | "splash"
    pub damage: u8,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ShotOutcome {
    pub hit_kind: String, // "head" | "body" | "splash" | "fence" | "ground" | "oob"
    pub hit_slot: Option<u8>,
    pub damage: u8,
    pub hits: Vec<HitEntry>,
    pub impact_x: f64,
    pub impact_y: f64,
    pub high_angle: bool,
    pub ring_boosted: bool,
    pub balloon_popped: Option<String>,
    pub wall_chipped: bool,
    pub trap_slot: Option<u8>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
pub enum NemEvent {
    State {
        state: NemRoomState,
    },
    Move {
        seq: u64,
        slot: u8,
        x: f64,
        state: NemRoomState,
    },
    Throw {
        seq: u64,
        slot: u8,
        team: u8,
        from_x: f64,
        weapon: String,
        power: f64,
        angle: f64,
        skill: NemSkill,
        wind: i8,
        shots: Vec<ShotOutcome>,
        next_state: NemRoomState,
    },
    Heal {
        seq: u64,
        slot: u8,
        team: u8,
        amount: u8,
        next_state: NemRoomState,
    },
    Emote {
        seq: u64,
        slot: u8,
        emoji: String,
        text: String,
        voice_id: Option<u8>,
    },
    Left {
        slot: u8,
        name: String,
        state: NemRoomState,
    },
}

struct NemFighterSlot {
    token: String,
    view: NemFighterView,
    stats: FighterStats,
}

struct NemRoom {
    room_id: String,
    team_size: u8,
    phase: String,
    host_token: String,
    turn_slot: u8,
    wind: i8,
    round: u32,
    turn_count: u16,
    wall_top_y: f64,
    balloon: Option<SkyBalloon>,
    ring: Option<SkyRing>,
    seq: u64,
    winner_team: Option<u8>,
    team_wins: [u32; 2],
    team_skills: [SkillCounts; 2],
    slots: Vec<Option<NemFighterSlot>>,
    tx: broadcast::Sender<String>,
    last_activity: Instant,
}

impl NemRoom {
    fn max_slots(&self) -> usize {
        usize::from(self.team_size).saturating_mul(2)
    }

    fn player_count(&self) -> u8 {
        let count = self.slots.iter().filter(|s| s.is_some()).count();
        u8::try_from(count).unwrap_or(4)
    }

    fn is_full(&self) -> bool {
        self.slots.iter().all(Option::is_some)
    }

    const fn is_sudden_death(&self) -> bool {
        self.turn_count >= SUDDEN_DEATH_TURN
    }

    fn sync_fighter_skill_mirrors(&mut self) {
        for f in self.slots.iter_mut().flatten() {
            let tidx = usize::from(f.view.team).min(1);
            if let Some(ts) = self.team_skills.get(tidx) {
                f.view.skills = ts.clone();
            }
        }
    }

    fn compute_awards(&self) -> Vec<NemAward> {
        let mut out = Vec::new();
        let fighters: Vec<&NemFighterSlot> = self.slots.iter().flatten().collect();
        if fighters.is_empty() {
            return out;
        }

        if let Some(mvp) = fighters.iter().max_by_key(|f| f.stats.damage_dealt)
            && mvp.stats.damage_dealt > 0
        {
            out.push(NemAward {
                icon: "🎯".to_string(),
                title: "Thiện Xạ".to_string(),
                player: mvp.view.name.clone(),
                detail: format!("{} DMG ({} vỡ đầu)", mvp.stats.damage_dealt, mvp.stats.headshots),
            });
        }
        if let Some(tank) = fighters.iter().max_by_key(|f| f.stats.damage_taken)
            && tank.stats.damage_taken > 0
        {
            out.push(NemAward {
                icon: "🩹".to_string(),
                title: "Bao Cát Của Team".to_string(),
                player: tank.view.name.clone(),
                detail: format!("Ăn {} sát thương", tank.stats.damage_taken),
            });
        }
        if let Some(waller) = fighters.iter().max_by_key(|f| f.stats.wall_hits)
            && waller.stats.wall_hits > 0
        {
            out.push(NemAward {
                icon: "🧱".to_string(),
                title: "Vua Đập Tường".to_string(),
                player: waller.view.name.clone(),
                detail: format!("{} phát đụng tường", waller.stats.wall_hits),
            });
        }
        if let Some(misser) = fighters.iter().max_by_key(|f| f.stats.misses)
            && misser.stats.misses >= 2
        {
            out.push(NemAward {
                icon: "💨".to_string(),
                title: "Thánh Ném Hụt".to_string(),
                player: misser.view.name.clone(),
                detail: format!("{} cú hụt gió", misser.stats.misses),
            });
        }
        if let Some(hunter) = fighters.iter().max_by_key(|f| f.stats.balloons)
            && hunter.stats.balloons > 0
        {
            out.push(NemAward {
                icon: "🎈".to_string(),
                title: "Săn Quà Siêu Đỉnh".to_string(),
                player: hunter.view.name.clone(),
                detail: format!("Bắn {} bóng bay", hunter.stats.balloons),
            });
        }
        out
    }

    fn host_id(&self) -> Option<String> {
        self.slots
            .iter()
            .flatten()
            .find(|f| f.token == self.host_token)
            .map(|f| f.view.id.clone())
    }

    fn snapshot(&self) -> NemRoomState {
        let awards = if self.phase == "finished" {
            self.compute_awards()
        } else {
            Vec::new()
        };
        NemRoomState {
            room_id: self.room_id.clone(),
            team_size: self.team_size,
            phase: self.phase.clone(),
            host_id: self.host_id(),
            turn_slot: self.turn_slot,
            wind: self.wind,
            round: self.round,
            turn_count: self.turn_count,
            sudden_death: self.is_sudden_death(),
            wall_top_y: self.wall_top_y,
            balloon: self.balloon.clone(),
            ring: self.ring.clone(),
            seq: self.seq,
            winner_team: self.winner_team,
            team_wins: self.team_wins,
            team_skills: self.team_skills.clone(),
            fighters: self
                .slots
                .iter()
                .map(|s| s.as_ref().map(|f| f.view.clone()))
                .collect(),
            awards,
        }
    }

    fn slot_for_token(&self, token: &str) -> Option<u8> {
        self.slots
            .iter()
            .enumerate()
            .find_map(|(i, s)| {
                s.as_ref()
                    .filter(|f| f.token == token)
                    .and_then(|_| u8::try_from(i).ok())
            })
    }

    fn next_alive_slot(&self, after_slot: u8) -> u8 {
        let n = self.max_slots();
        if n == 0 {
            return 0;
        }
        let start = usize::from(after_slot);
        for step in 1..=n {
            let idx = start.saturating_add(step).checked_rem(n).unwrap_or(0);
            if self
                .slots
                .get(idx)
                .and_then(|s| s.as_ref())
                .is_some_and(|f| f.view.hp > 0)
            {
                return u8::try_from(idx).unwrap_or(0);
            }
        }
        0
    }

    fn team_has_alive(&self, team: u8) -> bool {
        self.slots
            .iter()
            .flatten()
            .any(|f| f.view.team == team && f.view.hp > 0)
    }

    fn reset_round_fighters(&mut self) {
        let ts = self.team_size;
        self.turn_count = 0;
        self.wall_top_y = FENCE_TOP_Y_INIT;
        self.balloon = None;
        self.ring = None;
        self.team_skills = [
            SkillCounts::for_team_size(ts),
            SkillCounts::for_team_size(ts),
        ];
        for (i, slot_opt) in self.slots.iter_mut().enumerate() {
            if let Some(f) = slot_opt {
                let s = u8::try_from(i).unwrap_or(0);
                f.view.hp = MAX_HP;
                f.view.x = default_x_for(ts, s);
                f.stats = FighterStats::default();
            }
        }
        self.sync_fighter_skill_mirrors();
    }

    fn maybe_spawn_sky_events(&mut self) {
        let mut rng = rand::rng();
        // Spawn a floating Supply Balloon every 2 turns if none is active
        if self.balloon.is_none() && self.turn_count >= 1 && self.turn_count.is_multiple_of(2) {
            let kind_idx = rng.random_range(0..BALLOON_KINDS.len());
            let kind = BALLOON_KINDS.get(kind_idx).copied().unwrap_or("bomb");
            self.balloon = Some(SkyBalloon {
                x: f64::from(rng.random_range(310_u16..=650_u16)),
                y: f64::from(rng.random_range(108_u16..=205_u16)),
                kind: kind.to_string(),
            });
        }
        // Spawn or relocate a Golden Power Ring on odd turns >= 3
        if self.turn_count >= 3 && !self.turn_count.is_multiple_of(2) {
            self.ring = Some(SkyRing {
                x: f64::from(rng.random_range(405_u16..=555_u16)),
                y: f64::from(rng.random_range(115_u16..=195_u16)),
                r: 34.0,
            });
        } else if self.turn_count.is_multiple_of(4) {
            self.ring = None;
        }
    }

    fn broadcast(&self, ev: &NemEvent) {
        if let Ok(json) = serde_json::to_string(ev) {
            let _ = self.tx.send(json);
        }
    }
}

pub struct NemRoomManager {
    rooms: Mutex<HashMap<String, NemRoom>>,
}

impl Default for NemRoomManager {
    fn default() -> Self {
        Self::new()
    }
}

impl NemRoomManager {
    #[must_use]
    pub fn new() -> Self {
        Self {
            rooms: Mutex::new(HashMap::new()),
        }
    }
}

fn random_token() -> String {
    let mut rng = rand::rng();
    let a: u64 = rng.random();
    let b: u64 = rng.random();
    format!("{a:016x}{b:016x}")
}

fn random_player_id() -> String {
    let mut rng = rand::rng();
    let a: u32 = rng.random();
    format!("{a:08x}")
}

fn random_wind(sudden_death: bool) -> i8 {
    let mut rng = rand::rng();
    if sudden_death {
        rng.random_range(-7..=7)
    } else {
        rng.random_range(-6..=6)
    }
}

fn sanitize_room_id(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(19)
        .collect();
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

fn sanitize_name(raw: &str, fallback: &str) -> String {
    let trimmed: String = raw.trim().chars().take(16).collect();
    if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed
    }
}

fn cleanup_stale_rooms(map: &mut HashMap<String, NemRoom>) {
    let cutoff = Duration::from_secs(30 * 60);
    map.retain(|_, room| {
        room.last_activity.elapsed() < cutoff && room.slots.iter().any(Option::is_some)
    });
}

// ---------------------------------------------------------------------------
// Deterministic Physics Simulation (Server Authoritative)
// ---------------------------------------------------------------------------

struct SimTarget {
    slot: u8,
    x: f64,
}

struct SimEnv<'a> {
    wall_top_y: f64,
    sudden_death: bool,
    balloon: Option<&'a SkyBalloon>,
    ring: Option<&'a SkyRing>,
}

#[allow(clippy::too_many_lines, clippy::similar_names, clippy::too_many_arguments)]
fn simulate_shot(
    shooter_team: u8,
    from_x: f64,
    power: f64,
    angle_deg: f64,
    wind: i8,
    skill: NemSkill,
    targets: &[SimTarget],
    env: &SimEnv<'_>,
) -> ShotOutcome {
    let dir: f64 = if shooter_team == 0 { 1.0 } else { -1.0 };
    let clamped_power = power.clamp(0.06, 1.0);
    let clamped_angle = angle_deg.clamp(18.0, 85.0);
    let high_angle = clamped_angle >= 74.5;
    let rad = clamped_angle.to_radians();

    let mut x = dir.mul_add(LAUNCH_OFFSET_X, from_x);
    let mut y = LAUNCH_Y;

    let speed = (MAX_SPEED - MIN_SPEED).mul_add(clamped_power, MIN_SPEED);
    let mut vx = dir * speed * rad.cos();
    let mut vy = -speed * rad.sin();
    let wind_ax = f64::from(wind) * WIND_ACCEL_PER_LEVEL;

    let proj_r = match skill {
        NemSkill::Heavy => 17.0,
        NemSkill::Bomb => 14.0,
        NemSkill::Normal | NemSkill::Double => 11.0,
    };
    let (base_body, base_head) = match skill {
        NemSkill::Heavy => (28_u8, 38_u8),
        NemSkill::Bomb => (24_u8, 34_u8),
        NemSkill::Double => (13_u8, 20_u8),
        NemSkill::Normal => (18_u8, 28_u8),
    };

    let mut balloon_popped: Option<String> = None;
    let mut ring_boosted = false;

    for _ in 0..MAX_SIM_STEPS {
        vx += wind_ax * SIM_DT;
        vy += GRAVITY * SIM_DT;
        x += vx * SIM_DT;
        y += vy * SIM_DT;

        // 0a. Sky Supply Balloon check (passes right through after popping!)
        if balloon_popped.is_none()
            && let Some(b) = env.balloon
        {
            let bdx = x - b.x;
            let bdy = y - b.y;
            let br = 28.0 + proj_r;
            if bdx.mul_add(bdx, bdy * bdy) <= br * br {
                balloon_popped = Some(b.kind.clone());
            }
        }

        // 0b. Golden Power Ring check (+35% DMG flaming meteor boost!)
        if !ring_boosted
            && let Some(rg) = env.ring
        {
            let rdx = x - rg.x;
            let rdy = y - rg.y;
            let rr = rg.r + proj_r * 0.6;
            if rdx.mul_add(rdx, rdy * rdy) <= rr * rr {
                ring_boosted = true;
            }
        }

        let body_dmg = scale_damage(base_body, high_angle, ring_boosted, env.sudden_death);
        let head_dmg = scale_damage(base_head, high_angle, ring_boosted, env.sudden_death);

        // 1. Destructible Center Brick Wall collision
        if x + proj_r >= FENCE_X - FENCE_HALF_W
            && x - proj_r <= FENCE_X + FENCE_HALF_W
            && y + proj_r >= env.wall_top_y
            && y - proj_r <= GROUND_Y
        {
            // Bombs explode THROUGH the wall edge to blast campers hiding right behind it!
            let mut hits = Vec::new();
            if matches!(skill, NemSkill::Bomb) {
                for tgt in targets {
                    let dist = (FENCE_X - tgt.x).abs();
                    if dist <= 135.0 {
                        let dmg = scale_damage(18, high_angle, ring_boosted, env.sudden_death);
                        hits.push(HitEntry {
                            slot: tgt.slot,
                            hit_kind: "splash".to_string(),
                            damage: dmg,
                        });
                    }
                }
            }
            let primary = hits.first();
            return ShotOutcome {
                hit_kind: "fence".to_string(),
                hit_slot: primary.map(|h| h.slot),
                damage: primary.map_or(0, |h| h.damage),
                hits,
                impact_x: x,
                impact_y: y,
                high_angle,
                ring_boosted,
                balloon_popped,
                wall_chipped: true,
                trap_slot: None,
            };
        }

        // 2. Direct hit check against every alive opponent
        for tgt in targets {
            let head_dx = x - tgt.x;
            let head_dy = y - CHAR_HEAD_Y;
            let head_r = CHAR_HEAD_R + proj_r;
            if head_dx.mul_add(head_dx, head_dy * head_dy) <= head_r * head_r {
                let mut hits = vec![HitEntry {
                    slot: tgt.slot,
                    hit_kind: "head".to_string(),
                    damage: head_dmg,
                }];
                if matches!(skill, NemSkill::Bomb) {
                    add_bomb_splash(x, tgt.slot, targets, &mut hits, env.sudden_death);
                }
                return ShotOutcome {
                    hit_kind: "head".to_string(),
                    hit_slot: Some(tgt.slot),
                    damage: head_dmg,
                    hits,
                    impact_x: x,
                    impact_y: y,
                    high_angle,
                    ring_boosted,
                    balloon_popped,
                    wall_chipped: false,
                    trap_slot: None,
                };
            }

            if x + proj_r >= tgt.x - CHAR_BODY_HALF_W
                && x - proj_r <= tgt.x + CHAR_BODY_HALF_W
                && y + proj_r >= CHAR_BODY_Y - CHAR_BODY_HALF_H
                && y - proj_r <= CHAR_BODY_Y + CHAR_BODY_HALF_H
            {
                let mut hits = vec![HitEntry {
                    slot: tgt.slot,
                    hit_kind: "body".to_string(),
                    damage: body_dmg,
                }];
                if matches!(skill, NemSkill::Bomb) {
                    add_bomb_splash(x, tgt.slot, targets, &mut hits, env.sudden_death);
                }
                return ShotOutcome {
                    hit_kind: "body".to_string(),
                    hit_slot: Some(tgt.slot),
                    damage: body_dmg,
                    hits,
                    impact_x: x,
                    impact_y: y,
                    high_angle,
                    ring_boosted,
                    balloon_popped,
                    wall_chipped: false,
                    trap_slot: None,
                };
            }
        }

        // 3. Ground impact (Bomb splash within 120px)
        if y + proj_r >= GROUND_Y {
            let mut hits = Vec::new();
            if matches!(skill, NemSkill::Bomb) {
                for tgt in targets {
                    let dist = (x - tgt.x).abs();
                    if dist <= 120.0 {
                        let base_s = if dist <= 60.0 { 20 } else { 13 };
                        let dmg = scale_damage(base_s, high_angle, ring_boosted, env.sudden_death);
                        hits.push(HitEntry {
                            slot: tgt.slot,
                            hit_kind: "splash".to_string(),
                            damage: dmg,
                        });
                    }
                }
            }
            let primary = hits.first();
            return ShotOutcome {
                hit_kind: if primary.is_some() {
                    "splash".to_string()
                } else {
                    "ground".to_string()
                },
                hit_slot: primary.map(|h| h.slot),
                damage: primary.map_or(0, |h| h.damage),
                hits,
                impact_x: x,
                impact_y: GROUND_Y - proj_r,
                high_angle,
                ring_boosted,
                balloon_popped,
                wall_chipped: false,
                trap_slot: None,
            };
        }

        // 4. Out of bounds
        if !(-180.0..=1140.0).contains(&x) || y > GROUND_Y + 120.0 {
            return ShotOutcome {
                hit_kind: "oob".to_string(),
                hit_slot: None,
                damage: 0,
                hits: Vec::new(),
                impact_x: x,
                impact_y: y,
                high_angle,
                ring_boosted,
                balloon_popped,
                wall_chipped: false,
                trap_slot: None,
            };
        }
    }

    ShotOutcome {
        hit_kind: "oob".to_string(),
        hit_slot: None,
        damage: 0,
        hits: Vec::new(),
        impact_x: x,
        impact_y: y,
        high_angle,
        ring_boosted,
        balloon_popped,
        wall_chipped: false,
        trap_slot: None,
    }
}

fn add_bomb_splash(
    x: f64,
    direct_slot: u8,
    targets: &[SimTarget],
    hits: &mut Vec<HitEntry>,
    sudden_death: bool,
) {
    for tgt in targets {
        if tgt.slot == direct_slot {
            continue;
        }
        let dist = (x - tgt.x).abs();
        if dist <= 120.0 {
            let base = if dist <= 60.0 { 18 } else { 12 };
            let dmg = scale_damage(base, false, false, sudden_death);
            hits.push(HitEntry {
                slot: tgt.slot,
                hit_kind: "splash".to_string(),
                damage: dmg,
            });
        }
    }
}

// ---------------------------------------------------------------------------
// Request & Response DTOs
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct CreateRoomReq {
    pub room_id: String,
    pub name: String,
    #[serde(default = "default_team_size")]
    pub team_size: u8,
    #[serde(default)]
    pub animal: String,
    #[serde(default)]
    pub weapon: String,
    #[serde(default)]
    pub outfit: String,
}

const fn default_team_size() -> u8 {
    1
}

#[derive(Deserialize)]
pub struct JoinRoomReq {
    pub room_id: String,
    pub name: String,
    #[serde(default)]
    pub animal: String,
    #[serde(default)]
    pub weapon: String,
    #[serde(default)]
    pub outfit: String,
    #[serde(default)]
    pub preferred_team: Option<u8>,
}

#[derive(Deserialize)]
pub struct SwitchSlotReq {
    pub room_id: String,
    pub token: String,
    #[serde(default)]
    pub target_slot: Option<u8>,
}

#[derive(Deserialize)]
pub struct MoveReq {
    pub room_id: String,
    pub token: String,
    pub x: f64,
}

#[derive(Deserialize)]
pub struct ThrowReq {
    pub room_id: String,
    pub token: String,
    pub power: f64,
    pub angle: f64,
    #[serde(default)]
    pub from_x: Option<f64>,
    #[serde(default = "default_skill")]
    pub skill: NemSkill,
}

const fn default_skill() -> NemSkill {
    NemSkill::Normal
}

#[derive(Deserialize)]
pub struct TokenReq {
    pub room_id: String,
    pub token: String,
}

#[derive(Deserialize)]
pub struct EmoteReq {
    pub room_id: String,
    pub token: String,
    pub emoji: String,
    pub text: String,
    #[serde(default)]
    pub voice_id: Option<u8>,
}

#[derive(Deserialize)]
pub struct EventsQuery {
    pub room: String,
    pub token: String,
}

#[derive(Serialize)]
pub struct RoomSummary {
    pub room_id: String,
    pub host_name: String,
    pub team_size: u8,
    pub players: u8,
    pub max_players: u8,
    pub phase: String,
}

#[derive(Serialize)]
struct ApiErr {
    ok: bool,
    error: String,
}

fn err_json(msg: impl Into<String>) -> Json<serde_json::Value> {
    Json(
        serde_json::to_value(ApiErr {
            ok: false,
            error: msg.into(),
        })
        .unwrap_or_default(),
    )
}

// ---------------------------------------------------------------------------
// HTTP & SSE Handlers
// ---------------------------------------------------------------------------

/// `GET /nemda/rooms` — list open LAN rooms.
#[allow(clippy::significant_drop_tightening)]
pub async fn list_rooms(State(state): State<AppState>) -> Json<Vec<RoomSummary>> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    cleanup_stale_rooms(&mut rooms);

    let mut list: Vec<RoomSummary> = rooms
        .values()
        .map(|r| {
            let host_name = r
                .slots
                .iter()
                .flatten()
                .find(|p| p.token == r.host_token)
                .or_else(|| r.slots.iter().flatten().next())
                .map_or_else(|| "Chủ phòng".to_string(), |p| p.view.name.clone());
            RoomSummary {
                room_id: r.room_id.clone(),
                host_name,
                team_size: r.team_size,
                players: r.player_count(),
                max_players: r.team_size.saturating_mul(2),
                phase: r.phase.clone(),
            }
        })
        .collect();
    list.sort_by(|a, b| a.room_id.cmp(&b.room_id));
    Json(list)
}

/// `POST /nemda/room/create`
#[allow(clippy::significant_drop_tightening)]
pub async fn room_create(
    State(state): State<AppState>,
    Json(req): Json<CreateRoomReq>,
) -> Json<serde_json::Value> {
    let Some(room_id) = sanitize_room_id(&req.room_id) else {
        return err_json("Mã phòng không hợp lệ (chỉ dùng chữ & số)");
    };
    let name = sanitize_name(&req.name, "Thú 1");
    let team_size = if req.team_size >= 2 { 2_u8 } else { 1_u8 };
    let animal = sanitize_animal(&req.animal, 0);
    let weapon = sanitize_weapon(&req.weapon, &animal);
    let outfit = sanitize_outfit(&req.outfit);

    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    cleanup_stale_rooms(&mut rooms);

    if rooms.contains_key(&room_id) {
        return err_json("Phòng này đã tồn tại — hãy bấm Vào Phòng hoặc đổi mã khác!");
    }

    let token = random_token();
    let player_id = random_player_id();
    let (tx, _) = broadcast::channel(64);
    let max_slots = usize::from(team_size).saturating_mul(2);
    let init_skills = SkillCounts::for_team_size(team_size);
    let mut slots: Vec<Option<NemFighterSlot>> = (0..max_slots).map(|_| None).collect();
    if let Some(first) = slots.first_mut() {
        *first = Some(NemFighterSlot {
            token: token.clone(),
            view: NemFighterView {
                id: player_id.clone(),
                slot: 0,
                team: 0,
                name,
                animal,
                weapon,
                outfit,
                x: default_x_for(team_size, 0),
                hp: MAX_HP,
                skills: init_skills.clone(),
            },
            stats: FighterStats::default(),
        });
    }

    let room = NemRoom {
        room_id: room_id.clone(),
        team_size,
        phase: "waiting".to_string(),
        host_token: token.clone(),
        turn_slot: 0,
        wind: random_wind(false),
        round: 1,
        turn_count: 0,
        wall_top_y: FENCE_TOP_Y_INIT,
        balloon: None,
        ring: None,
        seq: 1,
        winner_team: None,
        team_wins: [0, 0],
        team_skills: [init_skills.clone(), init_skills],
        slots,
        tx,
        last_activity: Instant::now(),
    };
    let snap = room.snapshot();
    rooms.insert(room_id.clone(), room);

    Json(serde_json::json!({
        "ok": true,
        "room_id": room_id,
        "token": token,
        "player_id": player_id,
        "slot": 0,
        "team": 0,
        "state": snap,
    }))
}

/// `POST /nemda/room/join`
#[allow(clippy::significant_drop_tightening)]
pub async fn room_join(
    State(state): State<AppState>,
    Json(req): Json<JoinRoomReq>,
) -> Json<serde_json::Value> {
    let Some(room_id) = sanitize_room_id(&req.room_id) else {
        return err_json("Mã phòng không hợp lệ");
    };

    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    cleanup_stale_rooms(&mut rooms);

    let Some(room) = rooms.get_mut(&room_id) else {
        return err_json("Không tìm thấy phòng — hãy kiểm tra lại Mã phòng!");
    };

    let preferred_idx = req.preferred_team.filter(|t| *t <= 1).and_then(|t| {
        room.slots
            .iter()
            .enumerate()
            .find_map(|(i, s)| (s.is_none() && i % 2 == usize::from(t)).then_some(i))
    });
    let Some(free_idx) = preferred_idx.or_else(|| room.slots.iter().position(Option::is_none)) else {
        let max_p = room.team_size.saturating_mul(2);
        return err_json(format!("Phòng đã đủ {max_p} người chơi!"));
    };

    let slot_u8 = u8::try_from(free_idx).unwrap_or(1);
    let team_u8 = slot_u8 % 2;
    let fallback_name = format!("Thú {}", slot_u8.saturating_add(1));
    let name = sanitize_name(&req.name, &fallback_name);
    let animal = sanitize_animal(&req.animal, slot_u8);
    let weapon = sanitize_weapon(&req.weapon, &animal);
    let outfit = sanitize_outfit(&req.outfit);
    let token = random_token();
    let player_id = random_player_id();
    let ts = room.team_size;
    let t_skills = room
        .team_skills
        .get(usize::from(team_u8))
        .cloned()
        .unwrap_or_else(|| SkillCounts::for_team_size(ts));

    if let Some(cell) = room.slots.get_mut(free_idx) {
        *cell = Some(NemFighterSlot {
            token: token.clone(),
            view: NemFighterView {
                id: player_id.clone(),
                slot: slot_u8,
                team: team_u8,
                name,
                animal,
                weapon,
                outfit,
                x: default_x_for(ts, slot_u8),
                hp: MAX_HP,
                skills: t_skills,
            },
            stats: FighterStats::default(),
        });
    }

    // Stay in waiting phase even when full so players can pick/swap teams before Host starts!
    room.seq = room.seq.saturating_add(1);
    room.last_activity = Instant::now();

    let snap = room.snapshot();
    room.broadcast(&NemEvent::State {
        state: snap.clone(),
    });

    Json(serde_json::json!({
        "ok": true,
        "room_id": room_id,
        "token": token,
        "player_id": player_id,
        "slot": slot_u8,
        "team": team_u8,
        "state": snap,
    }))
}

/// `POST /nemda/room/slot` — move to another slot/team or swap slots while in waiting phase.
#[allow(clippy::significant_drop_tightening)]
pub async fn room_switch_slot(
    State(state): State<AppState>,
    Json(req): Json<SwitchSlotReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let Some(room) = rooms.get_mut(&req.room_id) else {
        return err_json("Phòng không tồn tại");
    };
    let Some(my_slot) = room.slot_for_token(&req.token) else {
        return err_json("Phiên chơi không hợp lệ");
    };
    if room.phase != "waiting" {
        return err_json("Chỉ có thể đổi đội khi đang ở phòng chờ!");
    }

    let max_slots = room.max_slots();
    let my_idx = usize::from(my_slot);
    let my_team = my_slot % 2;

    let dest_idx = if let Some(target) = req.target_slot {
        let idx = usize::from(target);
        if idx >= max_slots {
            return err_json("Vị trí đội không hợp lệ");
        }
        idx
    } else {
        let other_team = usize::from(my_team == 0);
        // Prefer an empty slot on the opposite team; if full, swap with first slot on opposite team.
        room.slots
            .iter()
            .enumerate()
            .find_map(|(i, s)| (s.is_none() && i % 2 == other_team).then_some(i))
            .or_else(|| (0..max_slots).find(|i| i % 2 == other_team))
            .unwrap_or(my_idx)
    };

    if dest_idx != my_idx {
        room.slots.swap(my_idx, dest_idx);
        let ts = room.team_size;
        for idx in [my_idx, dest_idx] {
            if let Some(Some(f)) = room.slots.get_mut(idx) {
                let s = u8::try_from(idx).unwrap_or(0);
                f.view.slot = s;
                f.view.team = s % 2;
                f.view.x = default_x_for(ts, s);
            }
        }
        room.sync_fighter_skill_mirrors();
        room.seq = room.seq.saturating_add(1);
        room.last_activity = Instant::now();
        let snap = room.snapshot();
        room.broadcast(&NemEvent::State {
            state: snap.clone(),
        });
        let new_slot = u8::try_from(dest_idx).unwrap_or(my_slot);
        return Json(serde_json::json!({
            "ok": true,
            "slot": new_slot,
            "team": new_slot % 2,
            "state": snap,
        }));
    }

    let snap = room.snapshot();
    Json(serde_json::json!({
        "ok": true,
        "slot": my_slot,
        "team": my_team,
        "state": snap,
    }))
}

/// `POST /nemda/room/start` — host starts the match once all slots are filled.
#[allow(clippy::significant_drop_tightening)]
pub async fn room_start(
    State(state): State<AppState>,
    Json(req): Json<TokenReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let Some(room) = rooms.get_mut(&req.room_id) else {
        return err_json("Phòng không tồn tại");
    };
    if room.slot_for_token(&req.token).is_none() {
        return err_json("Phiên chơi không hợp lệ");
    }
    if room.host_token != req.token {
        return err_json("Chỉ chủ phòng mới có thể bấm Bắt đầu!");
    }
    if room.phase == "playing" {
        return Json(serde_json::json!({ "ok": true }));
    }
    if !room.is_full() {
        let max_p = room.team_size.saturating_mul(2);
        return err_json(format!("Cần đủ {max_p} người chơi mới có thể bắt đầu!"));
    }

    room.phase = "playing".to_string();
    room.turn_slot = 0;
    room.wind = random_wind(false);
    room.winner_team = None;
    room.reset_round_fighters();
    room.seq = room.seq.saturating_add(1);
    room.last_activity = Instant::now();

    let snap = room.snapshot();
    room.broadcast(&NemEvent::State { state: snap });
    Json(serde_json::json!({ "ok": true }))
}

/// `POST /nemda/room/wait` — host returns finished room to waiting lobby to reshuffle teams.
#[allow(clippy::significant_drop_tightening)]
pub async fn room_back_to_wait(
    State(state): State<AppState>,
    Json(req): Json<TokenReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let Some(room) = rooms.get_mut(&req.room_id) else {
        return err_json("Phòng không tồn tại");
    };
    if room.slot_for_token(&req.token).is_none() {
        return err_json("Phiên chơi không hợp lệ");
    }
    if room.host_token != req.token {
        return err_json("Chỉ chủ phòng mới có thể mở lại phòng chờ đổi đội!");
    }
    room.phase = "waiting".to_string();
    room.winner_team = None;
    room.seq = room.seq.saturating_add(1);
    room.last_activity = Instant::now();
    let snap = room.snapshot();
    room.broadcast(&NemEvent::State { state: snap });
    Json(serde_json::json!({ "ok": true }))
}

/// `GET /nemda/events?room=...&token=...` — live SSE stream for LAN room events.
#[allow(clippy::significant_drop_tightening)]
pub async fn room_events(
    State(state): State<AppState>,
    Query(q): Query<EventsQuery>,
) -> Response {
    let (rx, initial_json) = {
        let rooms = state
            .nem_rooms
            .rooms
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let Some(room) = rooms.get(&q.room) else {
            return axum::http::StatusCode::NOT_FOUND.into_response();
        };
        if room.slot_for_token(&q.token).is_none() {
            return axum::http::StatusCode::UNAUTHORIZED.into_response();
        }
        let init = serde_json::to_string(&NemEvent::State {
            state: room.snapshot(),
        })
        .unwrap_or_default();
        (room.tx.subscribe(), init)
    };

    let init_stream = stream::once(async move {
        Ok::<Event, Infallible>(Event::default().data(initial_json))
    });

    let live_stream = stream::unfold(rx, |mut rx| async move {
        loop {
            match rx.recv().await {
                Ok(data) => {
                    return Some((Ok::<Event, Infallible>(Event::default().data(data)), rx));
                }
                Err(broadcast::error::RecvError::Lagged(_)) => {}
                Err(broadcast::error::RecvError::Closed) => return None,
            }
        }
    });

    let combined: std::pin::Pin<Box<dyn Stream<Item = Result<Event, Infallible>> + Send>> =
        Box::pin(init_stream.chain(live_stream));

    Sse::new(combined)
        .keep_alive(KeepAlive::new().interval(Duration::from_secs(15)))
        .into_response()
}

/// `POST /nemda/action/move` — sync active fighter's horizontal position inside team boundary.
#[allow(clippy::significant_drop_tightening)]
pub async fn action_move(
    State(state): State<AppState>,
    Json(req): Json<MoveReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let Some(room) = rooms.get_mut(&req.room_id) else {
        return err_json("Phòng không tồn tại");
    };
    let Some(slot) = room.slot_for_token(&req.token) else {
        return err_json("Phiên chơi không hợp lệ");
    };
    if room.phase != "playing" || room.turn_slot != slot {
        return err_json("Chưa tới lượt di chuyển của bạn!");
    }
    let idx = usize::from(slot);
    let new_x = if let Some(Some(actor)) = room.slots.get_mut(idx) {
        let clamped = clamp_x_for_team(actor.view.team, req.x);
        actor.view.x = clamped;
        clamped
    } else {
        return err_json("Không tìm thấy nhân vật");
    };
    room.seq = room.seq.saturating_add(1);
    room.last_activity = Instant::now();
    let snap = room.snapshot();
    room.broadcast(&NemEvent::Move {
        seq: room.seq,
        slot,
        x: new_x,
        state: snap,
    });
    Json(serde_json::json!({ "ok": true, "x": new_x }))
}

/// `POST /nemda/action/throw` — execute a throw on the server and broadcast exact result.
#[allow(clippy::significant_drop_tightening, clippy::too_many_lines)]
pub async fn action_throw(
    State(state): State<AppState>,
    Json(req): Json<ThrowReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let Some(room) = rooms.get_mut(&req.room_id) else {
        return err_json("Phòng không tồn tại");
    };
    let Some(slot) = room.slot_for_token(&req.token) else {
        return err_json("Phiên chơi không hợp lệ");
    };
    if room.phase != "playing" || room.turn_slot != slot {
        return err_json("Chưa tới lượt của bạn!");
    }

    let actor_idx = usize::from(slot);
    let (shooter_team, from_x, weapon) = {
        let Some(Some(actor_slot)) = room.slots.get_mut(actor_idx) else {
            return err_json("Không tìm thấy người chơi");
        };
        let team = actor_slot.view.team;
        if let Some(rx) = req.from_x {
            actor_slot.view.x = clamp_x_for_team(team, rx);
        }
        (team, actor_slot.view.x, actor_slot.view.weapon.clone())
    };

    // Consume from SHARED team skill pool!
    let team_idx = usize::from(shooter_team).min(1);
    let effective_skill = room.team_skills.get_mut(team_idx).map_or(NemSkill::Normal, |ts| {
        match req.skill {
            NemSkill::Normal => NemSkill::Normal,
            NemSkill::Double => {
                if ts.double > 0 {
                    ts.double = ts.double.saturating_sub(1);
                    NemSkill::Double
                } else {
                    NemSkill::Normal
                }
            }
            NemSkill::Heavy => {
                if ts.heavy > 0 {
                    ts.heavy = ts.heavy.saturating_sub(1);
                    NemSkill::Heavy
                } else {
                    NemSkill::Normal
                }
            }
            NemSkill::Bomb => {
                if ts.bomb > 0 {
                    ts.bomb = ts.bomb.saturating_sub(1);
                    NemSkill::Bomb
                } else {
                    NemSkill::Normal
                }
            }
        }
    });

    let targets: Vec<SimTarget> = room
        .slots
        .iter()
        .flatten()
        .filter(|f| f.view.team != shooter_team && f.view.hp > 0)
        .map(|f| SimTarget {
            slot: f.view.slot,
            x: f.view.x,
        })
        .collect();

    let wind = room.wind;
    let power = req.power.clamp(0.06, 1.0);
    let angle = req.angle.clamp(18.0, 85.0);
    let sudden_death = room.is_sudden_death();

    let mut shots = if matches!(effective_skill, NemSkill::Double) {
        let env1 = SimEnv {
            wall_top_y: room.wall_top_y,
            sudden_death,
            balloon: room.balloon.as_ref(),
            ring: room.ring.as_ref(),
        };
        let s1 = simulate_shot(shooter_team, from_x, power, angle, wind, NemSkill::Double, &targets, &env1);
        let wall_after_1 = if s1.wall_chipped {
            (room.wall_top_y + 18.0).min(FENCE_TOP_Y_MIN)
        } else {
            room.wall_top_y
        };
        let env2 = SimEnv {
            wall_top_y: wall_after_1,
            sudden_death,
            balloon: if s1.balloon_popped.is_some() { None } else { room.balloon.as_ref() },
            ring: room.ring.as_ref(),
        };
        let s2 = simulate_shot(
            shooter_team,
            from_x,
            (power + 0.045).min(1.0),
            (angle + 2.5).min(85.0),
            wind,
            NemSkill::Double,
            &targets,
            &env2,
        );
        vec![s1, s2]
    } else {
        let env = SimEnv {
            wall_top_y: room.wall_top_y,
            sudden_death,
            balloon: room.balloon.as_ref(),
            ring: room.ring.as_ref(),
        };
        vec![simulate_shot(
            shooter_team,
            from_x,
            power,
            angle,
            wind,
            effective_skill,
            &targets,
            &env,
        )]
    };

    // Apply damage, wall destruction, balloon rewards & player stats!
    let mut any_hit = false;
    let mut total_dmg_this_throw: u32 = 0;
    let mut headshots_this_throw: u8 = 0;
    let mut wall_hits_this_throw: u8 = 0;
    let mut balloons_this_throw: u8 = 0;

    for shot in &mut shots {
        if shot.wall_chipped {
            wall_hits_this_throw = wall_hits_this_throw.saturating_add(1);
            let chip = match effective_skill {
                NemSkill::Bomb => 54.0,
                NemSkill::Heavy => 36.0,
                NemSkill::Normal | NemSkill::Double => 18.0,
            };
            room.wall_top_y = (room.wall_top_y + chip).min(FENCE_TOP_Y_MIN);
        }

        if let Some(kind) = shot.balloon_popped.clone() {
            room.balloon = None;
            balloons_this_throw = balloons_this_throw.saturating_add(1);
            match kind.as_str() {
                "bomb" => {
                    if let Some(ts) = room.team_skills.get_mut(team_idx) {
                        ts.bomb = ts.bomb.saturating_add(1);
                    }
                }
                "double" => {
                    if let Some(ts) = room.team_skills.get_mut(team_idx) {
                        ts.double = ts.double.saturating_add(1);
                    }
                }
                "heavy" => {
                    if let Some(ts) = room.team_skills.get_mut(team_idx) {
                        ts.heavy = ts.heavy.saturating_add(1);
                    }
                }
                "heal" => {
                    if let Some(Some(actor)) = room.slots.get_mut(actor_idx) {
                        actor.view.hp = actor.view.hp.saturating_add(BALLOON_HEAL).min(MAX_HP);
                    }
                }
                "trap" => {
                    // Zap the first alive opponent for 20 HP!
                    if let Some(target) = room
                        .slots
                        .iter_mut()
                        .flatten()
                        .find(|f| f.view.team != shooter_team && f.view.hp > 0)
                    {
                        target.view.hp = target.view.hp.saturating_sub(20);
                        target.stats.damage_taken = target.stats.damage_taken.saturating_add(20);
                        shot.trap_slot = Some(target.view.slot);
                        total_dmg_this_throw = total_dmg_this_throw.saturating_add(20);
                    }
                }
                _ => {}
            }
        }

        for h in &shot.hits {
            any_hit = true;
            total_dmg_this_throw = total_dmg_this_throw.saturating_add(u32::from(h.damage));
            if h.hit_kind == "head" {
                headshots_this_throw = headshots_this_throw.saturating_add(1);
            }
            if let Some(Some(t)) = room.slots.get_mut(usize::from(h.slot)) {
                t.view.hp = t.view.hp.saturating_sub(h.damage);
                t.stats.damage_taken = t.stats.damage_taken.saturating_add(u32::from(h.damage));
            }
        }
    }

    if let Some(Some(actor)) = room.slots.get_mut(actor_idx) {
        actor.stats.damage_dealt = actor.stats.damage_dealt.saturating_add(total_dmg_this_throw);
        actor.stats.headshots = actor.stats.headshots.saturating_add(headshots_this_throw);
        actor.stats.wall_hits = actor.stats.wall_hits.saturating_add(wall_hits_this_throw);
        actor.stats.balloons = actor.stats.balloons.saturating_add(balloons_this_throw);
        if !any_hit && balloons_this_throw == 0 {
            actor.stats.misses = actor.stats.misses.saturating_add(1);
        }
    }

    room.sync_fighter_skill_mirrors();
    let enemy_team = u8::from(shooter_team == 0);
    let enemy_alive = room.team_has_alive(enemy_team);

    room.seq = room.seq.saturating_add(1);
    room.last_activity = Instant::now();

    if enemy_alive {
        room.turn_count = room.turn_count.saturating_add(1);
        room.turn_slot = room.next_alive_slot(slot);
        room.wind = random_wind(room.is_sudden_death());
        room.maybe_spawn_sky_events();
    } else {
        room.phase = "finished".to_string();
        room.winner_team = Some(shooter_team);
        if let Some(w) = room.team_wins.get_mut(usize::from(shooter_team)) {
            *w = w.saturating_add(1);
        }
    }

    let next_state = room.snapshot();
    room.broadcast(&NemEvent::Throw {
        seq: room.seq,
        slot,
        team: shooter_team,
        from_x,
        weapon,
        power,
        angle,
        skill: effective_skill,
        wind,
        shots,
        next_state,
    });

    Json(serde_json::json!({ "ok": true }))
}

/// `POST /nemda/action/heal` — heal self (`+40` in 1v1) or entire alive team (`+30` each in 2v2)!
#[allow(clippy::significant_drop_tightening)]
pub async fn action_heal(
    State(state): State<AppState>,
    Json(req): Json<TokenReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let Some(room) = rooms.get_mut(&req.room_id) else {
        return err_json("Phòng không tồn tại");
    };
    let Some(slot) = room.slot_for_token(&req.token) else {
        return err_json("Phiên chơi không hợp lệ");
    };
    if room.phase != "playing" || room.turn_slot != slot {
        return err_json("Chưa tới lượt của bạn!");
    }

    let team = match room.slots.get(usize::from(slot)).and_then(Option::as_ref) {
        Some(actor) => actor.view.team,
        None => return err_json("Không tìm thấy người chơi"),
    };
    let team_idx = usize::from(team).min(1);
    let Some(ts) = room.team_skills.get_mut(team_idx) else {
        return err_json("Không tìm thấy kỹ năng đội");
    };
    if ts.heal == 0 {
        return err_json("Đội bạn đã hết bình hồi máu!");
    }
    ts.heal = ts.heal.saturating_sub(1);

    let heal_amt = if room.team_size >= 2 {
        HEAL_TEAM_2V2
    } else {
        HEAL_SOLO
    };

    if room.team_size >= 2 {
        for f in room.slots.iter_mut().flatten() {
            if f.view.team == team && f.view.hp > 0 {
                f.view.hp = f.view.hp.saturating_add(heal_amt).min(MAX_HP);
            }
        }
    } else if let Some(Some(actor)) = room.slots.get_mut(usize::from(slot)) {
        actor.view.hp = actor.view.hp.saturating_add(heal_amt).min(MAX_HP);
    }

    room.sync_fighter_skill_mirrors();
    room.turn_count = room.turn_count.saturating_add(1);
    room.turn_slot = room.next_alive_slot(slot);
    room.wind = random_wind(room.is_sudden_death());
    room.maybe_spawn_sky_events();
    room.seq = room.seq.saturating_add(1);
    room.last_activity = Instant::now();

    let next_state = room.snapshot();
    room.broadcast(&NemEvent::Heal {
        seq: room.seq,
        slot,
        team,
        amount: heal_amt,
        next_state,
    });

    Json(serde_json::json!({ "ok": true }))
}

/// `POST /nemda/action/rematch` — start a new round keeping team win counters.
#[allow(clippy::significant_drop_tightening)]
pub async fn action_rematch(
    State(state): State<AppState>,
    Json(req): Json<TokenReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let Some(room) = rooms.get_mut(&req.room_id) else {
        return err_json("Phòng không tồn tại");
    };
    if room.slot_for_token(&req.token).is_none() {
        return err_json("Phiên chơi không hợp lệ");
    }
    if !room.is_full() {
        return err_json("Chưa đủ người trong phòng để chơi lại!");
    }

    room.round = room.round.saturating_add(1);
    room.phase = "playing".to_string();
    room.turn_slot = u8::from(room.round.is_multiple_of(2));
    room.wind = random_wind(false);
    room.winner_team = None;
    room.seq = room.seq.saturating_add(1);
    room.last_activity = Instant::now();
    room.reset_round_fighters();

    let snap = room.snapshot();
    room.broadcast(&NemEvent::State { state: snap });
    Json(serde_json::json!({ "ok": true }))
}

/// `POST /nemda/action/emote` — send a quick taunt speech bubble + Neural voice cue.
#[allow(clippy::significant_drop_tightening)]
pub async fn action_emote(
    State(state): State<AppState>,
    Json(req): Json<EmoteReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    let Some(room) = rooms.get_mut(&req.room_id) else {
        return err_json("Phòng không tồn tại");
    };
    let Some(slot) = room.slot_for_token(&req.token) else {
        return err_json("Phiên chơi không hợp lệ");
    };
    room.seq = room.seq.saturating_add(1);
    room.last_activity = Instant::now();
    let emoji: String = req.emoji.chars().take(4).collect();
    let text: String = req.text.trim().chars().take(28).collect();
    let voice_id = req.voice_id.filter(|v| *v <= 3);
    room.broadcast(&NemEvent::Emote {
        seq: room.seq,
        slot,
        emoji,
        text,
        voice_id,
    });
    Json(serde_json::json!({ "ok": true }))
}

/// `POST /nemda/room/leave` — leave room and notify teammates/opponents.
#[allow(clippy::significant_drop_tightening)]
pub async fn room_leave(
    State(state): State<AppState>,
    Json(req): Json<TokenReq>,
) -> Json<serde_json::Value> {
    let mut rooms = state
        .nem_rooms
        .rooms
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    if let Some(room) = rooms.get_mut(&req.room_id)
        && let Some(slot) = room.slot_for_token(&req.token)
    {
        let leaver_name = room
            .slots
            .get_mut(usize::from(slot))
            .and_then(Option::take)
            .map_or_else(String::new, |p| p.view.name);
        if room.host_token == req.token {
            if let Some(next_host) = room.slots.iter().flatten().next() {
                room.host_token = next_host.token.clone();
            }
        }
        room.phase = "waiting".to_string();
        room.winner_team = None;
        room.seq = room.seq.saturating_add(1);
        let snap = room.snapshot();
        room.broadcast(&NemEvent::Left {
            slot,
            name: leaver_name,
            state: snap,
        });
        if room.slots.iter().all(Option::is_none) {
            rooms.remove(&req.room_id);
        }
    }
    Json(serde_json::json!({ "ok": true }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn default_env() -> SimEnv<'static> {
        SimEnv {
            wall_top_y: FENCE_TOP_Y_INIT,
            sudden_death: false,
            balloon: None,
            ring: None,
        }
    }

    #[test]
    fn deterministic_shot_can_hit_target_over_fence() {
        let targets = [SimTarget { slot: 1, x: 818.0 }];
        let env = default_env();
        let mut hit = false;
        for step in 10..=95 {
            let p = f64::from(step) / 100.0;
            let res = simulate_shot(0, 142.0, p, 52.0, 0, NemSkill::Normal, &targets, &env);
            if res.hit_slot == Some(1) && res.damage > 0 {
                hit = true;
                break;
            }
        }
        assert!(hit, "Expected at least one power setting to hit right target");
    }

    #[test]
    fn high_angle_shot_can_hit_wall_camper() {
        // Enemy hugging RIGHT_MIN_X (568.0) must be hittable with high angle (~80-85 deg)!
        let targets = [SimTarget { slot: 1, x: RIGHT_MIN_X }];
        let env = default_env();
        let mut hit = false;
        for ang in 75..=85 {
            for step in 25..=98 {
                let p = f64::from(step) / 100.0;
                let res = simulate_shot(0, 242.0, p, f64::from(ang), 0, NemSkill::Normal, &targets, &env);
                if res.hit_slot == Some(1) && res.damage > 0 && res.high_angle {
                    hit = true;
                    break;
                }
            }
            if hit {
                break;
            }
        }
        assert!(hit, "High-angle Sieu Cao shot should reach wall-hugging enemy at RIGHT_MIN_X");
    }

    #[test]
    fn low_power_hits_fence_and_chips_wall() {
        let targets = [SimTarget { slot: 1, x: 818.0 }];
        let env = default_env();
        let res = simulate_shot(0, 280.0, 0.28, 35.0, 0, NemSkill::Normal, &targets, &env);
        assert_eq!(res.hit_kind, "fence");
        assert!(res.wall_chipped);
    }

    #[test]
    fn bomb_on_fence_splashes_wall_camper() {
        let targets = [SimTarget { slot: 1, x: RIGHT_MIN_X }];
        let env = default_env();
        let res = simulate_shot(0, 320.0, 0.25, 32.0, 0, NemSkill::Bomb, &targets, &env);
        assert_eq!(res.hit_kind, "fence");
        assert!(!res.hits.is_empty(), "Bomb hitting brick wall should splash camper behind it");
    }

    #[test]
    fn movement_clamps_strictly_inside_safe_team_half() {
        assert!((clamp_x_for_team(0, -100.0) - LEFT_MIN_X).abs() < f64::EPSILON);
        assert!((clamp_x_for_team(0, 999.0) - LEFT_MAX_X).abs() < f64::EPSILON);
        assert!((clamp_x_for_team(1, 0.0) - RIGHT_MIN_X).abs() < f64::EPSILON);
        assert!((clamp_x_for_team(1, 1500.0) - RIGHT_MAX_X).abs() < f64::EPSILON);
    }

    #[tokio::test]
    async fn room_2v2_supports_team_switch_swap_and_host_start() {
        let state = AppState {
            nem_rooms: std::sync::Arc::new(NemRoomManager::new()),
        };

        // 1. Host creates a 2v2 room -> slot 0, team 0
        let Json(c1) = room_create(
            State(state.clone()),
            Json(CreateRoomReq {
                room_id: "teamtest".to_string(),
                name: "Host".to_string(),
                team_size: 2,
                animal: "nemo".to_string(),
                weapon: "bone".to_string(),
                outfit: "default".to_string(),
            }),
        )
        .await;
        assert_eq!(c1["ok"], true);
        let t1 = c1["token"].as_str().unwrap().to_string();
        assert_eq!(c1["slot"], 0);
        assert_eq!(c1["team"], 0);

        // 2. Player 2 joins -> gets slot 1 (team 1), then switches to slot 2 (team 0, same team as Host!)
        let Json(j2) = room_join(
            State(state.clone()),
            Json(JoinRoomReq {
                room_id: "teamtest".to_string(),
                name: "P2".to_string(),
                animal: "coco".to_string(),
                weapon: "gold".to_string(),
                outfit: "default".to_string(),
                preferred_team: None,
            }),
        )
        .await;
        assert_eq!(j2["ok"], true);
        let t2 = j2["token"].as_str().unwrap().to_string();
        assert_eq!(j2["slot"], 1);

        let Json(sw) = room_switch_slot(
            State(state.clone()),
            Json(SwitchSlotReq {
                room_id: "teamtest".to_string(),
                token: t2.clone(),
                target_slot: Some(2),
            }),
        )
        .await;
        assert_eq!(sw["ok"], true);
        assert_eq!(sw["slot"], 2);
        assert_eq!(sw["team"], 0);

        // 3. Players 3 and 4 join -> fill slots 1 and 3 (both team 1). Room stays in waiting phase!
        let Json(j3) = room_join(
            State(state.clone()),
            Json(JoinRoomReq {
                room_id: "teamtest".to_string(),
                name: "P3".to_string(),
                animal: "harry".to_string(),
                weapon: "duck".to_string(),
                outfit: "default".to_string(),
                preferred_team: None,
            }),
        )
        .await;
        let t3 = j3["token"].as_str().unwrap().to_string();
        assert_eq!(j3["slot"], 1);
        assert_eq!(j3["team"], 1);

        let Json(j4) = room_join(
            State(state.clone()),
            Json(JoinRoomReq {
                room_id: "teamtest".to_string(),
                name: "P4".to_string(),
                animal: "bacon".to_string(),
                weapon: "pan".to_string(),
                outfit: "default".to_string(),
                preferred_team: None,
            }),
        )
        .await;
        assert_eq!(j4["slot"], 3);
        assert_eq!(j4["team"], 1);
        assert_eq!(j4["state"]["phase"], "waiting");

        // 4. P3 swaps with P2 (slot 1 <-> slot 2)
        let Json(sw2) = room_switch_slot(
            State(state.clone()),
            Json(SwitchSlotReq {
                room_id: "teamtest".to_string(),
                token: t3.clone(),
                target_slot: Some(2),
            }),
        )
        .await;
        assert_eq!(sw2["ok"], true);
        assert_eq!(sw2["slot"], 2);
        assert_eq!(sw2["team"], 0);
        assert_eq!(sw2["state"]["fighters"][1]["name"], "P2");
        assert_eq!(sw2["state"]["fighters"][2]["name"], "P3");

        // 5. Non-host cannot start match
        let Json(bad_start) = room_start(
            State(state.clone()),
            Json(TokenReq {
                room_id: "teamtest".to_string(),
                token: t2,
            }),
        )
        .await;
        assert_eq!(bad_start["ok"], false);

        // 6. Host starts match -> transitions to playing
        let Json(good_start) = room_start(
            State(state.clone()),
            Json(TokenReq {
                room_id: "teamtest".to_string(),
                token: t1,
            }),
        )
        .await;
        assert_eq!(good_start["ok"], true);
    }
}
