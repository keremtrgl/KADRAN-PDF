//! An install or uninstall for everyone: the unelevated setup starts a copy
//! of itself as administrator (`runas`) with the plan on its command line.
//! That copy has no window: it checks the plan again, does the machine's
//! share ([`Part::Machine`](kadran_install_core::engine::Part)) and tells the
//! window how it goes through a named pipe the window created. The window,
//! the user's share (HKCU, the user's folders) and starting the program stay
//! in the unelevated process.
//!
//! The elevated copy reads the payload only from the file it was started
//! from: it opens its own exe denying write and delete sharing (so nobody
//! can change, rename or replace it, nor rename a folder above it, while it
//! is open) and checks that this file is the running image before reading.

use std::ffi::c_void;
use std::fs::{File, OpenOptions};
use std::io::{self, Write};
use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
use std::path::{Component, Path, PathBuf, Prefix};
use std::sync::Arc;
use std::time::Duration;

use kadran_install_core::config::ProductConfig;
use kadran_install_core::dirs::{DirProblem, check_dir, is_below, same_dir};
use kadran_install_core::engine::{InstallPlan, admin_only_chain};
use kadran_install_core::install_info::Scope;
use kadran_install_core::system::{FolderSecurity, Hive, KnownPaths, RegValue, Registry};
use kadran_install_core::uninstall_entry::uninstall_key;
use serde::{Deserialize, Serialize};
use windows::Win32::Foundation::{
    CloseHandle, ERROR_BROKEN_PIPE, ERROR_CANCELLED, ERROR_NO_DATA, ERROR_PIPE_BUSY,
    ERROR_PIPE_CONNECTED, ERROR_PIPE_LISTENING, GENERIC_WRITE, HANDLE, HWND, INVALID_HANDLE_VALUE,
    WAIT_OBJECT_0,
};
use windows::Win32::Security::{
    GetTokenInformation, SECURITY_ATTRIBUTES, TOKEN_ELEVATION, TOKEN_QUERY, TokenElevation,
};
use windows::Win32::Storage::FileSystem::{
    BY_HANDLE_FILE_INFORMATION, CreateFileW, FILE_FLAGS_AND_ATTRIBUTES, FILE_READ_ATTRIBUTES,
    FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE, GetDriveTypeW,
    GetFileInformationByHandle, OPEN_EXISTING, PIPE_ACCESS_INBOUND, ReadFile,
    SECURITY_IDENTIFICATION, SECURITY_SQOS_PRESENT,
};
use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
use windows::Win32::System::Memory::{
    CreateFileMappingW, FILE_MAP_READ, MapViewOfFile, PAGE_READONLY, UnmapViewOfFile,
};
use windows::Win32::System::Pipes::{
    ConnectNamedPipe, CreateNamedPipeW, DisconnectNamedPipe, GetNamedPipeClientProcessId,
    GetNamedPipeServerProcessId, PIPE_NOWAIT, PIPE_READMODE_BYTE, PIPE_REJECT_REMOTE_CLIENTS,
    PIPE_TYPE_BYTE, WaitNamedPipeW,
};
use windows::Win32::System::ProcessStatus::K32GetMappedFileNameW;
use windows::Win32::System::Threading::{
    CreateEventW, GetCurrentProcess, GetExitCodeProcess, GetProcessId, INFINITE, OpenEventW,
    OpenProcessToken, SYNCHRONIZATION_SYNCHRONIZE, SetEvent, WaitForSingleObject,
};
use windows::Win32::UI::Shell::{
    SEE_MASK_NOASYNC, SEE_MASK_NOCLOSEPROCESS, SHELLEXECUTEINFOW, ShellExecuteExW,
};
use windows::Win32::UI::WindowsAndMessaging::SW_HIDE;
use windows::core::{HRESULT, HSTRING, PCWSTR, s, w};

use crate::cli::{CliError, LANGS};
use crate::modes::Done;

/// What the elevated copy is to do.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ElevatedPlan {
    /// Install the payload of this very exe as the plan says (scope Machine).
    Install(InstallPlan),
    /// Uninstall the install for everyone in `dir`.
    Uninstall { dir: PathBuf },
}

/// The longest plan a command line carries (hex doubles the JSON).
const MAX_PLAN_HEX: usize = 64 * 1024;

/// The plan as hex digits of its JSON: nothing in it needs quoting.
pub fn encode(plan: &ElevatedPlan) -> String {
    let json = serde_json::to_vec(plan).expect("a plan serializes");
    let mut hex = String::with_capacity(json.len() * 2);
    for b in json {
        hex.push_str(&format!("{b:02x}"));
    }
    hex
}

