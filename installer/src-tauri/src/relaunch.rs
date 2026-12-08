//! The uninstaller lives in the folder it removes, and a running exe cannot
//! be deleted: it copies itself to a fresh folder and runs from there.
//! - Unelevated, that folder is in the user's %TEMP%.
//! - Elevated (an administrator's shell, "Run as administrator", a
//!   deployment tool), never: an elevated process must not run anything from
//!   a folder the user can change. The folder is made under
//!   `%SystemRoot%\Temp` with the administrators-only DACL, checked and held
//!   through a handle while the exe is copied in and started.
//!
//! The window's WebView profile lives in %TEMP% too. Whatever this leaves
//! behind (the copy, the profile) is deleted by a hidden cmd.exe a moment
//! after the setup exits.
//!
//! A silent uninstall waits for its copy's result and exits with it: the
//! copy writes one line, `kadran-setup-result <code>`, to its stdout (a pipe
//! to this process), then waits for this process to exit and removes the
//! uninstaller it was copied from.

use std::fs;
use std::io::{self, BufRead, BufReader, Write};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use kadran_install_core::dirs::is_below;
use kadran_install_core::system::{FolderSecurity, HeldDir, KnownPaths};
use windows::Win32::Foundation::{CloseHandle, WAIT_OBJECT_0};
use windows::Win32::System::SystemInformation::GetSystemDirectoryW;
use windows::Win32::System::Threading::{
    CREATE_NO_WINDOW, OpenProcess, PROCESS_SYNCHRONIZE, WaitForSingleObject,
};

/// The name every copy's folder starts with.
pub const COPY_PREFIX: &str = "kadran-uninstall-";

/// What the copy of a silent uninstall writes to its stdout, then its exit code.
pub const RESULT_PREFIX: &str = "kadran-setup-result ";

/// `exe` (the uninstaller) runs from inside `install_dir`, which it is to remove.
pub fn needs_temp_relaunch(exe: &Path, install_dir: &Path) -> bool {
    is_below(exe, install_dir)
}

/// The folder an elevated uninstaller copies itself into: `%SystemRoot%\Temp`.
pub fn machine_temp(paths: &KnownPaths) -> PathBuf {
    paths.windows.join("Temp")
}

/// The copy of the uninstaller, in its new folder.
pub struct PreparedCopy {
    pub folder: PathBuf,
    pub exe: PathBuf,
    /// Elevated: the folder, held open so it cannot be renamed or deleted
    /// until the copy has started.
    _held: Option<HeldDir>,
}

/// Copies `exe` into a new folder (never one that exists):
/// - unelevated: `<temp>\kadran-uninstall-<pid>`;
/// - elevated: `<SystemRoot>\Temp\kadran-uninstall-<pid>-<random>`, created
///   with the administrators-only DACL ([`FolderSecurity::create_admin_only`]),
///   then opened and held by handle and checked to be an administrators-only
///   folder owned by the administrators before anything is copied into it.
pub fn prepare_copy(
    paths: &KnownPaths,
    security: &dyn FolderSecurity,
    elevated: bool,
    exe: &Path,
) -> io::Result<PreparedCopy> {
    let name = exe
        .file_name()
        .ok_or_else(|| io::Error::other("the exe has no name"))?;
    let pid = std::process::id();
    let (folder, held) = if elevated {
        let base = machine_temp(paths);
        let mut made = None;
        for attempt in 0..8u32 {
            let nanos = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map_or(0, |d| d.as_nanos());
            let folder = base.join(format!("{COPY_PREFIX}{pid}-{nanos:x}{attempt}"));
            match security.create_admin_only(&folder) {
                Ok(()) => {
                    made = Some(folder);
                    break;
                }
                Err(e) if e.kind() == io::ErrorKind::AlreadyExists => continue,
                Err(e) => return Err(e),
            }
        }
        let folder = made.ok_or_else(|| io::Error::other("no free folder name"))?;
        let checked = security.hold_admin_dir(&folder).and_then(|held| {
            let held = held.ok_or_else(|| {
                io::Error::other(format!("{} is not the administrators'", folder.display()))
            })?;
            if !security.admins_only(&folder)? {
                return Err(io::Error::other(format!(
                    "others can change {}",
                    folder.display()
                )));
            }
            Ok(held)
        });
        match checked {
            Ok(held) => (folder, Some(held)),
            Err(e) => {
                let _ = fs::remove_dir(&folder);
                return Err(e);
            }
        }
    } else {
        let folder = paths.temp.join(format!("{COPY_PREFIX}{pid}"));
        fs::create_dir(&folder)?;
        (folder, None)
    };
    let copy = folder.join(name);
    if let Err(e) = fs::copy(exe, &copy) {
        drop(held);
        let _ = fs::remove_dir_all(&folder);
        return Err(e);
    }
    Ok(PreparedCopy {
        folder,
        exe: copy,
        _held: held,
    })
}

