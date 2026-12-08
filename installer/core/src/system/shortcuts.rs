//! Start menu and desktop shortcuts (.lnk), real (COM) or in memory.

use std::collections::HashMap;
use std::ffi::OsString;
use std::io;
use std::os::windows::ffi::{OsStrExt, OsStringExt};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use windows::Win32::Foundation::{PROPERTYKEY, RPC_E_CHANGED_MODE};
use windows::Win32::System::Com::StructuredStorage::{
    PROPVARIANT, PropVariantClear, PropVariantToStringAlloc,
};
use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, COINIT_DISABLE_OLE1DDE, CoCreateInstance,
    CoInitializeEx, CoTaskMemAlloc, CoTaskMemFree, CoUninitialize, IPersistFile, IPersistStream,
    STGM_READ,
};
use windows::Win32::System::Variant::VT_LPWSTR;
use windows::Win32::UI::Shell::PropertiesSystem::IPropertyStore;
use windows::Win32::UI::Shell::{IShellLinkW, SHCreateMemStream, ShellLink};
use windows::core::{GUID, HSTRING, Interface, PWSTR};

use super::security::{delete_file_in_folder, move_file_into_folder, read_file_in_folder};

/// What a shortcut points to and how it looks.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Shortcut {
    pub target: PathBuf,
    pub args: String,
    pub working_dir: PathBuf,
    pub icon: PathBuf,
    pub icon_index: i32,
    /// Ties the shortcut to the app's taskbar button and notifications.
    /// Empty: not set.
    pub app_user_model_id: String,
    pub description: String,
}

pub trait Shortcuts {
    /// Writes the .lnk (replacing one that is there), creating its folder.
    fn create(&mut self, lnk: &Path, s: &Shortcut) -> io::Result<()>;
    /// Removes the .lnk; Ok when it is not there.
    fn remove(&mut self, lnk: &Path) -> io::Result<()>;
    /// The .lnk as it is now; None when it is not there. (Added for the
    /// install engine, so a rollback can put back a shortcut it replaced.)
    fn read(&self, lnk: &Path) -> io::Result<Option<Shortcut>>;

    // A folder every user shares (the common Start menu, the Public Desktop)
    // lets other users add, rename and delete entries, so an elevated
    // process never works in it by path: these three hold the folder open
    // (checked to be no link and still at its path) and never follow what is
    // at the .lnk's name. Any refusal is an Err that changes nothing there.

    /// Writes the .lnk in `stage` (a folder only the administrators can
    /// change), then moves it to `lnk`, replacing what is there as it is (a
    /// link is replaced, never followed). The .lnk's folder must exist.
    fn create_shared(&mut self, lnk: &Path, s: &Shortcut, stage: &Path) -> io::Result<()>;
    /// Deletes the .lnk through its own handle; Ok when it is not there. A
    /// link or a folder at its name is refused.
    fn remove_shared(&mut self, lnk: &Path) -> io::Result<()>;
    /// The .lnk as it is now, read through one handle. None when nothing is
    /// there, or what is there is a link or a folder (never read).
    fn read_shared(&self, lnk: &Path) -> io::Result<Option<Shortcut>>;
}

/// The most a shortcut read from a shared folder may weigh.
const SHARED_LNK_LIMIT: u64 = 1 << 20;

/// PKEY_AppUserModel_ID ({9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3}, 5), defined
/// here so the large Storage_EnhancedStorage feature is not needed.
const PKEY_APP_USER_MODEL_ID: PROPERTYKEY = PROPERTYKEY {
    fmtid: GUID::from_u128(0x9f4c2855_9f79_4b39_a8d0_e1d42de1d5f3),
    pid: 5,
};

/// COM for the length of one call. Shell links need an apartment; if the
/// thread already has COM in another mode, that is used as it is.
struct ComScope {
    uninit: bool,
}

impl ComScope {
    fn enter() -> io::Result<Self> {
        // SAFETY: plain COM initialization, balanced in Drop.
        let hr = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE) };
        if hr == RPC_E_CHANGED_MODE {
            Ok(Self { uninit: false })
        } else {
            hr.ok().map_err(io::Error::from)?;
            Ok(Self { uninit: true })
        }
    }
}

