//! The Windows folders the installer writes to, real or redirected under a
//! test root.

use std::ffi::OsString;
use std::io;
use std::os::windows::ffi::OsStringExt;
use std::path::{Path, PathBuf};

use windows::Win32::System::Com::CoTaskMemFree;
use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
use windows::Win32::UI::Shell::{
    FOLDERID_CommonPrograms, FOLDERID_Desktop, FOLDERID_LocalAppData, FOLDERID_ProgramData,
    FOLDERID_ProgramFiles, FOLDERID_Programs, FOLDERID_PublicDesktop, FOLDERID_RoamingAppData,
    FOLDERID_UserProgramFiles, FOLDERID_Windows, KF_FLAG_DONT_VERIFY, SHGetKnownFolderPath,
};
use windows::core::{GUID, s, w};

use crate::config::{KnownFolder, split_placeholder};

/// Every folder the installer may write to or read from.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct KnownPaths {
    /// `%APPDATA%`
    pub app_data: PathBuf,
    /// `%LOCALAPPDATA%`
    pub local_app_data: PathBuf,
    /// The user's temp folder.
    pub temp: PathBuf,
    /// `%ProgramFiles%` (the 64-bit one).
    pub program_files: PathBuf,
    /// `%ProgramData%`
    pub program_data: PathBuf,
    /// `%LOCALAPPDATA%\Programs`
    pub user_programs: PathBuf,
    /// The user's `…\Start Menu\Programs`.
    pub user_start_menu: PathBuf,
    /// Everyone's `…\Start Menu\Programs`.
    pub common_start_menu: PathBuf,
    /// The user's desktop (also when OneDrive has moved it).
    pub user_desktop: PathBuf,
    /// `C:\Users\Public\Desktop`
    pub public_desktop: PathBuf,
    /// `C:\Windows`
    pub windows: PathBuf,
}

fn known_folder(id: &GUID) -> io::Result<PathBuf> {
    // SAFETY: SHGetKnownFolderPath returns a CoTaskMemAlloc'd, NUL-terminated
    // string that we copy and free.
    unsafe {
        let p = SHGetKnownFolderPath(id, KF_FLAG_DONT_VERIFY, None).map_err(io::Error::from)?;
        let path = PathBuf::from(OsString::from_wide(p.as_wide()));
        CoTaskMemFree(Some(p.0 as *const _));
        Ok(path)
    }
}

type GetTempPathFn = unsafe extern "system" fn(u32, *mut u16) -> u32;

/// GetTempPath2W where Windows has it (newer Windows 10 and 11), otherwise
/// GetTempPathW. Looked up at run time so the exe still starts on an older
/// Windows 10 that lacks the export.
fn temp_dir() -> io::Result<PathBuf> {
    // SAFETY: kernel32 is always loaded; the function pointers have the
    // documented signature (DWORD BufferLength, LPWSTR Buffer) -> DWORD.
    unsafe {
        let kernel32 = GetModuleHandleW(w!("kernel32.dll")).map_err(io::Error::from)?;
        let get: GetTempPathFn = match GetProcAddress(kernel32, s!("GetTempPath2W")) {
            Some(f) => {
                std::mem::transmute::<unsafe extern "system" fn() -> isize, GetTempPathFn>(f)
            }
            None => match GetProcAddress(kernel32, s!("GetTempPathW")) {
                Some(f) => {
                    std::mem::transmute::<unsafe extern "system" fn() -> isize, GetTempPathFn>(f)
                }
                None => return Err(io::Error::last_os_error()),
            },
        };
        let mut buf = vec![0u16; 32_768];
        let n = get(buf.len() as u32, buf.as_mut_ptr());
        if n == 0 || n as usize > buf.len() {
            return Err(io::Error::last_os_error());
        }
        let mut wide = &buf[..n as usize];
        // GetTempPath ends the path with a backslash; drop it (not from "C:\").
        if wide.len() > 3 && wide.last() == Some(&(b'\\' as u16)) {
            wide = &wide[..wide.len() - 1];
        }
        Ok(PathBuf::from(OsString::from_wide(wide)))
    }
}

impl KnownPaths {
    /// The real folders of this user and machine (read only; nothing is
    /// created). Paths of folders that do not exist yet are still returned.
    pub fn system() -> io::Result<Self> {
        Ok(Self {
            app_data: known_folder(&FOLDERID_RoamingAppData)?,
            local_app_data: known_folder(&FOLDERID_LocalAppData)?,
            temp: temp_dir()?,
            program_files: known_folder(&FOLDERID_ProgramFiles)?,
            program_data: known_folder(&FOLDERID_ProgramData)?,
            user_programs: known_folder(&FOLDERID_UserProgramFiles)?,
            user_start_menu: known_folder(&FOLDERID_Programs)?,
            common_start_menu: known_folder(&FOLDERID_CommonPrograms)?,
            user_desktop: known_folder(&FOLDERID_Desktop)?,
            public_desktop: known_folder(&FOLDERID_PublicDesktop)?,
            windows: known_folder(&FOLDERID_Windows)?,
        })
    }