pub fn decode(s: &str) -> Result<ElevatedPlan, CliError> {
    let bad = |why: &str| CliError(format!("--elevated-continue: {why}"));
    if s.len() > MAX_PLAN_HEX || !s.len().is_multiple_of(2) {
        return Err(bad("not a plan"));
    }
    let bytes = s
        .as_bytes()
        .chunks(2)
        .map(|pair| {
            std::str::from_utf8(pair)
                .ok()
                .and_then(|p| u8::from_str_radix(p, 16).ok())
        })
        .collect::<Option<Vec<u8>>>()
        .ok_or_else(|| bad("not hex"))?;
    serde_json::from_slice(&bytes).map_err(|e| bad(&e.to_string()))
}

/// Why the elevated copy refuses the plan it was given.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PlanProblem {
    /// Only an install for everyone needs the elevated copy.
    NotForEveryone,
    /// Not one of the setup's languages.
    Language,
    /// The install folder is refused ([`check_dir`], or a folder on the way
    /// from Program Files that others can change).
    Folder(DirProblem),
    /// The folder to uninstall is not the one the machine's Uninstall entry names.
    NotRegistered,
}

/// The elevated copy checks the plan again, whatever the window checked: an
/// install goes for everyone into a folder [`check_dir`] accepts as it is,
/// below Program Files with every folder on the way the administrators'
/// alone; an uninstall removes only the folder HKLM's Uninstall entry of the
/// product names, inside Program Files the same way.
pub fn validate(
    plan: &ElevatedPlan,
    cfg: &ProductConfig,
    paths: &KnownPaths,
    reg: &dyn Registry,
    security: &dyn FolderSecurity,
) -> Result<(), PlanProblem> {
    let chain = |dir: &Path| {
        if is_below(dir, &paths.program_files)
            && admin_only_chain(&paths.program_files, dir, security)
        {
            Ok(())
        } else {
            Err(PlanProblem::Folder(DirProblem::NotInProgramFiles))
        }
    };
    match plan {
        ElevatedPlan::Install(p) => {
            if p.scope != Scope::Machine {
                return Err(PlanProblem::NotForEveryone);
            }
            if let Some(lang) = &p.language
                && !LANGS.contains(&lang.as_str())
            {
                return Err(PlanProblem::Language);
            }
            let dir = check_dir(&p.dir, Scope::Machine, cfg, paths).map_err(PlanProblem::Folder)?;
            if !same_dir(&dir, &p.dir) {
                // The plan names a folder the product's own folder would still be added to.
                return Err(PlanProblem::Folder(DirProblem::NotAbsolute));
            }
            chain(&dir)
        }
        ElevatedPlan::Uninstall { dir } => {
            let registered = match reg.get(
                Hive::LocalMachine,
                &uninstall_key(cfg),
                Some("InstallLocation"),
            ) {
                Ok(Some(RegValue::Str(s))) if !s.trim().is_empty() => PathBuf::from(s),
                _ => return Err(PlanProblem::NotRegistered),
            };
            if !same_dir(&registered, dir) {
                return Err(PlanProblem::NotRegistered);
            }
            chain(dir)
        }
    }
}

/// `path` is an absolute path on a local fixed drive (`C:\…`): not a UNC,
/// device or network path, so looking at it never reaches out over the
/// network (where the elevated account would authenticate).
pub fn on_local_fixed_drive(path: &Path) -> bool {
    const DRIVE_FIXED: u32 = 3;
    let mut parts = path.components();
    let Some(Component::Prefix(prefix)) = parts.next() else {
        return false;
    };
    let Prefix::Disk(letter) = prefix.kind() else {
        return false;
    };
    if parts.next() != Some(Component::RootDir) {
        return false;
    }
    let root = HSTRING::from(format!("{}:\\", letter as char));
    // SAFETY: a NUL-terminated root path.
    unsafe { GetDriveTypeW(&root) == DRIVE_FIXED }
}

// ---------------------------------------------------------------------------
// Starting the elevated copy

/// The elevated copy, running.
pub struct ElevatedChild {
    process: OwnedHandle,
}

impl ElevatedChild {
    pub fn pid(&self) -> u32 {
        // SAFETY: a live process handle.
        unsafe { GetProcessId(HANDLE(self.process.as_raw_handle())) }
    }

    /// True once it has exited.
    pub fn exited(&self) -> bool {
        // SAFETY: a live process handle.
        unsafe { WaitForSingleObject(HANDLE(self.process.as_raw_handle()), 0) == WAIT_OBJECT_0 }
    }

    /// Waits for it to exit; its exit code.
    pub fn wait(&self) -> i32 {
        let handle = HANDLE(self.process.as_raw_handle());
        let mut code = 1u32;
        // SAFETY: a live process handle and a valid out pointer.
        unsafe {
            WaitForSingleObject(handle, INFINITE);
            if GetExitCodeProcess(handle, &mut code).is_err() {
                code = 1;
            }
        }
        code as i32
    }
}

