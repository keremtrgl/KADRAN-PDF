//! Who may change a folder, and folders only administrators can change. Every
//! check that guards an elevated write is made through one handle, opened
//! without following a link at its last part, whose final path is compared
//! with the path the caller meant: what is checked is what is acted on.
//!
//! The hub's folder under ProgramData is shared by every user, so an install
//! for everyone writes there only when the folder is the administrators' own.

use std::cell::RefCell;
use std::collections::HashSet;
use std::io;
use std::os::windows::fs::{MetadataExt, OpenOptionsExt};
use std::os::windows::io::AsRawHandle;
use std::path::{Path, PathBuf};

use windows::Win32::Foundation::{
    CloseHandle, ERROR_SUCCESS, HANDLE, HLOCAL, LocalFree, WIN32_ERROR,
};
use windows::Win32::Security::Authorization::{
    ConvertSecurityDescriptorToStringSecurityDescriptorW,
    ConvertStringSecurityDescriptorToSecurityDescriptorW, ConvertStringSidToSidW,
    GetNamedSecurityInfoW, GetSecurityInfo, SDDL_REVISION_1, SE_FILE_OBJECT, SetSecurityInfo,
};
use windows::Win32::Security::{
    ACCESS_ALLOWED_ACE, ACE_HEADER, ACL, DACL_SECURITY_INFORMATION, EqualSid, GetAce,
    GetSecurityDescriptorDacl, IsWellKnownSid, OWNER_SECURITY_INFORMATION,
    PROTECTED_DACL_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID, SECURITY_ATTRIBUTES,
    WinBuiltinAdministratorsSid, WinLocalSystemSid,
};
use windows::Win32::Storage::FileSystem::{
    BY_HANDLE_FILE_INFORMATION, CreateDirectoryW, CreateFileW, DELETE, FILE_DISPOSITION_INFO,
    FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OPEN_REPARSE_POINT, FILE_NAME_NORMALIZED,
    FILE_READ_ATTRIBUTES, FILE_SHARE_DELETE, FILE_SHARE_READ, FILE_SHARE_WRITE,
    FileDispositionInfo, GetFileInformationByHandle, GetFinalPathNameByHandleW,
    MOVEFILE_REPLACE_EXISTING, MoveFileExW, OPEN_EXISTING, READ_CONTROL,
    SetFileInformationByHandle, WRITE_DAC,
};
use windows::core::{BOOL, HSTRING, PWSTR};

/// SYSTEM and Administrators: full control; Users: read and execute. Protected:
/// nothing is inherited from the parent. Applies to the folder, its subfolders
/// and its files.
pub const ADMIN_ONLY_SDDL: &str = "D:P(A;OICI;FA;;;SY)(A;OICI;FA;;;BA)(A;OICI;0x1200a9;;;BU)";

/// NT SERVICE\TrustedInstaller, the owner of Program Files.
const TRUSTED_INSTALLER_SID: &str =
    "S-1-5-80-956008885-3418522649-1831038044-1853292631-2271478464";

const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
const FILE_ATTRIBUTE_DIRECTORY: u32 = 0x10;

/// Rights that let someone change a folder or what is in it: add a file or a
/// folder, delete a child, delete or rename the folder, change its DACL or
/// owner, and the generic rights that include them.
const CHANGE_RIGHTS: u32 =
    0x2 | 0x4 | 0x40 | 0x1_0000 | 0x4_0000 | 0x8_0000 | 0x1000_0000 | 0x4000_0000;
const ACCESS_ALLOWED_ACE_TYPE: u8 = 0;
const ACCESS_DENIED_ACE_TYPE: u8 = 1;
const INHERIT_ONLY_ACE: u8 = 0x8;

/// `path` exists and is a reparse point (a junction, a symbolic link or
/// anything else that can send a path elsewhere).
pub fn is_reparse_point(path: &Path) -> bool {
    std::fs::symlink_metadata(path)
        .is_ok_and(|m| m.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0)
}

/// `root` and every existing component of `root\rel` are plain files or
/// folders: none is a reparse point. `rel` must be relative. A quick check by
/// path; whatever an elevated process then changes is checked again through a
/// handle (see the module comment).
pub fn no_reparse_below(root: &Path, rel: &Path) -> bool {
    if is_reparse_point(root) {
        return false;
    }
    let mut path = root.to_path_buf();
    for part in rel.components() {
        path.push(part);
        if is_reparse_point(&path) {
            return false;
        }
    }
    true
}

pub trait FolderSecurity {
    /// Only Administrators, SYSTEM and TrustedInstaller can change the folder
    /// (add, delete or rename what is in it, rename it, change its DACL): it
    /// is owned by one of them and no other account is allowed such a right.
    /// Nobody else can change that afterwards, so the answer stays true.
    /// Err when the folder is missing, a link, or no longer at `dir`.
    fn admins_only(&self, dir: &Path) -> io::Result<bool>;
    /// Creates the folder (its parent exists) with [`ADMIN_ONLY_SDDL`].
    fn create_admin_only(&self, dir: &Path) -> io::Result<()>;
    /// Puts [`ADMIN_ONLY_SDDL`]'s protected DACL on an existing folder owned by
    /// Administrators or SYSTEM, in place of whatever DACL it had. Ok(false),
    /// changing nothing, when someone else owns it; Err when it is missing, a
    /// link, or no longer at `dir`.
    fn apply_admin_only(&self, dir: &Path) -> io::Result<bool>;
    /// Opens a folder owned by Administrators or SYSTEM and keeps it open so
    /// that nobody can rename or delete it meanwhile. Ok(None) when someone
    /// else owns it; Err as for [`apply_admin_only`](Self::apply_admin_only).
    fn hold_admin_dir(&self, dir: &Path) -> io::Result<Option<HeldDir>>;
}

