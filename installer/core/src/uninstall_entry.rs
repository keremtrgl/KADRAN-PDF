//! The entry Windows' "Installed apps" lists, under
//! `Software\Microsoft\Windows\CurrentVersion\Uninstall\<id>` of the install's hive.

use std::path::Path;

use crate::config::ProductConfig;
use crate::system::RegValue;

/// `Software\Microsoft\Windows\CurrentVersion\Uninstall\<id>`.
pub fn uninstall_key(cfg: &ProductConfig) -> String {
    format!(
        r"Software\Microsoft\Windows\CurrentVersion\Uninstall\{}",
        cfg.id
    )
}

/// The uninstaller's command line: `"<dir>\<uninstaller>" --uninstall`.
pub fn uninstall_command(cfg: &ProductConfig, dir: &Path) -> String {
    format!(
        "\"{}\" --uninstall",
        dir.join(&cfg.uninstaller_name).to_string_lossy()
    )
}

/// The entry's values, in the order they are written. `install_date` is
/// `YYYYMMDD` (local time, as Windows shows it). `EstimatedSize` is in KB,
/// rounded up.
pub fn uninstall_values(
    cfg: &ProductConfig,
    dir: &Path,
    install_date: &str,
) -> Vec<(String, RegValue)> {
    let s = |v: String| RegValue::Str(v);
    let command = uninstall_command(cfg, dir);
    let kb = cfg.installed_size.div_ceil(1024);
    vec![
        ("DisplayName".into(), s(cfg.name.clone())),
        ("DisplayVersion".into(), s(cfg.version.clone())),
        ("Publisher".into(), s(cfg.publisher.clone())),
        (
            "DisplayIcon".into(),
            s(format!("\"{}\",0", dir.join(&cfg.exe).to_string_lossy())),
        ),
        (
            "InstallLocation".into(),
            s(dir.to_string_lossy().into_owned()),
        ),
        ("UninstallString".into(), s(command.clone())),
        (
            "QuietUninstallString".into(),
            s(format!("{command} --silent")),
        ),
        (
            "EstimatedSize".into(),
            RegValue::Dword(u32::try_from(kb).unwrap_or(u32::MAX)),
        ),
        ("NoModify".into(), RegValue::Dword(1)),
        ("NoRepair".into(), RegValue::Dword(1)),
        ("InstallDate".into(), s(install_date.to_string())),
    ]
}
