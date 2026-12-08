//! Finding the program's running processes and asking them to close.

use std::collections::HashSet;
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, LPARAM, WPARAM};
use windows::Win32::Globalization::{CSTR_EQUAL, CompareStringOrdinal};
use windows::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};
use windows::Win32::System::Threading::{
    GetCurrentProcessId, OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
    QueryFullProcessImageNameW,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GW_OWNER, GetWindow, GetWindowThreadProcessId, IsWindowVisible, PostMessageW,
    WM_CLOSE,
};
use windows::core::BOOL;

pub trait Processes {
    /// Processes whose exe lies below `dir` (this process excluded).
    fn running_under(&self, dir: &Path) -> Vec<u32>;
    /// Posts WM_CLOSE to the visible top-level windows of `pids`; returns how
    /// many windows were asked.
    fn ask_to_close(&self, pids: &[u32]) -> usize;
    /// Waits until nothing runs below `dir`; false when `timeout` passed first.
    fn wait_gone(&self, dir: &Path, timeout: Duration) -> bool;
}

/// The real processes and windows of this session.
#[derive(Clone, Copy, Debug, Default)]
pub struct WinProcesses;

struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: the handle came from a successful Open/Create call.
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

fn image_path(pid: u32) -> Option<Vec<u16>> {
    // SAFETY: the handle is closed by `Handle`; the buffer length is passed in.
    unsafe {
        let process = Handle(OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?);
        let mut buf = vec![0u16; 32_768];
        let mut len = buf.len() as u32;
        QueryFullProcessImageNameW(
            process.0,
            PROCESS_NAME_WIN32,
            windows::core::PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .ok()?;
        buf.truncate(len as usize);
        Some(buf)
    }
}

/// `dir` as UTF-16 without trailing separators, plus its canonical spelling
/// (long names, real case) when it exists.
fn dir_forms(dir: &Path) -> Vec<Vec<u16>> {
    let mut forms = Vec::new();
    let mut push = |p: &Path| {
        let mut w: Vec<u16> = p.as_os_str().encode_wide().collect();
        while w.len() > 3 && matches!(w.last(), Some(&c) if c == b'\\' as u16 || c == b'/' as u16) {
            w.pop();
        }
        if !w.is_empty() && !forms.contains(&w) {
            forms.push(w);
        }
    };
    if let Ok(abs) = std::path::absolute(dir) {
        push(&abs);
    }
    if let Ok(canonical) = std::fs::canonicalize(dir) {
        let s = canonical.as_os_str().to_string_lossy();
        let plain = if let Some(rest) = s.strip_prefix(r"\\?\UNC\") {
            PathBuf::from(format!(r"\\{rest}"))
        } else if let Some(rest) = s.strip_prefix(r"\\?\") {
            PathBuf::from(rest)
        } else {
            canonical.clone()
        };
        push(&plain);
    }
    forms
}

/// Whether `path` lies below `dir`, compared the way the file system does
/// (ordinal, case-insensitive).
fn is_below(dir: &[u16], path: &[u16]) -> bool {
    if path.len() <= dir.len() {
        return false;
    }
    let sep = path[dir.len()];
    let dir_ends_in_sep = dir.last() == Some(&(b'\\' as u16));
    if !dir_ends_in_sep && sep != b'\\' as u16 && sep != b'/' as u16 {
        return false;
    }
    // SAFETY: both slices are valid for their lengths.
    unsafe { CompareStringOrdinal(&path[..dir.len()], dir, true) == CSTR_EQUAL }
}

fn all_pids() -> Vec<u32> {
    let mut pids = Vec::new();
    // SAFETY: the snapshot handle is closed by `Handle`; dwSize is set.
    unsafe {
        let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
            return pids;
        };
        let snap = Handle(snap);
        let mut entry = PROCESSENTRY32W {
            dwSize: std::mem::size_of::<PROCESSENTRY32W>() as u32,
            ..Default::default()
        };
        if Process32FirstW(snap.0, &mut entry).is_ok() {
            loop {
                pids.push(entry.th32ProcessID);
                if Process32NextW(snap.0, &mut entry).is_err() {
                    break;
                }
            }
        }
    }
    pids
}

struct CloseState {
    pids: HashSet<u32>,
    sent: usize,
}

unsafe extern "system" fn close_window(hwnd: HWND, lparam: LPARAM) -> BOOL {
    // SAFETY: lparam is the &mut CloseState passed to EnumWindows, alive for
    // the whole enumeration.
    let state = unsafe { &mut *(lparam.0 as *mut CloseState) };
    let mut pid = 0u32;
    // SAFETY: plain window queries on a window handed to us by EnumWindows.
    unsafe {
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if state.pids.contains(&pid)
            && IsWindowVisible(hwnd).as_bool()
            && GetWindow(hwnd, GW_OWNER).is_err()
            && PostMessageW(Some(hwnd), WM_CLOSE, WPARAM(0), LPARAM(0)).is_ok()
        {
            state.sent += 1;
        }
    }
    BOOL(1)
}

impl Processes for WinProcesses {
    fn running_under(&self, dir: &Path) -> Vec<u32> {
        let forms = dir_forms(dir);
        if forms.is_empty() {
            return Vec::new();
        }
        // SAFETY: no arguments.
        let me = unsafe { GetCurrentProcessId() };
        all_pids()
            .into_iter()
            .filter(|&pid| pid != me && pid > 4)
            .filter(|&pid| {
                image_path(pid).is_some_and(|image| forms.iter().any(|d| is_below(d, &image)))
            })
            .collect()
    }