/// Starts this exe as administrator with `args` (ShellExecuteExW "runas").
/// Ok(None) when the user refused. `owner`: the window the UAC prompt belongs to.
pub fn start_elevated(args: &[String], owner: Option<HWND>) -> io::Result<Option<ElevatedChild>> {
    let exe = HSTRING::from(std::env::current_exe()?.as_os_str());
    let params = HSTRING::from(join_args(args));
    let mut info = SHELLEXECUTEINFOW {
        cbSize: std::mem::size_of::<SHELLEXECUTEINFOW>() as u32,
        fMask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
        hwnd: owner.unwrap_or_default(),
        lpVerb: w!("runas"),
        lpFile: PCWSTR(exe.as_ptr()),
        lpParameters: PCWSTR(params.as_ptr()),
        nShow: SW_HIDE.0,
        ..Default::default()
    };
    // SAFETY: `info` and the strings it points to outlive the call.
    match unsafe { ShellExecuteExW(&mut info) } {
        Ok(()) => {}
        Err(e) if e.code() == HRESULT::from_win32(ERROR_CANCELLED.0) => return Ok(None),
        Err(e) => return Err(io::Error::from(e)),
    }
    if info.hProcess.is_invalid() {
        return Err(io::Error::other("the elevated setup gave no process"));
    }
    // SAFETY: SEE_MASK_NOCLOSEPROCESS hands us this handle to close.
    let process = unsafe { OwnedHandle::from_raw_handle(info.hProcess.0) };
    Ok(Some(ElevatedChild { process }))
}

/// This process runs with administrator rights (an elevated token).
pub fn is_elevated() -> bool {
    let mut token = HANDLE::default();
    // SAFETY: the out pointers are valid; the token handle is closed below.
    unsafe {
        if OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token).is_err() {
            return false;
        }
        let mut elevation = TOKEN_ELEVATION::default();
        let mut len = 0u32;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            Some(&mut elevation as *mut _ as *mut c_void),
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut len,
        )
        .is_ok();
        let _ = CloseHandle(token);
        ok && elevation.TokenIsElevated != 0
    }
}

/// One argument quoted the way CommandLineToArgvW and the C runtime read it back.
pub fn quote_arg(arg: &str) -> String {
    if !arg.is_empty() && !arg.contains([' ', '\t', '\n', '\u{b}', '"']) {
        return arg.to_string();
    }
    let mut out = String::from("\"");
    let mut slashes = 0usize;
    for c in arg.chars() {
        match c {
            '\\' => slashes += 1,
            '"' => {
                out.push_str(&"\\".repeat(slashes * 2 + 1));
                out.push('"');
                slashes = 0;
            }
            _ => {
                out.push_str(&"\\".repeat(slashes));
                out.push(c);
                slashes = 0;
            }
        }
    }
    out.push_str(&"\\".repeat(slashes * 2));
    out.push('"');
    out
}

pub fn join_args(args: &[String]) -> String {
    args.iter()
        .map(|a| quote_arg(a))
        .collect::<Vec<_>>()
        .join(" ")
}

// ---------------------------------------------------------------------------
// The elevated copy's own exe

/// This process's exe, held open so that nobody can write or delete it
/// until this is dropped, and checked to be the file the running image was
/// loaded from. Its payload is read only through this handle
/// ([`open_payload_held`](kadran_install_core::payload::open_payload_held)),
/// never by looking its path up again: a folder or link on the way could
/// name another file by then.
pub struct HeldImage {
    file: Arc<File>,
    path: PathBuf,
}

impl HeldImage {
    /// The exe's path, for messages only.
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// The held, checked file.
    pub fn file(&self) -> Arc<File> {
        self.file.clone()
    }

    /// A test's stand-in: `file` (opened with [`open_held`]) at `path`,
    /// taken to be the running image.
    #[cfg(test)]
    pub fn for_test(file: File, path: PathBuf) -> Self {
        Self {
            file: Arc::new(file),
            path,
        }
    }
}

/// Opens `path` for reading, denying write and delete sharing.
pub fn open_held(path: &Path) -> io::Result<File> {
    OpenOptions::new()
        .read(true)
        .share_mode(FILE_SHARE_READ.0)
        .open(path)
}

/// Holds this process's own exe (see [`HeldImage`]).
pub fn hold_own_image() -> io::Result<HeldImage> {
    let path = std::env::current_exe()?;
    let file = open_held(&path)?;
    if !is_running_image(&file)? {
        return Err(io::Error::other(format!(
            "{} is not the file this process was started from",
            path.display()
        )));
    }
    Ok(HeldImage {
        file: Arc::new(file),
        path,
    })
}

