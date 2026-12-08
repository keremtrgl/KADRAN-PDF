//! The series hub's info file (spec §10.2): every installed product leaves a
//! small JSON file where the hub app finds it. A per-user install writes it
//! under `%LOCALAPPDATA%\<series>\apps\`, an install for everyone under
//! `%ProgramData%\<series>\apps\`; the hub reads both.

use std::path::{Path, PathBuf};

use serde_json::json;

use crate::config::ProductConfig;
use crate::install_info::Scope;
use crate::system::KnownPaths;
use crate::uninstall_entry::uninstall_command;

/// The hub entry's format.
pub const HUB_SCHEMA: u32 = 1;

/// The `apps` folder of the series for `scope`.
pub fn hub_dir(cfg: &ProductConfig, scope: Scope, paths: &KnownPaths) -> PathBuf {
    let base = match scope {
        Scope::User => &paths.local_app_data,
        Scope::Machine => &paths.program_data,
    };
    base.join(&cfg.series).join("apps")
}

/// `{LocalAppData}\<series>\apps\<id>.json` (User) or
/// `{ProgramData}\<series>\apps\<id>.json` (Machine).
pub fn hub_file(cfg: &ProductConfig, scope: Scope, paths: &KnownPaths) -> PathBuf {
    hub_dir(cfg, scope, paths).join(format!("{}.json", cfg.id))
}

/// `{ schema, id, name, version, exe, icon, installDir, scope, uninstall }`:
/// full paths, and the uninstaller's command line.
pub fn hub_entry(cfg: &ProductConfig, scope: Scope, dir: &Path) -> serde_json::Value {
    let path = |p: PathBuf| p.to_string_lossy().into_owned();
    json!({
        "schema": HUB_SCHEMA,
        "id": cfg.id,
        "name": cfg.name,
        "version": cfg.version,
        "exe": path(dir.join(&cfg.exe)),
        "icon": path(dir.join(&cfg.icon)),
        "installDir": path(dir.to_path_buf()),
        "scope": scope,
        "uninstall": uninstall_command(cfg, dir),
    })
}