/// Copies this exe ([`prepare_copy`]) and starts the copy with `args`,
/// `--from-temp <install_dir>` and `--parent-pid <this process>`.
/// - With the window: returns 0 at once; the copy waits until this process
///   has exited, then shows its window.
/// - Silent: waits for the copy's result line and returns its code (the
///   copy's exit code if it ended without one).
pub fn relaunch_from_temp(
    paths: &KnownPaths,
    security: &dyn FolderSecurity,
    elevated: bool,
    args: &[String],
    install_dir: &Path,
    silent: bool,
) -> io::Result<i32> {
    let exe = std::env::current_exe()?;
    let prepared = prepare_copy(paths, security, elevated, &exe)?;
    let mut command = Command::new(&prepared.exe);
    command
        .args(args)
        .arg("--from-temp")
        .arg(install_dir)
        .arg("--parent-pid")
        .arg(std::process::id().to_string())
        .current_dir(&prepared.folder)
        .stdin(Stdio::null());
    if silent {
        command.stdout(Stdio::piped());
    }
    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(e) => {
            let folder = prepared.folder.clone();
            drop(prepared);
            let _ = fs::remove_dir_all(&folder);
            return Err(e);
        }
    };
    drop(prepared);
    if !silent {
        return Ok(0);
    }
    let reported = child
        .stdout
        .take()
        .and_then(|out| read_result(BufReader::new(out), &mut io::stdout().lock()));
    match reported {
        Some(code) => Ok(code),
        None => Ok(child.wait()?.code().unwrap_or(1)),
    }
}

/// The code in the first `kadran-setup-result <code>` line; the copy's
/// lines before it (its notes) go on to `forward`, this process's stdout.
pub fn read_result(reader: impl BufRead, forward: &mut dyn Write) -> Option<i32> {
    for line in reader.lines().map_while(Result::ok) {
        match line.trim().strip_prefix(RESULT_PREFIX) {
            Some(code) => {
                if let Ok(code) = code.trim().parse() {
                    let _ = forward.flush();
                    return Some(code);
                }
            }
            None => {
                let _ = writeln!(forward, "{line}");
            }
        }
    }
    let _ = forward.flush();
    None
}

/// The copy's side: tells the uninstaller it was started from how it ended.
pub fn report_result(code: i32) {
    let mut out = io::stdout().lock();
    let _ = writeln!(out, "{RESULT_PREFIX}{code}");
    let _ = out.flush();
}

/// The folder of the uninstaller's copy that `exe` is, if it is one: named
/// `kadran-uninstall-…`, directly in the user's or Windows' temp folder.
pub fn own_copy_folder(exe: &Path, paths: &KnownPaths) -> Option<PathBuf> {
    let folder = exe.parent()?;
    let name = folder.file_name()?.to_string_lossy();
    let parent = folder.parent()?;
    let in_temp = parent == paths.temp || parent == machine_temp(paths);
    (in_temp && name.starts_with(COPY_PREFIX)).then(|| folder.to_path_buf())
}

/// Waits up to `timeout` for process `pid` to exit. True when it has (or
/// cannot be found: it is gone).
pub fn wait_for_exit(pid: u32, timeout: Duration) -> bool {
    // SAFETY: the handle is closed below.
    unsafe {
        let Ok(process) = OpenProcess(PROCESS_SYNCHRONIZE, false, pid) else {
            return true;
        };
        let gone = WaitForSingleObject(
            process,
            timeout.as_millis().min(u32::MAX as u128 - 1) as u32,
        ) == WAIT_OBJECT_0;
        let _ = CloseHandle(process);
        gone
    }
}

/// The window's WebView2 profile: `<temp>\kadran-setup-<pid>`, never
/// %LOCALAPPDATA%, so nothing stays behind.
pub fn webview_data_dir(paths: &KnownPaths) -> PathBuf {
    paths
        .temp
        .join(format!("kadran-setup-{}", std::process::id()))
}