    /// Every folder moved below `root`, laid out like the real ones, and
    /// created. For tests and the setup's `--test-root`. A folder that
    /// cannot be created shows up as an error at its first use.
    pub fn redirected(root: &Path) -> Self {
        let start_menu = Path::new("Microsoft\\Windows\\Start Menu\\Programs");
        let local_app_data = root.join("LocalAppData");
        let paths = Self {
            app_data: root.join("AppData"),
            temp: root.join("Temp"),
            program_files: root.join("ProgramFiles"),
            program_data: root.join("ProgramData"),
            user_programs: local_app_data.join("Programs"),
            user_start_menu: root.join("AppData").join(start_menu),
            common_start_menu: root.join("ProgramData").join(start_menu),
            user_desktop: root.join("Desktop"),
            public_desktop: root.join("PublicDesktop"),
            windows: root.join("Windows"),
            local_app_data,
        };
        for dir in paths.all() {
            let _ = std::fs::create_dir_all(dir);
        }
        paths
    }

    /// Every folder, in field order.
    pub fn all(&self) -> [&Path; 11] {
        [
            &self.app_data,
            &self.local_app_data,
            &self.temp,
            &self.program_files,
            &self.program_data,
            &self.user_programs,
            &self.user_start_menu,
            &self.common_start_menu,
            &self.user_desktop,
            &self.public_desktop,
            &self.windows,
        ]
    }
}

/// Expands a config path: `{AppData}\x`, `{LocalAppData}\x` or `{Temp}\x`.
/// Anything else (another placeholder, no placeholder, the bare known folder,
/// an unsafe rest) gives `None`.
pub fn expand(template: &str, paths: &KnownPaths) -> Option<PathBuf> {
    let (folder, rest) = split_placeholder(template)?;
    let base = match folder {
        KnownFolder::AppData => &paths.app_data,
        KnownFolder::LocalAppData => &paths.local_app_data,
        KnownFolder::Temp => &paths.temp,
    };
    Some(base.join(rest))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redirected_paths_stay_under_the_root() {
        let root = tempfile::tempdir().unwrap();
        let paths = KnownPaths::redirected(root.path());
        let all = paths.all();
        for (i, p) in all.iter().enumerate() {
            assert!(p.starts_with(root.path()), "{p:?}");
            assert!(p.is_dir(), "{p:?} was created");
            for q in &all[i + 1..] {
                assert_ne!(p, q);
            }
        }
        assert_eq!(paths.user_programs, paths.local_app_data.join("Programs"));
        assert!(paths.user_start_menu.ends_with("Start Menu\\Programs"));
        assert!(paths.common_start_menu.ends_with("Start Menu\\Programs"));
    }

    #[test]
    fn expand_knows_only_three_placeholders() {
        let root = tempfile::tempdir().unwrap();
        let paths = KnownPaths::redirected(root.path());
        assert_eq!(
            expand("{AppData}\\pdf-viewer", &paths),
            Some(paths.app_data.join("pdf-viewer"))
        );
        assert_eq!(
            expand("{LocalAppData}\\Kadran\\apps", &paths),
            Some(paths.local_app_data.join("Kadran").join("apps"))
        );
        assert_eq!(
            expand("{Temp}\\kadran-x", &paths),
            Some(paths.temp.join("kadran-x"))
        );
        for bad in [
            "{ProgramFiles}\\x",
            "{Windows}\\x",
            "{UserDesktop}\\x",
            "%APPDATA%\\x",
            "C:\\x",
            "x",
            "{AppData}",
            "{AppData}\\",
            "{AppData}\\..\\x",
            "{appdata}\\x",
            "{AppData}\\{Temp}",
        ] {
            assert_eq!(expand(bad, &paths), None, "{bad}");
        }
    }

    #[test]
    fn system_paths_are_absolute_and_distinct() {
        let paths = KnownPaths::system().unwrap();
        let all = paths.all();
        for (i, p) in all.iter().enumerate() {
            assert!(p.is_absolute(), "{p:?}");
            assert!(!p.as_os_str().is_empty());
            for q in &all[i + 1..] {
                assert_ne!(p, q);
            }
        }
        assert!(paths.user_programs.starts_with(&paths.local_app_data));
        assert!(paths.windows.is_dir());
        assert!(paths.temp.is_dir());
        assert!(!paths.temp.to_string_lossy().ends_with('\\'));
    }
}
