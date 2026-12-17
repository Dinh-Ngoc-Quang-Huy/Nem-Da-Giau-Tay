// nemda.js — "Ghét Nhau Ném Đá" Party Animals × Gunny Edition
// 60fps HTML5 Canvas Engine · 10 Party Animals · 8 Weapons · 1v1 & 2v2 · LAN SSE
// Physics constants mirror crates/poker-sse-server/src/nem_da.rs identically.

(() => {
  "use strict";

  // ---------------------------------------------------------------------------
  // Physics Constants (Virtual Stage: 960 x 520)
  // ---------------------------------------------------------------------------
  const W = 960;
  const H = 520;
  const GROUND_Y = 442;
  const FENCE_X = 480;
  const FENCE_HALF_W = 17;
  const FENCE_TOP_Y_INIT = 258;
  const FENCE_TOP_Y_MIN = 384;

  // Safe anti-wall-camp buffer (88px clearance from center brick wall)
  const LEFT_MIN_X = 52;
  const LEFT_MAX_X = 392;
  const RIGHT_MIN_X = 568;
  const RIGHT_MAX_X = 908;

  const CHAR_HEAD_Y = 358;
  const CHAR_HEAD_R = 24;
  const CHAR_BODY_Y = 406;
  const CHAR_BODY_HALF_W = 25;
  const CHAR_BODY_HALF_H = 35;

  const LAUNCH_OFFSET_X = 26;
  const LAUNCH_Y = 368;
  const MIN_SPEED = 340;
  const MAX_SPEED = 960;
  const GRAVITY = 690;
  const WIND_ACCEL_PER_LEVEL = 38;
  const SIM_DT = 1 / 120;
  const MAX_SIM_STEPS = 1140;
  const MAX_HP = 250;
  const HEAL_SOLO = 60;
  const HEAL_TEAM_2V2 = 60;
  const BALLOON_HEAL = 50;
  const SUDDEN_DEATH_TURN = 12;

  function makeTeamSkills(teamSize) {
    return teamSize >= 2
      ? { double: 3, heavy: 3, bomb: 2, heal: 3 }
      : { double: 2, heavy: 2, bomb: 1, heal: 2 };
  }

  function scaleDamage(base, highAngle, ringBoosted, suddenDeath) {
    let v = base;
    if (highAngle) v = Math.floor((v * 120) / 100);
    if (ringBoosted) v = Math.floor((v * 135) / 100);
    if (suddenDeath) v = Math.floor((v * 150) / 100);
    return Math.min(MAX_HP, v);
  }

  function defaultXFor(teamSize, slot) {
    if (teamSize <= 1) return slot === 0 ? 142 : 818;
    if (slot === 0) return 104; // Left Back
    if (slot === 1) return 718; // Right Front
    if (slot === 2) return 242; // Left Front
    return 856;                 // Right Back
  }

  function clampXForTeam(team, x) {
    return team === 0
      ? Math.max(LEFT_MIN_X, Math.min(LEFT_MAX_X, x))
      : Math.max(RIGHT_MIN_X, Math.min(RIGHT_MAX_X, x));
  }

  // ---------------------------------------------------------------------------
  // Party Animals Roster (10 Animals) & Weapons (8 Weapons) + Extensible Outfits
  // ---------------------------------------------------------------------------
  const ANIMALS = [
    { id: "nemo",      name: "Nemo",      full: "🐶 Corgi Nemo",         weapon: "bone",    bg: "#ffddb0", body: "#f29d38", belly: "#fff7e8", ear: "#d97706", collar: "#dc2626", bell: "#fde047", head: { fx: 7,  fy: -87, fw: 25, cx: -1, cy: -67 } },
    { id: "macchiato", name: "Macchiato", full: "🐱 Mèo Macchiato",      weapon: "fish",    bg: "#ffe5c2", body: "#f6ad55", belly: "#fff8eb", ear: "#dd6b20", collar: "#ef4444", bell: "#facc15", head: { fx: 8,  fy: -90, fw: 28, cx: -1, cy: -67 } },
    { id: "tiagra",    name: "Tiagra",    full: "🐯 Hổ Tiagra",          weapon: "pan",     bg: "#ffd7a8", body: "#f97316", belly: "#fff3d6", ear: "#c2410c", stripes: "#3b1c08", head: { fx: 7,  fy: -99, fw: 28, cx: -3, cy: -74 } },
    { id: "underbite", name: "Underbite", full: "🦖 Khủng Long Underbite", weapon: "rock",  bg: "#d9f99d", body: "#84cc16", belly: "#ecfccb", ear: "#4d7c0f", spikes: "#65a30d", head: { fx: 11, fy: -93, fw: 20, cx: 5,  cy: -72 } },
    { id: "coco",      name: "Coco",      full: "🐊 Cá Sấu Coco",        weapon: "gold",    bg: "#bbf7d0", body: "#65a30d", belly: "#d9f99d", ear: "#3f6212", shades: true, chain: true, head: { fx: 11, fy: -92, fw: 18, cx: 4,  cy: -66 } },
    { id: "carrot",    name: "Carrot",    full: "🐰 Thỏ Carrot",         weapon: "carrot",  bg: "#f1f5f9", body: "#f8fafc", belly: "#ffffff", ear: "#fda4af", cheek: "#fb7185", head: { fx: 6,  fy: -81, fw: 22, cx: 0,  cy: -63 } },
    { id: "harry",     name: "Harry",     full: "🦆 Vịt Harry",          weapon: "duck",    bg: "#e0f2fe", body: "#f8fafc", belly: "#ffffff", beak: "#fb923c", head: { fx: 8,  fy: -94, fw: 24, cx: -2, cy: -70 } },
    { id: "bacon",     name: "Bacon",     full: "🐷 Heo Punk Bacon",     weapon: "pan",     bg: "#fecdd3", body: "#fda4af", belly: "#ffe4e6", mohawk: "#e11d48", bandana: "#1e293b", head: { fx: 8,  fy: -89, fw: 26, cx: -1, cy: -63 } },
    { id: "barbie",    name: "Barbie",    full: "🦍 Khỉ Đột Barbie",     weapon: "banana",  bg: "#cbd5e1", body: "#475569", belly: "#64748b", face: "#334155", head: { fx: 6,  fy: -96, fw: 24, cx: -1, cy: -76 } },
    { id: "valiente",  name: "Valiente",  full: "🐮 Bò Tót Valiente",    weapon: "gold",      bg: "#fed7aa", body: "#c27849", belly: "#f5d0a9", horn: "#fef3c7", collar: "#dc2626", bell: "#facc15", head: { fx: 11, fy: -92, fw: 28, cx: 1,  cy: -66 } },
    { id: "sahur",     name: "Sahur",     full: "🪵 Tung Tung Sahur",    weapon: "bat",       bg: "#f3cf98", body: "#c67d41", belly: "#e3a56a", head: { fx: 3,  fy: -98, fw: 16, cx: 0,  cy: -74 } },
    { id: "otter",     name: "Otta",      full: "🦦 Rái Cá Otta",        weapon: "freshfish", bg: "#fde68a", body: "#78553a", belly: "#e7d3b7", head: { fx: 3,  fy: -92, fw: 26, cx: 0,  cy: -68 } },
    { id: "wolf",      name: "Max",       full: "🐺 Chó Sói Max",        weapon: "meat",      bg: "#cbd5e1", body: "#64748b", belly: "#f8fafc", head: { fx: 7,  fy: -90, fw: 26, cx: 0,  cy: -67 } },
    { id: "unicorn",   name: "Uni",       full: "🦄 Kỳ Lân Uni",         weapon: "rainbow",   bg: "#fbcfe8", body: "#f8fafc", belly: "#ffffff", head: { fx: 5,  fy: -94, fw: 24, cx: 1,  cy: -68 } },
    { id: "owl",       name: "Snowy",     full: "🦉 Cú Mèo Snowy",       weapon: "letter",    bg: "#e0f2fe", body: "#f1f5f9", belly: "#ffffff", head: { fx: 6,  fy: -90, fw: 28, cx: 1,  cy: -68 } },
    { id: "redpanda",  name: "Red",       full: "🦊 Gấu Cam Red",        weapon: "bamboo",    bg: "#fed7aa", body: "#ea580c", belly: "#fb923c", head: { fx: 5,  fy: -90, fw: 26, cx: 1,  cy: -67 } },
    { id: "panda",     name: "Bob",       full: "🐼 Gấu Trúc Bob",       weapon: "bamboo",    bg: "#e2e8f0", body: "#1e293b", belly: "#ffffff", head: { fx: 5,  fy: -92, fw: 28, cx: 1,  cy: -68 } },
    { id: "shark",     name: "Bruce",     full: "🦈 Cá Mập Bruce",       weapon: "sharkfin",  bg: "#bae6fd", body: "#64748b", belly: "#f8fafc", head: { fx: 6,  fy: -94, fw: 24, cx: 2,  cy: -70 } },
  ];

  const WEAPONS = [
    { id: "pan",       icon: "🍳", name: "Chảo Gang",   sfx: "pan" },
    { id: "bone",      icon: "🦴", name: "Xương",       sfx: "hit" },
    { id: "duck",      icon: "🐤", name: "Vịt Cao Su",  sfx: "duck" },
    { id: "banana",    icon: "🍌", name: "Trái Chuối",  sfx: "banana" },
    { id: "bat",       icon: "🏏", name: "Gậy Sahur",   sfx: "bat" },
    { id: "ball",      icon: "⚽", name: "Bóng Đá",     sfx: "ball" },
    { id: "gold",      icon: "🪙", name: "Thỏi Vàng",   sfx: "bling" },
    { id: "diamond",   icon: "💎", name: "Kim Cương",   sfx: "crystal" },
    { id: "fish",      icon: "🐟", name: "Cá Đông",     sfx: "hit" },
    { id: "carrot",    icon: "🥕", name: "Cà Rốt",      sfx: "hit" },
    { id: "rock",      icon: "🪨", name: "Đá Cổ Điển",  sfx: "hit" },
    { id: "freshfish", icon: "🐠", name: "Cá Tươi",     sfx: "hit" },
    { id: "meat",      icon: "🍖", name: "Cục Thịt",    sfx: "hit" },
    { id: "rainbow",   icon: "🌈", name: "Cầu Vồng",    sfx: "crystal" },
    { id: "letter",    icon: "✉️", name: "Lá Thư",      sfx: "hit" },
    { id: "bamboo",    icon: "🎋", name: "Cây Trúc",    sfx: "bat" },
    { id: "sharkfin",  icon: "🦈", name: "Vi Cá Mập",   sfx: "pan" },
  ];

  const OUTFITS = [
    { id: "default", icon: "👗", name: "Mặc định" },
    { id: "crown",   icon: "👑", name: "Vương Miện" },
    { id: "cowboy",  icon: "🤠", name: "Cao Bồi" },
    { id: "wuxia",   icon: "🥋", name: "Hiệp Khách" },
    { id: "melon",   icon: "🍉", name: "Mũ Dưa Hấu" },
    { id: "cool",    icon: "🕶️", name: "Ngầu Lòi" },
    { id: "bowtie",  icon: "🎀", name: "Quý Tộc" },
  ];

  function getOutfit(id) {
    return OUTFITS.find((o) => o.id === id) || OUTFITS[0];
  }

  function getAnimal(id) {
    return ANIMALS.find((a) => a.id === id) || ANIMALS[0];
  }
  function getWeapon(id) {
    return WEAPONS.find((w) => w.id === id) || WEAPONS[0];
  }

  // Background schoolyard sprite + Preloaded 3D Plushie Animal Sprites & HD Portraits
  // Relative static paths work identically on both root ("/") and GitHub Pages subpath ("/Nem-Da-Giau-Tay/")
  const API_BASE = (() => {
    const q = new URLSearchParams(window.location.search).get("server");
    return q ? q.replace(/\/+$/, "") : "";
  })();
  const IS_GITHUB_PAGES = window.location.hostname.endsWith(".github.io") && !API_BASE;

  const BG_IMG = new Image();
  BG_IMG.src = "static/nemda/bg_schoolyard.jpg";

  const SPRITE_VER = "v22";
  const ANIMAL_SPRITES = {};
  for (const a of ANIMALS) {
    const img = new Image();
    img.src = `static/nemda/animals/${a.id}.png?${SPRITE_VER}`;
    ANIMAL_SPRITES[a.id] = img;
  }

  // Preloaded 3D Studio Weapon Sprites (auto-synced with WEAPONS + bomb!)
  const WEAPON_SPRITES = {};
  const WEAPON_IDS_ALL = [...WEAPONS.map((w) => w.id), "bomb"];
  for (const wid of WEAPON_IDS_ALL) {
    const img = new Image();
    img.src = `static/nemda/weapons/${wid}.png?${SPRITE_VER}`;
    WEAPON_SPRITES[wid] = img;
  }
  function getWeaponSpriteUrl(weaponId) {
    return `static/nemda/weapons/${weaponId || "rock"}.png?${SPRITE_VER}`;
  }

  // ---------------------------------------------------------------------------
  // Studio CC0 Foley + Master Compressor + Continuous Gunny Charge Audio Engine
  // ---------------------------------------------------------------------------
  const SOUND_KEY = "nemda.soundOn";
  let soundOn = localStorage.getItem(SOUND_KEY) !== "0";
  let audioCtx = null;
  let masterOut = null;
  let noiseBuf = null;
  let sfxLoaded = false;
  const SFX_BUFFERS = {};
  let chargeNode = null; // Continuous smooth Gunny charge glide (zero choppy beeping!)

  const SFX_FILES = [
    "pan", "pan_metal", "hit", "headshot", "fence", "bomb_crunch", "ground",
    "ball", "gold", "crystal", "step", "click", "marker", "pop", "ring",
    "heal", "win", "throw", "crit", "dizzy", "laugh_0", "laugh_1",
  ];

  function preloadSfxBuffers(ctx) {
    if (sfxLoaded) return;
    sfxLoaded = true;
    for (const name of SFX_FILES) {
      fetch(`static/sfx/nemda/${name}.ogg?v12`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((ab) => (ab ? ctx.decodeAudioData(ab) : null))
        .then((buf) => { if (buf) SFX_BUFFERS[name] = buf; })
        .catch(() => {});
    }
  }

  function unlockAudio() {
    if (!soundOn) return;
    try {
      if (!audioCtx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return;
        audioCtx = new Ctor();
        // Studio Master Bus: Warm lowpass taming -> DynamicsCompressor -> Master Gain -> Destination
        const comp = audioCtx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;
        const mg = audioCtx.createGain();
        mg.gain.value = 0.88;
        mg.connect(comp);
        comp.connect(audioCtx.destination);
        masterOut = mg;
        preloadSfxBuffers(audioCtx);
      }
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    } catch (_) {}
  }
  document.addEventListener("pointerdown", unlockAudio, { capture: true, passive: true });
  document.addEventListener("keydown", unlockAudio, { capture: true, passive: true });

  function getCtx() {
    if (!soundOn) return null;
    unlockAudio();
    return audioCtx;
  }

  function getBus(ctx) {
    return masterOut || ctx.destination;
  }

  function getNoise(ctx) {
    if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.9);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    // Warm pink-tinted noise instead of harsh white static
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 1.4));
    }
    noiseBuf = buf;
    return buf;
  }

  function playSample(ctx, name, vol, rate, offset) {
    const buf = SFX_BUFFERS[name];
    if (!buf) return false;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const jitter = 0.97 + Math.random() * 0.06;
    src.playbackRate.value = (rate || 1.0) * jitter;
    const g = ctx.createGain();
    g.gain.value = vol != null ? vol : 0.72;
    src.connect(g);
    g.connect(getBus(ctx));
    src.start(ctx.currentTime + (offset || 0));
    return true;
  }

  function playTone(ctx, f0, offset, dur, type, vol, f1) {
    const t = ctx.currentTime + offset;
    const osc = ctx.createOscillator();
    const flt = ctx.createBiquadFilter();
    flt.type = "lowpass";
    flt.frequency.value = 3400;
    const g = ctx.createGain();
    // Never allow harsh raw sawtooth/square — keep warm sine/triangle only
    osc.type = type === "triangle" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(f0, t);
    if (f1) osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.014, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(getBus(ctx));
    osc.start(t);
    osc.stop(t + dur + 0.04);
  }

  function playNoise(ctx, offset, dur, type, f0, f1, q, vol) {
    const t = ctx.currentTime + offset;
    const src = ctx.createBufferSource();
    src.buffer = getNoise(ctx);
    const flt = ctx.createBiquadFilter();
    flt.type = type || "bandpass";
    flt.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    flt.Q.setValueAtTime(q || 1.0, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.015, dur * 0.22));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(getBus(ctx));
    src.start(t);
    src.stop(t + dur + 0.04);
  }

  // Smooth continuous Gunny-style charging glide (NO more choppy "tịt-tịt-tịt"!)
  function startChargeAudio() {
    stopChargeAudio();
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc1.type = "sine";
      osc2.type = "triangle";
      osc1.frequency.setValueAtTime(220, now);
      osc2.frequency.setValueAtTime(330, now);
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(750, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
      osc1.connect(flt);
      osc2.connect(flt);
      flt.connect(gain);
      gain.connect(getBus(ctx));
      osc1.start(now);
      osc2.start(now);
      chargeNode = { osc1, osc2, flt, gain, ctx };
    } catch (_) {}
  }

  function updateChargeAudio(power) {
    if (!chargeNode || !soundOn) return;
    try {
      const { osc1, osc2, flt, gain, ctx } = chargeNode;
      const p = Math.max(0, Math.min(1, power || 0));
      const now = ctx.currentTime;
      const baseF = 210 + p * 430;
      osc1.frequency.setTargetAtTime(baseF, now, 0.03);
      osc2.frequency.setTargetAtTime(baseF * 1.498, now, 0.03);
      flt.frequency.setTargetAtTime(650 + p * 1850, now, 0.03);
      gain.gain.setTargetAtTime(0.07 + p * 0.09, now, 0.04);
    } catch (_) {}
  }

  function stopChargeAudio() {
    if (!chargeNode) return;
    try {
      const { osc1, osc2, gain, ctx } = chargeNode;
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.02);
      osc1.stop(now + 0.09);
      osc2.stop(now + 0.09);
    } catch (_) {}
    chargeNode = null;
  }

  // Preload 4 Neural Vietnamese Voice Taunt MP3 clips
  const TAUNT_VOICES = [0, 1, 2, 3].map((i) => {
    const au = new Audio(`static/sfx/nemda/taunt_${i}.mp3?v8`);
    au.preload = "auto";
    return au;
  });

  function playVoiceTaunt(voiceId) {
    if (!soundOn) return;
    if (voiceId != null && TAUNT_VOICES[voiceId]) {
      try {
        const clip = TAUNT_VOICES[voiceId].cloneNode();
        clip.volume = 0.92;
        clip.play().catch(() => playSfx("taunt"));
        return;
      } catch (_) {}
    }
    playSfx("taunt");
  }

  function playSfx(kind, param) {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      switch (kind) {
        case "pop":
          if (!playSample(ctx, "pop", 0.75, 1.15)) playTone(ctx, 520, 0, 0.08, "sine", 0.25, 1180);
          playSample(ctx, "crit", 0.42, 1.1, 0.04);
          break;
        case "ring":
          if (!playSample(ctx, "ring", 0.72, 1.05)) {
            [880, 1174.6, 1567.9].forEach((f, i) => playTone(ctx, f, i * 0.04, 0.22, "sine", 0.16));
          }
          break;
        case "click":
          if (!playSample(ctx, "click", 0.62, 1.08)) playTone(ctx, 760, 0, 0.045, "sine", 0.14, 1080);
          break;
        case "step":
          if (!playSample(ctx, "step", 0.42, 1.12)) playNoise(ctx, 0, 0.035, "lowpass", 520, 220, 0.9, 0.14);
          break;
        case "marker":
          if (!playSample(ctx, "marker", 0.58, 1.15)) playTone(ctx, 1318.5, 0, 0.08, "sine", 0.16);
          break;
        case "charge":
          updateChargeAudio(param);
          break;
        case "throw":
          // Crisp Gunny launch whoosh + clean studio air release
          playNoise(ctx, 0, 0.20, "bandpass", 460, 1850, 0.9, 0.34);
          playSample(ctx, "throw", 0.38, 1.15);
          break;
        case "pan":
          // Authentic resonant cast-iron metallic BOONG!! (studio bell + metal clang)
          if (!playSample(ctx, "pan", 0.88, 1.12)) playTone(ctx, 310, 0, 0.38, "triangle", 0.35, 295);
          playSample(ctx, "pan_metal", 0.65, 1.05, 0.006);
          break;
        case "ball":
          if (!playSample(ctx, "ball", 0.78, 1.05)) playTone(ctx, 210, 0, 0.18, "sine", 0.28, 420);
          playTone(ctx, 175, 0, 0.14, "sine", 0.24, 340);
          break;
        case "bling":
          // Crisp metallic gold clink + shimmering harmonic
          playSample(ctx, "gold", 0.82, 1.18);
          playSample(ctx, "crit", 0.34, 1.35, 0.03);
          break;
        case "crystal":
          // Crisp crystalline diamond shatter + chime
          playSample(ctx, "crystal", 0.85, 1.05);
          playSample(ctx, "ring", 0.32, 1.25, 0.025);
          break;
        case "duck":
          // Squeaky rubber ducky QUACK!! (two playful harmonic chirps + soft pop)
          playSample(ctx, "pop", 0.55, 1.35);
          playTone(ctx, 820, 0, 0.11, "triangle", 0.28, 1280);
          playTone(ctx, 1180, 0.09, 0.13, "triangle", 0.24, 680);
          break;
        case "banana":
          // Cartoon slippery banana splat + playful pitch slide!
          playSample(ctx, "pop", 0.65, 0.92);
          playTone(ctx, 640, 0, 0.16, "sine", 0.24, 210);
          break;
        case "bat":
          // Iconic hollow wooden TUNG TUNG BONK!!
          playSample(ctx, "hit", 0.82, 0.92);
          playTone(ctx, 290, 0, 0.11, "triangle", 0.34, 220);
          playTone(ctx, 360, 0.075, 0.12, "triangle", 0.30, 260);
          break;
        case "fence":
          // Authentic brick/masonry impact crunch (no harsh square buzz!)
          if (!playSample(ctx, "fence", 0.85, 0.96)) playNoise(ctx, 0, 0.14, "bandpass", 900, 300, 1.1, 0.32);
          playTone(ctx, 118, 0, 0.10, "sine", 0.24, 52);
          break;
        case "ground":
          if (!playSample(ctx, "ground", 0.78, 0.95)) playNoise(ctx, 0, 0.14, "lowpass", 520, 140, 0.9, 0.28);
          playTone(ctx, 92, 0, 0.11, "sine", 0.26, 38);
          break;
        case "hit":
          // Punchy tactile impact thud (real studio foley, zero raw sawtooth!)
          if (!playSample(ctx, "hit", 0.86, 1.02)) playTone(ctx, 155, 0, 0.14, "sine", 0.34, 48);
          playTone(ctx, 140, 0, 0.12, "sine", 0.24, 44);
          break;
        case "dizzy":
          playSample(ctx, "dizzy", 0.58, 1.08);
          break;
        case "headshot":
          // Heavy headshot crit impact + crisp Gunny crit chime!
          playSample(ctx, "headshot", 0.94, 0.94);
          playSample(ctx, "crit", 0.72, 1.06, 0.05);
          playTone(ctx, 115, 0, 0.20, "sine", 0.36, 34);
          break;
        case "laugh_0":
          playSample(ctx, "laugh_0", 0.62, 1.0);
          break;
        case "laugh_1":
          playSample(ctx, "laugh_1", 0.62, 1.04);
          break;
        case "bomb":
          // Cinematic layered Gunny bomb boom: masonry blast + deep warm sub-bass + filtered air shock!
          playSample(ctx, "bomb_crunch", 0.92, 0.76);
          playSample(ctx, "ground", 0.75, 0.70, 0.02);
          playTone(ctx, 98, 0, 0.42, "sine", 0.48, 26);
          playNoise(ctx, 0, 0.52, "lowpass", 1150, 110, 0.7, 0.44);
          break;
        case "heal":
          if (!playSample(ctx, "heal", 0.76, 1.05)) {
            [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => playTone(ctx, f, i * 0.06, 0.2, "sine", 0.18));
          }
          break;
        case "taunt":
          playSample(ctx, "click", 0.55, 1.25);
          break;
        case "win":
          playSample(ctx, "win", 0.85, 1.0);
          playSample(ctx, "marker", 0.55, 1.1, 0.16);
          break;
        default:
          break;
      }
    } catch (_) {}
  }

  // ---------------------------------------------------------------------------
  // Party Animals 2.5D Plushie Character Renderer + Portrait Generator
  // (Modular: Body + Species Features + Dynamic Mood + Injury Bandage + Outfit Slot)
  // ---------------------------------------------------------------------------
  const portraitCache = {};

  function drawAnimalOutfit(ctx, outfit, a, time) {
    if (!outfit || outfit === "default") return;
    const hd = (a && a.head) || { fx: 6, fy: -90, fw: 26, cx: 0, cy: -68 };
    const hx = hd.fx || 0;
    const hy = hd.fy || -90;
    const hw = (hd.fw || 26) / 2;
    const t = time || 0;

    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.35)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;

    if (outfit === "crown") {
      // Golden Party Animals winner crown perched atop head!
      const cy = hy - 5;
      const g = ctx.createLinearGradient(hx, cy - 16, hx, cy + 4);
      g.addColorStop(0, "#fef08a");
      g.addColorStop(0.5, "#f59e0b");
      g.addColorStop(1, "#b45309");
      ctx.fillStyle = g;
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(hx - 14, cy + 3);
      ctx.lineTo(hx - 17, cy - 12);
      ctx.lineTo(hx - 7, cy - 5);
      ctx.lineTo(hx, cy - 16);
      ctx.lineTo(hx + 7, cy - 5);
      ctx.lineTo(hx + 17, cy - 12);
      ctx.lineTo(hx + 14, cy + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ef4444";
      ctx.beginPath(); ctx.arc(hx, cy - 2, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(hx - 8, cy - 1.5, 2.0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hx + 8, cy - 1.5, 2.0, 0, Math.PI * 2); ctx.fill();
    } else if (outfit === "cowboy") {
      // Iconic Cowboy Hat + Red Bandana + Star Belt
      const cy = hy - 2;
      const brimG = ctx.createLinearGradient(hx, cy - 4, hx, cy + 6);
      brimG.addColorStop(0, "#92400e");
      brimG.addColorStop(1, "#451a03");
      ctx.fillStyle = brimG;
      ctx.beginPath();
      ctx.ellipse(hx, cy + 1, hw + 13, 6.2, -0.05, 0, Math.PI * 2);
      ctx.fill();
      const crG = ctx.createLinearGradient(hx, cy - 17, hx, cy + 1);
      crG.addColorStop(0, "#b45309");
      crG.addColorStop(1, "#78350f");
      ctx.fillStyle = crG;
      ctx.beginPath();
      ctx.moveTo(hx - 14, cy + 1);
      ctx.quadraticCurveTo(hx - 12, cy - 16, hx - 4, cy - 14);
      ctx.quadraticCurveTo(hx, cy - 11, hx + 4, cy - 14);
      ctx.quadraticCurveTo(hx + 12, cy - 16, hx + 14, cy + 1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(hx + 2, cy - 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#dc2626";
      ctx.strokeStyle = "#7f1d1d";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(hx - 18, -54);
      ctx.quadraticCurveTo(hx, -49, hx + 18, -54);
      ctx.lineTo(hx + 6, -38);
      ctx.lineTo(hx - 10, -45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#78350f";
      ctx.beginPath();
      ctx.roundRect(hx - 21, -22, 42, 7.5, 3);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.roundRect(hx - 2, -23.5, 11, 10.5, 2.5);
      ctx.fill();
    } else if (outfit === "wuxia") {
      // Wuxia Conical Bamboo Hat + Red Flowing Scarf + Martial Belt
      const cy = hy + 1;
      const hatG = ctx.createLinearGradient(hx, cy - 18, hx, cy + 4);
      hatG.addColorStop(0, "#fef3c7");
      hatG.addColorStop(0.55, "#d97706");
      hatG.addColorStop(1, "#92400e");
      ctx.fillStyle = hatG;
      ctx.strokeStyle = "#78350f";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(hx - hw - 17, cy + 3);
      ctx.quadraticCurveTo(hx, cy - 22, hx + hw + 17, cy + 3);
      ctx.quadraticCurveTo(hx, cy + 8, hx - hw - 17, cy + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(120, 53, 15, 0.45)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(hx - hw - 6, cy - 2);
      ctx.quadraticCurveTo(hx, cy + 3, hx + hw + 6, cy - 2);
      ctx.stroke();
      const wave = Math.sin(t * 6.0) * 3.5;
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.moveTo(hx - 18, -53);
      ctx.quadraticCurveTo(hx - 30, -56 + wave * 0.5, hx - 39, -46 + wave);
      ctx.lineTo(hx - 35, -39 + wave);
      ctx.quadraticCurveTo(hx - 26, -47 + wave * 0.5, hx - 16, -47);
      ctx.closePath();
      ctx.fill();
      const scG = ctx.createLinearGradient(hx - 20, -56, hx + 20, -45);
      scG.addColorStop(0, "#b91c1c");
      scG.addColorStop(0.5, "#ef4444");
      scG.addColorStop(1, "#b91c1c");
      ctx.fillStyle = scG;
      ctx.beginPath();
      ctx.roundRect(hx - 20, -55, 40, 10, 5);
      ctx.fill();
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.roundRect(hx - 21, -24, 42, 7.5, 3);
      ctx.fill();
      ctx.fillStyle = "#34d399";
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(hx + 2, -20.2, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (outfit === "melon") {
      // Green Watermelon Helmet!
      const cy = hy + 5;
      const r = hw + 6;
      const mG = ctx.createRadialGradient(hx - 4, cy - 10, 2, hx, cy - 4, r + 4);
      mG.addColorStop(0, "#4ade80");
      mG.addColorStop(0.6, "#16a34a");
      mG.addColorStop(1, "#14532d");
      ctx.fillStyle = mG;
      ctx.strokeStyle = "#14532d";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(hx, cy, r, Math.PI, 0, false);
      ctx.quadraticCurveTo(hx, cy + 5, hx - r, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "rgba(20, 83, 45, 0.55)";
      ctx.lineWidth = 2.2;
      for (const sx of [-0.55, 0, 0.55]) {
        ctx.beginPath();
        ctx.moveTo(hx, cy - r + 1);
        ctx.quadraticCurveTo(hx + sx * r * 1.1, cy - r * 0.45, hx + sx * r, cy + 1);
        ctx.stroke();
      }
      ctx.strokeStyle = "#15803d";
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(hx, cy - r);
      ctx.quadraticCurveTo(hx + 3, cy - r - 6, hx + 7, cy - r - 4);
      ctx.stroke();
    } else if (outfit === "cool") {
      // Cool Aviator Sunglasses + Gold Chain!
      const sy = (hd.cy || -68) - 5;
      const sx = hx + 3;
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(sx - 15, sy - 5, 13, 9.5, 4);
      ctx.roundRect(sx + 2, sy - 5, 13, 9.5, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 2, sy - 2);
      ctx.lineTo(sx + 2, sy - 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy - 3); ctx.lineTo(sx - 8, sy + 2);
      ctx.moveTo(sx + 5, sy - 3);  ctx.lineTo(sx + 9, sy + 2);
      ctx.stroke();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(hx + 1, -55, 14, 0.25, Math.PI - 0.25);
      ctx.stroke();
      ctx.fillStyle = "#fde047";
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(hx + 1, -40, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (outfit === "bowtie") {
      // Mini Top Hat + Purple Bowtie!
      const cy = hy - 2;
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.ellipse(hx, cy, hw + 5, 4.2, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(hx - 11, cy - 17, 22, 17, 3);
      ctx.fill();
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(hx - 11, cy - 5, 22, 3.5);
      const by = -51;
      ctx.fillStyle = "#7c3aed";
      ctx.strokeStyle = "#4c1d95";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(hx + 1, by);
      ctx.lineTo(hx - 10, by - 5.5);
      ctx.lineTo(hx - 10, by + 5.5);
      ctx.closePath();
      ctx.moveTo(hx + 1, by);
      ctx.lineTo(hx + 12, by - 5.5);
      ctx.lineTo(hx + 12, by + 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#a78bfa";
      ctx.beginPath();
      ctx.arc(hx + 1, by, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawAnimalHead(ctx, a, mood, injured, time) {
    const id = a.id;

    // Ears / Horns behind head
    ctx.save();
    if (id === "carrot") {
      // Long fluffy rabbit ears
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * 11, -24);
        ctx.rotate(s * 0.16);
        ctx.fillStyle = a.body;
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, -14, 7.5, 19, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = a.ear;
        ctx.beginPath();
        ctx.ellipse(0, -13, 3.8, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (id === "nemo" || id === "macchiato") {
      // Pointy Corgi / Cat ears
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * 16, -20);
        ctx.rotate(s * 0.3);
        ctx.fillStyle = a.body;
        ctx.strokeStyle = "#3a1e0a";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-9, 6);
        ctx.quadraticCurveTo(0, -18, 9, 6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = id === "nemo" ? "#fde68a" : "#fca5a5";
        ctx.beginPath();
        ctx.moveTo(-4.5, 4);
        ctx.quadraticCurveTo(0, -9, 4.5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else if (id === "tiagra" || id === "barbie") {
      // Round Tiger / Gorilla ears
      for (const s of [-1, 1]) {
        ctx.fillStyle = a.body;
        ctx.strokeStyle = "#2b1608";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(s * 20, -17, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = id === "tiagra" ? "#fed7aa" : "#64748b";
        ctx.beginPath();
        ctx.arc(s * 20, -17, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === "valiente") {
      // Bull horns + ears
      for (const s of [-1, 1]) {
        ctx.fillStyle = a.horn;
        ctx.strokeStyle = "#4a2511";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(s * 14, -20);
        ctx.quadraticCurveTo(s * 26, -32, s * 22, -16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (id === "bacon") {
      // Pig ears + red punk mohawk!
      for (const s of [-1, 1]) {
        ctx.fillStyle = a.body;
        ctx.strokeStyle = "#7f1d1d";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(s * 19, -18, 7, 10, s * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = a.mohawk;
      ctx.strokeStyle = "#881337";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -23);
      ctx.lineTo(-3, -38);
      ctx.lineTo(1, -28);
      ctx.lineTo(5, -40);
      ctx.lineTo(8, -23);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (id === "harry") {
      // Cute 3-tuft duck hair
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, -24); ctx.lineTo(-4, -33);
      ctx.moveTo(0, -24); ctx.lineTo(1, -35);
      ctx.moveTo(0, -24); ctx.lineTo(6, -31);
      ctx.stroke();
    } else if (id === "underbite") {
      // Little dino head crest spikes
      ctx.fillStyle = a.spikes;
      ctx.strokeStyle = "#365314";
      ctx.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-14 + i * 8, -22 + i * 2);
        ctx.lineTo(-10 + i * 8, -32 + i * 2);
        ctx.lineTo(-6 + i * 8, -22 + i * 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();

    // Main 3D Plushie Head Sphere
    const grad = ctx.createRadialGradient(-8, -12, 4, 0, 0, 30);
    grad.addColorStop(0, a.belly === "#ffffff" ? "#ffffff" : lightenHex(a.body, 22));
    grad.addColorStop(0.65, a.body);
    grad.addColorStop(1, darkenHex(a.body, 28));
    ctx.fillStyle = grad;
    ctx.strokeStyle = "#2b1608";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 23, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Species facial patterns
    if (id === "nemo") {
      // White corgi muzzle blaze
      ctx.fillStyle = "#fff8ee";
      ctx.beginPath();
      ctx.ellipse(2, 8, 15, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -6, 4.5, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === "tiagra") {
      // Tiger forehead & cheek stripes + white muzzle
      ctx.fillStyle = "#fff5e0";
      ctx.beginPath();
      ctx.ellipse(1, 9, 14, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = a.stripes;
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-7, -18); ctx.lineTo(-4, -11);
      ctx.moveTo(0, -20);  ctx.lineTo(0, -11);
      ctx.moveTo(7, -18);  ctx.lineTo(4, -11);
      ctx.moveTo(-22, 0);  ctx.lineTo(-14, 2);
      ctx.moveTo(22, 0);   ctx.lineTo(14, 2);
      ctx.stroke();
    } else if (id === "macchiato") {
      ctx.fillStyle = "#fff8eb";
      ctx.beginPath();
      ctx.ellipse(1, 8, 14, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cute cat whiskers
      ctx.strokeStyle = "#7c2d12";
      ctx.lineWidth = 1.5;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 14, 6); ctx.lineTo(s * 24, 4);
        ctx.moveTo(s * 14, 10); ctx.lineTo(s * 24, 11);
        ctx.stroke();
      }
    } else if (id === "barbie") {
      // Gorilla brow & darker face mask
      ctx.fillStyle = a.face;
      ctx.beginPath();
      ctx.ellipse(2, 5, 17, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === "valiente") {
      // Big creamy bull snout
      ctx.fillStyle = "#fde6c4";
      ctx.strokeStyle = "#4a2511";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(3, 10, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Rosy cheeks (or bruise if injured!)
    ctx.fillStyle = injured ? "rgba(124, 58, 237, 0.38)" : "rgba(251, 113, 133, 0.42)";
    ctx.beginPath();
    ctx.ellipse(-13, 6, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(15, 6, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes based on dynamic mood (idle / charge / laugh / dizzy / ko)
    const eyeY = -4;
    if (mood === "laugh") {
      ctx.strokeStyle = "#1e1b18";
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      for (const ex of [-7, 9]) {
        ctx.beginPath();
        ctx.arc(ex, eyeY + 2, 5.5, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }
    } else if (mood === "dizzy") {
      ctx.strokeStyle = "#1e1b18";
      ctx.lineWidth = 2.1;
      for (const ex of [-7, 9]) {
        ctx.save();
        ctx.translate(ex, eyeY);
        ctx.rotate((time || 0) * 6);
        ctx.beginPath();
        for (let k = 0; k < 14; k++) {
          const ang = k * 0.72;
          const r = k * 0.48;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }
    } else if (mood === "ko") {
      ctx.strokeStyle = "#1e1b18";
      ctx.lineWidth = 2.8;
      ctx.lineCap = "round";
      for (const ex of [-7, 9]) {
        ctx.beginPath();
        ctx.moveTo(ex - 4, eyeY - 4); ctx.lineTo(ex + 4, eyeY + 4);
        ctx.moveTo(ex + 4, eyeY - 4); ctx.lineTo(ex - 4, eyeY + 4);
        ctx.stroke();
      }
    } else if (a.shades) {
      // Coco's signature cool black sunglasses!
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#fde047";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-17, eyeY - 6, 15, 11, 4);
      ctx.roundRect(2, eyeY - 6, 15, 11, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-2, eyeY - 2); ctx.lineTo(2, eyeY - 2);
      ctx.stroke();
      // Gloss glare on lenses
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14, eyeY - 3); ctx.lineTo(-9, eyeY - 3);
      ctx.moveTo(5, eyeY - 3);   ctx.lineTo(10, eyeY - 3);
      ctx.stroke();
    } else {
      // Cute Party Animals glossy dark eyes with sparkle highlight
      for (const ex of [-7, 9]) {
        ctx.fillStyle = id === "harry" ? "#fff" : "#1c130d";
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, id === "harry" ? 5.2 : 4.2, id === "harry" ? 5.6 : 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        if (id === "harry") {
          ctx.strokeStyle = "#334155";
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = "#111827";
          ctx.beginPath();
          ctx.arc(ex + 1, eyeY, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(ex - 1.3, eyeY - 1.6, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (mood === "charge" || id === "barbie") {
        // Determined eyebrows!
        ctx.strokeStyle = "#1e1b18";
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-13, eyeY - 8); ctx.lineTo(-3, eyeY - 5);
        ctx.moveTo(15, eyeY - 8);  ctx.lineTo(5, eyeY - 5);
        ctx.stroke();
      }
    }

    // Nose / Beak / Snout + Mouth
    if (id === "harry") {
      // Big orange duck bill
      ctx.fillStyle = a.beak;
      ctx.strokeStyle = "#9a3412";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(4, 7, 13, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (id === "bacon") {
      // Cute pink pig snout
      ctx.fillStyle = "#fb7185";
      ctx.strokeStyle = "#881337";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(3, 6, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#881337";
      ctx.beginPath();
      ctx.arc(0, 6, 2, 0, Math.PI * 2);
      ctx.arc(6, 6, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (id === "underbite" || id === "coco") {
      // Cute croc / dino grin with tiny teeth
      ctx.strokeStyle = "#1a2e05";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(4, 7, 11, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.moveTo(-2, 13); ctx.lineTo(1, 8); ctx.lineTo(4, 13);
      ctx.moveTo(7, 13);  ctx.lineTo(10, 8); ctx.lineTo(13, 13);
      ctx.fill();
    } else {
      // Cute round nose
      ctx.fillStyle = id === "carrot" ? "#fb7185" : id === "tiagra" ? "#ea580c" : "#1e1b18";
      ctx.beginPath();
      ctx.ellipse(2, 4, 4.6, 3.3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Mouth expression
      ctx.strokeStyle = "#2b1608";
      ctx.lineWidth = 2.1;
      ctx.lineCap = "round";
      if (mood === "laugh") {
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.arc(2, 10, 6.5, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (mood === "ko") {
        ctx.fillStyle = "#fb7185";
        ctx.beginPath();
        ctx.ellipse(6, 13, 4.2, 5.5, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (mood === "dizzy") {
        ctx.beginPath();
        ctx.moveTo(-4, 11);
        ctx.quadraticCurveTo(-1, 8, 2, 11);
        ctx.quadraticCurveTo(5, 14, 8, 11);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(2, 7);
        ctx.quadraticCurveTo(-1, 12, -4, 10);
        ctx.moveTo(2, 7);
        ctx.quadraticCurveTo(5, 12, 8, 10);
        ctx.stroke();
      }
    }

    // Injury head bandage when HP <= 36% (user's beloved detail!)
    if (injured) {
      ctx.save();
      ctx.fillStyle = "#fffdf7";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-24, -19, 48, 9, 4);
      ctx.fill();
      ctx.stroke();
      // Little white bandage bow knot on top
      ctx.beginPath();
      ctx.ellipse(-6, -22, 6, 3.5, -0.35, 0, Math.PI * 2);
      ctx.ellipse(6, -22, 6, 3.5, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Damped Spring-Physics Character Animator (Anticipation, Whip, Recoil, Walk)
  // ---------------------------------------------------------------------------
  function ensureFighterSpring(f) {
    if (!f.anim) {
      f.anim = {
        tilt: 0, vTilt: 0,
        shear: 0, vShear: 0,   // Smooth GPU affine shear: feet grounded while upper body leans/whips!
        stride: 0, vStride: 0, // Athletic step-forward stride (chân trước chân sau on 1-hand throw!)
        sx: 1, vSx: 0,
        sy: 1, vSy: 0,
        offX: 0, vOffX: 0,
        offY: 0, vOffY: 0,
        throwSmear: 0,
        botCharge: 0,
        throwPhase: 0,
        throwAngle: 48,
        walkDir: 0,
        walkCycle: 0,
        stepDustCd: 0,
        // 6-Bone Soft Skeletal Mesh Spring State (Spine2D/Live2D style via NemDaMesh!)
        nearArmRot: 0, vNearArmRot: 0,
        nearArmElbow: 0, vNearArmElbow: 0,
        farArmRot: 0, vFarArmRot: 0,
        frontLegRot: 0, vFrontLegRot: 0,
        frontLegTx: 0, vFrontLegTx: 0,
        frontLegTy: 0, vFrontLegTy: 0,
        backLegRot: 0, vBackLegRot: 0,
        backLegTx: 0, vBackLegTx: 0,
        backLegTy: 0, vBackLegTy: 0,
        torsoRot: 0, vTorsoRot: 0,
        headRot: 0, vHeadRot: 0,
        breathVal: 0,
      };
    }
    return f.anim;
  }

  function stepSpring(val, vel, target, stiffness, damping, dt) {
    const force = (target - val) * stiffness - vel * damping;
    const nextVel = vel + force * dt;
    return [val + nextVel * dt, nextVel];
  }

  function impulseFighterThrow(f, angleDeg, power) {
    if (!f) return;
    const a = ensureFighterSpring(f);
    const facing = f.team === 0 ? 1 : -1;
    const p = Math.max(0.15, Math.min(1, power || 0.6));
    a.botCharge = 0;
    a.throwPhase = 0.56;
    a.throwAngle = angleDeg || 50;
    a.throwSmear = 0.30;
    // Athletic 1-hand overhand pitch + chân trước chân sau stride lunge!
    a.vNearArmRot += 16.5 + p * 8.5;
    a.vNearArmElbow += 5.0 + p * 3.0;
    a.vFarArmRot -= 8.0 + p * 4.0;
    a.vFrontLegRot += 6.5 + p * 3.5;
    a.vBackLegRot -= 6.5 + p * 3.5;
    a.vTorsoRot -= 4.2 + p * 2.5;
    a.vStride += 7.5 + p * 4.5;
    a.vShear -= 4.8 + p * 3.0;
    a.vTilt += facing * (1.2 + p * 0.9);
    a.vSx += 1.4 + p * 0.8;
    a.vSy -= 1.3 + p * 0.7;
    a.vOffX += facing * (110 + p * 75);
    a.vOffY -= 32 + p * 22;
    // Kick up crisp trailing back-foot push-off dust!
    for (let i = 0; i < 6; i++) {
      particles.push({
        x: f.x - facing * (10 + Math.random() * 14),
        y: GROUND_Y - 1,
        vx: -facing * (35 + Math.random() * 65),
        vy: -14 - Math.random() * 32,
        r: 3.8 + Math.random() * 4.2,
        color: "#d6c3a5",
        shape: "smoke",
        life: 0.40 + Math.random() * 0.22,
        maxLife: 0.62,
      });
    }
  }

  function impulseFighterHit(f, impactDir, isHead, isBomb) {
    if (!f) return;
    const a = ensureFighterSpring(f);
    const facing = f.team === 0 ? 1 : -1;
    const dir = impactDir || -facing;
    const localDir = dir * facing; // -1 = hit from front
    const mult = isBomb ? 1.35 : isHead ? 1.25 : 0.85;
    a.vOffX += dir * 210 * mult;
    a.vOffY -= (isHead ? 92 : 48) * mult;
    a.vShear -= localDir * (isHead ? 5.2 : 3.4) * mult;
    a.vTorsoRot -= localDir * (isHead ? 6.5 : 4.2) * mult;
    a.vHeadRot -= localDir * (isHead ? 9.5 : 4.0) * mult;
    a.vNearArmRot -= (isHead ? 12.0 : 8.0) * mult;
    a.vFarArmRot += (isHead ? 10.0 : 7.0) * mult;
    a.vFrontLegRot -= 4.5 * mult;
    a.vBackLegRot += 4.5 * mult;
    a.vTilt += dir * (isHead ? 3.2 : 1.8) * mult;
    a.vSx += 2.6 * mult;
    a.vSy -= 2.8 * mult;
    for (let i = 0; i < (isHead ? 9 : 5); i++) {
      particles.push({
        x: f.x + (Math.random() - 0.5) * 28,
        y: GROUND_Y - 2,
        vx: -dir * (30 + Math.random() * 75) + (Math.random() - 0.5) * 35,
        vy: -22 - Math.random() * 48,
        r: 4.5 + Math.random() * 5.5,
        color: "#d6c3a5",
        shape: "smoke",
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.67,
      });
    }
  }

  function stepAllFighterSprings(dt, timeSec) {
    for (const f of game.fighters) {
      if (!f) continue;
      const a = ensureFighterSpring(f);
      const facing = f.team === 0 ? 1 : -1;
      const dead = f.hp <= 0;
      const isAct = game.phase === "playing" && game.turnSlot === f.slot;
      const charge = isAct ? Math.max(game.charging ? game.chargePower : 0, a.botCharge || 0) : 0;
      const mood = dead ? "ko" : (f.mood || "idle");

      if (a.throwPhase > 0) a.throwPhase = Math.max(0, a.throwPhase - dt);
      if (a.throwSmear > 0) a.throwSmear = Math.max(0, a.throwSmear - dt);
      if (a.stepDustCd > 0) a.stepDustCd = Math.max(0, a.stepDustCd - dt);

      // Silky 60fps 6-bone skeletal spring targets (Spine2D/Live2D style!)
      const breath = Math.sin(timeSec * 2.5 + f.slot * 1.4);
      a.breathVal = breath * 0.028;
      let tTilt = breath * 0.006;
      let tShear = -breath * 0.014;
      let tStride = 0;
      let tSx = 1 + breath * 0.012;
      let tSy = 1 - breath * 0.014;
      let tOffX = 0;
      let tOffY = 0;

      // 6 skeletal bone targets (radians & sprite-height fractions)
      let tNearArm = isAct ? (0.30 + breath * 0.05) : (breath * 0.07);
      let tNearElbow = isAct ? 0.14 : 0;
      let tFarArm = -breath * 0.07;
      let tFrontLeg = 0, tFrontLegTx = 0, tFrontLegTy = 0;
      let tBackLeg = 0, tBackLegTx = 0, tBackLegTy = 0;
      let tTorsoRot = breath * 0.015;
      let tHeadRot = isAct ? Math.max(-0.14, Math.min(0.18, (game.angle - 48) * 0.005)) : (breath * 0.035);

      if (dead) {
        tTilt = -facing * Math.PI * 0.46;
        tOffY = -14;
        tSx = 1;
        tSy = 1;
        tNearArm = -0.85;
        tFarArm = 0.72;
        tFrontLeg = 0.28;
        tBackLeg = -0.22;
        tHeadRot = 0.25;
      } else if (a.throwPhase > 0.14) {
        // 1-Hand Overhand Pitch Follow-Through + Athletic Chân Trước Chân Sau Lunge!
        tNearArm = 1.05;        // Throwing arm whips forward & up cleanly!
        tNearElbow = 0.22;
        tFarArm = -0.34;        // Far arm tucks naturally behind chest (3/4 perspective!)
        tFrontLeg = 0.30;       // Front leg steps cleanly FORWARD (plump, zero crotch crack!)
        tFrontLegTx = 0.052;
        tFrontLegTy = 0.010;
        tBackLeg = -0.28;       // Back leg pushes off cleanly BEHIND!
        tBackLegTx = -0.050;
        tBackLegTy = 0.022;
        tTorsoRot = -0.17;      // Torso drives smoothly forward
        tHeadRot = 0.11;        // Head tracks the flying projectile
        tStride = 1.0;
        tShear = -0.22;
        tTilt = facing * 0.03;
        tOffX = facing * 16;
        tOffY = -3.0;
        tSx = 1.04;
        tSy = 0.97;
      } else if (charge > 0.01) {
        // 1-Hand Pitcher Wind-Up: throwing arm swings smooth UP & BACK behind shoulder, rear foot plants!
        const easeC = Math.pow(charge, 0.85);
        tNearArm = 0.20 - easeC * 1.18;  // Smooth plush wind-up behind shoulder carrying weapon in paw!
        tNearElbow = -0.26 * easeC;
        tFarArm = 0.34 * easeC;          // Far arm reaches forward cleanly within 3/4 perspective!
        tFrontLeg = 0.14 * easeC;
        tFrontLegTx = 0.022 * easeC;
        tFrontLegTy = 0.016 * easeC;
        tBackLeg = -0.20 * easeC;
        tBackLegTx = -0.034 * easeC;
        tTorsoRot = 0.05 + easeC * 0.15;
        tHeadRot = -0.09 * easeC;
        tStride = -0.60 * easeC;
        tShear = 0.08 + easeC * 0.20;
        tTilt = -facing * (0.015 + easeC * 0.03);
        tSx = 1 + easeC * 0.05;
        tSy = 1 - easeC * 0.06;
        tOffX = -facing * easeC * 9;
        tOffY = easeC * 2.0;
        if (charge > 0.74) {
          tOffX += Math.sin(timeSec * 44) * (charge - 0.74) * 4.0;
        }
      } else if (f.walkAnim > 0) {
        // True Alternating 2-Leg Walk Cycle (Chân trước chân sau bước so le + 2 tay đánh nhịp!)
        a.walkCycle += dt * 13.5;
        const s = Math.sin(a.walkCycle);
        const hop = Math.abs(s);
        tFrontLeg = s * 0.26;
        tFrontLegTx = s * 0.042;
        tFrontLegTy = Math.max(0, s) * 0.032;
        tBackLeg = -s * 0.26;
        tBackLegTx = -s * 0.042;
        tBackLegTy = Math.max(0, -s) * 0.032;
        tNearArm = -s * 0.38 + (isAct ? 0.15 : 0);
        tNearElbow = Math.max(0, -s) * 0.14;
        tFarArm = s * 0.28;
        tTorsoRot = -(a.walkDir ? a.walkDir * facing : 1) * 0.05 + s * 0.035;
        tHeadRot = -s * 0.035;
        tOffY = -hop * 6.0;
        tShear = -(a.walkDir ? a.walkDir * facing : 1) * 0.08 - s * 0.04;
        tStride = hop * 0.65;
        tSx = 1.03 - hop * 0.04;
        tSy = 0.97 + hop * 0.05;
      } else if (mood === "laugh") {
        // Adorable bouncy giggle (plush arms wave cheerfully within natural 3/4 range, legs stay neatly together!)
        const bounce = Math.abs(Math.sin(timeSec * 11.2 + f.slot));
        tOffY = -bounce * 9.5;
        tNearArm = -0.18 - bounce * 0.38;
        tNearElbow = -0.12 * bounce;
        tFarArm = 0.14 + bounce * 0.22;
        tTorsoRot = Math.sin(timeSec * 13 + f.slot) * 0.07;
        tHeadRot = 0.10 * bounce;
        tShear = Math.sin(timeSec * 13 + f.slot) * 0.08;
        tSx = 1.04 - bounce * 0.06;
        tSy = 0.96 + bounce * 0.07;
      } else if (mood === "dizzy") {
        const wob = Math.sin(timeSec * 5.2 + f.slot);
        tTorsoRot = wob * 0.14;
        tHeadRot = wob * 0.18;
        tNearArm = -0.18 + wob * 0.18;
        tFarArm = 0.14 - wob * 0.16;
        tShear = wob * 0.12;
        tOffX = wob * 3.5;
      }

      const stiff = dead ? 85 : 155;
      const damp = dead ? 12 : 15.0;
      [a.tilt, a.vTilt] = stepSpring(a.tilt, a.vTilt, tTilt, stiff, damp, dt);
      [a.shear, a.vShear] = stepSpring(a.shear, a.vShear, tShear, 160, 14.5, dt);
      [a.stride, a.vStride] = stepSpring(a.stride, a.vStride, tStride, 140, 13.5, dt);
      [a.sx, a.vSx] = stepSpring(a.sx, a.vSx, tSx, 175, 14.5, dt);
      [a.sy, a.vSy] = stepSpring(a.sy, a.vSy, tSy, 175, 14.5, dt);
      [a.offX, a.vOffX] = stepSpring(a.offX, a.vOffX, tOffX, 125, 13.0, dt);
      [a.offY, a.vOffY] = stepSpring(a.offY, a.vOffY, tOffY, 165, 14.5, dt);

      // Step 6 skeletal mesh bone springs!
      [a.nearArmRot, a.vNearArmRot] = stepSpring(a.nearArmRot, a.vNearArmRot, tNearArm, 185, 15.0, dt);
      [a.nearArmElbow, a.vNearArmElbow] = stepSpring(a.nearArmElbow, a.vNearArmElbow, tNearElbow, 175, 15.0, dt);
      [a.farArmRot, a.vFarArmRot] = stepSpring(a.farArmRot, a.vFarArmRot, tFarArm, 165, 14.5, dt);
      [a.frontLegRot, a.vFrontLegRot] = stepSpring(a.frontLegRot, a.vFrontLegRot, tFrontLeg, 175, 14.5, dt);
      [a.frontLegTx, a.vFrontLegTx] = stepSpring(a.frontLegTx, a.vFrontLegTx, tFrontLegTx, 175, 14.5, dt);
      [a.frontLegTy, a.vFrontLegTy] = stepSpring(a.frontLegTy, a.vFrontLegTy, tFrontLegTy, 185, 15.0, dt);
      [a.backLegRot, a.vBackLegRot] = stepSpring(a.backLegRot, a.vBackLegRot, tBackLeg, 175, 14.5, dt);
      [a.backLegTx, a.vBackLegTx] = stepSpring(a.backLegTx, a.vBackLegTx, tBackLegTx, 175, 14.5, dt);
      [a.backLegTy, a.vBackLegTy] = stepSpring(a.backLegTy, a.vBackLegTy, tBackLegTy, 185, 15.0, dt);
      [a.torsoRot, a.vTorsoRot] = stepSpring(a.torsoRot, a.vTorsoRot, tTorsoRot, 160, 14.5, dt);
      [a.headRot, a.vHeadRot] = stepSpring(a.headRot, a.vHeadRot, tHeadRot, 150, 13.5, dt);

      a.nearArmRot = Math.max(-1.75, Math.min(1.55, a.nearArmRot));
      a.farArmRot = Math.max(-1.15, Math.min(1.15, a.farArmRot));
      a.frontLegRot = Math.max(-0.75, Math.min(0.75, a.frontLegRot));
      a.backLegRot = Math.max(-0.75, Math.min(0.75, a.backLegRot));
      a.torsoRot = Math.max(-0.34, Math.min(0.36, a.torsoRot));
      a.headRot = Math.max(-0.35, Math.min(0.35, a.headRot));
      a.shear = Math.max(-0.36, Math.min(0.38, a.shear));
      a.stride = Math.max(-0.8, Math.min(1.25, a.stride));
      if (a.offY > 5) { a.offY = 5; a.vOffY = Math.min(0, a.vOffY); }
      a.sx = Math.max(0.80, Math.min(1.22, a.sx));
      a.sy = Math.max(0.78, Math.min(1.22, a.sy));
    }
  }

  function drawAnimalCharacter(ctx, fighter, time, isActive, chargingPower, layerMode) {
    const mode = layerMode || "full";
    const a = getAnimal(fighter.animal);
    const anim = ensureFighterSpring(fighter);
    const facing = fighter.team === 0 ? 1 : -1;
    const dead = fighter.hp <= 0;
    const mood = dead ? "ko" : (fighter.mood || "idle");

    ctx.save();
    ctx.translate(fighter.x + anim.offX, GROUND_Y);

    if (mode !== "over") {
      // 1. Active turn soft sunlit spotlight & smooth floor ring
    if (isActive && !dead) {
      const pulse = 0.92 + Math.sin(time * 4.2) * 0.08;
      ctx.save();
      const beamGrad = ctx.createLinearGradient(0, -170, 0, 6);
      beamGrad.addColorStop(0, "rgba(255, 248, 195, 0)");
      beamGrad.addColorStop(0.6, `rgba(255, 240, 145, ${0.10 + chargingPower * 0.14})`);
      beamGrad.addColorStop(1, `rgba(255, 220, 95, ${0.22 + chargingPower * 0.22})`);
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(-20, -170);
      ctx.lineTo(20, -170);
      ctx.lineTo(50, 6);
      ctx.lineTo(-50, 6);
      ctx.closePath();
      ctx.fill();

      // Smooth dual floor indicator ring (solid inner glow + softly rotating ticks)
      const ringR = (38 + chargingPower * 12) * pulse;
      const ringCol = chargingPower > 0.65
        ? `rgba(251, 146, 60, ${0.75 + chargingPower * 0.2})`
        : `rgba(254, 240, 138, ${0.68 * pulse})`;
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = chargingPower > 0 ? 3.2 : 2.2;
      ctx.shadowColor = chargingPower > 0.65 ? "rgba(249,115,22,0.55)" : "rgba(250,204,21,0.5)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(0, 3, ringR, ringR * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Soft volumetric energy aura while charging
    if (isActive && !dead && chargingPower > 0.04) {
      ctx.save();
      const auraR = 48 + chargingPower * 32;
      const auraGrad = ctx.createRadialGradient(0, -52, 8, 0, -52, auraR);
      const hot = chargingPower > 0.72;
      auraGrad.addColorStop(0, hot ? "rgba(255, 244, 180, 0.45)" : "rgba(255, 242, 165, 0.30)");
      auraGrad.addColorStop(0.55, hot ? "rgba(249, 115, 22, 0.26)" : "rgba(250, 204, 21, 0.16)");
      auraGrad.addColorStop(1, "rgba(249, 115, 22, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.ellipse(0, -52, auraR * 0.9, auraR * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();

      const ringCount = hot ? 3 : 2;
      for (let r = 0; r < ringCount; r++) {
        const prog = (time * (2.0 + chargingPower * 2.1) + r / ringCount) % 1;
        const ry = -6 - prog * 96;
        const rx = 38 * (1 - prog * 0.42);
        ctx.strokeStyle = hot
          ? `rgba(255, 190, 80, ${(1 - prog) * 0.65})`
          : `rgba(254, 240, 138, ${(1 - prog) * 0.55})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, ry, rx, rx * 0.26, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Two-Layer Sunlit Grounding Shadow (Directional Sun Cast + Tight Paw Contact AO)
    const liftFactor = Math.max(0.45, 1 - Math.max(0, -anim.offY) / 70);
    ctx.save();
    // 3a. Soft directional cast shadow angling down-left matching upper-right schoolyard sunbeams
    const castGrad = ctx.createRadialGradient(-10, 6, 4, -10, 6, 44 * liftFactor);
    castGrad.addColorStop(0, `rgba(28, 18, 10, ${0.26 * liftFactor})`);
    castGrad.addColorStop(0.6, `rgba(28, 18, 10, ${0.12 * liftFactor})`);
    castGrad.addColorStop(1, "rgba(28, 18, 10, 0)");
    ctx.fillStyle = castGrad;
    ctx.beginPath();
    ctx.ellipse(-10, 6, 44 * liftFactor, 12 * liftFactor, -0.06, 0, Math.PI * 2);
    ctx.fill();
    // 3b. Tight contact ambient occlusion beneath paws (splits into front/back stride shadow when lunging!)
    const strideVal = anim.stride || 0;
    const strideSpread = Math.abs(strideVal) * 14;
    if (strideSpread > 2.5 && !dead) {
      // Front planted foot shadow + trailing back push-off foot shadow (chân trước chân sau!)
      const fxFoot = facing * (10 + strideSpread * 0.55);
      const bxFoot = -facing * (12 + strideSpread * 0.65);
      for (const [sxFoot, rFoot, aFoot] of [[fxFoot, 21, 0.50], [bxFoot, 18, 0.36]]) {
        const fg = ctx.createRadialGradient(sxFoot, 3, 1.5, sxFoot, 3, rFoot * liftFactor);
        fg.addColorStop(0, `rgba(18, 10, 4, ${aFoot * liftFactor})`);
        fg.addColorStop(0.65, `rgba(18, 10, 4, ${aFoot * 0.42 * liftFactor})`);
        fg.addColorStop(1, "rgba(18, 10, 4, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.ellipse(sxFoot, 3, rFoot * liftFactor, 6.2 * liftFactor, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const aoGrad = ctx.createRadialGradient(0, 3, 2, 0, 3, 28 * liftFactor);
      aoGrad.addColorStop(0, `rgba(18, 10, 4, ${0.52 * liftFactor})`);
      aoGrad.addColorStop(0.65, `rgba(18, 10, 4, ${0.24 * liftFactor})`);
      aoGrad.addColorStop(1, "rgba(18, 10, 4, 0)");
      ctx.fillStyle = aoGrad;
      ctx.beginPath();
      ctx.ellipse(0, 3, 28 * liftFactor, 7.5 * liftFactor, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    } // end mode !== "over"

    if (mode === "under") {
      ctx.restore();
      return;
    }

    // 4. WebGL 2D Skeletal Mesh Deformation (Spine2D/Live2D style: real moving arms, legs, head & torso!)
    if (mode === "full") {
    const useMesh = !!(window.NemDaMesh && window.NemDaMesh.available);
    ctx.save();
    ctx.translate(0, anim.offY);
    ctx.rotate(anim.tilt);
    ctx.scale(facing * anim.sx, anim.sy);
    if (!useMesh) {
      // Graceful fallback affine shear only if WebGL is unavailable
      ctx.transform(1, 0, anim.shear || 0, 1, 0, 0);
    }

    // 5. Spotless Official 3D HD Party Animals Render with 6-Bone Soft Skinning!
    const sp = ANIMAL_SPRITES[a.id];
    const targetH = 108;
    const targetW = (sp && sp.complete && sp.naturalWidth > 0) ? (sp.naturalWidth / sp.naturalHeight) * targetH : 90;
    const weaponInFlight = activeProjectiles.some((p) => p.slot === fighter.slot && p.launched && !p.done);
    const effCharge = Math.max(chargingPower, anim.botCharge || 0);
    const showHeldWeapon = !dead && isActive && !weaponInFlight && anim.throwPhase <= 0.06;

    const meshPose = {
      breath: anim.breathVal || 0,
      nearArmRot: anim.nearArmRot || 0,
      nearArmElbow: anim.nearArmElbow || 0,
      farArmRot: anim.farArmRot || 0,
      farArmElbow: (anim.farArmRot || 0) * 0.25,
      frontLegRot: anim.frontLegRot || 0,
      frontLegTx: anim.frontLegTx || 0,
      frontLegTy: anim.frontLegTy || 0,
      backLegRot: anim.backLegRot || 0,
      backLegTx: anim.backLegTx || 0,
      backLegTy: anim.backLegTy || 0,
      torsoRot: anim.torsoRot || 0,
      headRot: anim.headRot || 0,
    };

    // Helper: Weapon held directly in the character's REAL moving paw!
    const drawHeld1HandWeapon = () => {
      const isHeavySel = game.selectedSkill === "heavy";
      const isBombSel = game.selectedSkill === "bomb";
      const isDoubleSel = game.selectedSkill === "double";
      let wx, wy, wRot;
      if (useMesh && sp && sp.complete && sp.naturalWidth > 0) {
        const paw = window.NemDaMesh.getPawPos(a.id, sp, targetH, meshPose);
        // Offset slightly outward from the moving paw tip so the grip sits right in the animal's hand!
        wx = paw.x + Math.sin(paw.angle) * 6;
        wy = paw.y + Math.cos(paw.angle) * 2 - 2;
        wRot = paw.angle - 0.35;
      } else {
        const c = Math.pow(effCharge, 0.88);
        const u = 1 - c;
        wx = u * u * 26 + 2 * u * c * (-28) + c * c * (-44);
        wy = u * u * (-34) + 2 * u * c * (-22) + c * c * (-66) + Math.sin(time * 3.4) * (1.8 * u);
        wRot = -0.18 - c * 1.48 + Math.sin(time * 3.0) * (0.06 * u);
      }
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(wRot);
      if (isHeavySel || isBombSel || isDoubleSel || effCharge > 0.25) {
        const gCol = isBombSel ? "rgba(239, 68, 68, 0.65)" : isDoubleSel ? "rgba(56, 189, 248, 0.65)" : "rgba(250, 204, 21, 0.68)";
        ctx.shadowColor = gCol;
        ctx.shadowBlur = 15;
      } else {
        ctx.shadowColor = "rgba(15, 23, 42, 0.36)";
        ctx.shadowBlur = 7;
        ctx.shadowOffsetY = 3;
      }
      drawWeaponSprite(ctx, fighter.weapon, 0.88, isHeavySel, isBombSel, time);
      ctx.restore();
    };

    if (sp && sp.complete && sp.naturalWidth > 0) {
      let drewMesh = false;
      if (useMesh) {
        ctx.save();
        if (!dead && fighter.hitFlash <= 0) {
          ctx.shadowColor = isActive ? "rgba(255, 232, 145, 0.28)" : "rgba(20, 14, 8, 0.22)";
          ctx.shadowBlur = isActive ? 9 : 5;
          ctx.shadowOffsetX = isActive ? 0 : -2;
          ctx.shadowOffsetY = 2.5;
        }
        drewMesh = window.NemDaMesh.draw(ctx, a.id, sp, targetH, meshPose, {
          hitFlash: fighter.hitFlash,
          dead,
        });
        ctx.restore();
      }
      if (!drewMesh) {
        ctx.save();
        if (fighter.hitFlash > 0) {
          ctx.filter = `brightness(${1 + fighter.hitFlash * 0.92}) saturate(${1 + fighter.hitFlash * 0.42})`;
        } else if (dead) {
          ctx.filter = "grayscale(0.7) brightness(0.78) contrast(0.95)";
        } else {
          ctx.shadowColor = isActive ? "rgba(255, 232, 145, 0.30)" : "rgba(20, 14, 8, 0.22)";
          ctx.shadowBlur = isActive ? 10 : 5;
          ctx.shadowOffsetX = isActive ? 0 : -2;
          ctx.shadowOffsetY = 2.5;
        }
        ctx.drawImage(sp, -targetW / 2, -targetH + 5, targetW, targetH);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = a.body;
      ctx.beginPath();
      ctx.ellipse(0, -44, 24, 38, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5c. 3D-shaded Skin / Outfit layer (hats, scarves, sunglasses, belts!)
    ctx.save();
    drawAnimalOutfit(ctx, fighter.outfit, a, time);
    ctx.restore();

    // 6. Real Paw-Held 1-Hand Weapon + Overhand Throw Swoosh!
    // 6a. Sleek 1-Hand Curved Overhand Throw Swoosh sweeping along the swinging arm on release!
    if (!dead && anim.throwSmear > 0.01) {
      const smFrac = anim.throwSmear / 0.30;
      const cx = -6;
      const cy = -50;
      ctx.save();
      ctx.globalAlpha = smFrac * 0.88;
      const smGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, 56);
      smGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
      smGrad.addColorStop(0.55, "rgba(254, 240, 138, 0.85)");
      smGrad.addColorStop(1, "rgba(255, 255, 255, 0.98)");
      ctx.strokeStyle = smGrad;
      ctx.lineWidth = 13 * smFrac;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, cy, 42, -2.55, 0.15, false);
      ctx.stroke();
      ctx.lineWidth = 4.5 * smFrac;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
      ctx.beginPath();
      ctx.arc(cx, cy, 48, -2.25, 0.25, false);
      ctx.stroke();
      ctx.restore();
    }

    // 6b. Draw weapon held cleanly in the moving near throwing paw!
    if (showHeldWeapon) {
      drawHeld1HandWeapon();
    }

    // 7. 3-Tier Hilarious 3D-Shaded Slapstick Injuries (moves seamlessly inside affine shear!)
    const hpPct = fighter.hp / MAX_HP;
    if (!dead && hpPct <= 0.68) {
      const hd = a.head || { fx: 7, fy: -88, fw: 26, cx: 0, cy: -67 };
      const hx = hd.fx || 0;
      const cxPos = hd.cx || 0;
      const halfW = hd.fw / 2;
      const pulse = 1 + Math.sin(time * 8.5 + fighter.slot) * 0.09;

      ctx.save();
      ctx.shadowColor = "rgba(15, 23, 42, 0.30)";
      ctx.shadowBlur = 4.5;
      ctx.shadowOffsetY = 2;

      // Helper: glossy 3D red-pink cartoon head bump
      const drawBump = (bx, by, rx, ry) => {
        const bg = ctx.createRadialGradient(bx - rx * 0.28, by - ry * 0.35, 1, bx, by, Math.max(rx, ry) * 1.15);
        bg.addColorStop(0, "#fecaca");
        bg.addColorStop(0.35, "#f87171");
        bg.addColorStop(0.78, "#dc2626");
        bg.addColorStop(1, "#991b1b");
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.ellipse(bx, by, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
        ctx.beginPath();
        ctx.ellipse(bx - rx * 0.28, by - ry * 0.32, rx * 0.34, ry * 0.24, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      // --- TIER 1 (<=68%): X-Cross Cheek Band-Aid + Glossy 3D Head Bump + Soft Cheek Bruise ---
      // Soft purple-pink cheek bruise
      const bruiseGrad = ctx.createRadialGradient(cxPos + 12, hd.cy - 1, 1, cxPos + 12, hd.cy - 1, 6);
      bruiseGrad.addColorStop(0, "rgba(147, 51, 234, 0.32)");
      bruiseGrad.addColorStop(1, "rgba(147, 51, 234, 0)");
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.fillStyle = bruiseGrad;
      ctx.beginPath();
      ctx.ellipse(cxPos + 12, hd.cy - 1, 6, 4.5, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Cute X-shaped 3D Band-Aid on cheek
      const bGrad = ctx.createLinearGradient(0, -3, 0, 3);
      bGrad.addColorStop(0, "#fef3c7");
      bGrad.addColorStop(0.55, "#fcd34d");
      bGrad.addColorStop(1, "#d97706");
      for (const ang of [0.55, -0.55]) {
        ctx.save();
        ctx.translate(cxPos, hd.cy);
        ctx.rotate(ang);
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.roundRect(-7.5, -2.6, 15, 5.2, 2.6);
        ctx.fill();
        ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
        ctx.beginPath();
        ctx.roundRect(-2.5, -1.8, 5, 3.6, 1.2);
        ctx.fill();
        ctx.restore();
      }

      // Glossy 3D Head Bump (1 tier at <=68%, grows to 2 tiers at <=44%, towering 3-tier steaming lump at <=22%!)
      const bumpBaseY = hd.fy - 4.5;
      drawBump(hx + 2, bumpBaseY, 8.2 * pulse, 5.8 * pulse);
      if (hpPct <= 0.44) {
        drawBump(hx + 2, bumpBaseY - 6.8 * pulse, 6.2 * pulse, 4.8 * pulse);
      }
      if (hpPct <= 0.22) {
        drawBump(hx + 2, bumpBaseY - 12.6 * pulse, 4.5 * pulse, 3.8 * pulse);
        // Rising cartoon heat/steam wisps & crisp crimson anger vein mark!
        ctx.save();
        ctx.shadowBlur = 0;
        for (let st = 0; st < 2; st++) {
          const sp = (time * 1.4 + st * 0.5) % 1;
          const sy = bumpBaseY - 18 - sp * 16;
          const sx = hx + 2 + (st === 0 ? -5 : 6) + Math.sin(time * 5 + st * 2) * 2.5;
          ctx.fillStyle = `rgba(255, 255, 255, ${(1 - sp) * 0.65})`;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.5 + sp * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Crisp 3D anger vein cross near bump
        const vx = hx + halfW + 4;
        const vy = bumpBaseY - 8;
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2.0;
        ctx.lineCap = "round";
        for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.beginPath();
          ctx.moveTo(vx + dx * 4.5, vy + dy * 1.2);
          ctx.quadraticCurveTo(vx + dx * 1.4, vy + dy * 1.4, vx + dx * 1.2, vy + dy * 4.5);
          ctx.stroke();
        }
        ctx.restore();
      }

      // --- TIER 2 (<=44%): Calibrated 3D Forehead Gauze Wrap + Sweat Drop! ---
      if (hpPct <= 0.44) {
        // 2a. Soft sculpted 3D Forehead Wrap with gauze folds & fluttering back tie-tail
        const gGrad = ctx.createLinearGradient(hx, hd.fy - 5, hx, hd.fy + 6);
        gGrad.addColorStop(0, "#ffffff");
        gGrad.addColorStop(0.58, "#f1f5f9");
        gGrad.addColorStop(1, "#cbd5e1");
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.moveTo(hx - halfW, hd.fy + 0.5);
        ctx.quadraticCurveTo(hx, hd.fy - 5.5, hx + halfW, hd.fy + 0.5);
        ctx.quadraticCurveTo(hx + halfW + 1.2, hd.fy + 3.8, hx + halfW - 1, hd.fy + 6.8);
        ctx.quadraticCurveTo(hx, hd.fy + 1.6, hx - halfW + 1, hd.fy + 6.8);
        ctx.quadraticCurveTo(hx - halfW - 1.2, hd.fy + 3.8, hx - halfW, hd.fy + 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(hx - halfW * 0.55, hd.fy - 1.2); ctx.lineTo(hx - halfW * 0.08, hd.fy + 4.4);
        ctx.moveTo(hx + halfW * 0.14, hd.fy - 1.2); ctx.lineTo(hx + halfW * 0.56, hd.fy + 4.4);
        ctx.stroke();
        // Tiny red medical cross on forehead gauze
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(hx - 2.6, hd.fy + 0.1, 5.2, 1.7);
        ctx.fillRect(hx - 0.85, hd.fy - 1.65, 1.7, 5.2);
        ctx.restore();
        const flutter = Math.sin(time * 6.5) * 2.4;
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.moveTo(hx - halfW + 1, hd.fy + 3.2);
        ctx.quadraticCurveTo(hx - halfW - 6, hd.fy + 0.5 + flutter * 0.5, hx - halfW - 11.5, hd.fy + 1.8 + flutter);
        ctx.lineTo(hx - halfW - 9, hd.fy + 7.8 + flutter);
        ctx.closePath();
        ctx.fill();

        // 2b. Glossy animated sweat drop on temple
        const swY = hd.fy + 10 + ((time * 14) % 9);
        const swA = 1 - ((time * 14) % 9) / 9;
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = swA * 0.92;
        ctx.fillStyle = "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(hx - halfW + 2, swY - 5);
        ctx.quadraticCurveTo(hx - halfW + 5.5, swY, hx - halfW + 2, swY + 3.5);
        ctx.quadraticCurveTo(hx - halfW - 1.5, swY, hx - halfW + 2, swY - 5);
        ctx.fill();
        ctx.fillStyle = "#e0f2fe";
        ctx.beginPath();
        ctx.arc(hx - halfW + 1.2, swY - 0.5, 1.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // --- TIER 3 (<=22% — Hấp hối!): Pulsing Red Danger Ring on cobblestones ---
      if (hpPct <= 0.22) {
        ctx.shadowBlur = 0;
        const dangerAlpha = 0.30 + Math.abs(Math.sin(time * 6.5)) * 0.45;
        ctx.strokeStyle = `rgba(239, 68, 68, ${dangerAlpha})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 3, 38, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8. Soft 3D Orbiting Luminous Dizzy Stars & KO Swirl Halo (no flat OS emojis)
    ctx.save();
    ctx.translate(0, -100);
    if (mood === "ko" && !dead) {
      // Soft glowing translucent knockout halo & rising spirit wisp
      ctx.save();
      ctx.strokeStyle = "rgba(254, 240, 138, 0.85)";
      ctx.shadowColor = "rgba(250, 204, 21, 0.8)";
      ctx.shadowBlur = 10;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -6, 22, 6, Math.sin(time * 4) * 0.12, 0, Math.PI * 2);
      ctx.stroke();
      for (let s = 0; s < 4; s++) {
        const ang = time * 4.5 + (s * Math.PI) / 2;
        const sx2 = Math.cos(ang) * 26;
        const sy2 = -6 + Math.sin(ang) * 7;
        const starGrad = ctx.createRadialGradient(sx2, sy2, 0.5, sx2, sy2, 5.5);
        starGrad.addColorStop(0, "#ffffff");
        starGrad.addColorStop(0.5, "#fde047");
        starGrad.addColorStop(1, "rgba(250, 204, 21, 0)");
        ctx.fillStyle = starGrad;
        ctx.beginPath();
        ctx.arc(sx2, sy2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (mood === "dizzy" && !dead) {
      ctx.save();
      ctx.shadowColor = "rgba(250, 204, 21, 0.85)";
      ctx.shadowBlur = 8;
      for (let s = 0; s < 3; s++) {
        const ang = time * 5.2 + (s * Math.PI * 2) / 3;
        const ox = Math.cos(ang) * 26;
        const oy = -4 + Math.sin(ang) * 7;
        const depthScale = 0.72 + (Math.sin(ang) + 1) * 0.24;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(depthScale, depthScale);
        ctx.fillStyle = "#fef08a";
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const rad = (k * Math.PI) / 4;
          const rr = k % 2 === 0 ? 6.5 : 2.6;
          if (k === 0) ctx.moveTo(Math.cos(rad) * rr, Math.sin(rad) * rr);
          else ctx.lineTo(Math.cos(rad) * rr, Math.sin(rad) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();

    ctx.restore(); // end spring body transform
    } else if (mode === "over") {
      // Overlay kinetic Gunny throw swoosh + pulsing danger ring cleanly over the WebGL 3D character!
      if (!dead && anim.throwSmear > 0.01) {
        const smFrac = anim.throwSmear / 0.30;
        ctx.save();
        ctx.translate(0, anim.offY);
        ctx.scale(facing, 1);
        ctx.globalAlpha = smFrac * 0.84;
        const smGrad = ctx.createRadialGradient(4, -54, 18, 4, -54, 50);
        smGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
        smGrad.addColorStop(0.55, "rgba(254, 240, 138, 0.82)");
        smGrad.addColorStop(1, "rgba(255, 255, 255, 0.96)");
        ctx.strokeStyle = smGrad;
        ctx.lineWidth = 14 * smFrac;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(4, -54, 40, -2.1, 0.35, false);
        ctx.stroke();
        ctx.restore();
      }
      if (!dead && fighter.hp / MAX_HP <= 0.22) {
        const dangerAlpha = 0.30 + Math.abs(Math.sin(time * 6.5)) * 0.45;
        ctx.strokeStyle = `rgba(239, 68, 68, ${dangerAlpha})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 3, 38, 10, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Soft knocked-out flag banner (clean shaded vector instead of OS emoji)
    if (dead) {
      ctx.save();
      const fx = facing * 16;
      const fy = -46 + Math.sin(time * 3.8) * 3;
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(fx, fy + 16);
      ctx.lineTo(fx, fy - 12);
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.shadowColor = "rgba(15,23,42,0.28)";
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 12);
      ctx.quadraticCurveTo(fx + facing * 10, fy - 15 + Math.sin(time * 5) * 2, fx + facing * 20, fy - 10);
      ctx.lineTo(fx + facing * 19, fy + 2);
      ctx.quadraticCurveTo(fx + facing * 10, fy - 1 + Math.sin(time * 5) * 2, fx, fy + 1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Overhead polished glassmorphic name plate + smooth active chevron
    ctx.save();
    const tagY = -126 + anim.offY * 0.45;
    if (isActive && !dead) {
      const triY = tagY - 15 + Math.sin(time * 6.0) * 3.8;
      ctx.save();
      ctx.shadowColor = "rgba(250, 204, 21, 0.7)";
      ctx.shadowBlur = 8;
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.moveTo(0, triY + 9);
      ctx.lineTo(-8, triY - 2);
      ctx.lineTo(8, triY - 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.font = "800 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    const label = fighter.name;
    const tw = ctx.measureText(label).width + 18;
    ctx.shadowColor = "rgba(15, 23, 42, 0.38)";
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    const plateGrad = ctx.createLinearGradient(0, tagY - 9, 0, tagY + 11);
    if (fighter.team === 0) {
      plateGrad.addColorStop(0, "rgba(14, 116, 144, 0.94)");
      plateGrad.addColorStop(1, "rgba(12, 74, 110, 0.94)");
    } else {
      plateGrad.addColorStop(0, "rgba(220, 38, 38, 0.94)");
      plateGrad.addColorStop(1, "rgba(153, 27, 27, 0.94)");
    }
    ctx.fillStyle = plateGrad;
    ctx.strokeStyle = isActive ? "#fde047" : "rgba(255,255,255,0.65)";
    ctx.lineWidth = isActive ? 2 : 1.2;
    ctx.beginPath();
    ctx.roundRect(-tw / 2, tagY - 8, tw, 20, 10);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, 0, tagY + 5.5);
    ctx.restore();

    // Laughing text floating smoothly above head
    if (mood === "laugh") {
      ctx.save();
      ctx.font = "900 15px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
      ctx.shadowBlur = 5;
      ctx.fillStyle = "#fef08a";
      ctx.strokeStyle = "rgba(91, 33, 0, 0.85)";
      ctx.lineWidth = 3.2;
      const laughWord = fighter.team === 0 ? "♪ Hehe!" : "♪ Hihi!";
      const ly = -146 - Math.abs(Math.sin(time * 9)) * 7;
      ctx.strokeText(laughWord, 0, ly);
      ctx.fillText(laughWord, 0, ly);
      ctx.restore();
    }

    ctx.restore();
  }

  function getAnimalPortrait(animalId) {
    const a = getAnimal(animalId);
    return `static/nemda/portraits/${a.id}.png?${SPRITE_VER}`;
  }

  function lightenHex(hex, amt) {
    const n = parseInt(hex.replace("#", ""), 16);
    const r = Math.min(255, ((n >> 16) & 255) + amt);
    const g = Math.min(255, ((n >> 8) & 255) + amt);
    const b = Math.min(255, (n & 255) + amt);
    return `rgb(${r},${g},${b})`;
  }
  function darkenHex(hex, amt) {
    const n = parseInt(hex.replace("#", ""), 16);
    const r = Math.max(0, ((n >> 16) & 255) - amt);
    const g = Math.max(0, ((n >> 8) & 255) - amt);
    const b = Math.max(0, (n & 255) - amt);
    return `rgb(${r},${g},${b})`;
  }

  // ---------------------------------------------------------------------------
  // 9 Cohesive 3D Studio Weapon Sprites (Pan, Bone, Ball, Gold, Diamond, Fish, Carrot, Rock, Bomb)
  // ---------------------------------------------------------------------------
  function drawWeaponSprite(ctx, weaponId, scale, isHeavy, isBomb, timeSec) {
    ctx.save();
    const s = (scale || 1) * (isHeavy ? 1.48 : 1.0);
    ctx.scale(s, s);

    const key = isBomb ? "bomb" : (WEAPON_SPRITES[weaponId] ? weaponId : "rock");
    const img = WEAPON_SPRITES[key];
    const size = key === "pan" ? 42 : key === "bone" || key === "carrot" ? 38 : 36;

    if (isHeavy) {
      // Soft glowing volumetric golden aura behind heavy weapon
      const hg = ctx.createRadialGradient(0, 0, 6, 0, 0, 26);
      hg.addColorStop(0, "rgba(254, 240, 138, 0.55)");
      hg.addColorStop(0.65, "rgba(249, 115, 22, 0.25)");
      hg.addColorStop(1, "rgba(249, 115, 22, 0)");
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, -size / 2, -size / 2, size, size);
      // Live sizzling fuse spark flicker on the 3D Bomb!
      if (isBomb) {
        const t = timeSec || performance.now() / 1000;
        const pulse = 0.78 + Math.sin(t * 28) * 0.28;
        const fx = size * 0.30;
        const fy = -size * 0.32;
        const sg = ctx.createRadialGradient(fx, fy, 1, fx, fy, 11 * pulse);
        sg.addColorStop(0, "rgba(255, 255, 255, 0.95)");
        sg.addColorStop(0.4, "rgba(253, 224, 71, 0.85)");
        sg.addColorStop(1, "rgba(249, 115, 22, 0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(fx, fy, 11 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    // Minimal shaded sphere fallback while 3D PNG finishes loading
    const fg = ctx.createRadialGradient(-4, -4, 2, 0, 0, 13);
    fg.addColorStop(0, "#f8fafc");
    fg.addColorStop(1, isBomb ? "#1e1b4b" : "#64748b");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // DOM References & Toast
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  const elLobby = $("nd-lobby");
  const elArena = $("nd-arena");
  const elToast = $("nd-toast");
  const canvas = $("nd-canvas");
  const ctx2d = canvas.getContext("2d");

  // Sync true visible viewport height (fixes mobile Safari/Chrome URL-bar clipping & eliminates need to F5!)
  function syncViewportLayout() {
    const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight;
    if (vh > 0) {
      document.documentElement.style.setProperty("--app-h", `${Math.round(vh)}px`);
    }
    resizeCanvasHiDPI();
  }

  // Native HiDPI / Retina Super-Sampled Backing Buffer (eliminates blurry 960x520 upscaling!)
  function resizeCanvasHiDPI() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    const targetW = Math.max(1920, Math.min(2880, Math.round((rect.width || 1280) * dpr)));
    const targetH = Math.round(targetW * (H / W));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.imageSmoothingQuality = "high";
  }
  syncViewportLayout();
  window.addEventListener("resize", syncViewportLayout);
  window.addEventListener("orientationchange", () => {
    setTimeout(syncViewportLayout, 80);
    setTimeout(syncViewportLayout, 280);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewportLayout);
  }
  document.addEventListener("fullscreenchange", () => {
    setTimeout(syncViewportLayout, 80);
  });
  window.addEventListener("blur", stopChargeAudio);

  // One-tap Fullscreen + Landscape orientation lock on mobile browsers
  const btnArenaFs = $("btn-arena-fs");
  if (btnArenaFs) {
    const isStandalonePwa =
      window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
    if (isStandalonePwa) {
      btnArenaFs.classList.add("is-hidden");
    }
    btnArenaFs.addEventListener("click", async () => {
      try {
        const root = document.documentElement;
        const req = root.requestFullscreen || root.webkitRequestFullscreen;
        if (!req) {
          showToast("📱 iPhone Safari chặn nút Toàn màn hình — hãy bấm Chia sẻ (⬆️) → 'Thêm vào MH chính' rồi mở app để chơi full 100% nhé!", 5200);
          return;
        }
        if (!document.fullscreenElement && !document.webkitFullscreenElement) {
          await req.call(root);
          if (screen.orientation && screen.orientation.lock) {
            screen.orientation.lock("landscape").catch(() => {});
          }
        } else {
          const ex = document.exitFullscreen || document.webkitExitFullscreen;
          if (ex) await ex.call(document);
        }
      } catch (_) {
        showToast("📱 Hãy bấm Chia sẻ (⬆️) → 'Thêm vào MH chính' để chơi toàn màn hình trên điện thoại!", 4500);
      }
      setTimeout(syncViewportLayout, 120);
    });
  }

  let toastTimer = null;
  function showToast(msg, duration = 2600) {
    elToast.textContent = msg;
    elToast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove("show"), duration);
  }

  function syncSoundButtons() {
    const b1 = $("btn-lobby-sound");
    const b2 = $("btn-arena-sound");
    if (b1) b1.textContent = soundOn ? "🔊 Âm thanh" : "🔇 Tắt tiếng";
    if (b2) {
      b2.textContent = soundOn ? "🔊" : "🔇";
      b2.classList.toggle("is-muted", !soundOn);
    }
  }

  function toggleSound() {
    soundOn = !soundOn;
    localStorage.setItem(SOUND_KEY, soundOn ? "1" : "0");
    if (!soundOn) stopChargeAudio();
    syncSoundButtons();
    if (soundOn) { unlockAudio(); playSfx("heal"); }
  }

  // ---------------------------------------------------------------------------
  // Game State
  // ---------------------------------------------------------------------------
  let selectedAnimal = "nemo";
  let selectedWeapon = "bone";
  let selectedOutfit = "default";
  let selectedTeamSize = 1; // 1 = 1v1, 2 = 2v2
  let selectedMode = "ai";  // "ai" | "local" | "lan"
  let selectedDiff = "normal";

  const game = {
    mode: "ai",
    teamSize: 1,
    diff: "normal",
    phase: "idle", // "waiting" | "playing" | "animating" | "finished"
    turnSlot: 0,
    wind: 0,
    round: 1,
    turnCount: 0,
    suddenDeath: false,
    wallTopY: FENCE_TOP_Y_INIT,
    balloon: null, // { x, y, kind }
    ring: null,    // { x, y, r }
    teamWins: [0, 0],
    teamSkills: [makeTeamSkills(1), makeTeamSkills(1)],
    winnerTeam: null,
    awards: [],
    fighters: [],
    selectedSkill: "normal",
    angle: 52,
    moveFuel: 100,
    // Gunny Power Bar: Ping-Pong loop + User Marker
    charging: false,
    chargePower: 0,
    chargeDir: 1,
    lastChargeSfxAt: 0,
    markerPower: null,
    markerPinged: false,
    // LAN info
    roomId: "",
    token: "",
    myPlayerId: "",
    hostId: "",
    mySlot: 0,
    myTeam: 0,
    es: null,
    lastMoveSyncAt: 0,
  };

  // Visual effects collections (Shockwaves, Volumetric Impacts, Bouncing Debris, Decals, Camera!)
  let activeProjectiles = [];
  let pendingNextState = null;
  let particles = [];
  let shockwaves = [];
  let impactBursts = [];
  let skillBanners = [];
  let popups = [];
  let speechBubbles = [];
  let bouncingDebris = [];
  let groundDecals = [];
  let leaves = [];
  let clouds = [];
  let windStreaks = [];
  let shakeTime = 0;
  let shakeMag = 0;
  let shakePhase = 0;
  let cam = { zoom: 1, targetZoom: 1, fx: W / 2, fy: H / 2, hold: 0 };
  let hitstopTime = 0;
  let screenFlash = 0;
  let screenFlashColor = "#ffffff";
  let chargeEdgeDwell = 0;
  let aiTimer = null;

  for (let i = 0; i < 12; i++) {
    leaves.push({
      x: Math.random() * W,
      y: 36 + Math.random() * 355,
      r: 4 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 3.5,
      phase: Math.random() * Math.PI * 2,
      color: i % 3 === 0 ? "rgba(255, 182, 193, 0.85)" : (i % 3 === 1 ? "rgba(74, 222, 128, 0.78)" : "rgba(250, 204, 21, 0.78)"),
    });
  }
  for (let i = 0; i < 4; i++) {
    clouds.push({
      x: i * 260 + Math.random() * 90,
      y: 36 + (i % 2) * 34 + Math.random() * 18,
      scale: 0.75 + Math.random() * 0.55,
      speed: 8 + Math.random() * 10,
    });
  }
  for (let i = 0; i < 7; i++) {
    windStreaks.push({
      x: Math.random() * W,
      y: 45 + Math.random() * 300,
      len: 42 + Math.random() * 58,
      speed: 240 + Math.random() * 160,
    });
  }

  // ---------------------------------------------------------------------------
  // Lobby Builders (10 Party Animals + 8 Weapons)
  // ---------------------------------------------------------------------------
  function buildLobbySelectors() {
    const animalStrip = $("nd-animal-strip");
    animalStrip.innerHTML = "";
    for (const a of ANIMALS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nd-animal-btn" + (a.id === selectedAnimal ? " is-active" : "");
      btn.dataset.animal = a.id;
      btn.title = `${a.full} (Vũ khí mặc định: ${getWeapon(a.weapon).name})`;
      btn.innerHTML = `
        <span class="nd-animal-ring"><img src="${getAnimalPortrait(a.id)}" alt="${a.name}"></span>
        <span class="nd-animal-name">${a.name}</span>
      `;
      btn.addEventListener("click", () => {
        selectedAnimal = a.id;
        selectedWeapon = a.weapon;
        playSfx("click");
        syncLobbySelectors();
      });
      animalStrip.appendChild(btn);
    }

    const weaponStrip = $("nd-weapon-strip");
    weaponStrip.innerHTML = "";
    for (const w of WEAPONS) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nd-weapon-btn" + (w.id === selectedWeapon ? " is-active" : "");
      btn.dataset.weapon = w.id;
      btn.innerHTML = `<img class="nd-weapon-thumb" src="${getWeaponSpriteUrl(w.id)}" alt="${w.name}"><span>${w.name}</span>`;
      btn.addEventListener("click", () => {
        selectedWeapon = w.id;
        playSfx(["pan", "bling", "crystal", "duck", "banana", "bat"].includes(w.sfx) ? w.sfx : "click");
        syncLobbySelectors();
      });
      weaponStrip.appendChild(btn);
    }
    const outfitStrip = $("nd-outfit-strip");
    if (outfitStrip) {
      outfitStrip.innerHTML = "";
      for (const o of OUTFITS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "nd-outfit-btn" + (o.id === selectedOutfit ? " is-active" : "");
        btn.dataset.outfit = o.id;
        btn.innerHTML = `<span>${o.icon}</span><span>${o.name}</span>`;
        btn.addEventListener("click", () => {
          selectedOutfit = o.id;
          playSfx("click");
          syncLobbySelectors();
        });
        outfitStrip.appendChild(btn);
      }
    }
    syncLobbySelectors();
  }

  function syncLobbySelectors() {
    document.querySelectorAll(".nd-animal-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.animal === selectedAnimal);
    });
    document.querySelectorAll(".nd-weapon-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.weapon === selectedWeapon);
    });
    document.querySelectorAll(".nd-outfit-btn").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.outfit === selectedOutfit);
    });
    const a = getAnimal(selectedAnimal);
    const w = getWeapon(selectedWeapon);
    const o = getOutfit(selectedOutfit);
    $("nd-selected-animal-badge").textContent = `${a.full} · ${w.name} · ${o.icon} ${o.name}`;
    const heroTitle = $("nd-hero-title");
    if (heroTitle) heroTitle.textContent = a.full;
    const heroWpn = $("nd-hero-weapon-tag");
    if (heroWpn) {
      heroWpn.innerHTML = `<img class="nd-hero-weapon-thumb" src="${getWeaponSpriteUrl(w.id)}" alt="${w.name}">${w.name}`;
    }
    const heroOut = $("nd-hero-outfit-tag");
    if (heroOut) {
      heroOut.textContent = `${o.icon} ${o.name}`;
    }
    const heroImg = $("nd-hero-preview-img");
    if (heroImg) {
      const nextSrc = `static/nemda/animals/${a.id}.png?${SPRITE_VER}`;
      if (!heroImg.src.endsWith(nextSrc)) {
        heroImg.src = nextSrc;
        heroImg.classList.remove("is-pop");
        void heroImg.offsetWidth;
        heroImg.classList.add("is-pop");
      }
    }
    const heroCanvas = $("nd-hero-outfit-canvas");
    if (heroCanvas) {
      const hctx = heroCanvas.getContext("2d");
      hctx.clearRect(0, 0, heroCanvas.width, heroCanvas.height);
      if (selectedOutfit && selectedOutfit !== "default") {
        hctx.save();
        hctx.translate(heroCanvas.width * 0.5, heroCanvas.height * 0.90);
        hctx.scale(1.92, 1.92);
        drawAnimalOutfit(hctx, selectedOutfit, a, 0);
        hctx.restore();
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Physics Simulation (Mirrors nem_da.rs identically for offline AI & Local)
  // ---------------------------------------------------------------------------
  function simulateShotLocal(shooterTeam, fromX, power, angleDeg, wind, skill, targets, envOpt) {
    const env = envOpt || {
      wallTopY: game.wallTopY,
      suddenDeath: game.suddenDeath,
      balloon: game.balloon,
      ring: game.ring,
    };
    const dir = shooterTeam === 0 ? 1 : -1;
    const clampedP = Math.max(0.06, Math.min(1, power));
    const clampedA = Math.max(18, Math.min(85, angleDeg));
    const highAngle = clampedA >= 74.5;
    const rad = (clampedA * Math.PI) / 180;

    let x = fromX + dir * LAUNCH_OFFSET_X;
    let y = LAUNCH_Y;
    const speed = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * clampedP;
    let vx = dir * speed * Math.cos(rad);
    let vy = -speed * Math.sin(rad);
    const windAx = wind * WIND_ACCEL_PER_LEVEL;

    const projR = skill === "heavy" ? 17 : skill === "bomb" ? 14 : 11;
    const baseBody = skill === "heavy" ? 28 : skill === "bomb" ? 24 : skill === "double" ? 13 : 18;
    const baseHead = skill === "heavy" ? 38 : skill === "bomb" ? 34 : skill === "double" ? 20 : 28;

    let balloonPopped = null;
    let ringBoosted = false;

    const addSplash = (impX, directSlot, hits) => {
      for (const t of targets) {
        if (t.slot === directSlot) continue;
        const d = Math.abs(impX - t.x);
        if (d <= 120) {
          const base = d <= 60 ? 18 : 12;
          hits.push({ slot: t.slot, hit_kind: "splash", damage: scaleDamage(base, false, false, env.suddenDeath) });
        }
      }
    };

    for (let i = 0; i < MAX_SIM_STEPS; i++) {
      vx += windAx * SIM_DT;
      vy += GRAVITY * SIM_DT;
      x += vx * SIM_DT;
      y += vy * SIM_DT;

      if (!balloonPopped && env.balloon) {
        const bdx = x - env.balloon.x;
        const bdy = y - env.balloon.y;
        const br = 28 + projR;
        if (bdx * bdx + bdy * bdy <= br * br) balloonPopped = env.balloon.kind;
      }
      if (!ringBoosted && env.ring) {
        const rdx = x - env.ring.x;
        const rdy = y - env.ring.y;
        const rr = env.ring.r + projR * 0.6;
        if (rdx * rdx + rdy * rdy <= rr * rr) ringBoosted = true;
      }

      const bodyDmg = scaleDamage(baseBody, highAngle, ringBoosted, env.suddenDeath);
      const headDmg = scaleDamage(baseHead, highAngle, ringBoosted, env.suddenDeath);

      if (
        x + projR >= FENCE_X - FENCE_HALF_W &&
        x - projR <= FENCE_X + FENCE_HALF_W &&
        y + projR >= env.wallTopY &&
        y - projR <= GROUND_Y
      ) {
        const hits = [];
        if (skill === "bomb") {
          for (const tgt of targets) {
            if (Math.abs(FENCE_X - tgt.x) <= 135) {
              hits.push({ slot: tgt.slot, hit_kind: "splash", damage: scaleDamage(18, highAngle, ringBoosted, env.suddenDeath) });
            }
          }
        }
        const p0 = hits[0];
        return {
          hit_kind: "fence",
          hit_slot: p0 ? p0.slot : null,
          damage: p0 ? p0.damage : 0,
          hits,
          impact_x: x,
          impact_y: y,
          high_angle: highAngle,
          ring_boosted: ringBoosted,
          balloon_popped: balloonPopped,
          wall_chipped: true,
          trap_slot: null,
        };
      }

      for (const tgt of targets) {
        const hdx = x - tgt.x;
        const hdy = y - CHAR_HEAD_Y;
        const hr = CHAR_HEAD_R + projR;
        if (hdx * hdx + hdy * hdy <= hr * hr) {
          const hits = [{ slot: tgt.slot, hit_kind: "head", damage: headDmg }];
          if (skill === "bomb") addSplash(x, tgt.slot, hits);
          return {
            hit_kind: "head",
            hit_slot: tgt.slot,
            damage: headDmg,
            hits,
            impact_x: x,
            impact_y: y,
            high_angle: highAngle,
            ring_boosted: ringBoosted,
            balloon_popped: balloonPopped,
            wall_chipped: false,
            trap_slot: null,
          };
        }
        if (
          x + projR >= tgt.x - CHAR_BODY_HALF_W &&
          x - projR <= tgt.x + CHAR_BODY_HALF_W &&
          y + projR >= CHAR_BODY_Y - CHAR_BODY_HALF_H &&
          y - projR <= CHAR_BODY_Y + CHAR_BODY_HALF_H
        ) {
          const hits = [{ slot: tgt.slot, hit_kind: "body", damage: bodyDmg }];
          if (skill === "bomb") addSplash(x, tgt.slot, hits);
          return {
            hit_kind: "body",
            hit_slot: tgt.slot,
            damage: bodyDmg,
            hits,
            impact_x: x,
            impact_y: y,
            high_angle: highAngle,
            ring_boosted: ringBoosted,
            balloon_popped: balloonPopped,
            wall_chipped: false,
            trap_slot: null,
          };
        }
      }

      if (y + projR >= GROUND_Y) {
        const hits = [];
        if (skill === "bomb") {
          for (const tgt of targets) {
            const d = Math.abs(x - tgt.x);
            if (d <= 120) {
              const base = d <= 60 ? 20 : 13;
              hits.push({ slot: tgt.slot, hit_kind: "splash", damage: scaleDamage(base, highAngle, ringBoosted, env.suddenDeath) });
            }
          }
        }
        const p0 = hits[0];
        return {
          hit_kind: p0 ? "splash" : "ground",
          hit_slot: p0 ? p0.slot : null,
          damage: p0 ? p0.damage : 0,
          hits,
          impact_x: x,
          impact_y: GROUND_Y - projR,
          high_angle: highAngle,
          ring_boosted: ringBoosted,
          balloon_popped: balloonPopped,
          wall_chipped: false,
          trap_slot: null,
        };
      }

      if (x < -180 || x > 1140 || y > GROUND_Y + 120) {
        return {
          hit_kind: "oob",
          hit_slot: null,
          damage: 0,
          hits: [],
          impact_x: x,
          impact_y: y,
          high_angle: highAngle,
          ring_boosted: ringBoosted,
          balloon_popped: balloonPopped,
          wall_chipped: false,
          trap_slot: null,
        };
      }
    }
    return {
      hit_kind: "oob",
      hit_slot: null,
      damage: 0,
      hits: [],
      impact_x: x,
      impact_y: y,
      high_angle: highAngle,
      ring_boosted: ringBoosted,
      balloon_popped: balloonPopped,
      wall_chipped: false,
      trap_slot: null,
    };
  }

  // ---------------------------------------------------------------------------
  // Helpers: Active Fighter & Turn Permissions
  // ---------------------------------------------------------------------------
  function getActiveFighter() {
    return game.fighters.find((f) => f && f.slot === game.turnSlot) || null;
  }

  function canHumanControlNow() {
    if (game.phase !== "playing" || activeProjectiles.length > 0) return false;
    const f = getActiveFighter();
    if (!f || f.hp <= 0) return false;
    if (game.mode === "ai") return !f.isBot;
    if (game.mode === "local") return true;
    if (game.mode === "lan") return f.slot === game.mySlot;
    return false;
  }

  function nextAliveSlot(afterSlot) {
    const n = game.teamSize * 2;
    for (let s = 1; s <= n; s++) {
      const idx = (afterSlot + s) % n;
      const f = game.fighters[idx];
      if (f && f.hp > 0) return idx;
    }
    return 0;
  }

  function teamHasAlive(team) {
    return game.fighters.some((f) => f && f.team === team && f.hp > 0);
  }

  // ---------------------------------------------------------------------------
  // HUD Rendering (Both Sides' HP + Both Sides' Skills on Top!)
  // ---------------------------------------------------------------------------
  function renderTeamMembers(team, containerId) {
    const el = $(containerId);
    el.innerHTML = "";
    el.classList.toggle("is-2v2", game.teamSize === 2);

    const members = game.fighters.filter((f) => f && f.team === team);
    for (const f of members) {
      const pct = Math.max(0, Math.round((f.hp / MAX_HP) * 100));
      const hpCls = pct <= 35 ? "is-low" : pct <= 60 ? "is-mid" : "";
      const isTurn = game.phase !== "waiting" && game.turnSlot === f.slot && f.hp > 0;
      let statusIco = "";
      if (f.hp <= 0) statusIco = "💀";
      else if (f.mood === "ko") statusIco = "👻";
      else if (f.mood === "dizzy") statusIco = "💫";
      else if (f.mood === "laugh") statusIco = "😜";
      else if (f.hp <= MAX_HP * 0.36) statusIco = "🩹";

      const posTag = game.teamSize === 2 ? `<span class="nd-slot-tag">${(f.slot === 0 || f.slot === 3) ? "Sau" : "Trước"}</span>` : "";
      const row = document.createElement("div");
      row.className = "nd-member-row" + (isTurn ? " is-turn" : "") + (f.hp <= 0 ? " is-dead" : "");
      row.innerHTML = `
        <div class="nd-portrait-wrap">
          <img class="nd-hud-portrait" src="${getAnimalPortrait(f.animal)}" alt="${f.name}">
          ${statusIco ? `<span class="nd-portrait-status">${statusIco}</span>` : ""}
        </div>
        <div class="nd-member-body">
          <div class="nd-member-meta">
            <span class="nd-fighter-name">${posTag}${escapeHtml(f.name)} ${getWeapon(f.weapon).icon}</span>
            <span class="nd-fighter-hp-txt">❤️ ${f.hp} / ${MAX_HP}</span>
          </div>
          <div class="nd-hp-bar"><div class="nd-hp-fill ${hpCls}" style="width:${pct}%"></div></div>
        </div>
      `;
      el.appendChild(row);
    }
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function representativeForTeam(team) {
    const active = getActiveFighter();
    if (active && active.team === team && active.hp > 0) return active;
    return game.fighters.find((f) => f && f.team === team && f.hp > 0)
      || game.fighters.find((f) => f && f.team === team)
      || null;
  }

  function updateHud() {
    renderTeamMembers(0, "hud-left-members");
    renderTeamMembers(1, "hud-right-members");

    const active = getActiveFighter();
    $("hud-team-0").classList.toggle("is-active-team", !!active && active.team === 0 && game.phase === "playing");
    $("hud-team-1").classList.toggle("is-active-team", !!active && active.team === 1 && game.phase === "playing");

    // Update BOTH teams' SHARED top skill bars (2v2 teammates share 1 pool!)
    const canAct = canHumanControlNow();
    const healLabel = game.teamSize >= 2 ? "Hồi Đội" : "Hồi +60";
    for (const team of [0, 1]) {
      const ts = game.teamSkills[team] || makeTeamSkills(game.teamSize);
      const isInteractiveTeam = canAct && active && active.team === team;
      const bar = $(team === 0 ? "skills-left" : "skills-right");
      bar.querySelectorAll(".nd-skill-chip").forEach((btn) => {
        const sk = btn.dataset.skill;
        const cnt = ts[sk] || 0;
        const cntEl = btn.querySelector(".sk-cnt");
        if (cntEl) cntEl.textContent = String(cnt);
        if (sk === "heal") {
          const lbl = btn.querySelector(".sk-lbl");
          if (lbl) lbl.textContent = healLabel;
          btn.title = game.teamSize >= 2 ? "Hồi +60 HP cho cả 2 đồng đội (mất lượt)" : "Hồi +60 HP (mất lượt)";
        }
        btn.classList.toggle("is-empty", cnt <= 0);
        btn.classList.toggle("is-readonly", !isInteractiveTeam);
        btn.classList.toggle("is-selected", isInteractiveTeam && sk !== "heal" && game.selectedSkill === sk);
        btn.disabled = !isInteractiveTeam || cnt <= 0;
      });
    }

    // Sudden Death badge
    const sdBadge = $("nd-sudden-badge");
    if (sdBadge) sdBadge.classList.toggle("is-hidden", !game.suddenDeath);

    // Wind HUD
    $("nd-wind-val").textContent = game.wind > 0 ? `+${game.wind}` : String(game.wind);
    $("nd-wind-arrow-l").classList.toggle("is-active", game.wind < 0);
    $("nd-wind-arrow-r").classList.toggle("is-active", game.wind > 0);
    const windFill = $("nd-wind-fill");
    const mag = Math.min(7, Math.abs(game.wind)) / 7 * 50;
    if (game.wind >= 0) {
      windFill.style.left = "50%";
      windFill.style.width = `${mag}%`;
    } else {
      windFill.style.left = `${50 - mag}%`;
      windFill.style.width = `${mag}%`;
    }

    // Turn banner & score
    $("nd-score-badge").textContent = `🏆 ${game.teamWins[0]} - ${game.teamWins[1]}`;
    const banner = $("nd-turn-banner");
    if (game.phase === "waiting") {
      banner.textContent = "📡 ĐANG CHỜ ĐỦ NGƯỜI…";
      banner.classList.remove("is-enemy");
    } else if (game.phase === "finished") {
      banner.textContent = game.winnerTeam === 0 ? "🏆 ĐỘI TRÁI THẮNG!" : "🏆 ĐỘI PHẢI THẮNG!";
      banner.classList.toggle("is-enemy", game.winnerTeam === 1);
    } else if (active) {
      if (canAct) {
        banner.textContent = `⚡ LƯỢT CỦA ${active.name.toUpperCase()}!`;
        banner.classList.toggle("is-enemy", active.team === 1);
      } else {
        banner.textContent = `⏳ LƯỢT ${active.name.toUpperCase()}…`;
        banner.classList.toggle("is-enemy", active.team === 1);
      }
    }

    // Angle (highlights fiery gold when >= 75° Siêu Cao!), Move Fuel, Previous Ghost
    const angRounded = Math.round(game.angle);
    const angEl = $("nd-angle-val");
    angEl.textContent = angRounded >= 75 ? `☄️${angRounded}°` : `${angRounded}°`;
    angEl.classList.toggle("is-high-angle", angRounded >= 75);
    $("nd-angle-range").value = String(angRounded);
    $("nd-fuel-fill").style.width = `${Math.max(0, Math.round(game.moveFuel))}%`;

    const prevEl = $("nd-power-prev");
    if (active && active.prevPower != null) {
      prevEl.style.left = `${Math.round(active.prevPower * 100)}%`;
      prevEl.style.opacity = "0.9";
    } else {
      prevEl.style.opacity = "0";
    }

    // Gunny Marker UI
    const mEl = $("nd-power-marker");
    const mBadge = $("nd-marker-badge");
    if (game.markerPower != null) {
      const pct = Math.round(game.markerPower * 100);
      mEl.classList.remove("is-hidden");
      mEl.style.left = `${pct}%`;
      $("nd-power-marker-lbl").textContent = `${pct}%`;
      mBadge.classList.remove("is-hidden");
      $("nd-marker-pct").textContent = `${pct}%`;
    } else {
      mEl.classList.add("is-hidden");
      mBadge.classList.add("is-hidden");
    }
  }

  function updatePowerBarVisual() {
    const pct = Math.round(game.chargePower * 100);
    const fill = $("nd-power-fill");
    fill.style.width = `${pct}%`;
    $("nd-power-pct").textContent = `${pct}%`;
    const nearMarker = game.markerPower != null && Math.abs(game.chargePower - game.markerPower) <= 0.025;
    fill.classList.toggle("near-marker", nearMarker && game.charging);
    const mEl = $("nd-power-marker");
    if (mEl) mEl.classList.toggle("is-ping", nearMarker && game.charging);
    if (nearMarker && game.charging && !game.markerPinged) {
      game.markerPinged = true;
      playSfx("marker");
    } else if (!nearMarker) {
      game.markerPinged = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Start Modes: AI (1v1 & 2v2), Local (2P & 4P), LAN (1v1 & 2v2)
  // ---------------------------------------------------------------------------
  function pickDistinctAnimals(primaryId, count) {
    const pool = ANIMALS.map((a) => a.id).filter((id) => id !== primaryId);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return [primaryId, ...pool.slice(0, count - 1)];
  }

  function makeFighter(slot, teamSize, name, animalId, weaponId, isBot, outfitId) {
    const a = getAnimal(animalId);
    const botSkin = isBot && Math.random() < 0.65
      ? OUTFITS[1 + Math.floor(Math.random() * (OUTFITS.length - 1))].id
      : "default";
    return {
      slot,
      team: slot % 2,
      name,
      animal: a.id,
      weapon: weaponId || a.weapon,
      outfit: outfitId || botSkin,
      x: defaultXFor(teamSize, slot),
      hp: MAX_HP,
      skills: makeTeamSkills(teamSize),
      stats: { damage_dealt: 0, damage_taken: 0, headshots: 0, misses: 0, wall_hits: 0, balloons: 0 },
      isBot,
      mood: "idle",
      moodTimer: 0,
      walkAnim: 0,
      hitFlash: 0,
      throwAnim: 0,
      prevPower: null,
    };
  }

  function enterArena() {
    if (document.activeElement && typeof document.activeElement.blur === "function") {
      document.activeElement.blur();
    }
    elLobby.classList.add("is-hidden");
    elArena.classList.remove("is-hidden");
    $("nd-waiting-overlay").classList.add("is-hidden");
    $("nd-finish-overlay").classList.add("is-hidden");
    window.scrollTo(0, 0);
    syncViewportLayout();
    requestAnimationFrame(syncViewportLayout);
    setTimeout(syncViewportLayout, 140);
  }

  function startOfflineMatch(mode) {
    clearTimeout(aiTimer);
    closeSse();
    game.mode = mode;
    game.teamSize = selectedTeamSize;
    game.diff = selectedDiff;
    game.round = 1;
    game.turnCount = 0;
    game.suddenDeath = false;
    game.wallTopY = FENCE_TOP_Y_INIT;
    game.balloon = null;
    game.ring = null;
    game.teamWins = [0, 0];
    game.teamSkills = [makeTeamSkills(game.teamSize), makeTeamSkills(game.teamSize)];
    game.winnerTeam = null;
    game.awards = [];
    game.selectedSkill = "normal";
    game.moveFuel = 100;
    game.charging = false;
    game.chargePower = 0;
    stopChargeAudio();
    activeProjectiles = [];
    particles = [];
    shockwaves = [];
    impactBursts = [];
    skillBanners = [];
    bouncingDebris = [];
    groundDecals = [];
    cam = { zoom: 1, targetZoom: 1, fx: W / 2, fy: H / 2, hold: 0 };
    popups = [];
    speechBubbles = [];

    const total = game.teamSize * 2;
    const picks = pickDistinctAnimals(selectedAnimal, total);

    if (mode === "ai") {
      const p1Name = ($("ai-p1-name").value || "Huy").trim().slice(0, 16) || "Huy";
      const diffLbl = selectedDiff === "easy" ? "Dễ" : selectedDiff === "hard" ? "Khó" : "Thường";
      $("nd-room-badge").textContent = `🤖 ${game.teamSize}v${game.teamSize} · Máy (${diffLbl})`;
      game.fighters = [];
      game.fighters.push(makeFighter(0, game.teamSize, p1Name, picks[0], selectedWeapon, false, selectedOutfit));
      game.fighters.push(makeFighter(1, game.teamSize, `${getAnimal(picks[1]).name} AI`, picks[1], null, true));
      if (game.teamSize === 2) {
        game.fighters.push(makeFighter(2, game.teamSize, `${getAnimal(picks[2]).name} Đồng đội`, picks[2], null, true));
        game.fighters.push(makeFighter(3, game.teamSize, `${getAnimal(picks[3]).name} AI`, picks[3], null, true));
      }
    } else {
      $("nd-room-badge").textContent = `👥 ${game.teamSize}v${game.teamSize} · Chung Máy`;
      const names = [
        ($("local-p1-name").value || "Trái 1").trim().slice(0, 16),
        ($("local-p2-name").value || "Phải 1").trim().slice(0, 16),
        ($("local-p3-name").value || "Trái 2").trim().slice(0, 16),
        ($("local-p4-name").value || "Phải 2").trim().slice(0, 16),
      ];
      game.fighters = [];
      for (let s = 0; s < total; s++) {
        game.fighters.push(makeFighter(s, game.teamSize, names[s], picks[s], s === 0 ? selectedWeapon : null, false, s === 0 ? selectedOutfit : "default"));
      }
    }

    game.phase = "playing";
    game.turnSlot = 0;
    game.wind = Math.floor(Math.random() * 13) - 6;
    enterArena();
    updateHud();
    updatePowerBarVisual();
    playSfx("heal");
  }

  function resetOfflineRound() {
    clearTimeout(aiTimer);
    game.round += 1;
    game.turnCount = 0;
    game.suddenDeath = false;
    game.wallTopY = FENCE_TOP_Y_INIT;
    game.balloon = null;
    game.ring = null;
    game.phase = "playing";
    game.winnerTeam = null;
    game.awards = [];
    game.turnSlot = game.round % 2 === 0 ? 1 : 0;
    game.wind = Math.floor(Math.random() * 13) - 6;
    game.teamSkills = [makeTeamSkills(game.teamSize), makeTeamSkills(game.teamSize)];
    game.selectedSkill = "normal";
    game.moveFuel = 100;
    game.charging = false;
    game.chargePower = 0;
    stopChargeAudio();
    activeProjectiles = [];
    bouncingDebris = [];
    groundDecals = [];
    cam = { zoom: 1, targetZoom: 1, fx: W / 2, fy: H / 2, hold: 0 };
    for (const f of game.fighters) {
      f.anim = null;
      f.hp = MAX_HP;
      f.x = defaultXFor(game.teamSize, f.slot);
      f.skills = game.teamSkills[f.team];
      f.stats = { damage_dealt: 0, damage_taken: 0, headshots: 0, misses: 0, wall_hits: 0, balloons: 0 };
      f.mood = "idle";
      f.moodTimer = 0;
    }
    $("nd-finish-overlay").classList.add("is-hidden");
    updateHud();
    updatePowerBarVisual();
    maybeScheduleBotTurn();
  }

  // ---------------------------------------------------------------------------
  // LAN Mode (1v1 & 2v2 SSE)
  // ---------------------------------------------------------------------------
  function closeSse() {
    if (game.es) { game.es.close(); game.es = null; }
  }

  async function refreshLanRooms() {
    const listEl = $("lan-rooms-list");
    if (IS_GITHUB_PAGES) {
      listEl.innerHTML = `<div class="nd-rooms-empty">Web GitHub Pages chơi ngay <strong>Đấu Máy</strong> &amp; <strong>Chung Máy (1v1/2v2)</strong>. Muốn mở phòng Đấu Online nhiều máy hãy deploy repo này lên Render (Free) hoặc thêm <code>?server=LINK_SERVER</code>!</div>`;
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/nemda/rooms`);
      if (!res.ok) throw new Error("offline");
      const rooms = await res.json();
      if (!rooms.length) {
        listEl.innerHTML = `<div class="nd-rooms-empty">Chưa có phòng nào — hãy bấm Tạo Phòng Online!</div>`;
        return;
      }
      listEl.innerHTML = "";
      for (const r of rooms) {
        const row = document.createElement("div");
        row.className = "nd-room-row";
        const fmt = r.team_size >= 2 ? "2vs2" : "1vs1";
        row.innerHTML = `
          <span>🐾 <strong>${escapeHtml(r.room_id)}</strong> · ${fmt} (${r.players}/${r.max_players}) · ${escapeHtml(r.host_name)}</span>
          <button type="button" class="nd-room-join-btn">Vào</button>
        `;
        row.querySelector("button").addEventListener("click", () => {
          $("lan-room-id").value = r.room_id;
          lanJoinOrCreate(false);
        });
        listEl.appendChild(row);
      }
    } catch (_) {
      listEl.innerHTML = `<div class="nd-rooms-empty">Chưa kết nối server Online (chỉ khả dụng khi chạy trên Render/Local).</div>`;
    }
  }

  async function lanJoinOrCreate(isCreate) {
    if (IS_GITHUB_PAGES) {
      showToast("Bản GitHub Pages chơi ngay Đấu Máy & Chung Máy! Để Đấu Online hãy deploy lên Render nhé.");
      return;
    }
    const name = ($("lan-name").value || "").trim() || "Thú Cưng";
    const roomId = ($("lan-room-id").value || "").trim();
    if (!roomId) { showToast("Hãy nhập Mã phòng (vd: thu88)!"); return; }
    const url = isCreate ? `${API_BASE}/nemda/room/create` : `${API_BASE}/nemda/room/join`;
    const body = isCreate
      ? { room_id: roomId, name, team_size: selectedTeamSize, animal: selectedAnimal, weapon: selectedWeapon, outfit: selectedOutfit }
      : { room_id: roomId, name, animal: selectedAnimal, weapon: selectedWeapon, outfit: selectedOutfit };
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!data.ok) { showToast(data.error || "Không thể vào phòng!"); return; }

      game.mode = "lan";
      game.roomId = data.room_id;
      game.token = data.token;
      game.myPlayerId = data.player_id || "";
      game.mySlot = data.slot;
      game.myTeam = data.team;
      enterArena();
      applyLanState(data.state);
      openLanSse();
    } catch (_) {
      showToast("Lỗi kết nối server LAN!");
    }
  }

  async function switchLanSlot(targetSlot) {
    if (game.mode !== "lan" || game.phase !== "waiting") return;
    try {
      const res = await fetch(`${API_BASE}/nemda/room/slot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room_id: game.roomId,
          token: game.token,
          target_slot: targetSlot,
        }),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(data.error || "Không thể đổi đội!");
        return;
      }
      playSfx("click");
      if (data.state) applyLanState(data.state);
    } catch (_) {
      showToast("Lỗi kết nối khi đổi đội!");
    }
  }

  async function startLanMatch() {
    if (game.mode !== "lan" || game.phase !== "waiting") return;
    try {
      const res = await fetch(`${API_BASE}/nemda/room/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: game.roomId, token: game.token }),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(data.error || "Không thể bắt đầu trận đấu!");
      }
    } catch (_) {
      showToast("Lỗi kết nối khi bắt đầu trận!");
    }
  }

  async function backToLanWait() {
    if (game.mode !== "lan") return;
    try {
      const res = await fetch(`${API_BASE}/nemda/room/wait`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: game.roomId, token: game.token }),
      });
      const data = await res.json();
      if (!data.ok) {
        showToast(data.error || "Không thể mở lại phòng chờ!");
      }
    } catch (_) {
      showToast("Lỗi kết nối server!");
    }
  }

  function renderWaitingRoom() {
    const joined = game.fighters.filter(Boolean);
    const maxP = game.teamSize * 2;
    const isFull = joined.length >= maxP;
    const isHost = !!(game.myPlayerId && game.hostId && game.myPlayerId === game.hostId);

    $("nd-wait-title").textContent = isFull
      ? `✅ Đã đủ ${maxP}/${maxP} thú cưng — Chọn đội & Bắt đầu!`
      : `Phòng chờ ${game.teamSize}v${game.teamSize} · Đang chờ (${joined.length}/${maxP})…`;
    $("nd-wait-room-code").textContent = game.roomId;

    const slotLabel = (slotIdx) => {
      if (game.teamSize <= 1) return slotIdx === 0 ? "Đội Trái" : "Đội Phải";
      if (slotIdx === 0) return "Vị trí Sau";
      if (slotIdx === 2) return "Vị trí Trước";
      if (slotIdx === 1) return "Vị trí Trước";
      return "Vị trí Sau";
    };

    const teamCols = [
      { team: 0, title: "🔵 ĐỘI TRÁI", cls: "is-left", slots: game.teamSize >= 2 ? [0, 2] : [0] },
      { team: 1, title: "🔴 ĐỘI PHẢI", cls: "is-right", slots: game.teamSize >= 2 ? [1, 3] : [1] },
    ];

    const rosterEl = $("nd-wait-roster");
    rosterEl.innerHTML = "";
    for (const col of teamCols) {
      const colEl = document.createElement("div");
      colEl.className = `nd-wait-col ${col.cls}`;
      const teamCount = col.slots.filter((s) => !!game.fighters[s]).length;
      colEl.innerHTML = `<div class="nd-wait-col-head"><span>${col.title}</span><span>${teamCount}/${col.slots.length}</span></div>`;

      for (const sIdx of col.slots) {
        const f = game.fighters[sIdx];
        if (f) {
          const isMe = !!(game.myPlayerId && f.id === game.myPlayerId);
          const isSlotHost = !!(game.hostId && f.id === game.hostId);
          const animal = getAnimal(f.animal);
          const weapon = getWeapon(f.weapon);
          const card = document.createElement("div");
          card.className = `nd-wait-slot${isMe ? " is-me" : ""}`;
          card.innerHTML = `
            <img class="nd-wait-avatar" src="${getAnimalPortrait(f.animal)}" alt="${escapeHtml(animal.name)}">
            <div class="nd-wait-info">
              <div class="nd-wait-name">${isSlotHost ? "👑 " : ""}${escapeHtml(f.name)}${isMe ? " (Bạn)" : ""}</div>
              <div class="nd-wait-sub">${escapeHtml(animal.name)} · ${escapeHtml(weapon.icon)} ${escapeHtml(weapon.name)} · ${slotLabel(sIdx)}</div>
            </div>
          `;
          if (!isMe) {
            const swapBtn = document.createElement("button");
            swapBtn.type = "button";
            swapBtn.className = "nd-wait-swap-btn";
            swapBtn.textContent = "⇄ Đổi chỗ";
            swapBtn.title = `Đổi vị trí với ${f.name}`;
            swapBtn.addEventListener("click", () => switchLanSlot(sIdx));
            card.appendChild(swapBtn);
          }
          colEl.appendChild(card);
        } else {
          const emptyBtn = document.createElement("button");
          emptyBtn.type = "button";
          emptyBtn.className = "nd-wait-slot is-empty";
          emptyBtn.textContent = `+ Vào ${col.team === 0 ? "Đội Trái" : "Đội Phải"} (${slotLabel(sIdx)})`;
          emptyBtn.addEventListener("click", () => switchLanSlot(sIdx));
          colEl.appendChild(emptyBtn);
        }
      }
      rosterEl.appendChild(colEl);
    }

    const startBtn = $("btn-wait-start");
    if (startBtn) {
      if (isHost) {
        startBtn.disabled = !isFull;
        startBtn.textContent = isFull
          ? "▶ BẮT ĐẦU TRẬN ĐẤU!"
          : `⏳ Chờ đủ người (${joined.length}/${maxP})…`;
      } else {
        startBtn.disabled = true;
        startBtn.textContent = isFull
          ? "⏳ Chờ chủ phòng bấm Bắt đầu…"
          : `⏳ Chờ đủ người (${joined.length}/${maxP})…`;
      }
    }
  }

  function applyLanState(st) {
    if (!st) return;
    const wasSudden = game.suddenDeath;
    game.teamSize = st.team_size || 1;
    game.phase = st.phase;
    game.hostId = st.host_id || "";
    game.turnSlot = st.turn_slot;
    game.wind = st.wind;
    game.round = st.round;
    game.turnCount = st.turn_count || 0;
    game.suddenDeath = !!st.sudden_death;
    game.wallTopY = typeof st.wall_top_y === "number" ? st.wall_top_y : FENCE_TOP_Y_INIT;
    game.balloon = st.balloon || null;
    game.ring = st.ring || null;
    game.teamWins = st.team_wins || [0, 0];
    if (Array.isArray(st.team_skills) && st.team_skills.length === 2) {
      game.teamSkills = st.team_skills.map((s) => ({ ...s }));
    }
    game.winnerTeam = st.winner_team;
    game.awards = Array.isArray(st.awards) ? st.awards : [];
    game.selectedSkill = "normal";
    game.moveFuel = 100;

    if (!wasSudden && game.suddenDeath) {
      spawnSkillBanner("🔥 GIỜ TỬ THẦN! SÁT THƯƠNG ×1.5!!", "#fef08a", "#991b1b");
    }

    const prevMap = new Map(game.fighters.filter(Boolean).map((f) => [f.id || f.slot, f]));
    game.fighters = (st.fighters || []).map((fv) => {
      if (!fv) return null;
      const old = prevMap.get(fv.id || fv.slot);
      return {
        ...fv,
        isBot: false,
        mood: old ? old.mood : "idle",
        moodTimer: old ? old.moodTimer : 0,
        walkAnim: 0,
        hitFlash: old ? (old.hitFlash || 0) : 0,
        throwAnim: old ? (old.throwAnim || 0) : 0,
        prevPower: old ? old.prevPower : null,
      };
    });

    if (game.myPlayerId) {
      const me = game.fighters.find((f) => f && f.id === game.myPlayerId);
      if (me) {
        game.mySlot = me.slot;
        game.myTeam = me.team;
      }
    }

    $("nd-room-badge").textContent = `🌐 ${game.teamSize}v${game.teamSize} · Phòng ${game.roomId}`;
    if (game.phase === "waiting") {
      renderWaitingRoom();
      $("nd-waiting-overlay").classList.remove("is-hidden");
    } else {
      $("nd-waiting-overlay").classList.add("is-hidden");
    }

    if (game.phase === "finished") {
      showFinishOverlay();
    } else {
      $("nd-finish-overlay").classList.add("is-hidden");
    }
    updateHud();
  }

  function openLanSse() {
    closeSse();
    const url = `${API_BASE}/nemda/events?room=${encodeURIComponent(game.roomId)}&token=${encodeURIComponent(game.token)}`;
    const es = new EventSource(url);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "state") {
          applyLanState(msg.state);
        } else if (msg.type === "move") {
          const f = game.fighters[msg.slot];
          if (f && msg.slot !== game.mySlot) {
            f.x = msg.x;
            f.walkAnim = 0.25;
          }
        } else if (msg.type === "throw") {
          const shooter = game.fighters[msg.slot];
          if (shooter) {
            shooter.x = msg.from_x;
            shooter.prevPower = msg.power;
          }
          launchProjectiles(msg.slot, msg.team, msg.from_x, msg.weapon, msg.power, msg.angle, msg.skill, msg.wind, msg.shots, msg.next_state);
        } else if (msg.type === "heal") {
          playSfx("heal");
          const teamMembers = game.teamSize >= 2
            ? game.fighters.filter((x) => x && x.team === msg.team && x.hp > 0)
            : [game.fighters[msg.slot]].filter(Boolean);
          spawnSkillBanner(
            game.teamSize >= 2 ? `💚 HỒI ĐỘI +${msg.amount} HP CẢ 2 NGƯỜI!` : `💚 HỒI MÁU +${msg.amount} HP!`,
            "#4ade80",
            "#14532d"
          );
          for (const tm of teamMembers) {
            spawnShockwave(tm.x, CHAR_BODY_Y, "#4ade80", 72);
            spawnPopup(tm.x, CHAR_HEAD_Y - 24, `💚 +${msg.amount} HP`, "#4ade80");
            spawnParticles(tm.x, CHAR_BODY_Y, "#4ade80", 20, "star");
          }
          applyLanState(msg.next_state);
        } else if (msg.type === "emote") {
          const f = game.fighters[msg.slot];
          if (f) showSpeechBubble(f.slot, `${msg.emoji} ${msg.text}`, msg.voice_id);
        } else if (msg.type === "left") {
          showToast(`${msg.name || "Một người chơi"} đã rời phòng!`);
          applyLanState(msg.state);
        }
      } catch (_) {}
    };
    game.es = es;
  }

  // ---------------------------------------------------------------------------
  // Movement (Left / Right clamped strictly between screen edge & center wall)
  // ---------------------------------------------------------------------------
  const moveKeys = { left: false, right: false };
  const angleKeys = { up: false, down: false };

  function syncMoveLan(x) {
    if (game.mode !== "lan") return;
    const now = performance.now();
    if (now - game.lastMoveSyncAt < 140) return;
    game.lastMoveSyncAt = now;
    fetch(`${API_BASE}/nemda/action/move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: game.roomId, token: game.token, x }),
    }).catch(() => {});
  }

  function stepMoveFighter(dt) {
    if (!canHumanControlNow() || game.charging) return;
    const dir = (moveKeys.right ? 1 : 0) - (moveKeys.left ? 1 : 0);
    if (dir === 0 || game.moveFuel <= 0) return;
    const f = getActiveFighter();
    if (!f) return;
    const speed = 155; // px per sec
    const nextX = clampXForTeam(f.team, f.x + dir * speed * dt);
    const moved = Math.abs(nextX - f.x);
    if (moved > 0.05) {
      f.x = nextX;
      f.walkAnim = 0.24;
      const anim = ensureFighterSpring(f);
      anim.walkDir = dir;
      game.moveFuel = Math.max(0, game.moveFuel - moved * 0.55);
      if (anim.stepDustCd <= 0) {
        anim.stepDustCd = 0.14;
        for (let d = 0; d < 2; d++) {
          particles.push({
            x: f.x - dir * 10 + (Math.random() - 0.5) * 10,
            y: GROUND_Y - 1,
            vx: -dir * (24 + Math.random() * 34),
            vy: -14 - Math.random() * 24,
            r: 4 + Math.random() * 3.5,
            color: "#d6c3a5",
            shape: "smoke",
            life: 0.38,
            maxLife: 0.38,
          });
        }
        playSfx("step");
      }
      $("nd-fuel-fill").style.width = `${Math.max(0, Math.round(game.moveFuel))}%`;
      syncMoveLan(f.x);
    }
  }

  // ---------------------------------------------------------------------------
  // Throwing, Projectiles & Impact Effects
  // ---------------------------------------------------------------------------
  function executeThrow(power) {
    const f = getActiveFighter();
    if (!f || game.phase !== "playing") return;
    const skill = game.selectedSkill;
    const clampedP = Math.max(0.06, Math.min(1, power));
    f.prevPower = clampedP;

    if (game.mode === "lan") {
      game.phase = "animating";
      fetch(`${API_BASE}/nemda/action/throw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          room_id: game.roomId,
          token: game.token,
          power: clampedP,
          angle: game.angle,
          from_x: f.x,
          skill,
        }),
      }).catch(() => { game.phase = "playing"; });
      return;
    }

    // Consume from SHARED team skill pool offline!
    const ts = game.teamSkills[f.team];
    let effSkill = "normal";
    if (skill !== "normal" && ts && ts[skill] > 0) {
      ts[skill] -= 1;
      effSkill = skill;
    }
    game.selectedSkill = "normal";

    const targets = game.fighters
      .filter((t) => t && t.team !== f.team && t.hp > 0)
      .map((t) => ({ slot: t.slot, x: t.x }));

    let shots;
    if (effSkill === "double") {
      const s1 = simulateShotLocal(f.team, f.x, clampedP, game.angle, game.wind, "double", targets);
      const env2 = {
        wallTopY: s1.wall_chipped ? Math.min(FENCE_TOP_Y_MIN, game.wallTopY + 18) : game.wallTopY,
        suddenDeath: game.suddenDeath,
        balloon: s1.balloon_popped ? null : game.balloon,
        ring: game.ring,
      };
      const s2 = simulateShotLocal(f.team, f.x, Math.min(1, clampedP + 0.045), Math.min(85, game.angle + 2.5), game.wind, "double", targets, env2);
      shots = [s1, s2];
    } else {
      shots = [simulateShotLocal(f.team, f.x, clampedP, game.angle, game.wind, effSkill, targets)];
    }

    launchProjectiles(f.slot, f.team, f.x, f.weapon, clampedP, game.angle, effSkill, game.wind, shots, null);
  }

  function executeHeal() {
    const f = getActiveFighter();
    const ts = f ? game.teamSkills[f.team] : null;
    if (!f || !canHumanControlNow() || !ts || ts.heal <= 0) return;
    if (game.mode === "lan") {
      fetch(`${API_BASE}/nemda/action/heal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: game.roomId, token: game.token }),
      }).catch(() => {});
      return;
    }
    ts.heal -= 1;
    const healAmt = game.teamSize >= 2 ? HEAL_TEAM_2V2 : HEAL_SOLO;
    const recipients = game.teamSize >= 2
      ? game.fighters.filter((x) => x && x.team === f.team && x.hp > 0)
      : [f];
    playSfx("heal");
    spawnSkillBanner(
      game.teamSize >= 2 ? `💚 HỒI ĐỘI +${healAmt} HP CẢ 2 NGƯỜI!` : `💚 HỒI MÁU +${healAmt} HP!`,
      "#4ade80",
      "#14532d"
    );
    for (const r of recipients) {
      const before = r.hp;
      r.hp = Math.min(MAX_HP, r.hp + healAmt);
      const actual = r.hp - before;
      spawnShockwave(r.x, CHAR_BODY_Y, "#4ade80", 72);
      spawnPopup(r.x, CHAR_HEAD_Y - 26, `💚 +${actual} HP`, "#4ade80");
      spawnParticles(r.x, CHAR_BODY_Y, "#4ade80", 22, "star");
      spawnParticles(r.x, CHAR_BODY_Y - 18, "#bbf7d0", 12, "circle");
    }
    advanceOfflineTurn();
  }

  function launchProjectiles(slot, team, fromX, weapon, power, angle, skill, wind, shots, lanNextState) {
    game.phase = "animating";
    pendingNextState = lanNextState;
    activeProjectiles = [];

    const shooter = game.fighters[slot];
    if (shooter) {
      shooter.throwAnim = 0.34;
      impulseFighterThrow(shooter, angle, power);
      spawnShockwave(fromX + (team === 0 ? 18 : -18), LAUNCH_Y + 6, skill === "bomb" ? "#ef4444" : skill === "heavy" ? "#f97316" : "#fde047", 42);
      if (skill === "double") spawnSkillBanner("⚡ KÍCH HOẠT: ×2 NÉM ĐÔI!!", "#38bdf8", "#0c4a6e");
      else if (skill === "heavy") spawnSkillBanner("🔥 KÍCH HOẠT: CỠ ĐẠI SIÊU NẶNG!!", "#fb923c", "#7c2d12");
      else if (skill === "bomb") spawnSkillBanner("💣 KÍCH HOẠT: BOM NỔ XUYÊN TƯỜNG!!", "#f87171", "#7f1d1d");
      else if (angle >= 74.5) spawnSkillBanner("☄️ SIÊU CAO GUNNY (+20% DMG)!!", "#fef08a", "#9a3412");
    }

    const dir = team === 0 ? 1 : -1;
    shots.forEach((outcome, idx) => {
      const p = idx === 0 ? power : Math.min(1, power + 0.045);
      const a = idx === 0 ? angle : Math.min(85, angle + 2.5);
      const rad = (a * Math.PI) / 180;
      const speed = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * p;
      activeProjectiles.push({
        slot,
        team,
        weapon,
        skill,
        x: fromX + dir * LAUNCH_OFFSET_X,
        y: LAUNCH_Y,
        vx: dir * speed * Math.cos(rad),
        vy: -speed * Math.sin(rad),
        windAx: wind * WIND_ACCEL_PER_LEVEL,
        rot: 0,
        delay: idx * 0.28,
        launched: false,
        done: false,
        balloonHitVisual: false,
        ringHitVisual: false,
        highAngle: a >= 74.5,
        trail: [],
        outcome,
      });
    });
    updateHud();
  }

  function applyBalloonRewardVisual(proj, kind) {
    const labels = {
      bomb: "🎈 +1 BOM NỔ CHO ĐỘI!",
      double: "🎈 +1 NÉM ĐÔI CHO ĐỘI!",
      heavy: "🎈 +1 CỠ ĐẠI CHO ĐỘI!",
      heal: "🎈 HỒI NGAY +50 HP!",
      trap: "☠️ BẪY NỔ! SÉT ĐÁNH ĐỐI THỦ -20 HP!",
    };
    const bx = game.balloon ? game.balloon.x : proj.x;
    const by = game.balloon ? game.balloon.y : proj.y;
    playSfx("pop");
    spawnShockwave(bx, by, "#fde047", 68);
    spawnParticles(bx, by, "#fde047", 18, "star");
    spawnParticles(bx, by, "#fb7185", 14, "circle");
    spawnSkillBanner(labels[kind] || "🎈 TRÚNG HÒM QUÀ!", "#fef08a", "#6d28d9");
    game.balloon = null;

    if (game.mode !== "lan") {
      const shooter = game.fighters[proj.slot];
      const ts = game.teamSkills[proj.team];
      if (shooter && shooter.stats) shooter.stats.balloons += 1;
      if (kind === "bomb" && ts) ts.bomb += 1;
      else if (kind === "double" && ts) ts.double += 1;
      else if (kind === "heavy" && ts) ts.heavy += 1;
      else if (kind === "heal" && shooter) {
        shooter.hp = Math.min(MAX_HP, shooter.hp + BALLOON_HEAL);
        spawnPopup(shooter.x, CHAR_HEAD_Y - 26, `💚 +${BALLOON_HEAL} HP`, "#4ade80");
      } else if (kind === "trap") {
        const enemy = game.fighters.find((x) => x && x.team !== proj.team && x.hp > 0);
        if (enemy) {
          enemy.hp = Math.max(0, enemy.hp - 20);
          enemy.hitFlash = 1.0;
          enemy.mood = "dizzy";
          enemy.moodTimer = 2.0;
          if (enemy.stats) enemy.stats.damage_taken += 20;
          if (shooter && shooter.stats) shooter.stats.damage_dealt += 20;
          spawnShockwave(enemy.x, CHAR_HEAD_Y, "#a855f7", 75);
          spawnPopup(enemy.x, CHAR_HEAD_Y - 38, "⚡ -20 HP!", "#c084fc");
        }
      }
      updateHud();
    }
  }

  function resolveProjectileImpact(proj) {
    const out = proj.outcome;
    const wMeta = getWeapon(proj.weapon);
    const shooter = game.fighters[proj.slot];

    // If balloon was popped in outcome but visual hadn't fired yet
    if (out.balloon_popped && !proj.balloonHitVisual) {
      proj.balloonHitVisual = true;
      applyBalloonRewardVisual(proj, out.balloon_popped);
    }

    // Destructible Brick Wall crumbling!
    if (out.wall_chipped) {
      const chip = proj.skill === "bomb" ? 54 : proj.skill === "heavy" ? 36 : 18;
      if (game.mode !== "lan") {
        game.wallTopY = Math.min(FENCE_TOP_Y_MIN, game.wallTopY + chip);
        if (shooter && shooter.stats) shooter.stats.wall_hits += 1;
      }
      spawnParticles(out.impact_x, out.impact_y, "#c2410c", 18, "circle");
      spawnParticles(out.impact_x, out.impact_y, "#9a3412", 12, "star");
      spawnParticles(out.impact_x, out.impact_y, "#e2e8f0", 10, "smoke");
      spawnPopup(FENCE_X, Math.max(80, game.wallTopY - 26), "🧱 SẬP TƯỜNG!", "#fed7aa");
    }

    if (proj.skill === "bomb") {
      playSfx("bomb");
      hitstopTime = 0.07;
      triggerShake(0.42, 11);
      triggerCameraFocus(out.impact_x, out.impact_y, 1.07, 0.36);
      triggerScreenFlash("#ffedd5", 0.38);
      spawnGroundDecal(out.impact_x, Math.min(GROUND_Y + 2, out.impact_y + 6), 44, "scorch");
      spawnShockwave(out.impact_x, out.impact_y, "#f97316", 118);
      spawnShockwave(out.impact_x, out.impact_y, "#fde047", 78);
      spawnImpactBurst(out.impact_x, out.impact_y, "BÙM!!", "#fef08a", "#ea580c", 54);
      spawnParticles(out.impact_x, out.impact_y, "#f97316", 28, "star");
      spawnParticles(out.impact_x, out.impact_y, "#fde047", 20, "circle");
      spawnParticles(out.impact_x, out.impact_y, "#64748b", 22, "smoke");
    } else {
      // Spawn tumbling 3D weapon bounce debris after impact (instead of vanishing abruptly!)
      spawnBouncingDebris(proj, out.hit_kind);
      if (out.hit_kind === "ground" || out.impact_y >= GROUND_Y - 18) {
        spawnGroundDecal(out.impact_x, GROUND_Y + 2, proj.skill === "heavy" ? 30 : 20, "dust");
      }
    }

    if (out.hits && out.hits.length > 0) {
      let anyHead = false;
      const impactDir = proj.vx >= 0 ? 1 : -1;
      for (const h of out.hits) {
        const tgt = game.fighters[h.slot];
        if (!tgt) continue;
        if (game.mode !== "lan") {
          tgt.hp = Math.max(0, tgt.hp - h.damage);
          if (tgt.stats) tgt.stats.damage_taken += h.damage;
          if (shooter && shooter.stats) {
            shooter.stats.damage_dealt += h.damage;
            if (h.hit_kind === "head") shooter.stats.headshots += 1;
          }
        }
        tgt.hitFlash = 1.0;
        impulseFighterHit(tgt, impactDir, h.hit_kind === "head", proj.skill === "bomb");
        const weaponTag = out.high_angle
          ? "SIÊU CAO!"
          : proj.weapon === "pan" ? "BOONG!!"
          : proj.weapon === "duck" ? "QUẠC!!"
          : proj.weapon === "banana" ? "TRƯỢT VỎ!!"
          : proj.weapon === "bat" ? "TUNG TUNG!!"
          : proj.weapon === "rainbow" ? "CHÓI CẦU VỒNG!!"
          : proj.weapon === "bamboo" ? "BỐP TRÚC!!"
          : proj.weapon === "sharkfin" ? "CHÉM VI!!"
          : proj.weapon === "meat" ? "NGON QUÁ!!"
          : proj.weapon === "letter" ? "THƯ TỚI!!"
          : proj.weapon === "freshfish" ? "TÁT CÁ!!"
          : proj.weapon === "diamond" ? "CHÓI LÓA!"
          : proj.weapon === "gold" ? "KENG!!" : "BỘP!";
        if (h.hit_kind === "head") {
          anyHead = true;
          tgt.mood = "ko";
          tgt.moodTimer = 2.8;
          if (proj.skill !== "bomb") spawnImpactBurst(tgt.x, CHAR_HEAD_Y - 12, weaponTag, "#fef08a", "#ef4444", 46);
          spawnPopup(tgt.x, CHAR_HEAD_Y - 48, `VỠ ĐẦU! -${h.damage}`, "#ef4444");
          spawnShockwave(tgt.x, CHAR_HEAD_Y, "#ef4444", 82);
        } else {
          tgt.mood = "dizzy";
          tgt.moodTimer = 2.4;
          if (proj.skill !== "bomb") spawnImpactBurst(tgt.x, CHAR_BODY_Y - 10, weaponTag, "#ffffff", "#f97316", 34);
          spawnPopup(tgt.x, CHAR_HEAD_Y - 30, `-${h.damage} HP`, "#fb923c");
          spawnShockwave(tgt.x, CHAR_BODY_Y, "#fb923c", 58);
        }
        const pCol = proj.weapon === "diamond" ? "#38bdf8" : proj.weapon === "gold" ? "#facc15" : "#fb7185";
        spawnParticles(out.impact_x, out.impact_y, pCol, 22, "star");
        spawnParticles(out.impact_x, out.impact_y, "#fef08a", 10, "circle");
      }

      if (anyHead) {
        hitstopTime = Math.max(hitstopTime, 0.062);
        triggerCameraFocus(out.impact_x, out.impact_y, 1.06, 0.34);
        triggerScreenFlash("#ffffff", 0.28);
        playSfx("headshot");
        if (wMeta.sfx !== "hit") setTimeout(() => playSfx(wMeta.sfx), 60);
        triggerShake(0.32, 9.5);
      } else {
        hitstopTime = Math.max(hitstopTime, 0.036);
        triggerCameraFocus(out.impact_x, out.impact_y, 1.03, 0.22);
        playSfx(wMeta.sfx || "hit");
        setTimeout(() => playSfx("dizzy"), 110);
        triggerShake(0.20, 6);
      }
    } else {
      if (game.mode !== "lan" && shooter && shooter.stats && !out.balloon_popped) {
        shooter.stats.misses += 1;
      }
      playSfx(out.hit_kind === "fence" ? "fence" : "ground");
      spawnShockwave(out.impact_x, out.impact_y, "#e2e8f0", 36);
      spawnParticles(out.impact_x, out.impact_y, out.hit_kind === "fence" ? "#ea580c" : "#d6c3a5", 16, "smoke");
      const enemies = game.fighters.filter((f) => f && f.team !== proj.team && f.hp > 0);
      enemies.forEach((e, i) => {
        e.mood = "laugh";
        e.moodTimer = 2.0;
        if (i === 0) {
          playSfx(e.team === 0 ? "laugh_0" : "laugh_1");
          const quips = ["Haha hụt rồi!", "Gió thổi bay rồi!", "Núp tường cũng hụt!", "Chưa tới đâu!"];
          showSpeechBubble(e.slot, `😜 ${quips[Math.floor(Math.random() * quips.length)]}`);
        }
      });
    }
  }

  function computeOfflineAwards() {
    const list = [];
    const fs = game.fighters.filter(Boolean);
    if (!fs.length) return list;
    const byMax = (fn) => fs.reduce((best, cur) => (fn(cur) > fn(best) ? cur : best), fs[0]);

    const mvp = byMax((f) => (f.stats ? f.stats.damage_dealt : 0));
    if (mvp.stats && mvp.stats.damage_dealt > 0) {
      list.push({ icon: "🎯", title: "Thiện Xạ", player: mvp.name, detail: `${mvp.stats.damage_dealt} DMG (${mvp.stats.headshots} vỡ đầu)` });
    }
    const tank = byMax((f) => (f.stats ? f.stats.damage_taken : 0));
    if (tank.stats && tank.stats.damage_taken > 0) {
      list.push({ icon: "🩹", title: "Bao Cát Của Team", player: tank.name, detail: `Ăn ${tank.stats.damage_taken} sát thương` });
    }
    const waller = byMax((f) => (f.stats ? f.stats.wall_hits : 0));
    if (waller.stats && waller.stats.wall_hits > 0) {
      list.push({ icon: "🧱", title: "Vua Đập Tường", player: waller.name, detail: `${waller.stats.wall_hits} phát đụng tường` });
    }
    const misser = byMax((f) => (f.stats ? f.stats.misses : 0));
    if (misser.stats && misser.stats.misses >= 2) {
      list.push({ icon: "💨", title: "Thánh Ném Hụt", player: misser.name, detail: `${misser.stats.misses} cú hụt gió` });
    }
    const hunter = byMax((f) => (f.stats ? f.stats.balloons : 0));
    if (hunter.stats && hunter.stats.balloons > 0) {
      list.push({ icon: "🎈", title: "Săn Quà Siêu Đỉnh", player: hunter.name, detail: `Bắn ${hunter.stats.balloons} bóng bay` });
    }
    return list;
  }

  function finishAnimationSequence() {
    if (game.mode === "lan" && pendingNextState) {
      const st = pendingNextState;
      pendingNextState = null;
      applyLanState(st);
      return;
    }
    advanceOfflineTurn();
  }

  function advanceOfflineTurn() {
    const active = getActiveFighter();
    const enemyTeam = active && active.team === 0 ? 1 : 0;
    if (!teamHasAlive(enemyTeam)) {
      game.phase = "finished";
      game.winnerTeam = active ? active.team : 0;
      game.teamWins[game.winnerTeam] += 1;
      game.awards = computeOfflineAwards();
      playSfx("win");
      updateHud();
      showFinishOverlay();
      return;
    }
    game.turnCount += 1;
    const wasSudden = game.suddenDeath;
    game.suddenDeath = game.turnCount >= SUDDEN_DEATH_TURN;
    if (!wasSudden && game.suddenDeath) {
      spawnSkillBanner("🔥 GIỜ TỬ THẦN! SÁT THƯƠNG ×1.5!!", "#fef08a", "#991b1b");
    }

    // Spawn Sky Supply Balloon every 2 turns & Golden Power Ring on odd turns >= 3!
    if (!game.balloon && game.turnCount >= 1 && game.turnCount % 2 === 0) {
      const kinds = ["bomb", "double", "heavy", "heal", "trap"];
      game.balloon = {
        x: 310 + Math.floor(Math.random() * 340),
        y: 112 + Math.floor(Math.random() * 92),
        kind: kinds[Math.floor(Math.random() * kinds.length)],
      };
    }
    if (game.turnCount >= 3 && game.turnCount % 2 === 1) {
      game.ring = {
        x: 410 + Math.floor(Math.random() * 145),
        y: 118 + Math.floor(Math.random() * 78),
        r: 34,
      };
    } else if (game.turnCount % 4 === 0) {
      game.ring = null;
    }

    game.phase = "playing";
    game.turnSlot = nextAliveSlot(game.turnSlot);
    const maxW = game.suddenDeath ? 7 : 6;
    game.wind = Math.floor(Math.random() * (maxW * 2 + 1)) - maxW;
    game.moveFuel = 100;
    game.selectedSkill = "normal";
    updateHud();
    maybeScheduleBotTurn();
  }

  function showFinishOverlay() {
    const winTeam = game.winnerTeam;
    const isMyWin = game.mode === "lan" ? winTeam === game.myTeam : winTeam === 0;
    $("nd-finish-icon").textContent = isMyWin ? "🏆" : "😵";
    $("nd-finish-title").textContent = winTeam === 0 ? "ĐỘI TRÁI CHIẾN THẮNG!" : "ĐỘI PHẢI CHIẾN THẮNG!";
    $("nd-finish-sub").textContent = `Tỷ số hiện tại: ${game.teamWins[0]} - ${game.teamWins[1]} · Bấm Đấu ván mới để phục thù!`;

    const awardsEl = $("nd-finish-awards");
    if (awardsEl) {
      const aw = game.awards || [];
      awardsEl.innerHTML = aw.map((a) => `
        <div class="nd-award-pill">
          <span class="nd-award-ico">${escapeHtml(a.icon)}</span>
          <div class="nd-award-body">
            <span class="nd-award-title">${escapeHtml(a.title)}</span>
            <span class="nd-award-player">${escapeHtml(a.player)}</span>
            <span class="nd-award-detail">${escapeHtml(a.detail)}</span>
          </div>
        </div>
      `).join("");
    }

    const switchTeamBtn = $("btn-finish-switch-team");
    if (switchTeamBtn) {
      const canSwitch = game.mode === "lan" && game.myPlayerId && game.myPlayerId === game.hostId;
      switchTeamBtn.classList.toggle("is-hidden", !canSwitch);
    }

    $("nd-finish-overlay").classList.remove("is-hidden");
    spawnConfetti();
  }

  // ---------------------------------------------------------------------------
  // Smart Bot AI (Works for both Enemy Bots AND Ally Teammate Bot in 2v2!)
  // ---------------------------------------------------------------------------
  function maybeScheduleBotTurn() {
    clearTimeout(aiTimer);
    if (game.mode !== "ai" || game.phase !== "playing") return;
    const bot = getActiveFighter();
    if (!bot || !bot.isBot || bot.hp <= 0) return;

    aiTimer = setTimeout(() => {
      if (game.phase !== "playing") return;
      const stepDelta = (Math.random() - 0.5) * 70;
      bot.x = clampXForTeam(bot.team, bot.x + stepDelta);
      bot.walkAnim = 0.25;

      const ts = game.teamSkills[bot.team];
      // Team heal if low HP
      if (bot.hp <= 110 && ts && ts.heal > 0 && Math.random() < 0.65) {
        ts.heal -= 1;
        const healAmt = game.teamSize >= 2 ? HEAL_TEAM_2V2 : HEAL_SOLO;
        const recipients = game.teamSize >= 2
          ? game.fighters.filter((x) => x && x.team === bot.team && x.hp > 0)
          : [bot];
        playSfx("heal");
        for (const r of recipients) {
          const before = r.hp;
          r.hp = Math.min(MAX_HP, r.hp + healAmt);
          spawnPopup(r.x, CHAR_HEAD_Y - 26, `💚 +${r.hp - before} HP`, "#4ade80");
          spawnParticles(r.x, CHAR_BODY_Y, "#4ade80", 18, "star");
        }
        advanceOfflineTurn();
        return;
      }

      const targets = game.fighters
        .filter((t) => t && t.team !== bot.team && t.hp > 0)
        .map((t) => ({ slot: t.slot, x: t.x }));
      // If any opponent is close to wall, bot tries High-Angle Siêu Cao (75-82°)!
      const anyNearWall = targets.some((t) => Math.abs(t.x - FENCE_X) < 160);
      const chosenAngle = anyNearWall
        ? (75 + Math.floor(Math.random() * 8))
        : (48 + Math.floor(Math.random() * 14));
      let bestP = 0.58;
      let bestDist = 9999;

      for (let p = 0.14; p <= 0.96; p += 0.025) {
        const res = simulateShotLocal(bot.team, bot.x, p, chosenAngle, game.wind, "normal", targets);
        if (res.hits.length > 0) {
          bestP = p;
          bestDist = 0;
          break;
        }
        for (const t of targets) {
          const d = Math.abs(res.impact_x - t.x);
          if (d < bestDist) { bestDist = d; bestP = p; }
        }
      }

      const jitter = game.diff === "easy" ? 0.14 : game.diff === "hard" ? 0.025 : 0.065;
      const finalP = Math.max(0.1, Math.min(0.98, bestP + (Math.random() - 0.5) * jitter));

      let sk = "normal";
      if (ts && Math.random() < 0.35) {
        if (ts.bomb > 0) sk = "bomb";
        else if (ts.heavy > 0) sk = "heavy";
        else if (ts.double > 0) sk = "double";
      }
      game.angle = chosenAngle;
      game.selectedSkill = sk;
      // Visible AI wind-up: bot raises its 3D throwing arm & weapon overhead for 420ms before whipping!
      const botAnim = ensureFighterSpring(bot);
      botAnim.botCharge = Math.max(0.45, Math.min(1, finalP));
      updateHud();
      aiTimer = setTimeout(() => {
        if (game.phase !== "playing") return;
        botAnim.botCharge = 0;
        executeThrow(finalP);
      }, 420);
    }, 520);
  }

  // ---------------------------------------------------------------------------
  // Particles, Shockwaves, Starbursts, Skill Banners, Popups & Speech Bubbles
  // ---------------------------------------------------------------------------
  function triggerShake(dur, mag) {
    shakeTime = Math.max(shakeTime, dur);
    shakeMag = Math.max(shakeMag, mag);
    shakePhase = 0;
  }
  function triggerCameraFocus(x, y, zoom, holdSec) {
    cam.fx = Math.max(180, Math.min(W - 180, x));
    cam.fy = Math.max(160, Math.min(H - 120, y));
    cam.targetZoom = Math.max(cam.targetZoom, zoom || 1.05);
    cam.hold = Math.max(cam.hold, holdSec || 0.28);
  }
  function spawnBouncingDebris(proj, hitKind) {
    const out = proj.outcome;
    const isWall = hitKind === "fence";
    const vx = isWall ? -proj.vx * 0.34 : proj.vx * 0.24 + (Math.random() - 0.5) * 90;
    const vy = isWall ? -120 - Math.random() * 80 : -Math.max(150, Math.min(290, Math.abs(proj.vy) * 0.36));
    bouncingDebris.push({
      x: out.impact_x,
      y: Math.min(GROUND_Y - 12, out.impact_y),
      vx,
      vy,
      rot: proj.rot,
      vrot: (vx >= 0 ? 1 : -1) * (9 + Math.random() * 7),
      weapon: proj.weapon,
      isHeavy: proj.skill === "heavy",
      bounces: 0,
      life: 1.55,
      maxLife: 1.55,
    });
  }
  function spawnGroundDecal(x, y, r, kind) {
    groundDecals.push({ x, y, r: r || 24, kind: kind || "dust", life: 12.0, maxLife: 12.0 });
    if (groundDecals.length > 10) groundDecals.shift();
  }
  function triggerScreenFlash(color, strength) { screenFlashColor = color || "#ffffff"; screenFlash = Math.max(screenFlash, strength || 0.35); }
  function spawnShockwave(x, y, color, maxR) {
    shockwaves.push({ x, y, color, r: 8, maxR: maxR || 70, life: 0.42, maxLife: 0.42 });
  }
  function spawnImpactBurst(x, y, text, fill, stroke, radius) {
    impactBursts.push({ x, y, text, fill, stroke, radius: radius || 42, life: 0.72, maxLife: 0.72 });
  }
  function spawnSkillBanner(text, color, bg) {
    skillBanners = [{ text, color, bg, life: 1.55, maxLife: 1.55 }];
  }
  function spawnParticles(x, y, color, count, shape) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = shape === "smoke" ? (25 + Math.random() * 90) : (55 + Math.random() * 220);
      particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (shape === "smoke" ? 50 : 75),
        r: shape === "smoke" ? (6 + Math.random() * 8) : (3 + Math.random() * 4.8),
        color,
        shape: shape || "circle",
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        life: 0.48 + Math.random() * 0.45,
        maxLife: 0.93,
      });
    }
  }
  function spawnConfetti() {
    const cols = ["#fde047", "#fb7185", "#38bdf8", "#4ade80", "#f97316", "#c084fc"];
    for (let i = 0; i < 65; i++) {
      particles.push({
        x: W * (0.15 + Math.random() * 0.7),
        y: 60 + Math.random() * 90,
        vx: (Math.random() - 0.5) * 280,
        vy: -140 - Math.random() * 190,
        r: 5 + Math.random() * 4,
        color: cols[i % cols.length],
        shape: "star",
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 12,
        life: 1.6 + Math.random() * 1.1,
        maxLife: 2.7,
      });
    }
  }
  function spawnPopup(x, y, text, color) {
    popups.push({ x, y, text, color, life: 1.55, maxLife: 1.55 });
  }
  function showSpeechBubble(slot, text, voiceId) {
    speechBubbles = speechBubbles.filter((b) => b.slot !== slot);
    speechBubbles.push({ slot, text, life: 2.5 });
    playVoiceTaunt(voiceId);
  }

  // ---------------------------------------------------------------------------
  // Input Handling: Gunny Loop Charge + Marker + Arrow Keys (<- -> Move, ↑ ↓ Angle)
  // ---------------------------------------------------------------------------
  function startCharging() {
    if (!canHumanControlNow() || game.charging) return;
    game.charging = true;
    game.chargePower = 0.04;
    game.chargeDir = 1;
    game.markerPinged = false;
    startChargeAudio();
    updatePowerBarVisual();
  }

  function releaseChargeAndThrow() {
    if (!game.charging) return;
    const p = game.chargePower;
    game.charging = false;
    game.chargePower = 0;
    stopChargeAudio();
    updatePowerBarVisual();
    executeThrow(p);
  }

  function setGunnyMarkerFromClientX(clientX) {
    const rect = $("nd-power-track").getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0.02, Math.min(0.99, (clientX - rect.left) / rect.width));
    game.markerPower = Math.round(ratio * 100) / 100;
    playSfx("marker");
    updateHud();
  }

  // Power Track: Quick click sets Gunny Marker; holding > 220ms charges & throws!
  let trackPressTimer = null;
  let trackDownX = 0;
  let trackStartedCharge = false;
  const powerTrack = $("nd-power-track");

  powerTrack.addEventListener("pointerdown", (ev) => {
    if (ev.button === 2) {
      ev.preventDefault();
      setGunnyMarkerFromClientX(ev.clientX);
      return;
    }
    ev.preventDefault();
    trackDownX = ev.clientX;
    trackStartedCharge = false;
    clearTimeout(trackPressTimer);
    trackPressTimer = setTimeout(() => {
      if (canHumanControlNow()) {
        trackStartedCharge = true;
        startCharging();
      }
    }, 220);
  });

  powerTrack.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    setGunnyMarkerFromClientX(ev.clientX);
  });

  window.addEventListener("pointerup", () => {
    if (trackPressTimer) {
      clearTimeout(trackPressTimer);
      trackPressTimer = null;
      if (!trackStartedCharge && trackDownX > 0) {
        setGunnyMarkerFromClientX(trackDownX);
      }
      trackDownX = 0;
      trackStartedCharge = false;
    }
    if (game.charging) releaseChargeAndThrow();
  });

  $("btn-clear-marker").addEventListener("click", (ev) => {
    ev.stopPropagation();
    game.markerPower = null;
    playSfx("click");
    updateHud();
  });

  // Canvas hold-to-charge directly on stage!
  canvas.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    if (!canHumanControlNow()) return;
    ev.preventDefault();
    startCharging();
  });

  // Keyboard: Space (charge loop & release), ← → / A D (move), ↑ ↓ / W S (angle)
  window.addEventListener("keydown", (ev) => {
    if (elArena.classList.contains("is-hidden")) return;
    if (document.activeElement && document.activeElement.tagName === "INPUT") return;

    if (ev.code === "Space") {
      ev.preventDefault();
      if (!ev.repeat) startCharging();
    } else if (ev.code === "ArrowLeft" || ev.code === "KeyA") {
      ev.preventDefault();
      moveKeys.left = true;
    } else if (ev.code === "ArrowRight" || ev.code === "KeyD") {
      ev.preventDefault();
      moveKeys.right = true;
    } else if (ev.code === "ArrowUp" || ev.code === "KeyW") {
      ev.preventDefault();
      angleKeys.up = true;
    } else if (ev.code === "ArrowDown" || ev.code === "KeyS") {
      ev.preventDefault();
      angleKeys.down = true;
    }
  });

  window.addEventListener("keyup", (ev) => {
    if (ev.code === "Space") {
      if (game.charging) { ev.preventDefault(); releaseChargeAndThrow(); }
    } else if (ev.code === "ArrowLeft" || ev.code === "KeyA") {
      moveKeys.left = false;
    } else if (ev.code === "ArrowRight" || ev.code === "KeyD") {
      moveKeys.right = false;
    } else if (ev.code === "ArrowUp" || ev.code === "KeyW") {
      angleKeys.up = false;
    } else if (ev.code === "ArrowDown" || ev.code === "KeyS") {
      angleKeys.down = false;
    }
  });

  // Touch / Mouse buttons for Move & Angle
  const bindHold = (el, onDown, onUp) => {
    el.addEventListener("pointerdown", (ev) => { ev.preventDefault(); onDown(); });
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onUp);
    el.addEventListener("pointercancel", onUp);
  };
  bindHold($("btn-move-left"), () => { moveKeys.left = true; }, () => { moveKeys.left = false; });
  bindHold($("btn-move-right"), () => { moveKeys.right = true; }, () => { moveKeys.right = false; });
  bindHold($("btn-angle-up"), () => { angleKeys.up = true; }, () => { angleKeys.up = false; });
  bindHold($("btn-angle-down"), () => { angleKeys.down = true; }, () => { angleKeys.down = false; });

  $("nd-angle-range").addEventListener("input", (ev) => {
    game.angle = Number(ev.target.value);
    const a = Math.round(game.angle);
    const el = $("nd-angle-val");
    el.textContent = a >= 75 ? `☄️${a}°` : `${a}°`;
    el.classList.toggle("is-high-angle", a >= 75);
  });

  // Both Teams' Top Shared Skill Buttons
  document.querySelectorAll(".nd-skill-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!canHumanControlNow()) return;
      const active = getActiveFighter();
      if (!active || Number(btn.dataset.team) !== active.team) return;
      const sk = btn.dataset.skill;
      if (sk === "heal") {
        executeHeal();
        return;
      }
      const ts = game.teamSkills[active.team];
      if (!ts || (ts[sk] || 0) <= 0) return;
      game.selectedSkill = game.selectedSkill === sk ? "normal" : sk;
      playSfx("click");
      updateHud();
    });
  });

  // Quick Voice Taunts (Neural Vietnamese Audio synced over LAN!)
  document.querySelectorAll(".nd-taunt-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const emoji = btn.dataset.emoji || "😜";
      const text = btn.dataset.text || "Haha!";
      const voiceId = btn.dataset.voice !== undefined ? Number(btn.dataset.voice) : null;
      if (game.mode === "lan") {
        fetch(`${API_BASE}/nemda/action/emote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ room_id: game.roomId, token: game.token, emoji, text, voice_id: voiceId }),
        }).catch(() => {});
      } else {
        const f = getActiveFighter() || game.fighters[0];
        if (f) showSpeechBubble(f.slot, `${emoji} ${text}`, voiceId);
      }
    });
  });

  // ---------------------------------------------------------------------------
  // 60fps Main Render & Update Loop
  // ---------------------------------------------------------------------------
  let lastTs = performance.now();

  function tick(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const timeSec = ts / 1000;

    // 1. Angle hold adjustment (20°..85° — >=75° activates Siêu Cao!)
    const angleDir = (angleKeys.up ? 1 : 0) - (angleKeys.down ? 1 : 0);
    if (angleDir !== 0 && !elArena.classList.contains("is-hidden")) {
      game.angle = Math.max(20, Math.min(85, game.angle + angleDir * 36 * dt));
      const a = Math.round(game.angle);
      const angEl = $("nd-angle-val");
      angEl.textContent = a >= 75 ? `☄️${a}°` : `${a}°`;
      angEl.classList.toggle("is-high-angle", a >= 75);
      $("nd-angle-range").value = String(a);
    }

    // 2. Horizontal movement (<- ->)
    stepMoveFighter(dt);

    // 3. Gunny Ping-Pong Power Loop (Smooth & Controlled: ~2.4s full sweep 0->100% with gentle edge cushion!)
    if (game.charging) {
      if (chargeEdgeDwell > 0) {
        chargeEdgeDwell = Math.max(0, chargeEdgeDwell - dt);
      } else {
        const chargeSpeed = 0.40; // smooth Gunny pacing (~2.4s 0% -> 100%)
        game.chargePower += game.chargeDir * chargeSpeed * dt;
        if (game.chargePower >= 1) {
          game.chargePower = 1;
          game.chargeDir = -1;
          chargeEdgeDwell = 0.075;
        } else if (game.chargePower <= 0.04) {
          game.chargePower = 0.04;
          game.chargeDir = 1;
          chargeEdgeDwell = 0.075;
        }
      }
      updatePowerBarVisual();
      // Emit rising golden charge sparks around active fighter!
      const actF = getActiveFighter();
      if (actF && Math.random() < 0.25 + game.chargePower * 0.45) {
        particles.push({
          x: actF.x + (Math.random() - 0.5) * 64,
          y: GROUND_Y - 8 - Math.random() * 26,
          vx: (Math.random() - 0.5) * 32,
          vy: -75 - game.chargePower * 125,
          r: 2.8 + game.chargePower * 3.2,
          color: game.chargePower > 0.72 ? "#fb923c" : "#fef08a",
          shape: "star",
          rot: Math.random() * Math.PI * 2,
          vrot: 7,
          life: 0.42,
          maxLife: 0.42,
        });
      }
      updateChargeAudio(game.chargePower);
    }

    // 4. Update Fighter mood timers, hit flash, throw recoil & walk animations
    for (const f of game.fighters) {
      if (!f) continue;
      if (f.moodTimer > 0) {
        f.moodTimer -= dt;
        if (f.moodTimer <= 0 && f.hp > 0) {
          f.mood = "idle";
          updateHud();
        }
      }
      if (f.walkAnim > 0) f.walkAnim = Math.max(0, f.walkAnim - dt);
      if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt * 3.2);
      if (f.throwAnim > 0) f.throwAnim = Math.max(0, f.throwAnim - dt);
    }

    // Hitstop impact freeze-frame for punchy tactile feedback
    const simDt = hitstopTime > 0 ? 0 : dt;
    if (hitstopTime > 0) hitstopTime = Math.max(0, hitstopTime - dt);
    if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt * 2.6);

    // Step smooth spring-damper fighter animations (freezes cleanly during hitstop!)
    if (simDt > 0) {
      stepAllFighterSprings(simDt, timeSec);
    }

    // Smooth damped camera zoom & decay
    if (cam.hold > 0) {
      cam.hold = Math.max(0, cam.hold - dt);
    } else {
      cam.targetZoom = 1;
      cam.fx += (W / 2 - cam.fx) * Math.min(1, dt * 5);
      cam.fy += (H / 2 - cam.fy) * Math.min(1, dt * 5);
    }
    cam.zoom += (cam.targetZoom - cam.zoom) * Math.min(1, dt * (cam.targetZoom > cam.zoom ? 14 : 6));

    // 5. Update Flying Projectiles
    if (activeProjectiles.length > 0 && simDt > 0) {
      let allDone = true;
      for (const proj of activeProjectiles) {
        if (proj.done) continue;
        allDone = false;
        if (proj.delay > 0) {
          proj.delay -= simDt;
          continue;
        }
        if (!proj.launched) {
          proj.launched = true;
          playSfx("throw");
        }
        const subSteps = 4;
        const sdt = simDt / subSteps;
        for (let k = 0; k < subSteps; k++) {
          proj.vx += proj.windAx * sdt;
          proj.vy += GRAVITY * sdt;
          proj.x += proj.vx * sdt;
          proj.y += proj.vy * sdt;
          proj.rot += (proj.team === 0 ? 11 : -11) * sdt;

          const out = proj.outcome;
          // Trigger mid-flight Supply Balloon Pop visual right as weapon crosses it!
          if (out.balloon_popped && !proj.balloonHitVisual && game.balloon) {
            if (Math.hypot(proj.x - game.balloon.x, proj.y - game.balloon.y) <= 44) {
              proj.balloonHitVisual = true;
              applyBalloonRewardVisual(proj, out.balloon_popped);
            }
          }
          // Trigger mid-flight Golden Power Ring ignition!
          if (out.ring_boosted && !proj.ringHitVisual && game.ring) {
            if (Math.hypot(proj.x - game.ring.x, proj.y - game.ring.y) <= game.ring.r + 16) {
              proj.ringHitVisual = true;
              playSfx("ring");
              spawnShockwave(game.ring.x, game.ring.y, "#fde047", 72);
              spawnParticles(game.ring.x, game.ring.y, "#fde047", 22, "star");
              spawnSkillBanner("✨ XUYÊN VÒNG LỬA! +35% DMG!!", "#fef08a", "#92400e");
            }
          }
          const distToImpact = Math.hypot(proj.x - out.impact_x, proj.y - out.impact_y);
          if (distToImpact < 24 || proj.y >= GROUND_Y - 6 || proj.x < -180 || proj.x > 1140) {
            proj.x = out.impact_x;
            proj.y = out.impact_y;
            proj.done = true;
            resolveProjectileImpact(proj);
            break;
          }
        }
        proj.trail.push({ x: proj.x, y: proj.y, rot: proj.rot });
        if (proj.trail.length > 24) proj.trail.shift();

        // Continuous glitter / fire / ice trail particles behind flying weapon!
        if (Math.random() < 0.55) {
          const tCol = proj.skill === "bomb" ? "#f97316"
            : proj.skill === "heavy" ? "#fde047"
              : proj.weapon === "diamond" ? "#38bdf8"
                : proj.weapon === "gold" ? "#facc15"
                  : "#ffffff";
          particles.push({
            x: proj.x + (Math.random() - 0.5) * 10,
            y: proj.y + (Math.random() - 0.5) * 10,
            vx: -proj.vx * 0.08 + (Math.random() - 0.5) * 30,
            vy: -proj.vy * 0.08 + (Math.random() - 0.5) * 30,
            r: proj.skill === "bomb" ? 4.5 : 3.2,
            color: tCol,
            shape: proj.skill === "bomb" ? "smoke" : "star",
            rot: Math.random() * Math.PI * 2,
            vrot: 6,
            life: 0.34,
            maxLife: 0.34,
          });
        }
      }

      if (allDone) {
        activeProjectiles = [];
        setTimeout(finishAnimationSequence, 560);
      }
    }

    // 6. Update particles, shockwaves, bursts, banners, popups, clouds, wind streaks & leaves
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vy += (p.shape === "smoke" ? -45 : 390) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.rot !== undefined) p.rot += (p.vrot || 0) * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const sw = shockwaves[i];
      sw.life -= dt;
      sw.r = sw.maxR * (1 - Math.max(0, sw.life / sw.maxLife));
      if (sw.life <= 0) shockwaves.splice(i, 1);
    }
    for (let i = impactBursts.length - 1; i >= 0; i--) {
      impactBursts[i].life -= dt;
      if (impactBursts[i].life <= 0) impactBursts.splice(i, 1);
    }
    for (let i = skillBanners.length - 1; i >= 0; i--) {
      skillBanners[i].life -= dt;
      if (skillBanners[i].life <= 0) skillBanners.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 32 * dt;
      popups[i].life -= dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
    for (let i = speechBubbles.length - 1; i >= 0; i--) {
      speechBubbles[i].life -= dt;
      if (speechBubbles[i].life <= 0) speechBubbles.splice(i, 1);
    }
    for (const c of clouds) {
      c.x += (c.speed + game.wind * 4.5) * dt;
      if (c.x > W + 110) c.x = -110;
      if (c.x < -110) c.x = W + 110;
    }
    for (const ws of windStreaks) {
      if (Math.abs(game.wind) >= 2) {
        ws.x += Math.sign(game.wind) * (ws.speed + Math.abs(game.wind) * 45) * dt;
        if (ws.x > W + 100) ws.x = -100;
        if (ws.x < -100) ws.x = W + 100;
      }
    }
    for (const lf of leaves) {
      lf.x += (game.wind * 28 + 15) * dt;
      lf.y += Math.sin(timeSec * 2.2 + lf.phase) * 16 * dt;
      lf.rot += lf.vrot * dt;
      if (lf.x > W + 20) lf.x = -20;
      if (lf.x < -20) lf.x = W + 20;
    }
    // 6b. Update Post-Impact Bouncing 3D Weapon Debris & Fading Ground Decals
    for (let i = bouncingDebris.length - 1; i >= 0; i--) {
      const db = bouncingDebris[i];
      if (simDt > 0) {
        db.vy += GRAVITY * 1.05 * simDt;
        db.x += db.vx * simDt;
        db.y += db.vy * simDt;
        db.rot += db.vrot * simDt;
        if (db.y >= GROUND_Y - 10) {
          db.y = GROUND_Y - 10;
          if (Math.abs(db.vy) > 65 && db.bounces < 2) {
            db.vy = -db.vy * 0.44;
            db.vx *= 0.66;
            db.vrot *= 0.65;
            db.bounces++;
            particles.push({
              x: db.x, y: GROUND_Y - 2,
              vx: (Math.random() - 0.5) * 45, vy: -18 - Math.random() * 25,
              r: 4, color: "#d6c3a5", shape: "smoke", life: 0.34, maxLife: 0.34,
            });
          } else {
            db.vy = 0;
            db.vx *= 0.84;
            db.vrot *= 0.80;
          }
        }
      }
      db.life -= dt;
      if (db.life <= 0) bouncingDebris.splice(i, 1);
    }
    for (let i = groundDecals.length - 1; i >= 0; i--) {
      groundDecals[i].life -= dt;
      if (groundDecals[i].life <= 0) groundDecals.splice(i, 1);
    }

    if (shakeTime > 0) {
      shakeTime = Math.max(0, shakeTime - dt);
      shakePhase += dt * 52;
      shakeMag *= Math.pow(0.06, dt);
    }

    // 7. Render Arena Canvas
    if (!elArena.classList.contains("is-hidden")) {
      renderCanvas(timeSec, dt);
    }

    requestAnimationFrame(tick);
  }

  function renderCanvas(timeSec, dt) {
    // Map logical 960x520 world cleanly onto HiDPI super-sampled backing buffer!
    ctx2d.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx2d.imageSmoothingEnabled = true;
    ctx2d.imageSmoothingQuality = "high";
    ctx2d.save();
    // Smooth damped camera zoom toward impact + sinusoidal damped shake (no jarring jitter!)
    if (cam.zoom > 1.001) {
      ctx2d.translate(W / 2, H / 2);
      ctx2d.scale(cam.zoom, cam.zoom);
      const panScale = (cam.zoom - 1) * 0.65;
      ctx2d.translate(-W / 2 - (cam.fx - W / 2) * panScale, -H / 2 - (cam.fy - H / 2) * panScale);
    }
    if (shakeTime > 0 && shakeMag > 0.15) {
      const sx = Math.sin(shakePhase * 1.15) * shakeMag;
      const sy = Math.cos(shakePhase * 1.65) * shakeMag * 0.72;
      ctx2d.translate(sx, sy);
    }

    // 1. Background schoolyard
    if (BG_IMG.complete && BG_IMG.naturalWidth > 0) {
      ctx2d.drawImage(BG_IMG, 0, 0, W, H);
    } else {
      const sky = ctx2d.createLinearGradient(0, 0, 0, GROUND_Y);
      sky.addColorStop(0, "#60a5fa");
      sky.addColorStop(1, "#e0f2fe");
      ctx2d.fillStyle = sky;
      ctx2d.fillRect(0, 0, W, H);
      ctx2d.fillStyle = "#4ade80";
      ctx2d.fillRect(0, GROUND_Y, W, H - GROUND_Y);
    }

    // 2. Volumetric pulsing golden sunbeams across sky!
    ctx2d.save();
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(timeSec * 0.55 + i * 1.9) * 26;
      const sx = 640 + i * 115 + sway;
      const beam = ctx2d.createLinearGradient(sx, 0, sx - 260, 390);
      beam.addColorStop(0, `rgba(255, 250, 200, ${0.14 + Math.sin(timeSec + i) * 0.04})`);
      beam.addColorStop(1, "rgba(255, 250, 200, 0)");
      ctx2d.fillStyle = beam;
      ctx2d.beginPath();
      ctx2d.moveTo(sx, 0);
      ctx2d.lineTo(sx + 68, 0);
      ctx2d.lineTo(sx - 180, 410);
      ctx2d.lineTo(sx - 275, 410);
      ctx2d.closePath();
      ctx2d.fill();
    }
    ctx2d.restore();

    // 3. Soft animated drifting foreground clouds
    ctx2d.save();
    for (const c of clouds) {
      ctx2d.save();
      ctx2d.translate(c.x, c.y);
      ctx2d.scale(c.scale, c.scale);
      ctx2d.fillStyle = "rgba(255, 255, 255, 0.36)";
      ctx2d.beginPath();
      ctx2d.arc(0, 0, 24, 0, Math.PI * 2);
      ctx2d.arc(22, -6, 20, 0, Math.PI * 2);
      ctx2d.arc(42, 2, 16, 0, Math.PI * 2);
      ctx2d.arc(-20, 4, 15, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();
    }
    ctx2d.restore();

    // 4. Wind speed-streaks across sky when wind is blowing (|wind| >= 2)
    if (Math.abs(game.wind) >= 2) {
      ctx2d.save();
      const alpha = Math.min(0.45, Math.abs(game.wind) * 0.068);
      ctx2d.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx2d.lineWidth = 2;
      ctx2d.lineCap = "round";
      for (const ws of windStreaks) {
        ctx2d.beginPath();
        ctx2d.moveTo(ws.x, ws.y);
        ctx2d.lineTo(ws.x + Math.sign(game.wind) * ws.len, ws.y);
        ctx2d.stroke();
      }
      ctx2d.restore();
    }

    // 5. Drifting sunlit leaves & cherry-blossom petals
    for (const lf of leaves) {
      ctx2d.save();
      ctx2d.translate(lf.x, lf.y);
      ctx2d.rotate(lf.rot);
      ctx2d.fillStyle = lf.color || "rgba(34, 150, 66, 0.72)";
      ctx2d.beginPath();
      ctx2d.ellipse(0, 0, lf.r, lf.r * 0.45, 0, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();
    }

    // 6. Temporary Ground Scorch & Dust Impact Decals on Cobblestones
    for (const dc of groundDecals) {
      const a = Math.min(1, dc.life / 2.2);
      ctx2d.save();
      ctx2d.globalAlpha = a * (dc.kind === "scorch" ? 0.52 : 0.34);
      const dg = ctx2d.createRadialGradient(dc.x, dc.y, 2, dc.x, dc.y, dc.r);
      if (dc.kind === "scorch") {
        dg.addColorStop(0, "rgba(15, 23, 42, 0.92)");
        dg.addColorStop(0.55, "rgba(67, 20, 7, 0.55)");
        dg.addColorStop(1, "rgba(15, 23, 42, 0)");
      } else {
        dg.addColorStop(0, "rgba(92, 68, 42, 0.7)");
        dg.addColorStop(1, "rgba(92, 68, 42, 0)");
      }
      ctx2d.fillStyle = dg;
      ctx2d.beginPath();
      ctx2d.ellipse(dc.x, dc.y, dc.r, dc.r * 0.28, 0, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();
    }

    // 6b. Center Destructible 3D Brick Wall + Wind Flag + Sky Events (Balloon & Golden Ring!)
    drawCenterBrickWall(timeSec);
    drawSkyEvents(timeSec);

    // 7. Team movement boundary markers & pulsing aiming arc
    const active = getActiveFighter();
    if (active && canHumanControlNow()) {
      const minX = active.team === 0 ? LEFT_MIN_X : RIGHT_MIN_X;
      const maxX = active.team === 0 ? LEFT_MAX_X : RIGHT_MAX_X;
      ctx2d.save();
      ctx2d.strokeStyle = "rgba(255, 245, 157, 0.55)";
      ctx2d.lineWidth = 3;
      ctx2d.setLineDash([8, 6]);
      ctx2d.beginPath();
      ctx2d.moveTo(minX, GROUND_Y + 6);
      ctx2d.lineTo(maxX, GROUND_Y + 6);
      ctx2d.stroke();
      ctx2d.restore();

      drawAimGuide(active, timeSec);
    }

    // 8. Fighters (True 3D Rigged Pixar Party Animals via Three.js WebGL + graceful 2D fallback!)
    const use3D = !!(window.NemDa3D && window.NemDa3D.available);
    if (use3D) {
      // 8a. Ground spotlights, charge auras & 2-layer sunlit cobblestone shadows underneath 3D characters
      for (const f of game.fighters) {
        if (!f) continue;
        const isAct = game.phase === "playing" && game.turnSlot === f.slot;
        drawAnimalCharacter(ctx2d, f, timeSec, isAct, isAct && game.charging ? game.chargePower : 0, "under");
      }
      // 8b. Composite HiDPI Three.js 3D Rigged Characters + 3D Weapons + 3D Casts right at Layer 8!
      const glCanvas = window.NemDa3D.renderFighters(game.fighters, {
        timeSec,
        dt,
        turnSlot: game.turnSlot,
        phase: game.phase,
        charging: game.charging,
        chargePower: game.chargePower,
        selectedSkill: game.selectedSkill,
        activeProjectiles,
        maxHp: MAX_HP,
        pixelW: canvas.width,
        pixelH: canvas.height,
      });
      if (glCanvas) {
        ctx2d.drawImage(glCanvas, 0, 0, W, H);
      }
      // 8c. Nameplates, turn chevron, throw swoosh & laugh text cleanly above 3D characters
      for (const f of game.fighters) {
        if (!f) continue;
        const isAct = game.phase === "playing" && game.turnSlot === f.slot;
        drawAnimalCharacter(ctx2d, f, timeSec, isAct, isAct && game.charging ? game.chargePower : 0, "over");
      }
    } else {
      for (const f of game.fighters) {
        if (!f) continue;
        const isAct = game.phase === "playing" && game.turnSlot === f.slot;
        drawAnimalCharacter(ctx2d, f, timeSec, isAct, isAct && game.charging ? game.chargePower : 0, "full");
      }
    }

    // 9. Flying 3D Projectiles + Dynamic Altitude Ground Shadows + Motion-Blur Ghosts & Ribbon!
    for (const proj of activeProjectiles) {
      if (!proj.launched || proj.done) continue;

      // 9a. Altitude-scaled ground shadow directly below projectile (anchors flight in 3D space!)
      const alt = Math.max(0, GROUND_Y - proj.y);
      const shFrac = Math.max(0.18, 1 - alt / 480);
      if (proj.x > 10 && proj.x < W - 10) {
        ctx2d.save();
        const shR = (proj.skill === "heavy" ? 26 : 18) * shFrac;
        const shG = ctx2d.createRadialGradient(proj.x, GROUND_Y + 3, 1, proj.x, GROUND_Y + 3, shR);
        shG.addColorStop(0, `rgba(20, 12, 5, ${0.42 * shFrac})`);
        shG.addColorStop(1, "rgba(20, 12, 5, 0)");
        ctx2d.fillStyle = shG;
        ctx2d.beginPath();
        ctx2d.ellipse(proj.x, GROUND_Y + 3, shR, shR * 0.28, 0, 0, Math.PI * 2);
        ctx2d.fill();
        ctx2d.restore();
      }

      // 9b. Tapered silky aerodynamic ribbon trail
      if (proj.trail.length >= 2) {
        const isFiery = proj.skill === "bomb" || proj.ringHitVisual || proj.highAngle;
        const ribbonCol = isFiery ? "251, 146, 60"
          : proj.skill === "heavy" ? "253, 224, 71"
            : proj.weapon === "diamond" ? "56, 189, 248"
              : proj.weapon === "gold" ? "250, 204, 21"
                : "255, 252, 240";
        for (let i = 1; i < proj.trail.length; i++) {
          const p0 = proj.trail[i - 1];
          const p1 = proj.trail[i];
          const frac = i / proj.trail.length;
          ctx2d.strokeStyle = `rgba(${ribbonCol}, ${frac * frac * 0.58})`;
          ctx2d.lineWidth = (proj.skill === "heavy" ? 15 : 10) * frac;
          ctx2d.lineCap = "round";
          ctx2d.beginPath();
          ctx2d.moveTo(p0.x, p0.y);
          ctx2d.lineTo(p1.x, p1.y);
          ctx2d.stroke();
        }

        // 9c. Subtle translucent motion-blur ghost afterimages behind fast-flying 3D weapon
        const ghostStep = Math.max(1, Math.floor(proj.trail.length / 4));
        for (let g = proj.trail.length - 1 - ghostStep; g >= Math.max(0, proj.trail.length - 10); g -= ghostStep) {
          const gp = proj.trail[g];
          const ga = ((g + 1) / proj.trail.length) * 0.24;
          ctx2d.save();
          ctx2d.globalAlpha = ga;
          ctx2d.translate(gp.x, gp.y);
          ctx2d.rotate(gp.rot || 0);
          drawWeaponSprite(ctx2d, proj.weapon, 1.05, proj.skill === "heavy", proj.skill === "bomb", timeSec);
          ctx2d.restore();
        }
      }

      // 9d. Main 3D Weapon with subtle speed-aligned stretch along velocity vector
      const spd = Math.hypot(proj.vx, proj.vy);
      const velAng = Math.atan2(proj.vy, proj.vx);
      const stretch = 1 + Math.min(0.16, (spd / 1100) * 0.16);
      ctx2d.save();
      ctx2d.translate(proj.x, proj.y);
      if (proj.skill === "bomb" || proj.skill === "heavy" || proj.weapon === "diamond" || proj.weapon === "gold") {
        ctx2d.shadowColor = proj.skill === "bomb" ? "rgba(239,68,68,0.75)" : proj.weapon === "diamond" ? "rgba(56,189,248,0.75)" : "rgba(253,224,71,0.75)";
        ctx2d.shadowBlur = 16;
      } else {
        ctx2d.shadowColor = "rgba(15, 23, 42, 0.35)";
        ctx2d.shadowBlur = 7;
        ctx2d.shadowOffsetY = 3;
      }
      ctx2d.rotate(velAng);
      ctx2d.scale(stretch, 1 / Math.sqrt(stretch));
      ctx2d.rotate(proj.rot - velAng);
      drawWeaponSprite(ctx2d, proj.weapon, 1.15, proj.skill === "heavy", proj.skill === "bomb", timeSec);
      ctx2d.restore();
    }

    // 9e. Tumbling Post-Impact 3D Weapon Debris with Ground Shadow & Smooth Fade-Out
    for (const db of bouncingDebris) {
      const a = Math.min(1, db.life / 0.45);
      const alt = Math.max(0, GROUND_Y - db.y);
      const shFrac = Math.max(0.25, 1 - alt / 260);
      ctx2d.save();
      ctx2d.globalAlpha = a;
      ctx2d.fillStyle = `rgba(20, 12, 5, ${0.34 * shFrac})`;
      ctx2d.beginPath();
      ctx2d.ellipse(db.x, GROUND_Y + 3, 15 * shFrac, 4.5 * shFrac, 0, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.translate(db.x, db.y);
      ctx2d.rotate(db.rot);
      drawWeaponSprite(ctx2d, db.weapon, 0.92, db.isHeavy, false, timeSec);
      ctx2d.restore();
    }

    // 10. Expanding Shockwave Rings
    for (const sw of shockwaves) {
      const a = Math.max(0, sw.life / sw.maxLife);
      ctx2d.save();
      ctx2d.globalAlpha = a * 0.88;
      ctx2d.strokeStyle = sw.color;
      ctx2d.lineWidth = 2 + a * 6;
      ctx2d.beginPath();
      ctx2d.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.restore();
    }

    // 11. Particles (Stars, Glowing Sparks & Soft Smoke Puffs)
    for (const p of particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx2d.save();
      ctx2d.globalAlpha = p.shape === "smoke" ? a * 0.52 : a;
      ctx2d.translate(p.x, p.y);
      ctx2d.fillStyle = p.color;
      if (p.shape === "star") {
        ctx2d.rotate(p.rot || 0);
        const rOut = p.r * 1.45;
        const rIn = p.r * 0.55;
        ctx2d.beginPath();
        for (let k = 0; k < 8; k++) {
          const rad = (k * Math.PI) / 4;
          const rr = k % 2 === 0 ? rOut : rIn;
          if (k === 0) ctx2d.moveTo(Math.cos(rad) * rr, Math.sin(rad) * rr);
          else ctx2d.lineTo(Math.cos(rad) * rr, Math.sin(rad) * rr);
        }
        ctx2d.closePath();
        ctx2d.fill();
      } else {
        ctx2d.beginPath();
        ctx2d.arc(0, 0, p.r * (p.shape === "smoke" ? (1.6 - a * 0.6) : 1), 0, Math.PI * 2);
        ctx2d.fill();
      }
      ctx2d.restore();
    }

    // 12. Volumetric Luminous Impact Blast Core + Sleek Spring-Pop Callout (replaces jagged 2D starburst!)
    for (const ib of impactBursts) {
      const t = 1 - ib.life / ib.maxLife;
      const elastic = t < 0.18 ? (t / 0.18) * 1.16 : (1.16 - Math.min(0.22, (t - 0.18) * 0.35));
      const alpha = ib.life < 0.22 ? ib.life / 0.22 : 1;
      ctx2d.save();
      ctx2d.translate(ib.x, ib.y);

      // Soft expanding volumetric energy core flash (fades rapidly in first 40% of lifetime)
      if (t < 0.5) {
        const coreA = (1 - t / 0.5) * 0.85;
        const coreR = ib.radius * (0.65 + t * 2.1);
        const cg = ctx2d.createRadialGradient(0, 0, 2, 0, 0, coreR);
        cg.addColorStop(0, `rgba(255, 255, 255, ${coreA})`);
        cg.addColorStop(0.35, ib.stroke === "#ef4444" || ib.stroke === "#ea580c"
          ? `rgba(251, 146, 60, ${coreA * 0.75})`
          : `rgba(253, 224, 71, ${coreA * 0.72})`);
        cg.addColorStop(1, "rgba(251, 146, 60, 0)");
        ctx2d.fillStyle = cg;
        ctx2d.beginPath();
        ctx2d.arc(0, 0, coreR, 0, Math.PI * 2);
        ctx2d.fill();
      }

      // Crisp floating modern arcade typography with soft ambient shadow (no spiky polygon!)
      ctx2d.globalAlpha = Math.max(0, alpha);
      ctx2d.translate(0, -t * 18);
      ctx2d.scale(elastic, elastic);
      ctx2d.font = "900 20px system-ui, sans-serif";
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.shadowColor = "rgba(15, 23, 42, 0.55)";
      ctx2d.shadowBlur = 10;
      ctx2d.shadowOffsetY = 3;
      ctx2d.strokeStyle = ib.stroke || "#9a3412";
      ctx2d.lineWidth = 4.5;
      ctx2d.lineJoin = "round";
      ctx2d.strokeText(ib.text, 0, 0);
      ctx2d.fillStyle = ib.fill || "#fef08a";
      ctx2d.fillText(ib.text, 0, 0);
      ctx2d.restore();
    }

    // 13. Damage / Heal Popups
    for (const pop of popups) {
      ctx2d.save();
      ctx2d.globalAlpha = Math.min(1, pop.life * 1.45);
      ctx2d.font = "900 24px system-ui, sans-serif";
      ctx2d.textAlign = "center";
      ctx2d.strokeStyle = "#2c1a0e";
      ctx2d.lineWidth = 5.5;
      ctx2d.strokeText(pop.text, pop.x, pop.y);
      ctx2d.fillStyle = pop.color;
      ctx2d.fillText(pop.text, pop.x, pop.y);
      ctx2d.restore();
    }

    // 14. Anime Skill Activation Callout Banner (Top Center of Stage)
    for (const sb of skillBanners) {
      const t = 1 - sb.life / sb.maxLife;
      const slideIn = Math.min(1, t / 0.16);
      const fadeOut = sb.life < 0.3 ? sb.life / 0.3 : 1;
      ctx2d.save();
      ctx2d.globalAlpha = Math.max(0, fadeOut);
      const bx = W / 2 + (1 - slideIn) * 140;
      const by = 116;
      ctx2d.font = "900 18px system-ui, sans-serif";
      const tw = ctx2d.measureText(sb.text).width + 44;
      ctx2d.fillStyle = sb.bg;
      ctx2d.strokeStyle = sb.color;
      ctx2d.lineWidth = 3;
      ctx2d.beginPath();
      ctx2d.roundRect(bx - tw / 2, by - 20, tw, 40, 20);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = sb.color;
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(sb.text, bx, by + 1);
      ctx2d.restore();
    }

    // 15. Speech Bubbles
    for (const b of speechBubbles) {
      const f = game.fighters[b.slot];
      if (!f) continue;
      ctx2d.save();
      ctx2d.font = "800 13px system-ui, sans-serif";
      const tw = ctx2d.measureText(b.text).width + 22;
      const bx = Math.max(tw / 2 + 12, Math.min(W - tw / 2 - 12, f.x));
      const by = GROUND_Y - 154;
      ctx2d.fillStyle = "#fffef5";
      ctx2d.strokeStyle = "#3c1b06";
      ctx2d.lineWidth = 2.4;
      ctx2d.beginPath();
      ctx2d.roundRect(bx - tw / 2, by - 16, tw, 28, 12);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#2c1a0e";
      ctx2d.textAlign = "center";
      ctx2d.fillText(b.text, bx, by + 2);
      ctx2d.restore();
    }

    // 16. Impact Screen Flash overlay
    if (screenFlash > 0.01) {
      ctx2d.fillStyle = screenFlashColor;
      ctx2d.globalAlpha = screenFlash;
      ctx2d.fillRect(0, 0, W, H);
      ctx2d.globalAlpha = 1;
    }

    ctx2d.restore();
  }

  function drawCenterBrickWall(timeSec) {
    const topY = Math.max(FENCE_TOP_Y_INIT, Math.min(FENCE_TOP_Y_MIN, game.wallTopY || FENCE_TOP_Y_INIT));
    const x = FENCE_X - FENCE_HALF_W;
    const w = FENCE_HALF_W * 2;
    const h = GROUND_Y - topY;
    const damaged = topY > FENCE_TOP_Y_INIT + 4;

    // Soft directional ground cast shadow from the sunlit brick pillar (matches upper-right sun!)
    ctx2d.save();
    const wallSh = ctx2d.createLinearGradient(x - 36, GROUND_Y, x + w + 10, GROUND_Y);
    wallSh.addColorStop(0, "rgba(25, 16, 8, 0)");
    wallSh.addColorStop(0.55, "rgba(25, 16, 8, 0.28)");
    wallSh.addColorStop(1, "rgba(25, 16, 8, 0.14)");
    ctx2d.fillStyle = wallSh;
    ctx2d.beginPath();
    ctx2d.ellipse(FENCE_X - 10, GROUND_Y + 4, w * 1.18, 9, 0, 0, Math.PI * 2);
    ctx2d.fill();

    // Subtle anti-wall-camp boundary marker on cobblestones
    ctx2d.strokeStyle = "rgba(185, 28, 28, 0.36)";
    ctx2d.lineWidth = 1.8;
    ctx2d.setLineDash([6, 6]);
    ctx2d.beginPath();
    ctx2d.moveTo(LEFT_MAX_X, GROUND_Y + 6);
    ctx2d.lineTo(RIGHT_MIN_X, GROUND_Y + 6);
    ctx2d.stroke();
    ctx2d.setLineDash([]);
    ctx2d.restore();

    // Soft 3D Bevelled Brick Column (warm sunlit right face -> shadowed left edge, zero harsh black border!)
    ctx2d.save();
    ctx2d.shadowColor = "rgba(24, 14, 6, 0.28)";
    ctx2d.shadowBlur = 10;
    ctx2d.shadowOffsetX = -3;
    ctx2d.shadowOffsetY = 2;
    const brickGrad = ctx2d.createLinearGradient(x, topY, x + w, topY);
    brickGrad.addColorStop(0, "#9a3412");
    brickGrad.addColorStop(0.28, "#c2410c");
    brickGrad.addColorStop(0.75, "#ea580c");
    brickGrad.addColorStop(1, "#f97316");
    ctx2d.fillStyle = brickGrad;
    ctx2d.beginPath();
    ctx2d.roundRect(x, topY, w, h, 4);
    ctx2d.fill();
    ctx2d.restore();

    // Subtle recessed mortar grooves & individual brick light bevels
    ctx2d.save();
    let rowIdx = 0;
    for (let by = topY + 18; by < GROUND_Y; by += 18) {
      // Soft recessed mortar shadow
      ctx2d.strokeStyle = "rgba(74, 29, 12, 0.42)";
      ctx2d.lineWidth = 1.6;
      ctx2d.beginPath();
      ctx2d.moveTo(x + 1, by);
      ctx2d.lineTo(x + w - 1, by);
      const jx = rowIdx % 2 === 0 ? x + w * 0.52 : x + w * 0.28;
      ctx2d.moveTo(jx, by - 18);
      ctx2d.lineTo(jx, by);
      ctx2d.stroke();
      // Subtle top bevel catch-light below mortar seam
      ctx2d.strokeStyle = "rgba(255, 237, 213, 0.22)";
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      ctx2d.moveTo(x + 2, by + 1.5);
      ctx2d.lineTo(x + w - 2, by + 1.5);
      ctx2d.stroke();
      rowIdx++;
    }
    // Warm sunlit right rim highlight + subtle ground AO fade at bottom of pillar
    const rimGrad = ctx2d.createLinearGradient(x + w - 7, topY, x + w, topY);
    rimGrad.addColorStop(0, "rgba(255, 247, 237, 0)");
    rimGrad.addColorStop(1, "rgba(255, 247, 237, 0.34)");
    ctx2d.fillStyle = rimGrad;
    ctx2d.fillRect(x + w - 7, topY + 2, 7, Math.max(0, h - 4));

    const baseAo = ctx2d.createLinearGradient(0, GROUND_Y - 18, 0, GROUND_Y);
    baseAo.addColorStop(0, "rgba(24, 14, 6, 0)");
    baseAo.addColorStop(1, "rgba(24, 14, 6, 0.32)");
    ctx2d.fillStyle = baseAo;
    ctx2d.fillRect(x, GROUND_Y - 18, w, 18);

    // Cracks & 3D shaded rubble chunks when wall has taken hits!
    if (damaged) {
      ctx2d.strokeStyle = "rgba(44, 20, 8, 0.72)";
      ctx2d.lineWidth = 1.8;
      ctx2d.beginPath();
      ctx2d.moveTo(x + 7, topY + 3);
      ctx2d.lineTo(x + 15, topY + 16);
      ctx2d.lineTo(x + 11, topY + 28);
      ctx2d.moveTo(x + w - 8, topY + 5);
      ctx2d.lineTo(x + w - 16, topY + 18);
      ctx2d.stroke();

      for (const [rx, ry, rw, rh] of [[-26, -4, 11, 6], [19, -5, 12, 6], [-18, -9, 9, 5], [26, -3, 8, 5]]) {
        const rg = ctx2d.createLinearGradient(FENCE_X + rx, GROUND_Y + ry, FENCE_X + rx, GROUND_Y + ry + rh);
        rg.addColorStop(0, "#ea580c");
        rg.addColorStop(1, "#7c2d12");
        ctx2d.fillStyle = rg;
        ctx2d.beginPath();
        ctx2d.roundRect(FENCE_X + rx, GROUND_Y + ry, rw, rh, 2);
        ctx2d.fill();
      }
    }

    // Soft 3D sculpted stone cap
    const capGrad = ctx2d.createLinearGradient(x - 4, topY - 8, x - 4, topY + 5);
    capGrad.addColorStop(0, damaged ? "#e2e8f0" : "#f8fafc");
    capGrad.addColorStop(0.55, damaged ? "#cbd5e1" : "#e2e8f0");
    capGrad.addColorStop(1, "#94a3b8");
    ctx2d.shadowColor = "rgba(15, 23, 42, 0.25)";
    ctx2d.shadowBlur = 5;
    ctx2d.shadowOffsetY = 2;
    ctx2d.fillStyle = capGrad;
    ctx2d.beginPath();
    ctx2d.roundRect(x - 4, topY - 8, w + 8, 12, 4);
    ctx2d.fill();
    ctx2d.restore();

    // Brushed metal flagpole & smooth rippling fabric wind pennant
    ctx2d.save();
    const poleTop = topY - 46;
    const poleGrad = ctx2d.createLinearGradient(FENCE_X - 2, poleTop, FENCE_X + 2, poleTop);
    poleGrad.addColorStop(0, "#64748b");
    poleGrad.addColorStop(0.5, "#e2e8f0");
    poleGrad.addColorStop(1, "#475569");
    ctx2d.strokeStyle = poleGrad;
    ctx2d.lineWidth = 3.2;
    ctx2d.lineCap = "round";
    ctx2d.beginPath();
    ctx2d.moveTo(FENCE_X, topY - 8);
    ctx2d.lineTo(FENCE_X, poleTop);
    ctx2d.stroke();
    // Little golden finial ball on top of pole
    ctx2d.fillStyle = "#facc15";
    ctx2d.beginPath();
    ctx2d.arc(FENCE_X, poleTop, 3.2, 0, Math.PI * 2);
    ctx2d.fill();

    const fDir = game.wind === 0 ? 1 : Math.sign(game.wind);
    const fLen = 18 + Math.abs(game.wind) * 3.8;
    const wave1 = Math.sin(timeSec * (4.5 + Math.abs(game.wind) * 1.4)) * 3.2;
    const wave2 = Math.cos(timeSec * (5.2 + Math.abs(game.wind) * 1.6)) * 4.2;
    const flagGrad = ctx2d.createLinearGradient(FENCE_X, poleTop + 2, FENCE_X + fDir * fLen, poleTop + 16);
    flagGrad.addColorStop(0, game.suddenDeath ? "#f97316" : "#ef4444");
    flagGrad.addColorStop(1, game.suddenDeath ? "#c2410c" : "#b91c1c");
    ctx2d.shadowColor = "rgba(15, 23, 42, 0.25)";
    ctx2d.shadowBlur = 4;
    ctx2d.fillStyle = flagGrad;
    ctx2d.beginPath();
    ctx2d.moveTo(FENCE_X, poleTop + 3);
    ctx2d.quadraticCurveTo(FENCE_X + fDir * fLen * 0.55, poleTop + 4 + wave1, FENCE_X + fDir * fLen, poleTop + 9 + wave2);
    ctx2d.quadraticCurveTo(FENCE_X + fDir * fLen * 0.5, poleTop + 14 + wave1 * 0.6, FENCE_X, poleTop + 16);
    ctx2d.closePath();
    ctx2d.fill();
    ctx2d.restore();
  }

  function drawSkyEvents(timeSec) {
    // 1. Golden Power Ring ("Vòng Tròn Nhân Đôi +35% DMG")
    if (game.ring) {
      const rg = game.ring;
      const pulse = 1 + Math.sin(timeSec * 5) * 0.06;
      ctx2d.save();
      ctx2d.translate(rg.x, rg.y + Math.sin(timeSec * 2.4) * 5);
      ctx2d.shadowColor = "#fde047";
      ctx2d.shadowBlur = 18;
      ctx2d.strokeStyle = "#f59e0b";
      ctx2d.lineWidth = 7;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, rg.r * pulse, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.strokeStyle = "#fef08a";
      ctx2d.lineWidth = 3;
      ctx2d.setLineDash([9, 6]);
      ctx2d.lineDashOffset = -timeSec * 40;
      ctx2d.beginPath();
      ctx2d.arc(0, 0, rg.r * pulse, 0, Math.PI * 2);
      ctx2d.stroke();
      ctx2d.setLineDash([]);
      ctx2d.shadowBlur = 0;
      ctx2d.font = "900 12px system-ui, sans-serif";
      ctx2d.textAlign = "center";
      ctx2d.strokeStyle = "#451a03";
      ctx2d.lineWidth = 3.5;
      ctx2d.strokeText("✨ +35%", 0, 4);
      ctx2d.fillStyle = "#fef08a";
      ctx2d.fillText("✨ +35%", 0, 4);
      ctx2d.restore();
    }

    // 2. Floating 3D Glossy Sky Supply Balloon ("Bóng Bay Hòm Quà" — zero flat black 2D borders!)
    if (game.balloon) {
      const b = game.balloon;
      const bob = Math.sin(timeSec * 3.0) * 6;
      const meta = {
        bomb:   { top: "#fca5a5", mid: "#ef4444", bot: "#991b1b", lbl: "+1 Bom" },
        double: { top: "#bae6fd", mid: "#0ea5e9", bot: "#0369a1", lbl: "+1 ×2" },
        heavy:  { top: "#fed7aa", mid: "#f97316", bot: "#9a3412", lbl: "+1 Đại" },
        heal:   { top: "#bbf7d0", mid: "#22c55e", bot: "#15803d", lbl: "+50 HP" },
        trap:   { top: "#e9d5ff", mid: "#a855f7", bot: "#6b21a8", lbl: "Bẫy Nổ" },
      }[b.kind] || { top: "#fef08a", mid: "#f59e0b", bot: "#92400e", lbl: "Quà!" };

      ctx2d.save();
      ctx2d.translate(b.x, b.y + bob);

      // Soft translucent parachute strings
      ctx2d.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx2d.lineWidth = 1.4;
      ctx2d.beginPath();
      ctx2d.moveTo(-7, 15); ctx2d.lineTo(-9, 30);
      ctx2d.moveTo(7, 15);  ctx2d.lineTo(9, 30);
      ctx2d.stroke();

      // 3D Beveled Wooden Supply Crate
      ctx2d.save();
      ctx2d.shadowColor = "rgba(15, 23, 42, 0.34)";
      ctx2d.shadowBlur = 7;
      ctx2d.shadowOffsetY = 3;
      const crateGrad = ctx2d.createLinearGradient(-13, 28, 13, 50);
      crateGrad.addColorStop(0, "#fde68a");
      crateGrad.addColorStop(0.55, "#d97706");
      crateGrad.addColorStop(1, "#92400e");
      ctx2d.fillStyle = crateGrad;
      ctx2d.beginPath();
      ctx2d.roundRect(-13, 28, 26, 21, 5);
      ctx2d.fill();
      ctx2d.fillStyle = "rgba(255, 251, 235, 0.88)";
      ctx2d.beginPath();
      ctx2d.roundRect(-9, 32, 18, 13, 3);
      ctx2d.fill();
      ctx2d.fillStyle = meta.mid;
      ctx2d.font = "900 10px system-ui, sans-serif";
      ctx2d.textAlign = "center";
      ctx2d.textBaseline = "middle";
      ctx2d.fillText(b.kind === "heal" ? "+" : b.kind === "double" ? "×2" : "★", 0, 39);
      ctx2d.restore();

      // Glossy 3D Studio Balloon with specular reflection & soft ambient shadow
      ctx2d.save();
      ctx2d.shadowColor = "rgba(15, 23, 42, 0.30)";
      ctx2d.shadowBlur = 10;
      ctx2d.shadowOffsetY = 4;
      const bGrad = ctx2d.createRadialGradient(-7, -14, 2, 0, -4, 26);
      bGrad.addColorStop(0, meta.top);
      bGrad.addColorStop(0.45, meta.mid);
      bGrad.addColorStop(1, meta.bot);
      ctx2d.fillStyle = bGrad;
      ctx2d.beginPath();
      ctx2d.ellipse(0, -6, 21, 24, 0, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.beginPath();
      ctx2d.moveTo(-4, 17); ctx2d.lineTo(4, 17); ctx2d.lineTo(0, 21);
      ctx2d.closePath();
      ctx2d.fill();
      ctx2d.shadowBlur = 0;
      ctx2d.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx2d.beginPath();
      ctx2d.ellipse(-7, -15, 5.5, 9, -0.35, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.restore();

      // Sleek pill badge above balloon
      ctx2d.save();
      ctx2d.font = "900 11px system-ui, sans-serif";
      ctx2d.textAlign = "center";
      const lw = ctx2d.measureText(meta.lbl).width + 14;
      ctx2d.fillStyle = "rgba(15, 23, 42, 0.78)";
      ctx2d.strokeStyle = meta.top;
      ctx2d.lineWidth = 1.4;
      ctx2d.beginPath();
      ctx2d.roundRect(-lw / 2, -46, lw, 17, 8.5);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.fillStyle = "#ffffff";
      ctx2d.fillText(meta.lbl, 0, -34);
      ctx2d.restore();

      ctx2d.restore();
    }

    // 3. Sudden Death fiery sky vignette & rising embers!
    if (game.suddenDeath) {
      ctx2d.save();
      const vig = ctx2d.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, W * 0.6);
      vig.addColorStop(0, "rgba(239, 68, 68, 0)");
      vig.addColorStop(1, `rgba(220, 38, 38, ${0.14 + Math.sin(timeSec * 4) * 0.05})`);
      ctx2d.fillStyle = vig;
      ctx2d.fillRect(0, 0, W, H);
      ctx2d.restore();
    }
  }

  function drawAimGuide(f, timeSec) {
    const dir = f.team === 0 ? 1 : -1;
    const rad = (game.angle * Math.PI) / 180;
    const sx = f.x + dir * LAUNCH_OFFSET_X;
    const sy = LAUNCH_Y;
    const boost = game.charging ? (1 + game.chargePower * 0.72) : 1;
    const dots = game.charging ? 7 : 5;
    ctx2d.save();
    for (let i = 1; i <= dots; i++) {
      const animShift = ((timeSec * 2.6) % 1) * 8;
      const dist = i * (16 * boost) + animShift * 0.6;
      const px = sx + dir * Math.cos(rad) * dist;
      const py = sy - Math.sin(rad) * dist + (i * i * 1.15);
      ctx2d.fillStyle = game.charging
        ? `rgba(255, ${Math.round(240 - game.chargePower * 120)}, 80, ${0.95 - i * 0.11})`
        : `rgba(255, 250, 210, ${0.92 - i * 0.13})`;
      ctx2d.strokeStyle = "rgba(60, 27, 6, 0.75)";
      ctx2d.lineWidth = 1.6;
      ctx2d.beginPath();
      ctx2d.arc(px, py, Math.max(2.2, 5.6 - i * 0.52), 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();
    }
    ctx2d.restore();
  }

  // ---------------------------------------------------------------------------
  // Wire Lobby & Navigation Controls
  // ---------------------------------------------------------------------------
  document.querySelectorAll(".nd-format-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedTeamSize = Number(btn.dataset.teamsize) >= 2 ? 2 : 1;
      document.querySelectorAll(".nd-format-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
      document.querySelectorAll(".nd-2v2-only").forEach((el) => el.classList.toggle("is-hidden", selectedTeamSize < 2));
      playSfx("click");
    });
  });

  document.querySelectorAll(".nd-mode-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      selectedMode = tab.dataset.mode;
      document.querySelectorAll(".nd-mode-tab").forEach((t) => t.classList.toggle("is-active", t === tab));
      document.querySelectorAll(".nd-mode-panel").forEach((p) => p.classList.toggle("is-active", p.id === `panel-${selectedMode}`));
      if (selectedMode === "lan") refreshLanRooms();
      playSfx("click");
    });
  });

  document.querySelectorAll(".nd-diff-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedDiff = btn.dataset.diff;
      document.querySelectorAll(".nd-diff-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
      playSfx("click");
    });
  });

  $("btn-lobby-sound").addEventListener("click", toggleSound);
  $("btn-arena-sound").addEventListener("click", toggleSound);
  $("btn-start-ai").addEventListener("click", () => startOfflineMatch("ai"));
  $("btn-start-local").addEventListener("click", () => startOfflineMatch("local"));
  $("btn-lan-create").addEventListener("click", () => lanJoinOrCreate(true));
  $("btn-lan-join").addEventListener("click", () => lanJoinOrCreate(false));
  $("btn-lan-refresh").addEventListener("click", refreshLanRooms);

  const leaveToLobby = () => {
    clearTimeout(aiTimer);
    if (game.mode === "lan" && game.roomId && game.token) {
      fetch(`${API_BASE}/nemda/room/leave`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: game.roomId, token: game.token }),
      }).catch(() => {});
    }
    closeSse();
    game.roomId = "";
    game.token = "";
    game.myPlayerId = "";
    game.hostId = "";
    elArena.classList.add("is-hidden");
    elLobby.classList.remove("is-hidden");
    if (selectedMode === "lan") refreshLanRooms();
  };

  $("btn-back-lobby").addEventListener("click", leaveToLobby);
  $("btn-wait-start").addEventListener("click", startLanMatch);
  $("btn-wait-cancel").addEventListener("click", leaveToLobby);
  $("btn-finish-switch-team").addEventListener("click", backToLanWait);
  $("btn-finish-lobby").addEventListener("click", leaveToLobby);

  const doRematch = () => {
    if (game.mode === "lan") {
      fetch(`${API_BASE}/nemda/action/rematch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ room_id: game.roomId, token: game.token }),
      }).catch(() => {});
    } else {
      resetOfflineRound();
    }
  };
  $("btn-rematch-top").addEventListener("click", doRematch);
  $("btn-finish-rematch").addEventListener("click", doRematch);

  // Boot
  syncSoundButtons();
  buildLobbySelectors();
  requestAnimationFrame(tick);
})();