    fn ask_to_close(&self, pids: &[u32]) -> usize {
        if pids.is_empty() {
            return 0;
        }
        let mut state = CloseState {
            pids: pids.iter().copied().collect(),
            sent: 0,
        };
        // SAFETY: the callback only uses `state` during this call.
        unsafe {
            let _ = EnumWindows(
                Some(close_window),
                LPARAM(&mut state as *mut CloseState as isize),
            );
        }
        state.sent
    }

    fn wait_gone(&self, dir: &Path, timeout: Duration) -> bool {
        let start = Instant::now();
        loop {
            if self.running_under(dir).is_empty() {
                return true;
            }
            if start.elapsed() >= timeout {
                return false;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }
}

/// A process of the fake process table.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FakeProcess {
    pub pid: u32,
    pub exe: PathBuf,
    /// Whether it exits when asked to close.
    pub closes_when_asked: bool,
    /// How many windows it has to ask.
    pub windows: usize,
}

/// A process table set up by a test. Comparison of folders is plain
/// (case-insensitive ASCII), which is all the tests need.
#[derive(Debug, Default)]
pub struct FakeProcesses {
    procs: Mutex<Vec<FakeProcess>>,
    asked: Mutex<Vec<u32>>,
}

impl FakeProcesses {
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds a process with one window that closes when asked.
    pub fn add(&self, pid: u32, exe: impl Into<PathBuf>) {
        self.add_process(FakeProcess {
            pid,
            exe: exe.into(),
            closes_when_asked: true,
            windows: 1,
        });
    }

    /// Adds a process that ignores WM_CLOSE (an unsaved-changes prompt, say).
    pub fn add_stubborn(&self, pid: u32, exe: impl Into<PathBuf>) {
        self.add_process(FakeProcess {
            pid,
            exe: exe.into(),
            closes_when_asked: false,
            windows: 1,
        });
    }

    pub fn add_process(&self, p: FakeProcess) {
        self.procs.lock().unwrap().push(p);
    }

    /// Ends a process, as if the user had closed it.
    pub fn exit(&self, pid: u32) {
        self.procs.lock().unwrap().retain(|p| p.pid != pid);
    }

    /// Every pid `ask_to_close` was given, in order.
    pub fn asked(&self) -> Vec<u32> {
        self.asked.lock().unwrap().clone()
    }

    pub fn running(&self) -> Vec<FakeProcess> {
        self.procs.lock().unwrap().clone()
    }

    fn fold(p: &Path) -> String {
        let mut s = p.to_string_lossy().to_lowercase().replace('/', "\\");
        while s.ends_with('\\') {
            s.pop();
        }
        s
    }
}

impl Processes for FakeProcesses {
    fn running_under(&self, dir: &Path) -> Vec<u32> {
        let dir = Self::fold(dir);
        self.procs
            .lock()
            .unwrap()
            .iter()
            .filter(|p| {
                let exe = Self::fold(&p.exe);
                exe.len() > dir.len() && exe.starts_with(&dir) && exe[dir.len()..].starts_with('\\')
            })
            .map(|p| p.pid)
            .collect()
    }

    fn ask_to_close(&self, pids: &[u32]) -> usize {
        self.asked.lock().unwrap().extend_from_slice(pids);
        let mut procs = self.procs.lock().unwrap();
        let sent = procs
            .iter()
            .filter(|p| pids.contains(&p.pid))
            .map(|p| p.windows)
            .sum();
        procs.retain(|p| !(pids.contains(&p.pid) && p.closes_when_asked));
        sent
    }

    fn wait_gone(&self, dir: &Path, _timeout: Duration) -> bool {
        self.running_under(dir).is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn w(s: &str) -> Vec<u16> {
        s.encode_utf16().collect()
    }

    #[test]
    fn below_means_a_separator_follows() {
        assert!(is_below(&w(r"C:\A\App"), &w(r"C:\a\app\x.exe")));
        assert!(is_below(&w(r"C:\Ö ı\App"), &w(r"c:\ö ı\APP\x.exe")));
        assert!(!is_below(&w(r"C:\A\App"), &w(r"C:\A\Apple\x.exe")));
        assert!(!is_below(&w(r"C:\A\App"), &w(r"C:\A\App")));
        assert!(is_below(&w(r"C:\"), &w(r"C:\x.exe")));
    }

    #[test]
    fn fake_processes_close_only_the_polite_ones() {
        let p = FakeProcesses::new();
        p.add(10, r"C:\Apps\Kadran\a.exe");
        p.add_stubborn(11, r"C:\Apps\Kadran\sub\b.exe");
        p.add(12, r"C:\Apps\KadranX\c.exe");
        let dir = Path::new(r"C:\apps\kadran\");
        assert_eq!(p.running_under(dir), vec![10, 11]);
        assert_eq!(p.ask_to_close(&[10, 11]), 2);
        assert_eq!(p.asked(), vec![10, 11]);
        assert_eq!(p.running_under(dir), vec![11]);
        assert!(!p.wait_gone(dir, Duration::from_secs(1)));
        p.exit(11);
        assert!(p.wait_gone(dir, Duration::from_secs(1)));
    }
}