impl Drop for ComScope {
    fn drop(&mut self) {
        if self.uninit {
            // SAFETY: balances the successful CoInitializeEx in `enter`.
            unsafe { CoUninitialize() };
        }
    }
}

fn new_link() -> io::Result<IShellLinkW> {
    // SAFETY: COM is initialized by the caller's ComScope.
    unsafe { CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER).map_err(io::Error::from) }
}

fn wide_z(s: &std::ffi::OsStr) -> Vec<u16> {
    s.encode_wide().chain(std::iter::once(0)).collect()
}

fn from_buf(buf: &[u16]) -> OsString {
    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    OsString::from_wide(&buf[..len])
}

/// Real shortcuts through IShellLinkW, IPropertyStore and IPersistFile.
/// Every call initializes COM (apartment threaded) for itself.
#[derive(Clone, Copy, Debug, Default)]
pub struct ComShortcuts;

impl Shortcuts for ComShortcuts {
    fn create(&mut self, lnk: &Path, s: &Shortcut) -> io::Result<()> {
        if let Some(parent) = lnk.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let _com = ComScope::enter()?;
        let link = new_link()?;
        // SAFETY: COM calls on a live IShellLinkW with NUL-terminated strings
        // that outlive each call.
        unsafe {
            link.SetPath(&HSTRING::from(s.target.as_os_str()))?;
            link.SetArguments(&HSTRING::from(s.args.as_str()))?;
            link.SetWorkingDirectory(&HSTRING::from(s.working_dir.as_os_str()))?;
            link.SetIconLocation(&HSTRING::from(s.icon.as_os_str()), s.icon_index)?;
            link.SetDescription(&HSTRING::from(s.description.as_str()))?;
            if !s.app_user_model_id.is_empty() {
                let store: IPropertyStore = link.cast()?;
                // What InitPropVariantFromString (an inline helper, not
                // exported) does: a CoTaskMem copy, freed by PropVariantClear.
                let text = wide_z(std::ffi::OsStr::new(&s.app_user_model_id));
                let bytes = text.len() * std::mem::size_of::<u16>();
                let copy = CoTaskMemAlloc(bytes) as *mut u16;
                if copy.is_null() {
                    return Err(io::Error::from(io::ErrorKind::OutOfMemory));
                }
                std::ptr::copy_nonoverlapping(text.as_ptr(), copy, text.len());
                let mut value = PROPVARIANT::default();
                (*value.Anonymous.Anonymous).vt = VT_LPWSTR;
                (*value.Anonymous.Anonymous).Anonymous.pwszVal = PWSTR(copy);
                let set = store.SetValue(&PKEY_APP_USER_MODEL_ID, &value);
                let _ = PropVariantClear(&mut value);
                set?;
                store.Commit()?;
            }
            let file: IPersistFile = link.cast()?;
            file.Save(&HSTRING::from(lnk.as_os_str()), true)?;
        }
        Ok(())
    }

    fn remove(&mut self, lnk: &Path) -> io::Result<()> {
        match std::fs::remove_file(lnk) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            other => other,
        }
    }

    fn read(&self, lnk: &Path) -> io::Result<Option<Shortcut>> {
        if lnk.symlink_metadata().is_err() {
            return Ok(None);
        }
        read_shortcut(lnk).map(Some)
    }

    fn create_shared(&mut self, lnk: &Path, s: &Shortcut, stage: &Path) -> io::Result<()> {
        let name = lnk
            .file_name()
            .ok_or_else(|| io::Error::other(format!("{} has no name", lnk.display())))?;
        let mut staged_name = OsString::from(format!(".{}-", unique_tag()));
        staged_name.push(name);
        let staged = stage.join(staged_name);
        let done = self
            .create(&staged, s)
            .and_then(|()| move_file_into_folder(&staged, lnk));
        if done.is_err() {
            let _ = std::fs::remove_file(&staged);
        }
        done
    }

    fn remove_shared(&mut self, lnk: &Path) -> io::Result<()> {
        delete_file_in_folder(lnk)
    }

    fn read_shared(&self, lnk: &Path) -> io::Result<Option<Shortcut>> {
        let Some(bytes) = read_file_in_folder(lnk, SHARED_LNK_LIMIT)? else {
            return Ok(None);
        };
        let _com = ComScope::enter()?;
        let link = new_link()?;
        // SAFETY: COM calls on a live IShellLinkW; the stream holds its own
        // copy of the bytes.
        unsafe {
            let stream = SHCreateMemStream(Some(&bytes))
                .ok_or_else(|| io::Error::from(io::ErrorKind::OutOfMemory))?;
            let persist: IPersistStream = link.cast()?;
            persist.Load(&stream)?;
        }
        shortcut_of(&link).map(Some)
    }
}