/// The arguments of the hidden cmd.exe that deletes `paths` (folders with
/// `rmdir /s /q`, files with `del /f /q`) after about two seconds. A path
/// with `%` or `"` (which cmd would read as its own) and a path that does
/// not exist are left alone. None when nothing is left to delete.
pub fn cleanup_command(paths: &[PathBuf]) -> Option<String> {
    let mut steps = Vec::new();
    for path in paths {
        let text = path.to_string_lossy();
        if text.is_empty() || text.contains(['%', '"']) {
            continue;
        }
        match fs::symlink_metadata(path) {
            Ok(meta) if meta.is_dir() => steps.push(format!("rmdir /s /q \"{text}\"")),
            Ok(_) => steps.push(format!("del /f /q \"{text}\"")),
            Err(_) => {}
        }
    }
    if steps.is_empty() {
        return None;
    }
    Some(format!(
        "/d /c ping -n 3 127.0.0.1>nul & {}",
        steps.join(" & ")
    ))
}

/// Windows' System32 folder.
fn system_dir() -> Option<PathBuf> {
    let mut buf = vec![0u16; 1024];
    // SAFETY: the buffer outlives the call.
    let n = unsafe { GetSystemDirectoryW(Some(&mut buf)) } as usize;
    (n > 0 && n < buf.len()).then(|| PathBuf::from(String::from_utf16_lossy(&buf[..n])))
}