/// A folder kept open by [`FolderSecurity::hold_admin_dir`].
#[derive(Debug)]
pub struct HeldDir {
    path: PathBuf,
    handle: Option<Handle>,
}

impl HeldDir {
    pub fn path(&self) -> &Path {
        &self.path
    }

    /// Removes the folder if it is empty (through the handle), and lets it go.
    pub fn remove_if_empty(self) {
        match &self.handle {
            Some(handle) => {
                let _ = set_delete_disposition(handle);
            }
            None => {
                let _ = std::fs::remove_dir(&self.path);
            }
        }
    }
}

/// A Windows error as the matching io::Error (so NotFound, AlreadyExists, …
/// keep their kinds).
fn io_err(e: windows::core::Error) -> io::Error {
    let code = e.code().0 as u32;
    if code & 0xFFFF_0000 == 0x8007_0000 {
        io::Error::from_raw_os_error((code & 0xFFFF) as i32)
    } else {
        io::Error::other(e)
    }
}

fn win32(err: WIN32_ERROR) -> io::Result<()> {
    if err == ERROR_SUCCESS {
        Ok(())
    } else {
        Err(io::Error::from_raw_os_error(err.0 as i32))
    }
}

/// Frees a buffer the security functions allocated with LocalAlloc.
#[derive(Debug)]
struct Local(*mut core::ffi::c_void);

impl Drop for Local {
    fn drop(&mut self) {
        if !self.0.is_null() {
            // SAFETY: the pointer came from LocalAlloc in the API that filled it.
            unsafe {
                LocalFree(Some(HLOCAL(self.0)));
            }
        }
    }
}

/// Closes a file handle when dropped.
#[derive(Debug)]
struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        // SAFETY: the handle came from CreateFileW and is closed once.
        unsafe {
            let _ = CloseHandle(self.0);
        }
    }
}

/// [`ADMIN_ONLY_SDDL`] as a security descriptor, freed when dropped.
struct AdminOnly {
    sd: PSECURITY_DESCRIPTOR,
    _free: Local,
}

impl AdminOnly {
    fn new() -> io::Result<Self> {
        let mut sd = PSECURITY_DESCRIPTOR::default();
        // SAFETY: the SDDL string is NUL-terminated; the descriptor is freed by `Local`.
        unsafe {
            ConvertStringSecurityDescriptorToSecurityDescriptorW(
                &HSTRING::from(ADMIN_ONLY_SDDL),
                SDDL_REVISION_1,
                &mut sd,
                None,
            )
            .map_err(io_err)?;
        }
        Ok(Self {
            sd,
            _free: Local(sd.0),
        })
    }

    /// The DACL inside the descriptor.
    fn dacl(&self) -> io::Result<*mut ACL> {
        let (mut present, mut defaulted) = (BOOL::default(), BOOL::default());
        let mut dacl: *mut ACL = std::ptr::null_mut();
        // SAFETY: the descriptor is live; out pointers are valid for the call.
        unsafe {
            GetSecurityDescriptorDacl(self.sd, &mut present, &mut dacl, &mut defaulted)
                .map_err(io_err)?;
        }
        if !present.as_bool() || dacl.is_null() {
            return Err(io::Error::other("the admin-only descriptor has no DACL"));
        }
        Ok(dacl)
    }
}

/// Administrators or SYSTEM.
fn is_admin_sid(sid: PSID) -> bool {
    // SAFETY: `sid` points into a live descriptor.
    unsafe {
        IsWellKnownSid(sid, WinBuiltinAdministratorsSid).as_bool()
            || IsWellKnownSid(sid, WinLocalSystemSid).as_bool()
    }
}

/// Administrators, SYSTEM or TrustedInstaller.
fn is_system_sid(sid: PSID) -> bool {
    if is_admin_sid(sid) {
        return true;
    }
    let mut ti = PSID::default();
    // SAFETY: the string is NUL-terminated; the SID is freed by `Local`.
    if unsafe { ConvertStringSidToSidW(&HSTRING::from(TRUSTED_INSTALLER_SID), &mut ti) }.is_err() {
        return false;
    }
    let _ti = Local(ti.0);
    // SAFETY: both SIDs are valid for the call.
    unsafe { EqualSid(sid, ti) }.is_ok()
}

