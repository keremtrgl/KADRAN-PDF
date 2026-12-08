//! The window needs the Microsoft Edge WebView2 Runtime. It ships with
//! Windows 11 and was pushed to every supported Windows 10; when it is
//! missing the setup says where to get it (main.rs, `Failure::WebView2Missing`)
//! and stops (no bootstrapper is
//! bundled or downloaded: a download needs the user's consent). A silent
//! install has no window and never asks.

use kadran_install_core::system::{Hive, RegValue, Registry};

/// The runtime's EdgeUpdate client id.
pub const WEBVIEW2_CLIENT: &str = "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}";

/// The installed runtime's version: HKLM's (per-machine install, 32-bit
/// registry view) first, then HKCU's (per-user install). An empty version
/// or "0.0.0.0" (left behind by an uninstall) counts as missing.
pub fn webview2_version(reg: &dyn Registry) -> Option<String> {
    let places = [
        (
            Hive::LocalMachine,
            format!(r"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT}"),
        ),
        (
            Hive::CurrentUser,
            format!(r"Software\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT}"),
        ),
    ];
    places
        .iter()
        .find_map(|(hive, key)| match reg.get(*hive, key, Some("pv")) {
            Ok(Some(RegValue::Str(v))) => {
                let v = v.trim();
                (!v.is_empty() && v != "0.0.0.0").then(|| v.to_string())
            }
            _ => None,
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use kadran_install_core::system::{MemRegistry, WinRegistry};

    fn machine() -> String {
        format!(r"SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT}")
    }

    fn user() -> String {
        format!(r"Software\Microsoft\EdgeUpdate\Clients\{WEBVIEW2_CLIENT}")
    }

    fn pv(v: &str) -> RegValue {
        RegValue::Str(v.into())
    }

    #[test]
    fn webview2_is_found_in_either_hive_and_0_0_0_0_is_missing() {
        let mut reg = MemRegistry::new();
        assert_eq!(webview2_version(&reg), None);

        reg.set(
            Hive::LocalMachine,
            &machine(),
            Some("pv"),
            &pv("131.0.2903.112"),
        )
        .unwrap();
        assert_eq!(webview2_version(&reg).as_deref(), Some("131.0.2903.112"));

        let mut reg = MemRegistry::new();
        reg.set(Hive::CurrentUser, &user(), Some("pv"), &pv("130.0.1.2"))
            .unwrap();
        assert_eq!(webview2_version(&reg).as_deref(), Some("130.0.1.2"));

        // Left behind by an uninstall, or empty: missing, and the other hive is asked.
        let mut reg = MemRegistry::new();
        reg.set(Hive::LocalMachine, &machine(), Some("pv"), &pv("0.0.0.0"))
            .unwrap();
        reg.set(Hive::CurrentUser, &user(), Some("pv"), &pv(""))
            .unwrap();
        assert_eq!(webview2_version(&reg), None);
        reg.set(Hive::CurrentUser, &user(), Some("pv"), &pv("129.0.0.1"))
            .unwrap();
        assert_eq!(webview2_version(&reg).as_deref(), Some("129.0.0.1"));

        // A value of another type does not count.
        let mut reg = MemRegistry::new();
        reg.set(
            Hive::LocalMachine,
            &machine(),
            Some("pv"),
            &RegValue::Dword(1),
        )
        .unwrap();
        assert_eq!(webview2_version(&reg), None);

        // This machine's real registry is only read (the answer depends on the machine).
        let _ = webview2_version(&WinRegistry::system());
    }
}