/// The volume serial number and file index of an open file.
pub fn file_id(handle: HANDLE) -> io::Result<(u32, u64)> {
    let mut info = BY_HANDLE_FILE_INFORMATION::default();
    // SAFETY: a valid handle and out pointer.
    unsafe { GetFileInformationByHandle(handle, &mut info) }.map_err(io::Error::from)?;
    Ok((
        info.dwVolumeSerialNumber,
        (u64::from(info.nFileIndexHigh) << 32) | u64::from(info.nFileIndexLow),
    ))
}

type AreMappedFilesTheSame = unsafe extern "system" fn(*const c_void, *const c_void) -> i32;

/// `file` is the file this process's image is mapped from. Both must hold:
/// - the kernel says so: `NtAreMappedFilesTheSame` compares the file behind
///   the image's mapping with the file behind a data view of `file`;
/// - their identity, the volume serial number and file index, is the same:
///   `file`'s from its handle, the image's from the file at the image's
///   current name (`GetMappedFileNameW`, which follows renames), opened
///   without access to its data.
pub fn is_running_image(file: &File) -> io::Result<bool> {
    let handle = HANDLE(file.as_raw_handle());
    // SAFETY: GetModuleHandleW(None) is this exe's image base; the mapping and
    // the view are closed before returning; the function pointer has the
    // documented signature (PVOID, PVOID) -> NTSTATUS.
    unsafe {
        let image = GetModuleHandleW(None).map_err(io::Error::from)?.0 as *const c_void;
        let ntdll = GetModuleHandleW(w!("ntdll.dll")).map_err(io::Error::from)?;
        let Some(same) = GetProcAddress(ntdll, s!("NtAreMappedFilesTheSame")) else {
            return Err(io::Error::last_os_error());
        };
        let same: AreMappedFilesTheSame = std::mem::transmute(same);
        let mapping = CreateFileMappingW(handle, None, PAGE_READONLY, 0, 0, PCWSTR::null())
            .map_err(io::Error::from)?;
        let view = MapViewOfFile(mapping, FILE_MAP_READ, 0, 0, 4096);
        let status = if view.Value.is_null() {
            None
        } else {
            let status = same(image, view.Value);
            let _ = UnmapViewOfFile(view);
            Some(status)
        };
        let _ = CloseHandle(mapping);
        match status {
            None => return Err(io::Error::last_os_error()),
            Some(0) => {}
            Some(_) => return Ok(false),
        }

        let mut name = vec![0u16; 32_768];
        let n = K32GetMappedFileNameW(GetCurrentProcess(), image, &mut name) as usize;
        if n == 0 || n >= name.len() {
            return Err(io::Error::last_os_error());
        }
        let device_path = String::from_utf16_lossy(&name[..n]);
        let global = HSTRING::from(format!(r"\\?\GLOBALROOT{device_path}"));
        let image_file = CreateFileW(
            &global,
            FILE_READ_ATTRIBUTES.0,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            None,
            OPEN_EXISTING,
            FILE_FLAGS_AND_ATTRIBUTES(0),
            None,
        )
        .map_err(io::Error::from)?;
        let image_file = OwnedHandle::from_raw_handle(image_file.0);
        Ok(file_id(HANDLE(image_file.as_raw_handle()))? == file_id(handle)?)
    }
}

// ---------------------------------------------------------------------------
// The pipe from the elevated copy to the window, and the window's cancel

/// What the elevated copy tells the window, one JSON object per line.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PipeMessage {
    Progress(kadran_install_core::engine::Progress),
    Done(Done),
}

/// The pipe the window of process `parent_pid` listens on.
pub fn pipe_name(parent_pid: u32) -> String {
    format!(r"\\.\pipe\Kadran.Setup.{parent_pid}")
}

/// The event the window of process `parent_pid` sets to cancel.
pub fn cancel_event_name(parent_pid: u32) -> String {
    format!(r"Local\Kadran.Setup.Cancel.{parent_pid}")
}

/// The window's end: one instance, inbound, never blocking.
pub struct PipeServer {
    handle: OwnedHandle,
    connected: bool,
    pending: Vec<u8>,
}

impl PipeServer {
    /// Fails if a pipe of that name already exists (FILE_FLAG_FIRST_PIPE_INSTANCE).
    pub fn create(name: &str) -> io::Result<Self> {
        const FIRST_INSTANCE: u32 = 0x0008_0000;
        // SAFETY: a NUL-terminated name; the handle is owned below.
        let handle = unsafe {
            CreateNamedPipeW(
                &HSTRING::from(name),
                FILE_FLAGS_AND_ATTRIBUTES(PIPE_ACCESS_INBOUND.0 | FIRST_INSTANCE),
                PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_NOWAIT | PIPE_REJECT_REMOTE_CLIENTS,
                1,
                0,
                64 * 1024,
                0,
                None::<*const SECURITY_ATTRIBUTES>,
            )
        };
        if handle == INVALID_HANDLE_VALUE || handle.is_invalid() {
            return Err(io::Error::last_os_error());
        }
        // SAFETY: a new handle we own.
        Ok(Self {
            handle: unsafe { OwnedHandle::from_raw_handle(handle.0) },
            connected: false,
            pending: Vec::new(),
        })
    }