/// The parts of a path, without a `\\?\` or `\\?\UNC\` prefix, lower case.
fn path_parts(p: &Path) -> Vec<String> {
    let text = p.to_string_lossy().replace('/', "\\");
    let text = text
        .strip_prefix(r"\\?\UNC\")
        .map(|rest| format!(r"\\{rest}"))
        .or_else(|| text.strip_prefix(r"\\?\").map(str::to_string))
        .unwrap_or(text);
    text.split('\\')
        .filter(|part| !part.is_empty() && *part != ".")
        .map(str::to_lowercase)
        .collect()
}

/// `path` (a `\\?\` final path or a plain one) lies strictly below `base`,
/// compared part by part without case.
fn final_path_below(path: &Path, base: &Path) -> bool {
    let (path, base) = (path_parts(path), path_parts(base));
    !base.is_empty() && path.len() > base.len() && path[..base.len()] == base[..]
}

/// `a` and `b` name the same path, compared part by part without case.
fn same_path(a: &Path, b: &Path) -> bool {
    let (a, b) = (path_parts(a), path_parts(b));
    !a.is_empty() && a == b
}

/// The path the handle's object has now, links on the way resolved.
fn final_path(handle: &Handle) -> io::Result<PathBuf> {
    final_path_raw(handle.0)
}

/// [`final_path`] for a handle someone else owns (it must be live).
fn final_path_raw(handle: HANDLE) -> io::Result<PathBuf> {
    let mut buf = vec![0u16; 32_768];
    // SAFETY: a live handle; the buffer's length is passed with it.
    let len = unsafe { GetFinalPathNameByHandleW(handle, &mut buf, FILE_NAME_NORMALIZED) };
    if len == 0 || len as usize >= buf.len() {
        return Err(io::Error::last_os_error());
    }
    Ok(PathBuf::from(String::from_utf16_lossy(
        &buf[..len as usize],
    )))
}

fn attributes(handle: &Handle) -> io::Result<u32> {
    let mut info = BY_HANDLE_FILE_INFORMATION::default();
    // SAFETY: a live handle and a valid out pointer.
    unsafe { GetFileInformationByHandle(handle.0, &mut info) }.map_err(io_err)?;
    Ok(info.dwFileAttributes)
}

fn set_delete_disposition(handle: &Handle) -> io::Result<()> {
    let disposition = FILE_DISPOSITION_INFO { DeleteFile: true };
    // SAFETY: a live handle opened with DELETE; the struct outlives the call.
    unsafe {
        SetFileInformationByHandle(
            handle.0,
            FileDispositionInfo,
            &disposition as *const _ as *const core::ffi::c_void,
            std::mem::size_of::<FILE_DISPOSITION_INFO>() as u32,
        )
    }
    .map_err(io_err)
}

/// Opens the folder `dir` itself: a link at its last part is opened, not
/// followed, and refused; so is a file, and a folder whose final path is not
/// `dir` (a link higher up sent the path elsewhere). The folder is shared for
/// reading and writing but not for deleting, so while the handle is open
/// nobody can rename or delete it, and nobody held it open for that before.
fn open_dir(dir: &Path, access: u32) -> io::Result<Handle> {
    // SAFETY: the name is NUL-terminated; the handle is closed by `Handle`.
    let handle = Handle(
        unsafe {
            CreateFileW(
                &HSTRING::from(dir.as_os_str()),
                access | READ_CONTROL.0 | FILE_READ_ATTRIBUTES.0,
                FILE_SHARE_READ | FILE_SHARE_WRITE,
                None,
                OPEN_EXISTING,
                FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT,
                None,
            )
        }
        .map_err(io_err)?,
    );
    let attrs = attributes(&handle)?;
    if attrs & FILE_ATTRIBUTE_REPARSE_POINT != 0 {
        return Err(io::Error::other(format!("{} is a link", dir.display())));
    }
    if attrs & FILE_ATTRIBUTE_DIRECTORY == 0 {
        return Err(io::Error::other(format!(
            "{} is not a folder",
            dir.display()
        )));
    }
    let now = final_path(&handle)?;
    if !same_path(&now, dir) {
        return Err(io::Error::other(format!(
            "{} leads to {}",
            dir.display(),
            now.display()
        )));
    }
    Ok(handle)
}

/// The owner and the DACL of the handle's object, in a descriptor freed with
/// the returned guard. The DACL pointer is null for a NULL DACL.
fn owner_and_dacl(handle: &Handle) -> io::Result<(PSID, *mut ACL, Local)> {
    let mut owner = PSID::default();
    let mut dacl: *mut ACL = std::ptr::null_mut();
    let mut sd = PSECURITY_DESCRIPTOR::default();
    // SAFETY: a live handle opened with READ_CONTROL; out pointers valid for the call.
    let err = unsafe {
        GetSecurityInfo(
            handle.0,
            SE_FILE_OBJECT,
            OWNER_SECURITY_INFORMATION | DACL_SECURITY_INFORMATION,
            Some(&mut owner),
            None,
            Some(&mut dacl),
            None,
            Some(&mut sd),
        )
    };
    let guard = Local(sd.0);
    win32(err)?;
    Ok((owner, dacl, guard))
}

/// No allow entry of the DACL that applies to the object itself gives a
/// right in [`CHANGE_RIGHTS`] to anyone but `trusted`. A NULL DACL allows
/// everything to everyone; an allow entry of another kind (object, callback)
/// counts as untrusted when it carries such a right.
fn only_trusted_can_change(dacl: *mut ACL, trusted: fn(PSID) -> bool) -> io::Result<bool> {
    if dacl.is_null() {
        return Ok(false);
    }
    // SAFETY: `dacl` points into a live descriptor.
    let count = unsafe { (*dacl).AceCount };
    for i in 0..u32::from(count) {
        let mut ace: *mut core::ffi::c_void = std::ptr::null_mut();
        // SAFETY: `i` is below the ACE count; `ace` points into the ACL.
        unsafe { GetAce(dacl, i, &mut ace) }.map_err(io_err)?;
        // SAFETY: every ACE starts with an ACE_HEADER.
        let header = unsafe { *(ace as *const ACE_HEADER) };
        if header.AceType == ACCESS_DENIED_ACE_TYPE || header.AceFlags & INHERIT_ONLY_ACE != 0 {
            continue;
        }
        // Every allow kind has the mask right after the header.
        // SAFETY: as above; allow ACEs are at least header + mask long.
        let mask = unsafe { (*(ace as *const ACCESS_ALLOWED_ACE)).Mask };
        if mask & CHANGE_RIGHTS == 0 {
            continue;
        }
        if header.AceType != ACCESS_ALLOWED_ACE_TYPE {
            return Ok(false);
        }
        // SAFETY: an ACCESS_ALLOWED_ACE's SID starts at SidStart.
        let sid = PSID(unsafe { &raw mut (*(ace as *mut ACCESS_ALLOWED_ACE)).SidStart } as *mut _);
        if !trusted(sid) {
            return Ok(false);
        }
    }
    Ok(true)
}

/// [`FolderSecurity::admins_only`] with the owner test given.
fn admins_only_with(dir: &Path, owner_ok: fn(PSID) -> bool) -> io::Result<bool> {
    let handle = open_dir(dir, 0)?;
    let (owner, dacl, _sd) = owner_and_dacl(&handle)?;
    Ok(owner_ok(owner) && only_trusted_can_change(dacl, owner_ok)?)
}

/// [`FolderSecurity::apply_admin_only`] with the owner test given.
fn apply_admin_only_with(dir: &Path, owner_ok: fn(PSID) -> bool) -> io::Result<bool> {
    let handle = open_dir(dir, WRITE_DAC.0)?;
    {
        let (owner, _, _sd) = owner_and_dacl(&handle)?;
        if !owner_ok(owner) {
            return Ok(false);
        }
    }
    let sd = AdminOnly::new()?;
    let dacl = sd.dacl()?;
    // SAFETY: a live handle opened with WRITE_DAC; the DACL lives in `sd`.
    win32(unsafe {
        SetSecurityInfo(
            handle.0,
            SE_FILE_OBJECT,
            DACL_SECURITY_INFORMATION | PROTECTED_DACL_SECURITY_INFORMATION,
            None,
            None,
            Some(dacl),
            None,
        )
    })?;
    // Had the owner changed in between, the new owner could undo the DACL.
    let (owner, _, _sd) = owner_and_dacl(&handle)?;
    if !owner_ok(owner) {
        return Err(io::Error::other(format!(
            "the owner of {} changed",
            dir.display()
        )));
    }
    Ok(true)
}

/// [`FolderSecurity::hold_admin_dir`] with the owner test given.
fn hold_admin_dir_with(dir: &Path, owner_ok: fn(PSID) -> bool) -> io::Result<Option<HeldDir>> {
    let handle = open_dir(dir, DELETE.0)?;
    let (owner, _, _sd) = owner_and_dacl(&handle)?;
    Ok(owner_ok(owner).then(|| HeldDir {
        path: dir.to_path_buf(),
        handle: Some(handle),
    }))
}

/// The real security descriptors.
#[derive(Clone, Copy, Debug, Default)]
pub struct WinFolderSecurity;

impl FolderSecurity for WinFolderSecurity {
    fn admins_only(&self, dir: &Path) -> io::Result<bool> {
        admins_only_with(dir, is_system_sid)
    }

    fn create_admin_only(&self, dir: &Path) -> io::Result<()> {
        let sd = AdminOnly::new()?;
        let attributes = SECURITY_ATTRIBUTES {
            nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
            lpSecurityDescriptor: sd.sd.0,
            bInheritHandle: false.into(),
        };
        // SAFETY: the attributes and the descriptor outlive the call.
        unsafe { CreateDirectoryW(&HSTRING::from(dir.as_os_str()), Some(&attributes)) }
            .map_err(io_err)
    }

    fn apply_admin_only(&self, dir: &Path) -> io::Result<bool> {
        apply_admin_only_with(dir, is_admin_sid)
    }

    fn hold_admin_dir(&self, dir: &Path) -> io::Result<Option<HeldDir>> {
        hold_admin_dir_with(dir, is_admin_sid)
    }
}

/// Deletes the file `file` through one handle, so nothing can be swapped in
/// between the checks and the delete: the handle is opened without following
/// a link at its last part (FILE_FLAG_OPEN_REPARSE_POINT) and with DELETE
/// access; the file must be a plain file (no reparse point, no folder) whose
/// final path (GetFinalPathNameByHandle, so links on the way are resolved)
/// still lies below `base` (resolved the same way). Then it is marked for
/// deletion (FILE_DISPOSITION_INFO). Ok when `file` does not exist.
pub fn delete_file_below(file: &Path, base: &Path) -> io::Result<()> {
    let base = std::fs::canonicalize(base)?;
    // SAFETY: the name is NUL-terminated; the handle is closed by `Handle`.
    let handle = match unsafe {
        CreateFileW(
            &HSTRING::from(file.as_os_str()),
            DELETE.0 | FILE_READ_ATTRIBUTES.0,
            FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
            None,
            OPEN_EXISTING,
            FILE_FLAG_OPEN_REPARSE_POINT,
            None,
        )
    } {
        Ok(h) => Handle(h),
        Err(e) => {
            let e = io_err(e);
            return if e.kind() == io::ErrorKind::NotFound {
                Ok(())
            } else {
                Err(e)
            };
        }
    };
    if attributes(&handle)? & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY) != 0 {
        return Err(io::Error::other("not a plain file: refusing to delete it"));
    }
    let now = final_path(&handle)?;
    if !final_path_below(&now, &base) {
        return Err(io::Error::other(format!(
            "{} is not below {}: refusing to delete it",
            now.display(),
            base.display()
        )));
    }
    set_delete_disposition(&handle)
}

// A folder every user shares (the common Start menu, the Public Desktop) is
// one where other users may add, rename and delete entries, and may even put
// a link in place of the folder. An elevated process works in it only through
// the three functions below: each opens the folder itself first with
// [`open_dir`] (no link, final path = the path meant) and holds it open,
// without delete sharing, while it works on one entry in it, so the folder
// cannot be renamed or swapped meanwhile; the entry itself is never followed.

/// The folder `file` lies in, opened and held as said above.
fn hold_parent(file: &Path) -> io::Result<(Handle, &Path)> {
    let dir = file
        .parent()
        .filter(|d| !d.as_os_str().is_empty())
        .ok_or_else(|| io::Error::other(format!("{} has no folder", file.display())))?;
    Ok((open_dir(dir, 0)?, dir))
}

/// Moves `staged` (a file in a folder only the administrators can change) to
/// `target` in a folder every user shares, with
/// `MoveFileExW(MOVEFILE_REPLACE_EXISTING)` while that folder is held: an
/// entry already at `target` is replaced as it is (a link is replaced, never
/// followed); a folder or junction there makes the move fail, changing
/// nothing. Refused when the folder is missing, a link, or not at its path.
/// The file keeps its own permissions. Same volume only (no copy).
pub fn move_file_into_folder(staged: &Path, target: &Path) -> io::Result<()> {
    let (_held, _) = hold_parent(target)?;
    // SAFETY: both names are NUL-terminated and live for the call.
    unsafe {
        MoveFileExW(
            &HSTRING::from(staged.as_os_str()),
            &HSTRING::from(target.as_os_str()),
            MOVEFILE_REPLACE_EXISTING,
        )
    }
    .map_err(io_err)
}

/// Deletes `file` from a folder every user shares: the folder is held, then
/// [`delete_file_below`] deletes it through its own handle (a link or a
/// folder at its name is refused, never followed). Ok when the file or the
/// folder is not there; refused when the folder is a link or not at its path.
pub fn delete_file_in_folder(file: &Path) -> io::Result<()> {
    let (_held, dir) = match hold_parent(file) {
        Ok(held) => held,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e),
    };
    delete_file_below(file, dir)
}

/// The bytes of `file` in a folder every user shares, read through one
/// handle opened without following a link, while the folder is held. None
/// when nothing is there, or what is there is a link or a folder (those are
/// never read); Err when it is larger than `limit` bytes, or the folder is a
/// link or not at its path.
pub fn read_file_in_folder(file: &Path, limit: u64) -> io::Result<Option<Vec<u8>>> {
    let (_held, dir) = match hold_parent(file) {
        Ok(held) => held,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e),
    };
    let opened = std::fs::OpenOptions::new()
        .read(true)
        .share_mode((FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE).0)
        .custom_flags((FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT).0)
        .open(file);
    let entry = match opened {
        Ok(f) => f,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e),
    };
    // By handle: what was opened is what is checked.
    let attrs = entry.metadata()?.file_attributes();
    if attrs & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY) != 0 {
        return Ok(None);
    }
    let now = final_path_raw(HANDLE(entry.as_raw_handle()))?;
    if !final_path_below(&now, dir) {
        return Err(io::Error::other(format!(
            "{} is not in {}",
            now.display(),
            dir.display()
        )));
    }
    let mut bytes = Vec::new();
    io::Read::read_to_end(&mut io::Read::take(entry, limit + 1), &mut bytes)?;
    if bytes.len() as u64 > limit {
        return Err(io::Error::other(format!(
            "{} is larger than {limit} bytes",
            file.display()
        )));
    }
    Ok(Some(bytes))
}

