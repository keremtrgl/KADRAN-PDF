//! Starting the installed program, and Windows' Default apps page.
//!
//! The program never runs as administrator: from an elevated setup (started
//! with "Run as administrator", or a silent install for everyone) it is
//! started through the desktop's own shell (Explorer), which runs as the
//! signed-in user without elevation.

use std::io;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};

use kadran_install_core::install_info::Scope;
use windows::Win32::System::Com::{
    CLSCTX_LOCAL_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
    CoUninitialize, IDispatch, IServiceProvider,
};
use windows::Win32::System::Threading::{CREATE_NEW_PROCESS_GROUP, DETACHED_PROCESS};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Shell::{
    CSIDL_DESKTOP, IShellBrowser, IShellDispatch2, IShellFolderViewDual, IShellView, IShellWindows,
    SID_STopLevelBrowser, SVGIO_BACKGROUND, SWC_DESKTOP, SWFO_NEEDDISPATCH, ShellExecuteW,
    ShellWindows,
};
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;
use windows::core::{BSTR, HSTRING, Interface, w};

use crate::elevate::is_elevated;

/// Starts `exe` without administrator rights, on its own (not tied to the
/// setup's console or job), working in its folder.
pub fn launch_app(exe: &Path) -> io::Result<()> {
    let dir = exe
        .parent()
        .ok_or_else(|| io::Error::other("the program has no folder"))?;
    if is_elevated() {
        return launch_through_shell(exe, dir);
    }
    Command::new(exe)
        .current_dir(dir)
        .creation_flags(DETACHED_PROCESS.0 | CREATE_NEW_PROCESS_GROUP.0)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map(|_| ())
}

struct Com;

impl Com {
    fn enter() -> io::Result<Self> {
        // SAFETY: paired with CoUninitialize in Drop.
        unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }
            .ok()
            .map_err(io::Error::from)?;
        Ok(Com)
    }
}

impl Drop for Com {
    fn drop(&mut self) {
        // SAFETY: CoInitializeEx succeeded on this thread.
        unsafe { CoUninitialize() };
    }
}

/// Asks the desktop's shell (Explorer, the user's unelevated process) to
/// start `exe`: ShellWindows → the desktop's view → its Shell.Application →
/// IShellDispatch2::ShellExecute. An error when there is no desktop shell;
/// the program is then not started at all, never elevated.
pub fn launch_through_shell(exe: &Path, dir: &Path) -> io::Result<()> {
    let _com = Com::enter()?;
    // SAFETY: COM calls on live interfaces; the VARIANTs and BSTRs outlive each call.
    unsafe {
        let windows: IShellWindows = CoCreateInstance(&ShellWindows, None, CLSCTX_LOCAL_SERVER)?;
        let desktop = VARIANT::from(CSIDL_DESKTOP as i32);
        let empty = VARIANT::default();
        let mut hwnd = 0i32;
        let found: IDispatch =
            windows.FindWindowSW(&desktop, &empty, SWC_DESKTOP, &mut hwnd, SWFO_NEEDDISPATCH)?;
        let provider: IServiceProvider = found.cast()?;
        let browser: IShellBrowser = provider.QueryService(&SID_STopLevelBrowser)?;
        let view: IShellView = browser.QueryActiveShellView()?;
        let background: IDispatch = view.GetItemObject(SVGIO_BACKGROUND)?;
        let folder_view: IShellFolderViewDual = background.cast()?;
        let shell: IShellDispatch2 = folder_view.Application()?.cast()?;
        shell.ShellExecute(
            &BSTR::from(exe.to_string_lossy().as_ref()),
            &VARIANT::from(BSTR::new()),
            &VARIANT::from(BSTR::from(dir.to_string_lossy().as_ref())),
            &VARIANT::from(BSTR::from("open")),
            &VARIANT::from(SW_SHOWNORMAL.0),
        )?;
    }
    Ok(())
}

/// The page of Windows Settings where the user makes the program the default:
/// `ms-settings:defaultapps?registeredAppUser=<name>` for a per-user install,
/// `?registeredAppMachine=<name>` for everyone (the name percent-encoded).
pub fn default_apps_url(scope: Scope, app_name: &str) -> String {
    let key = match scope {
        Scope::User => "registeredAppUser",
        Scope::Machine => "registeredAppMachine",
    };
    format!(
        "ms-settings:defaultapps?{key}={}",
        encode_component(app_name)
    )
}

/// As JavaScript's encodeURIComponent.
fn encode_component(text: &str) -> String {
    let mut out = String::new();
    for b in text.bytes() {
        if b.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&b) {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn open(target: &str) -> bool {
    // SAFETY: NUL-terminated strings that outlive the call.
    let result = unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            &HSTRING::from(target),
            None,
            None,
            SW_SHOWNORMAL,
        )
    };
    result.0 as isize > 32
}

/// Opens [`default_apps_url`]; if Windows refuses it, the general Default
/// apps page. False when neither opened.
pub fn open_default_apps(scope: Scope, app_name: &str) -> bool {
    open(&default_apps_url(scope, app_name)) || open("ms-settings:defaultapps")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    const LINE_END: char = '\n';

    #[test]
    fn the_default_apps_page_names_the_registered_app() {
        assert_eq!(
            default_apps_url(Scope::User, "Kadran PDF"),
            "ms-settings:defaultapps?registeredAppUser=Kadran%20PDF"
        );
        assert_eq!(
            default_apps_url(Scope::Machine, "Kadran PDF"),
            "ms-settings:defaultapps?registeredAppMachine=Kadran%20PDF"
        );
        assert_eq!(encode_component("Ödev & ı?"), "%C3%96dev%20%26%20%C4%B1%3F");
    }

    #[test]
    fn the_program_starts_in_its_folder_on_its_own() {
        if is_elevated() {
            // From an elevated test Explorer would start it, without this test's environment.
            return;
        }
        let root = kadran_install_core::test_support::turkish_temp_root();
        let dir = root.path().join("Kadran PDF");
        std::fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("pdf-viewer.exe");
        std::fs::copy(kadran_install_core::test_support::fake_app_exe(), &exe).unwrap();
        let log = root.path().join("log ö.txt");
        // The fake app inherits the variable; it logs its own path and exits at once.
        // SAFETY: no other test of this binary reads or sets it.
        unsafe { std::env::set_var("KADRAN_FAKE_APP_LOG", &log) };
        let started = launch_app(&exe);
        unsafe { std::env::remove_var("KADRAN_FAKE_APP_LOG") };
        started.unwrap();
        let start = Instant::now();
        while std::fs::read_to_string(&log).map_or(true, |l| !l.ends_with(LINE_END))
            && start.elapsed() < Duration::from_secs(20)
        {
            std::thread::sleep(Duration::from_millis(50));
        }
        let line = std::fs::read_to_string(&log).unwrap();
        assert_eq!(line.trim_end(), exe.to_string_lossy());
    }
}