    fn raw(&self) -> HANDLE {
        HANDLE(self.handle.as_raw_handle())
    }

    /// Drops the client and waits for the next (at once: the pipe never blocks).
    fn listen_again(&self) {
        // SAFETY: our pipe handle; in PIPE_NOWAIT mode the calls return at once.
        unsafe {
            let _ = DisconnectNamedPipe(self.raw());
            let _ = ConnectNamedPipe(self.raw(), None);
        }
    }

    /// The messages that came since the last call, from process `client_pid`
    /// only: another client is disconnected unread.
    pub fn poll(&mut self, client_pid: u32) -> Vec<PipeMessage> {
        if !self.connected {
            // SAFETY: our pipe handle; in PIPE_NOWAIT mode the call returns at once.
            let connected = match unsafe { ConnectNamedPipe(self.raw(), None) } {
                Ok(()) => false,
                Err(e) if e.code() == HRESULT::from_win32(ERROR_PIPE_CONNECTED.0) => true,
                // A client came, wrote and went before this call: what it
                // wrote is still read (below), then the instance is freed.
                Err(e) if e.code() == HRESULT::from_win32(ERROR_NO_DATA.0) => true,
                Err(e) if e.code() == HRESULT::from_win32(ERROR_PIPE_LISTENING.0) => false,
                Err(_) => false,
            };
            if !connected {
                return Vec::new();
            }
            let mut pid = 0u32;
            // SAFETY: our pipe handle and a valid out pointer.
            let known = unsafe { GetNamedPipeClientProcessId(self.raw(), &mut pid) }.is_ok();
            if !known || pid != client_pid {
                self.listen_again();
                return Vec::new();
            }
            self.connected = true;
        }
        let mut buf = [0u8; 8192];
        loop {
            let mut n = 0u32;
            // SAFETY: our pipe handle and a buffer that outlives the call.
            match unsafe { ReadFile(self.raw(), Some(&mut buf), Some(&mut n), None) } {
                Ok(()) if n > 0 => self.pending.extend_from_slice(&buf[..n as usize]),
                Ok(()) => break,
                Err(e) if e.code() == HRESULT::from_win32(ERROR_NO_DATA.0) => break,
                Err(e) if e.code() == HRESULT::from_win32(ERROR_BROKEN_PIPE.0) => {
                    // The client closed its end (after all it wrote, which is
                    // read above): free the instance for the next one.
                    self.listen_again();
                    self.connected = false;
                    break;
                }
                Err(_) => break,
            }
            if self.pending.len() > 1 << 20 {
                // Not the copy we started: nothing that long is ever sent.
                self.pending.clear();
                break;
            }
        }
        let mut messages = Vec::new();
        while let Some(end) = self.pending.iter().position(|&b| b == b'\n') {
            let line: Vec<u8> = self.pending.drain(..=end).collect();
            if let Ok(m) = serde_json::from_slice(&line[..line.len() - 1]) {
                messages.push(m);
            }
        }
        messages
    }
}

/// The elevated copy's end: writes only. The pipe is opened at the
/// identification level, so the window's process can never act as the
/// administrator through it, and only when the window's process serves it.
pub struct PipeClient {
    file: File,
}

impl PipeClient {
    pub fn connect(name: &str, server_pid: u32) -> Option<Self> {
        let wide = HSTRING::from(name);
        for _ in 0..20 {
            // SAFETY: a NUL-terminated name; the handle is owned below.
            let opened = unsafe {
                CreateFileW(
                    &wide,
                    GENERIC_WRITE.0,
                    Default::default(),
                    None,
                    OPEN_EXISTING,
                    SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION,
                    None,
                )
            };
            match opened {
                Ok(handle) => {
                    // SAFETY: a new handle we own.
                    let file = unsafe { File::from_raw_handle(handle.0) };
                    let mut pid = 0u32;
                    // SAFETY: our pipe handle and a valid out pointer.
                    let ok = unsafe {
                        GetNamedPipeServerProcessId(HANDLE(file.as_raw_handle()), &mut pid)
                    }
                    .is_ok();
                    return (ok && pid == server_pid).then_some(Self { file });
                }
                Err(e) if e.code() == HRESULT::from_win32(ERROR_PIPE_BUSY.0) => {
                    // SAFETY: a NUL-terminated name.
                    let _ = unsafe { WaitNamedPipeW(&wide, 200) };
                }
                Err(_) => std::thread::sleep(Duration::from_millis(50)),
            }
        }
        None
    }