/// Starts [`cleanup_command`] in `%SystemRoot%\System32\cmd.exe` (by its
/// full path, working in System32, so no other `ping` is found), hidden,
/// and returns at once. Errors are ignored: the cost is a leftover folder
/// in %TEMP%.
pub fn schedule_self_cleanup(paths: &[PathBuf]) {
    let (Some(args), Some(system)) = (cleanup_command(paths), system_dir()) else {
        return;
    };
    let _ = Command::new(system.join("cmd.exe"))
        .raw_arg(args)
        .current_dir(&system)
        .creation_flags(CREATE_NO_WINDOW.0)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{Duration, Instant};

    #[test]
    fn the_uninstaller_moves_to_temp_when_it_runs_inside_the_install_folder() {
        let dir = Path::new(r"C:\Users\Gökhan Işık\AppData\Local\Programs\Kadran PDF");
        assert!(needs_temp_relaunch(
            &dir.join("Uninstall Kadran PDF.exe"),
            dir
        ));
        assert!(needs_temp_relaunch(
            Path::new(
                r"c:\users\gökhan işık\appdata\local\programs\kadran pdf\Uninstall Kadran PDF.exe"
            ),
            dir
        ));
        assert!(!needs_temp_relaunch(
            Path::new(
                r"C:\Users\Gökhan Işık\AppData\Local\Temp\kadran-uninstall-7\Uninstall Kadran PDF.exe"
            ),
            dir
        ));
        assert!(!needs_temp_relaunch(
            Path::new(
                r"C:\Users\Gökhan Işık\AppData\Local\Programs\Kadran PDF 2\Uninstall Kadran PDF.exe"
            ),
            dir
        ));
    }

    /// A stand-in for the uninstaller: a small file with an exe's name.
    fn fake_uninstaller(root: &Path) -> PathBuf {
        let dir = root.join("Programs").join("Kadran PDF");
        fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("Uninstall Kadran PDF.exe");
        fs::write(&exe, b"MZ uninstaller").unwrap();
        exe
    }

    #[test]
    fn unelevated_the_copy_goes_to_the_users_temp_folder() {
        let root = kadran_install_core::test_support::turkish_temp_root();
        let paths = KnownPaths::redirected(root.path());
        let exe = fake_uninstaller(root.path());
        let security = kadran_install_core::system::FakeFolderSecurity::default();
        let copy = prepare_copy(&paths, &security, false, &exe).unwrap();
        assert_eq!(
            copy.folder,
            paths
                .temp
                .join(format!("kadran-uninstall-{}", std::process::id()))
        );
        assert_eq!(copy.exe, copy.folder.join("Uninstall Kadran PDF.exe"));
        assert_eq!(fs::read(&copy.exe).unwrap(), b"MZ uninstaller");
        assert!(security.created.borrow().is_empty());
        assert_eq!(
            own_copy_folder(&copy.exe, &paths),
            Some(copy.folder.clone())
        );
        // A second copy from the same process never reuses the folder.
        assert!(prepare_copy(&paths, &security, false, &exe).is_err());
    }

    #[test]
    fn elevated_the_copy_goes_to_a_new_administrators_only_folder_in_windows_temp() {
        let root = kadran_install_core::test_support::turkish_temp_root();
        let paths = KnownPaths::redirected(root.path());
        fs::create_dir_all(machine_temp(&paths)).unwrap();
        let exe = fake_uninstaller(root.path());
        let security = kadran_install_core::system::FakeFolderSecurity::default();
        let first = prepare_copy(&paths, &security, true, &exe).unwrap();
        let second = prepare_copy(&paths, &security, true, &exe).unwrap();
        for copy in [&first, &second] {
            assert_eq!(copy.folder.parent(), Some(machine_temp(&paths).as_path()));
            assert!(!copy.folder.starts_with(&paths.temp));
            assert!(
                copy.folder
                    .file_name()
                    .unwrap()
                    .to_string_lossy()
                    .starts_with(&format!("kadran-uninstall-{}-", std::process::id()))
            );
            assert_eq!(fs::read(&copy.exe).unwrap(), b"MZ uninstaller");
            assert_eq!(
                own_copy_folder(&copy.exe, &paths),
                Some(copy.folder.clone())
            );
        }
        // Each made with the administrators-only DACL, and each a new one.
        assert_eq!(
            *security.created.borrow(),
            vec![first.folder.clone(), second.folder.clone()]
        );
        assert_ne!(first.folder, second.folder);
        // nothing in the user's temp folder
        assert_eq!(fs::read_dir(&paths.temp).unwrap().count(), 0);
    }

    #[test]
    fn the_real_admin_only_folder_is_made_and_checked_through_a_handle() {
        // Unelevated, the folder is made with the protected DACL but owned by
        // this user, so the check refuses it; elevated, the administrators own it.
        let root = kadran_install_core::test_support::turkish_temp_root();
        let paths = KnownPaths::redirected(root.path());
        fs::create_dir_all(machine_temp(&paths)).unwrap();
        let exe = fake_uninstaller(root.path());
        let made = prepare_copy(
            &paths,
            &kadran_install_core::system::WinFolderSecurity,
            true,
            &exe,
        );
        if crate::elevate::is_elevated() {
            assert!(made.is_ok());
        } else {
            assert!(made.is_err());
            // The refused folder is not left behind.
            assert_eq!(fs::read_dir(machine_temp(&paths)).unwrap().count(), 0);
        }
    }

    #[test]
    fn the_copys_result_line_is_found_among_other_lines() {
        let lines = |l: &[&str]| l.join("\r\n").into_bytes();
        let read = |text: Vec<u8>| {
            let mut forwarded = Vec::new();
            let code = read_result(text.as_slice(), &mut forwarded);
            (code, String::from_utf8(forwarded).unwrap())
        };
        let text = lines(&[
            "note: x",
            "kadran-setup-result 4",
            "kadran-setup-result 0",
            "",
        ]);
        assert_eq!(read(text), (Some(4), "note: x\n".to_string()));
        assert_eq!(read(lines(&["kadran-setup-result -3", ""])).0, Some(-3));
        assert_eq!(read(Vec::new()), (None, String::new()));
        assert_eq!(read(lines(&["kadran-setup-result x"])).0, None);
    }

    #[test]
    fn the_webview_profile_lives_in_temp() {
        let root = kadran_install_core::test_support::turkish_temp_root();
        let paths = KnownPaths::redirected(root.path());
        let dir = webview_data_dir(&paths);
        assert_eq!(dir.parent(), Some(paths.temp.as_path()));
        assert_eq!(
            dir.file_name().unwrap().to_string_lossy(),
            format!("kadran-setup-{}", std::process::id())
        );
        assert!(!dir.starts_with(&paths.local_app_data));
        // The real one too.
        let real = KnownPaths::system().unwrap();
        assert!(webview_data_dir(&real).starts_with(&real.temp));
    }

    #[test]
    fn the_self_cleanup_deletes_what_it_is_given_and_skips_what_cmd_would_misread() {
        let root = kadran_install_core::test_support::turkish_temp_root();
        let folder = root.path().join("kadran-setup-1 ö");
        fs::create_dir_all(folder.join("EBWebView")).unwrap();
        fs::write(folder.join("EBWebView").join("Local State"), "{}").unwrap();
        let file = root.path().join("kopya ı.exe");
        fs::write(&file, "x").unwrap();
        let percent = root.path().join("100%");
        fs::create_dir_all(&percent).unwrap();
        let missing = root.path().join("yok");

        let args =
            cleanup_command(&[folder.clone(), file.clone(), percent.clone(), missing]).unwrap();
        assert_eq!(
            args,
            format!(
                "/d /c ping -n 3 127.0.0.1>nul & rmdir /s /q \"{}\" & del /f /q \"{}\"",
                folder.display(),
                file.display()
            )
        );
        assert_eq!(cleanup_command(std::slice::from_ref(&percent)), None);

        schedule_self_cleanup(&[folder.clone(), file.clone()]);
        let start = Instant::now();
        while (folder.exists() || file.exists()) && start.elapsed() < Duration::from_secs(20) {
            std::thread::sleep(Duration::from_millis(100));
        }
        assert!(
            !folder.exists() && !file.exists(),
            "the hidden cmd.exe did not delete them"
        );
        assert!(percent.exists());
    }
}