/// The folder's DACL as SDDL (for tests and diagnostics).
pub fn dacl_sddl(dir: &Path) -> io::Result<String> {
    let mut sd = PSECURITY_DESCRIPTOR::default();
    // SAFETY: out pointers valid for the call; the descriptor is freed by `Local`.
    let err = unsafe {
        GetNamedSecurityInfoW(
            &HSTRING::from(dir.as_os_str()),
            SE_FILE_OBJECT,
            DACL_SECURITY_INFORMATION,
            None,
            None,
            None,
            None,
            &mut sd,
        )
    };
    let _sd = Local(sd.0);
    win32(err)?;
    let mut text = PWSTR::null();
    // SAFETY: the descriptor is live; the string is freed by `Local`.
    unsafe {
        ConvertSecurityDescriptorToStringSecurityDescriptorW(
            sd,
            SDDL_REVISION_1,
            DACL_SECURITY_INFORMATION,
            &mut text,
            None,
        )
        .map_err(io_err)?;
        let _text = Local(text.0 as *mut _);
        Ok(String::from_utf16_lossy(text.as_wide()))
    }
}

/// Folder security for tests: every folder is the administrators' unless
/// listed in `foreign`; created folders are plain ones, remembered in
/// `created`; folders given the admin-only DACL are remembered in `applied`.
/// Like the real one, a missing folder or a link is an error.
#[derive(Debug, Default)]
pub struct FakeFolderSecurity {
    pub foreign: HashSet<PathBuf>,
    pub created: RefCell<Vec<PathBuf>>,
    pub applied: RefCell<Vec<PathBuf>>,
}