    pub fn send(&mut self, message: &PipeMessage) {
        if let Ok(mut line) = serde_json::to_vec(message) {
            line.push(b'\n');
            let _ = self.file.write_all(&line);
        }
    }
}

/// A manual-reset event: the window sets it, the elevated copy waits for it.
pub struct CancelEvent {
    handle: OwnedHandle,
}

impl CancelEvent {
    pub fn create(name: &str) -> io::Result<Self> {
        // SAFETY: a NUL-terminated name; the handle is owned below.
        let handle = unsafe { CreateEventW(None, true, false, &HSTRING::from(name)) }
            .map_err(io::Error::from)?;
        // SAFETY: a new handle we own.
        Ok(Self {
            handle: unsafe { OwnedHandle::from_raw_handle(handle.0) },
        })
    }

    pub fn open(name: &str) -> Option<Self> {
        // SAFETY: a NUL-terminated name; the handle is owned below.
        let handle =
            unsafe { OpenEventW(SYNCHRONIZATION_SYNCHRONIZE, false, &HSTRING::from(name)) }.ok()?;
        // SAFETY: a new handle we own.
        Some(Self {
            handle: unsafe { OwnedHandle::from_raw_handle(handle.0) },
        })
    }

    pub fn set(&self) {
        // SAFETY: our event handle.
        let _ = unsafe { SetEvent(HANDLE(self.handle.as_raw_handle())) };
    }

