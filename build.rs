use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

fn main() {
    println!("cargo:rerun-if-changed=static/nemda.css");
    println!("cargo:rerun-if-changed=static/nemda.js");
    println!("cargo:rerun-if-changed=static/nemda_mesh.js");
    println!("cargo:rerun-if-changed=templates/nem_da.html");
    let sha = git_short_sha().unwrap_or_else(|| "web".to_string());
    let version = format!("{sha}-{}", unix_seconds());
    println!("cargo:rustc-env=POKER_CACHE_VERSION={version}");
}

fn git_short_sha() -> Option<String> {
    let output = Command::new("git")
        .args(["rev-parse", "--short", "HEAD"])
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let sha = String::from_utf8(output.stdout).ok()?;
    let trimmed = sha.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_owned())
    }
}

fn unix_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}