impl FakeFolderSecurity {
    fn existing(dir: &Path) -> io::Result<()> {
        let meta = std::fs::symlink_metadata(dir)?;
        if !meta.is_dir() || is_reparse_point(dir) {
            return Err(io::Error::other(format!(
                "{} is not a plain folder",
                dir.display()
            )));
        }
        Ok(())
    }
}

impl FolderSecurity for FakeFolderSecurity {
    fn admins_only(&self, dir: &Path) -> io::Result<bool> {
        Self::existing(dir)?;
        Ok(!self.foreign.contains(dir))
    }

    fn create_admin_only(&self, dir: &Path) -> io::Result<()> {
        std::fs::create_dir(dir)?;
        self.created.borrow_mut().push(dir.to_path_buf());
        Ok(())
    }

    fn apply_admin_only(&self, dir: &Path) -> io::Result<bool> {
        Self::existing(dir)?;
        if self.foreign.contains(dir) {
            return Ok(false);
        }
        self.applied.borrow_mut().push(dir.to_path_buf());
        Ok(true)
    }

    fn hold_admin_dir(&self, dir: &Path) -> io::Result<Option<HeldDir>> {
        Self::existing(dir)?;
        Ok((!self.foreign.contains(dir)).then(|| HeldDir {
            path: dir.to_path_buf(),
            handle: None,
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    #[test]
    fn a_new_admin_only_folder_has_the_protected_dacl() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("apps ı");
        WinFolderSecurity.create_admin_only(&dir).unwrap();
        assert!(dir.is_dir());
        let sddl = dacl_sddl(&dir).unwrap();
        assert!(sddl.starts_with("D:P"), "{sddl}");
        for ace in [
            "(A;OICI;FA;;;SY)",
            "(A;OICI;FA;;;BA)",
            "(A;OICI;0x1200a9;;;BU)",
        ] {
            assert!(sddl.contains(ace), "{sddl} lacks {ace}");
        }
        assert_eq!(sddl.matches("(A;").count(), 3, "{sddl}");
        // Its creator may still delete it (the temp folder is theirs).
        std::fs::remove_dir(&dir).unwrap();
    }

    fn anyone(_: PSID) -> bool {
        true
    }

    fn nobody(_: PSID) -> bool {
        false
    }

    #[test]
    fn program_files_is_the_administrators_alone_and_program_data_is_not() {
        // Read only.
        let paths = crate::system::KnownPaths::system().unwrap();
        assert!(WinFolderSecurity.admins_only(&paths.program_files).unwrap());
        // ProgramData is SYSTEM's, but every user may add folders to it.
        let handle = open_dir(&paths.program_data, 0).unwrap();
        let (owner, _, _sd) = owner_and_dacl(&handle).unwrap();
        assert!(is_admin_sid(owner));
        assert!(!WinFolderSecurity.admins_only(&paths.program_data).unwrap());
        let missing = paths.program_data.join("kadran-no-such-folder-1f3c");
        assert!(WinFolderSecurity.admins_only(&missing).is_err());
    }

    #[test]
    fn reparse_points_are_seen_on_every_component() {
        let root = tempfile::tempdir().unwrap();
        let target = root.path().join("hedef");
        std::fs::create_dir_all(target.join("iç")).unwrap();
        let plain = root.path().join("düz");
        std::fs::create_dir_all(plain.join("a")).unwrap();
        let link = plain.join("bağ");
        let out = Command::new("cmd")
            .args(["/d", "/c", "mklink", "/J"])
            .arg(&link)
            .arg(&target)
            .output()
            .unwrap();
        assert!(out.status.success(), "{out:?}");

        assert!(!is_reparse_point(&plain));
        assert!(is_reparse_point(&link));
        assert!(!is_reparse_point(&root.path().join("yok")));
        assert!(no_reparse_below(&plain, Path::new(r"a\x.txt")));
        assert!(no_reparse_below(&plain, Path::new(r"yok\x.txt")));
        assert!(!no_reparse_below(&plain, Path::new(r"bağ\iç")));
        assert!(!no_reparse_below(&link, Path::new("iç")));
        std::fs::remove_dir(&link).unwrap();
        assert!(target.join("iç").is_dir());
    }

    fn junction(link: &Path, target: &Path) {
        let out = Command::new("cmd")
            .args(["/d", "/c", "mklink", "/J"])
            .arg(link)
            .arg(target)
            .output()
            .unwrap();
        assert!(out.status.success(), "{out:?}");
    }

    // The temp folders below belong to the user running the tests, not to
    // the administrators, so the owner test is passed in (`anyone`/`nobody`);
    // everything else is the real code on real folders.

    #[test]
    fn the_admin_only_dacl_replaces_a_folders_own_through_one_handle() {
        let root = tempfile::tempdir().unwrap();
        let dir = root.path().join("seri ğ");
        std::fs::create_dir(&dir).unwrap();
        let before = dacl_sddl(&dir).unwrap();
        assert!(!before.starts_with("D:P"), "{before}");

        // Someone else's folder: nothing changes.
        assert!(!apply_admin_only_with(&dir, nobody).unwrap());
        assert_eq!(dacl_sddl(&dir).unwrap(), before);

        assert!(apply_admin_only_with(&dir, anyone).unwrap());
        let sddl = dacl_sddl(&dir).unwrap();
        assert!(sddl.starts_with("D:P"), "{sddl}");
        assert_eq!(sddl.matches("(A;").count(), 3, "{sddl}");
        assert!(sddl.contains("(A;OICI;0x1200a9;;;BU)"), "{sddl}");

        // Now only SYSTEM and Administrators may change it, but its owner is
        // still the test's user: not the administrators' alone.
        let handle = open_dir(&dir, 0).unwrap();
        let (_, dacl, _sd) = owner_and_dacl(&handle).unwrap();
        assert!(only_trusted_can_change(dacl, is_system_sid).unwrap());
        drop(handle);
        assert!(!WinFolderSecurity.admins_only(&dir).unwrap());
        // A plain temp folder: its user may change it.
        let plain = root.path().join("düz");
        std::fs::create_dir(&plain).unwrap();
        let handle = open_dir(&plain, 0).unwrap();
        let (_, dacl, _sd) = owner_and_dacl(&handle).unwrap();
        assert!(!only_trusted_can_change(dacl, is_system_sid).unwrap());
        drop(handle);
        std::fs::remove_dir(&dir).unwrap();
    }

    #[test]
    fn a_junction_swapped_in_for_the_folder_is_refused_and_its_target_kept() {
        let root = tempfile::tempdir().unwrap();
        let base = root.path().join("ProgramData ı");
        std::fs::create_dir(&base).unwrap();
        let target = root.path().join("hedef");
        std::fs::create_dir_all(target.join("apps")).unwrap();
        let target_before = dacl_sddl(&target).unwrap();
        let apps_before = dacl_sddl(&target.join("apps")).unwrap();

        // The folder was renamed away and a junction put in its place.
        let series = base.join("Kadran");
        std::fs::create_dir(&series).unwrap();
        std::fs::rename(&series, base.join("Kadran-eski")).unwrap();
        junction(&series, &target);
        for check in [
            apply_admin_only_with(&series, anyone).map(|_| ()),
            WinFolderSecurity.apply_admin_only(&series).map(|_| ()),
            hold_admin_dir_with(&series, anyone).map(|_| ()),
            admins_only_with(&series, anyone).map(|_| ()),
        ] {
            let err = check.unwrap_err();
            assert!(err.to_string().contains("link"), "{err}");
        }
        // Through the junction, one level down: the final path is elsewhere.
        let apps = series.join("apps");
        let err = apply_admin_only_with(&apps, anyone).unwrap_err();
        assert!(err.to_string().contains("leads to"), "{err}");
        assert!(hold_admin_dir_with(&apps, anyone).is_err());
        assert_eq!(dacl_sddl(&target).unwrap(), target_before);
        assert_eq!(dacl_sddl(&target.join("apps")).unwrap(), apps_before);
        std::fs::remove_dir(&series).unwrap();
    }

    #[test]
    fn a_held_folder_cannot_be_renamed_and_goes_through_its_handle() {
        let root = tempfile::tempdir().unwrap();
        let base = root.path().join("ProgramData ı");
        let series = base.join("Kadran");
        let apps = series.join("apps");
        std::fs::create_dir_all(&apps).unwrap();
        let file = apps.join("com.kadran.pdf.json");
        std::fs::write(&file, b"{}").unwrap();

        assert!(hold_admin_dir_with(&series, nobody).unwrap().is_none());
        let held_series = hold_admin_dir_with(&series, anyone).unwrap().unwrap();
        let held_apps = hold_admin_dir_with(&apps, anyone).unwrap().unwrap();
        assert_eq!(held_apps.path(), apps);
        assert!(std::fs::rename(&apps, series.join("başka")).is_err());
        assert!(std::fs::rename(&series, base.join("başka")).is_err());

        // Nor can anyone else hold it meanwhile.
        let probe = hold_admin_dir_with(&apps, anyone);
        assert!(probe.is_err(), "a second holder must be refused");
        delete_file_below(&file, &base).unwrap();
        held_apps.remove_if_empty();
        assert!(!apps.exists());
        held_series.remove_if_empty();
        assert!(!series.exists());
        assert!(base.is_dir());
    }

    #[test]
    fn a_file_is_deleted_by_handle_only_when_it_stays_below_the_base() {
        let root = tempfile::tempdir().unwrap();
        let base = root.path().join("ProgramData ı");
        let apps = base.join("Kadran").join("apps");
        std::fs::create_dir_all(&apps).unwrap();

        // A plain file below the base goes; a missing one is fine.
        let file = apps.join("com.kadran.pdf.json");
        std::fs::write(&file, b"{}").unwrap();
        delete_file_below(&file, &base).unwrap();
        assert!(!file.exists());
        delete_file_below(&file, &base).unwrap();

        // Through a junction to a folder outside the base: refused, kept.
        let elsewhere = root.path().join("başka");
        std::fs::create_dir(&elsewhere).unwrap();
        let victim = elsewhere.join("com.kadran.pdf.json");
        std::fs::write(&victim, b"victim").unwrap();
        let link = base.join("Bağ");
        junction(&link, &elsewhere);
        let err = delete_file_below(&link.join("com.kadran.pdf.json"), &base).unwrap_err();
        assert!(err.to_string().contains("not below"), "{err}");
        assert_eq!(std::fs::read(&victim).unwrap(), b"victim");

        // The junction itself, and a folder, are not files: refused.
        assert!(delete_file_below(&link, &base).is_err());
        assert!(link.exists());
        assert!(delete_file_below(&apps, &base).is_err());
        assert!(apps.is_dir());

        // A file outside the base, named directly: refused.
        assert!(delete_file_below(&victim, &base).is_err());
        assert!(victim.exists());
        std::fs::remove_dir(&link).unwrap();
    }

    #[test]
    fn a_shared_folder_is_checked_and_held_before_a_move_a_read_or_a_delete() {
        let root = tempfile::tempdir().unwrap();
        let stage = root.path().join("aşama");
        std::fs::create_dir(&stage).unwrap();
        let staged = stage.join("x.lnk");
        let shared = root.path().join("Masaüstü");
        std::fs::create_dir(&shared).unwrap();
        let lnk = shared.join("Kadran ı.lnk");

        // A plain folder: the move puts the file in, replacing what is there.
        std::fs::write(&lnk, b"old").unwrap();
        std::fs::write(&staged, b"new").unwrap();
        move_file_into_folder(&staged, &lnk).unwrap();
        assert!(!staged.exists());
        assert_eq!(read_file_in_folder(&lnk, 3).unwrap().unwrap(), b"new");
        assert!(read_file_in_folder(&lnk, 2).is_err(), "over the limit");
        delete_file_in_folder(&lnk).unwrap();
        assert!(!lnk.exists());
        assert_eq!(read_file_in_folder(&lnk, 9).unwrap(), None);
        delete_file_in_folder(&lnk).unwrap();

        // A junction at the name: never read, moved onto or deleted.
        let victim = root.path().join("kurban");
        std::fs::create_dir(&victim).unwrap();
        std::fs::write(victim.join("Kadran ı.lnk"), b"victim").unwrap();
        junction(&lnk, &victim);
        std::fs::write(&staged, b"new").unwrap();
        assert_eq!(read_file_in_folder(&lnk, 9).unwrap(), None);
        assert!(move_file_into_folder(&staged, &lnk).is_err());
        assert!(delete_file_in_folder(&lnk).is_err());
        assert!(is_reparse_point(&lnk));
        assert_eq!(
            std::fs::read(victim.join("Kadran ı.lnk")).unwrap(),
            b"victim"
        );
        std::fs::remove_dir(&lnk).unwrap();

        // The folder swapped for a junction, or reached through one higher
        // up: refused before anything is done in it.
        std::fs::rename(&shared, root.path().join("Masaüstü-eski")).unwrap();
        junction(&shared, &victim);
        let deep_victim = root.path().join("kurban2");
        std::fs::create_dir_all(deep_victim.join("Programs")).unwrap();
        std::fs::write(deep_victim.join(r"Programs\Kadran ı.lnk"), b"victim").unwrap();
        let menu = root.path().join("Start Menu");
        junction(&menu, &deep_victim);
        for (lnk, why) in [
            (shared.join("Kadran ı.lnk"), "link"),
            (menu.join(r"Programs\Kadran ı.lnk"), "leads to"),
        ] {
            for err in [
                move_file_into_folder(&staged, &lnk).unwrap_err(),
                read_file_in_folder(&lnk, 9).unwrap_err(),
                delete_file_in_folder(&lnk).unwrap_err(),
            ] {
                assert!(err.to_string().contains(why), "{err}");
            }
        }
        assert!(staged.is_file());
        assert_eq!(
            std::fs::read(victim.join("Kadran ı.lnk")).unwrap(),
            b"victim"
        );
        assert_eq!(
            std::fs::read(deep_victim.join(r"Programs\Kadran ı.lnk")).unwrap(),
            b"victim"
        );
        assert_eq!(std::fs::read_dir(&victim).unwrap().count(), 1);
        // A folder that is not there: nothing to read or delete; no move.
        let gone = root.path().join("yok").join("a.lnk");
        assert_eq!(read_file_in_folder(&gone, 9).unwrap(), None);
        delete_file_in_folder(&gone).unwrap();
        assert!(move_file_into_folder(&staged, &gone).is_err());
        std::fs::remove_dir(&shared).unwrap();
        std::fs::remove_dir(&menu).unwrap();
    }

    #[test]
    fn final_paths_compare_by_whole_parts_without_case() {
        let base = Path::new(r"C:\ProgramData");
        assert!(final_path_below(
            Path::new(r"\\?\C:\programdata\Kadran\x.json"),
            base
        ));
        assert!(!final_path_below(
            Path::new(r"\\?\C:\ProgramDataX\x.json"),
            base
        ));
        assert!(!final_path_below(Path::new(r"\\?\C:\ProgramData"), base));
        assert!(!final_path_below(Path::new(r"\\?\D:\ProgramData\x"), base));
        assert!(final_path_below(
            Path::new(r"\\?\UNC\srv\share\a\b"),
            Path::new(r"\\srv\share\a")
        ));
    }
}