    /// Waits until it is set; false when `timeout` passed first.
    pub fn wait(&self, timeout: Option<Duration>) -> bool {
        let ms = timeout.map_or(INFINITE, |t| {
            t.as_millis().min(u128::from(INFINITE - 1)) as u32
        });
        // SAFETY: our event handle.
        unsafe { WaitForSingleObject(HANDLE(self.handle.as_raw_handle()), ms) == WAIT_OBJECT_0 }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use kadran_install_core::install_info::Choices;
    use kadran_install_core::system::{FakeFolderSecurity, MemRegistry};
    use std::fs;
    use std::os::windows::ffi::OsStrExt;
    use windows::Win32::Foundation::{HLOCAL, LocalFree};
    use windows::Win32::UI::Shell::CommandLineToArgvW;

    const KADRAN_PDF: &str = include_str!("../../products/kadran-pdf.json");

    fn cfg() -> ProductConfig {
        let mut cfg = ProductConfig::parse(KADRAN_PDF).unwrap();
        cfg.version = "1.2.3".into();
        cfg
    }

    fn plan(scope: Scope, dir: PathBuf) -> ElevatedPlan {
        ElevatedPlan::Install(InstallPlan {
            scope,
            dir,
            choices: Choices {
                desktop_shortcut: true,
                start_menu_shortcut: false,
                associate: true,
            },
            language: Some("tr".into()),
        })
    }

    #[test]
    fn plan_round_trips_through_the_elevated_command_line() {
        let plans = [
            plan(
                Scope::Machine,
                PathBuf::from(r#"C:\Program Files\Kadran "ö ı" \Kadran PDF"#),
            ),
            ElevatedPlan::Uninstall {
                dir: PathBuf::from(r"C:\Program Files\Gökhan Işık\Kadran PDF\"),
            },
        ];
        for p in plans {
            let hex = encode(&p);
            assert!(hex.bytes().all(|b| b.is_ascii_hexdigit()), "{hex}");
            // Through a real command line and back, as the elevated copy gets it.
            let line = format!(
                "kadran-setup.exe {}",
                join_args(&[
                    "--elevated-continue".to_string(),
                    hex.clone(),
                    "--parent-pid".to_string(),
                    "12".to_string()
                ])
            );
            let argv = command_line_to_argv(&line);
            assert_eq!(argv[2], hex);
            let cli = crate::cli::parse(&argv[1..]).unwrap();
            assert_eq!(
                cli.command,
                crate::cli::Command::ElevatedContinue {
                    plan: p.clone(),
                    parent_pid: 12
                }
            );
        }
        assert!(decode("7b").is_err());
        assert!(decode("7").is_err());
        assert!(decode(&"00".repeat(MAX_PLAN_HEX)).is_err());
    }

    fn command_line_to_argv(line: &str) -> Vec<String> {
        let wide: Vec<u16> = std::ffi::OsStr::new(line)
            .encode_wide()
            .chain(Some(0))
            .collect();
        let mut n = 0i32;
        // SAFETY: a NUL-terminated string; the array is freed with LocalFree.
        unsafe {
            let argv = CommandLineToArgvW(PCWSTR(wide.as_ptr()), &mut n);
            assert!(!argv.is_null());
            let out = (0..n as usize)
                .map(|i| (*argv.add(i)).to_string().unwrap())
                .collect();
            LocalFree(Some(HLOCAL(argv as *mut c_void)));
            out
        }
    }

    #[test]
    fn arguments_are_quoted_as_windows_reads_them_back() {
        let args: Vec<String> = [
            "plain",
            "",
            "with space",
            r"C:\Program Files\Kadran PDF\",
            r#"say "hi""#,
            r#"a\\"b"#,
            r"trailing\\",
            "tab\there",
            "ö ı ş",
        ]
        .iter()
        .map(|s| s.to_string())
        .collect();
        let argv = command_line_to_argv(&format!("x.exe {}", join_args(&args)));
        assert_eq!(&argv[1..], &args[..]);
    }

    #[test]
    fn the_elevated_plan_is_validated_again() {
        let root = tempfile::tempdir().unwrap();
        let paths = KnownPaths::redirected(root.path());
        let cfg = cfg();
        let security = FakeFolderSecurity::default();
        let mut reg = MemRegistry::new();
        let good = paths.program_files.join("Kadran PDF");

        // An install: for everyone, into the folder as checked.
        assert_eq!(
            validate(
                &plan(Scope::Machine, good.clone()),
                &cfg,
                &paths,
                &reg,
                &security
            ),
            Ok(())
        );
        assert_eq!(
            validate(
                &plan(Scope::User, paths.user_programs.join("Kadran PDF")),
                &cfg,
                &paths,
                &reg,
                &security
            ),
            Err(PlanProblem::NotForEveryone)
        );
        assert_eq!(
            validate(
                &plan(Scope::Machine, paths.windows.join("Kadran PDF")),
                &cfg,
                &paths,
                &reg,
                &security
            ),
            Err(PlanProblem::Folder(DirProblem::SystemFolder))
        );
        assert_eq!(
            validate(
                &plan(Scope::Machine, root.path().join("Apps").join("Kadran PDF")),
                &cfg,
                &paths,
                &reg,
                &security
            ),
            Err(PlanProblem::Folder(DirProblem::NotInProgramFiles))
        );
        // A folder the product's folder would still be added to.
        assert_eq!(
            validate(
                &plan(Scope::Machine, paths.program_files.join("Apps")),
                &cfg,
                &paths,
                &reg,
                &security
            ),
            Err(PlanProblem::Folder(DirProblem::NotAbsolute))
        );
        let mut odd = plan(Scope::Machine, good.clone());
        if let ElevatedPlan::Install(p) = &mut odd {
            p.language = Some("xx".into());
        }
        assert_eq!(
            validate(&odd, &cfg, &paths, &reg, &security),
            Err(PlanProblem::Language)
        );
        // A folder on the way that others can change.
        let vendor = paths.program_files.join("Vendor");
        fs::create_dir_all(&vendor).unwrap();
        let foreign = FakeFolderSecurity {
            foreign: [vendor.clone()].into_iter().collect(),
            ..Default::default()
        };
        assert_eq!(
            validate(
                &plan(Scope::Machine, vendor.join("Kadran PDF")),
                &cfg,
                &paths,
                &reg,
                &foreign
            ),
            Err(PlanProblem::Folder(DirProblem::NotInProgramFiles))
        );

        // An uninstall: only the folder the machine's Uninstall entry names.
        let uninstall = ElevatedPlan::Uninstall { dir: good.clone() };
        assert_eq!(
            validate(&uninstall, &cfg, &paths, &reg, &security),
            Err(PlanProblem::NotRegistered)
        );
        let other = paths.program_files.join("Other").join("Kadran PDF");
        reg.set(
            Hive::LocalMachine,
            &uninstall_key(&cfg),
            Some("InstallLocation"),
            &RegValue::Str(other.to_string_lossy().into_owned()),
        )
        .unwrap();
        assert_eq!(
            validate(&uninstall, &cfg, &paths, &reg, &security),
            Err(PlanProblem::NotRegistered)
        );
        // HKCU's entry does not count.
        let mut user_only = MemRegistry::new();
        user_only
            .set(
                Hive::CurrentUser,
                &uninstall_key(&cfg),
                Some("InstallLocation"),
                &RegValue::Str(good.to_string_lossy().into_owned()),
            )
            .unwrap();
        assert_eq!(
            validate(&uninstall, &cfg, &paths, &user_only, &security),
            Err(PlanProblem::NotRegistered)
        );
        reg.set(
            Hive::LocalMachine,
            &uninstall_key(&cfg),
            Some("InstallLocation"),
            &RegValue::Str(good.to_string_lossy().to_uppercase()),
        )
        .unwrap();
        fs::create_dir_all(&good).unwrap();
        assert_eq!(validate(&uninstall, &cfg, &paths, &reg, &security), Ok(()));
        // Registered, but outside Program Files.
        let outside = root.path().join("Apps").join("Kadran PDF");
        reg.set(
            Hive::LocalMachine,
            &uninstall_key(&cfg),
            Some("InstallLocation"),
            &RegValue::Str(outside.to_string_lossy().into_owned()),
        )
        .unwrap();
        assert_eq!(
            validate(
                &ElevatedPlan::Uninstall { dir: outside },
                &cfg,
                &paths,
                &reg,
                &security
            ),
            Err(PlanProblem::Folder(DirProblem::NotInProgramFiles))
        );
    }

    #[test]
    fn the_running_image_is_recognised_and_a_copy_is_not() {
        let me = std::env::current_exe().unwrap();
        let held = open_held(&me).unwrap();
        assert!(is_running_image(&held).unwrap());

        let root = tempfile::tempdir().unwrap();
        let copy = root.path().join("kopya ö.exe");
        fs::copy(&me, &copy).unwrap();
        let other = open_held(&copy).unwrap();
        assert!(!is_running_image(&other).unwrap());
        // Held: it can be neither written, nor renamed, nor deleted, nor can its folder be renamed.
        assert!(fs::OpenOptions::new().write(true).open(&copy).is_err());
        assert!(fs::rename(&copy, root.path().join("moved.exe")).is_err());
        assert!(fs::remove_file(&copy).is_err());
        assert!(fs::rename(root.path(), root.path().with_extension("moved")).is_err());
        drop(other);
        drop(held);

        let image = hold_own_image().unwrap();
        assert_eq!(image.path(), me.as_path());
        // What the payload reader opens is the running image itself, not a lookup of the path.
        let reopened = kadran_install_core::payload::reopen(&image.file()).unwrap();
        assert!(is_running_image(&reopened).unwrap());
        assert_eq!(
            file_id(HANDLE(reopened.as_raw_handle())).unwrap(),
            file_id(HANDLE(image.file().as_raw_handle())).unwrap()
        );
    }

    #[test]
    fn only_a_folder_on_a_local_fixed_drive_is_looked_at() {
        let windows = kadran_install_core::system::KnownPaths::system()
            .unwrap()
            .windows;
        assert!(on_local_fixed_drive(&windows));
        for refused in [
            r"\\host\share\Program Files\Kadran PDF",
            r"\\?\UNC\host\share\Kadran PDF",
            r"\\?\C:\Program Files\Kadran PDF",
            r"\\.\C:\Program Files\Kadran PDF",
            r"Program Files\Kadran PDF",
            r"C:Program Files\Kadran PDF",
        ] {
            assert!(!on_local_fixed_drive(Path::new(refused)), "{refused}");
        }
    }

    #[test]
    fn the_pipe_carries_progress_and_the_outcome_from_the_expected_process_only() {
        let name = format!(
            r"\\.\pipe\Kadran.Setup.Test.{}.{:?}",
            std::process::id(),
            std::thread::current().id()
        );
        let mut server = PipeServer::create(&name).unwrap();
        // A second server of the same name is refused.
        assert!(PipeServer::create(&name).is_err());
        assert!(server.poll(std::process::id()).is_empty());

        let me = std::process::id();
        // A client the window did not start is disconnected unread.
        let mut stranger = PipeClient::connect(&name, me).unwrap();
        stranger.send(&PipeMessage::Done(Done::Failed {
            error: crate::modes::ErrorCode::Unknown,
            cleaned_up: false,
        }));
        assert!(server.poll(me + 1).is_empty());
        drop(stranger);
        assert!(server.poll(me).is_empty());

        // The client checks the server's process too.
        assert!(PipeClient::connect(&name, me + 1).is_none());
        // The window frees the instance it left behind.
        assert!(server.poll(me).is_empty());

        let mut client = PipeClient::connect(&name, me).unwrap();
        let progress = PipeMessage::Progress(kadran_install_core::engine::Progress {
            phase: kadran_install_core::engine::Phase::Extract,
            done: 5,
            total: 10,
        });
        let done = PipeMessage::Done(Done::Ok {
            leftovers: vec![r"C:\Users\Gökhan Işık\ödev ı.txt".into()],
        });
        client.send(&progress);
        client.send(&done);
        drop(client);
        let mut got = Vec::new();
        for _ in 0..50 {
            got.extend(server.poll(me));
            if got.len() == 2 {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        assert_eq!(got, vec![progress, done]);
    }

    #[test]
    fn the_cancel_event_reaches_the_other_end() {
        let name = format!(r"Local\Kadran.Setup.Cancel.Test.{}", std::process::id());
        assert!(CancelEvent::open(&name).is_none());
        let window = CancelEvent::create(&name).unwrap();
        let elevated = CancelEvent::open(&name).unwrap();
        assert!(!elevated.wait(Some(Duration::from_millis(10))));
        window.set();
        assert!(elevated.wait(Some(Duration::from_millis(1000))));
    }
}