/// `<pid>-<nanoseconds>-<count>`: a name part no other call uses.
fn unique_tag() -> String {
    static COUNT: AtomicU64 = AtomicU64::new(0);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let n = COUNT.fetch_add(1, Ordering::Relaxed);
    format!("{}-{nanos}-{n}", std::process::id())
}

/// Reads a .lnk back (for tests and for checking what an older install left).
pub fn read_shortcut(lnk: &Path) -> io::Result<Shortcut> {
    if !lnk.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::NotFound,
            format!("{} does not exist", lnk.display()),
        ));
    }
    let _com = ComScope::enter()?;
    let link = new_link()?;
    // SAFETY: a COM call on a live IShellLinkW with a NUL-terminated name.
    unsafe {
        let file: IPersistFile = link.cast()?;
        file.Load(&HSTRING::from(lnk.as_os_str()), STGM_READ)?;
    }
    shortcut_of(&link)
}

/// What a loaded shell link holds. COM must be initialized by the caller.
fn shortcut_of(link: &IShellLinkW) -> io::Result<Shortcut> {
    // SAFETY: COM calls on a live IShellLinkW; every buffer is large enough
    // for the length passed with it.
    unsafe {
        let mut buf = vec![0u16; 32_768];
        link.GetPath(&mut buf, std::ptr::null_mut(), 0)?;
        let target = PathBuf::from(from_buf(&buf));
        buf.fill(0);
        link.GetArguments(&mut buf)?;
        let args = from_buf(&buf).to_string_lossy().into_owned();
        buf.fill(0);
        link.GetWorkingDirectory(&mut buf)?;
        let working_dir = PathBuf::from(from_buf(&buf));
        buf.fill(0);
        let mut icon_index = 0;
        link.GetIconLocation(&mut buf, &mut icon_index)?;
        let icon = PathBuf::from(from_buf(&buf));
        buf.fill(0);
        link.GetDescription(&mut buf)?;
        let description = from_buf(&buf).to_string_lossy().into_owned();

        let store: IPropertyStore = link.cast()?;
        let mut value = store.GetValue(&PKEY_APP_USER_MODEL_ID)?;
        let app_user_model_id = match PropVariantToStringAlloc(&value) {
            Ok(p) => {
                let s = String::from_utf16_lossy(p.as_wide());
                CoTaskMemFree(Some(p.0 as *const _));
                s
            }
            Err(_) => String::new(),
        };
        let _ = PropVariantClear(&mut value);

        Ok(Shortcut {
            target,
            args,
            working_dir,
            icon,
            icon_index,
            app_user_model_id,
            description,
        })
    }
}

/// Shortcuts in memory, for tests.
#[derive(Clone, Debug, Default)]
pub struct MemShortcuts {
    pub links: HashMap<PathBuf, Shortcut>,
}

impl MemShortcuts {
    pub fn new() -> Self {
        Self::default()
    }
}

impl Shortcuts for MemShortcuts {
    fn create(&mut self, lnk: &Path, s: &Shortcut) -> io::Result<()> {
        self.links.insert(lnk.to_path_buf(), s.clone());
        Ok(())
    }

    fn remove(&mut self, lnk: &Path) -> io::Result<()> {
        self.links.remove(lnk);
        Ok(())
    }

    fn read(&self, lnk: &Path) -> io::Result<Option<Shortcut>> {
        Ok(self.links.get(lnk).cloned())
    }

    fn create_shared(&mut self, lnk: &Path, s: &Shortcut, _stage: &Path) -> io::Result<()> {
        self.create(lnk, s)
    }

    fn remove_shared(&mut self, lnk: &Path) -> io::Result<()> {
        self.remove(lnk)
    }

    fn read_shared(&self, lnk: &Path) -> io::Result<Option<Shortcut>> {
        self.read(lnk)
    }
}
