//! Helpers for tests of this crate and of the crates built on it
//! (feature `test-support`).

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;

/// The `kadran-fake-app` exe, built once per test process with the same
/// cargo and target folder as the running test.
///
/// The fake app appends one line per start to the file named by the
/// `KADRAN_FAKE_APP_LOG` environment variable: its own exe path, then each
/// argument, separated by tabs. With `--stay` it keeps a 1×1 window at
/// (-32000, -32000) that never takes the focus, and exits on WM_CLOSE (or
/// after two minutes, so a failed test leaves nothing running); without it,
/// it exits at once.
pub fn fake_app_exe() -> PathBuf {
    static EXE: OnceLock<PathBuf> = OnceLock::new();
    EXE.get_or_init(build_fake_app).clone()
}

fn build_fake_app() -> PathBuf {
    // <target>\<profile>\deps\<test>.exe, or <target>\<profile>\<bin>.exe.
    let me = std::env::current_exe().expect("current exe");
    let mut profile_dir = me.parent().expect("exe folder").to_path_buf();
    if profile_dir.file_name().is_some_and(|n| n == "deps") {
        profile_dir.pop();
    }
    let target_dir = profile_dir
        .parent()
        .expect("target folder above the profile folder")
        .to_path_buf();
    let release = profile_dir.file_name().is_some_and(|n| n == "release");

    let manifest = Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .expect("workspace folder")
        .join("Cargo.toml");
    let mut cmd = Command::new(env!("CARGO"));
    cmd.arg("build")
        .arg("--quiet")
        .arg("--manifest-path")
        .arg(&manifest)
        .arg("-p")
        .arg("kadran-fake-app")
        .arg("--target-dir")
        .arg(&target_dir);
    if release {
        cmd.arg("--release");
    }
    let status = cmd.status().expect("run cargo build for kadran-fake-app");
    assert!(
        status.success(),
        "building kadran-fake-app failed: {status}"
    );

    let exe = profile_dir.join("kadran-fake-app.exe");
    assert!(exe.is_file(), "{} was not built", exe.display());
    exe
}

/// A fresh temp folder whose name has a space and Turkish letters
/// (`kadran ö ı-…`). Deleted when dropped.
pub fn turkish_temp_root() -> tempfile::TempDir {
    tempfile::Builder::new()
        .prefix("kadran ö ı-")
        .tempdir()
        .expect("create a temp folder")
}
