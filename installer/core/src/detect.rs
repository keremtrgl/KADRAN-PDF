//! Finding an existing install, and what a new installer does about it.

use std::cmp::Ordering;
use std::path::PathBuf;

use crate::config::{ProductConfig, parse_version};
use crate::install_info::{InstallInfo, Scope};
use crate::system::{RegValue, Registry};
use crate::uninstall_entry::uninstall_key;

/// An install found through its Uninstall entry.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Installed {
    pub scope: Scope,
    pub version: String,
    pub dir: PathBuf,
    /// Its `install.json`, when it is there and of this product.
    pub info: Option<InstallInfo>,
}

/// What running the installer does to what is installed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode {
    /// Nothing installed yet.
    Install,
    /// An older version is replaced.
    Update,
    /// The same version again.
    Reinstall,
    /// A newer version is installed: refused.
    Downgrade,
}

/// The installs of the product, per-user first, then for everyone: the
/// Uninstall entry of each hive and the `install.json` in its InstallLocation.
pub fn detect(cfg: &ProductConfig, reg: &dyn Registry) -> Vec<Installed> {
    [Scope::User, Scope::Machine]
        .into_iter()
        .filter_map(|scope| detect_in(cfg, reg, scope))
        .collect()
}

/// The install of `scope`, if there is one. Reads only that scope's hive.
pub fn detect_in(cfg: &ProductConfig, reg: &dyn Registry, scope: Scope) -> Option<Installed> {
    let hive = scope.hive();
    let key = uninstall_key(cfg);
    let text = |name: &str| match reg.get(hive, &key, Some(name)) {
        Ok(Some(RegValue::Str(s))) if !s.trim().is_empty() => Some(s),
        _ => None,
    };
    let dir = PathBuf::from(text("InstallLocation")?);
    let info = InstallInfo::read(&dir).filter(|i| i.product_id == cfg.id);
    let version = match &info {
        Some(i) => i.version.clone(),
        None => text("DisplayVersion")?,
    };
    Some(Installed {
        scope,
        version,
        dir,
        info,
    })
}

/// Compares `MAJOR.MINOR.PATCH` versions by number; None if either is not one.
pub fn compare_versions(a: &str, b: &str) -> Option<Ordering> {
    Some(parse_version(a)?.cmp(&parse_version(b)?))
}

/// The mode for installing `new_version` over `installed`. An installed
/// version that cannot be read is replaced (Update).
pub fn mode_for(installed: Option<&Installed>, new_version: &str) -> Mode {
    let Some(installed) = installed else {
        return Mode::Install;
    };
    match compare_versions(new_version, &installed.version) {
        Some(Ordering::Greater) | None => Mode::Update,
        Some(Ordering::Equal) => Mode::Reinstall,
        Some(Ordering::Less) => Mode::Downgrade,
    }
}

/// The free space an install needs, in bytes: `ceil(size × 1.1)` for a new
/// install, `ceil(size × 2.1)` when an installed copy stays on disk until the
/// new one is in place (update, reinstall). The setup screen shows the same.
pub fn required_space(size: u64, mode: Mode) -> u64 {
    let tenths: u128 = match mode {
        Mode::Install => 11,
        Mode::Update | Mode::Reinstall | Mode::Downgrade => 21,
    };
    let need = (size as u128 * tenths).div_ceil(10);
    u64::try_from(need).unwrap_or(u64::MAX)
}
