//! What the setup does in each mode, apart from the window: finding what to
//! install or uninstall, the silent install and uninstall, the elevated
//! copy's share, and the JSON the window is told (installer/ui/api.ts).

use std::fs;
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io;
use std::os::windows::io::{FromRawHandle, OwnedHandle};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use kadran_install_core::config::ProductConfig;
use kadran_install_core::detect::{Installed, Mode, detect, detect_in, mode_for};
use kadran_install_core::dirs::{DirProblem, check_dir, is_below, same_dir};
use kadran_install_core::engine::{
    self, InstallError, InstallPlan, Outcome, Part, Phase, Progress, System, UninstallOptions,
    admin_only_chain,
};
use kadran_install_core::install_info::{Choices, INSTALL_INFO, InstallInfo, Scope};
use kadran_install_core::payload::{Payload, open_payload, open_payload_held};
use kadran_install_core::system::{
    ComShortcuts, FolderSecurity, KnownPaths, Processes, RealFs, SystemClock, WinFolderSecurity,
    WinProcesses, WinRegistry, delete_file_below, free_bytes,
};
use serde::de::Error as _;
use serde::{Deserialize, Deserializer, Serialize, Serializer};
use windows::Win32::Foundation::{ERROR_ALREADY_EXISTS, GetLastError};
use windows::Win32::System::Threading::CreateMutexW;
use windows::core::HSTRING;

use crate::cli::{Cli, Command, TestHooks};
use crate::elevate::{
    CancelEvent, ElevatedPlan, HeldImage, PipeClient, PipeMessage, PlanProblem, cancel_event_name,
    hold_own_image, is_elevated, on_local_fixed_drive, pipe_name, validate,
};
use crate::launch::launch_app;

// ---------------------------------------------------------------------------
// The window's contract (installer/ui/api.ts), camelCase

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum SetupMode {
    Install,
    Update,
    Reinstall,
    Downgrade,
    Uninstall,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductInfo {
    pub id: String,
    pub name: String,
    pub version: String,
    pub publisher: String,
    pub installed_size: u64,
    /// The labels of the file types the product opens.
    pub file_types: Vec<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledInfo {
    pub version: String,
    pub scope: Scope,
    pub dir: PathBuf,
    pub choices: Choices,
    pub language: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct DefaultDirs {
    pub user: PathBuf,
    pub machine: PathBuf,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupInfo {
    pub mode: SetupMode,
    pub product: ProductInfo,
    pub installed: Option<InstalledInfo>,
    pub default_dirs: DefaultDirs,
    pub system_languages: Vec<String>,
    pub elevated: bool,
    /// Always null here: the elevated copy has no window (see elevate.rs).
    pub resume: Option<InstallPlan>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum DirProblemCode {
    NotAbsolute,
    DriveRoot,
    SystemFolder,
    NotInProgramFiles,
    Link,
    NotEmpty,
    NotWritable,
}

impl From<DirProblem> for DirProblemCode {
    fn from(p: DirProblem) -> Self {
        match p {
            DirProblem::NotAbsolute => Self::NotAbsolute,
            DirProblem::DriveRoot => Self::DriveRoot,
            DirProblem::SystemFolder => Self::SystemFolder,
            DirProblem::NotInProgramFiles => Self::NotInProgramFiles,
            DirProblem::Link => Self::Link,
            DirProblem::NotEmpty => Self::NotEmpty,
            DirProblem::NotWritable => Self::NotWritable,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DirCheck {
    /// The folder the program goes to (the picked one when it is refused).
    pub dir: PathBuf,
    pub problem: Option<DirProblemCode>,
    pub free_bytes: Option<u64>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ErrorCode {
    DiskFull,
    AccessDenied,
    AppRunning,
    PayloadCorrupt,
    FolderNotEmpty,
    Downgrade,
    Cancelled,
    InstalledElsewhere,
    FolderRefused,
    Unknown,
}

impl From<&InstallError> for ErrorCode {
    fn from(e: &InstallError) -> Self {
        match e {
            InstallError::DiskFull => Self::DiskFull,
            InstallError::AccessDenied => Self::AccessDenied,
            InstallError::AppRunning => Self::AppRunning,
            InstallError::PayloadCorrupt => Self::PayloadCorrupt,
            InstallError::FolderNotEmpty => Self::FolderNotEmpty,
            InstallError::Downgrade => Self::Downgrade,
            InstallError::Cancelled => Self::Cancelled,
            InstallError::InstalledElsewhere { .. } => Self::InstalledElsewhere,
            InstallError::Folder(_) => Self::FolderRefused,
            // The window never asks it (it offers only "everyone" when
            // elevated); the engine refuses it as a second line.
            InstallError::UserScopeElevated => Self::AccessDenied,
            InstallError::Io(_) => Self::Unknown,
        }
    }
}

impl ErrorCode {
    /// The process's exit code for it.
    pub fn exit_code(self) -> i32 {
        match self {
            Self::Cancelled => EXIT_CANCELLED,
            Self::AppRunning => EXIT_APP_OPEN,
            _ => EXIT_ERROR,
        }
    }

    /// The error a non-zero exit code of the elevated copy stands for, when it said nothing.
    pub fn from_exit_code(code: i32) -> Self {
        match code {
            EXIT_CANCELLED => Self::Cancelled,
            EXIT_APP_OPEN => Self::AppRunning,
            _ => Self::Unknown,
        }
    }
}

/// How an install or uninstall ended:
/// `{ ok: true, leftovers }` or `{ ok: false, error, cleanedUp }`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Done {
    Ok { leftovers: Vec<String> },
    Failed { error: ErrorCode, cleaned_up: bool },
}

impl Done {
    pub fn from_outcome(o: &Outcome) -> Self {
        Done::Ok {
            leftovers: o
                .leftovers
                .iter()
                .map(|p| p.to_string_lossy().into_owned())
                .collect(),
        }
    }

    pub fn failed(error: ErrorCode) -> Self {
        Done::Failed {
            error,
            cleaned_up: false,
        }
    }

    pub fn exit_code(&self) -> i32 {
        match self {
            Done::Ok { .. } => EXIT_OK,
            Done::Failed { error, .. } => error.exit_code(),
        }
    }
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct DoneJson {
    ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    leftovers: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<ErrorCode>,
    #[serde(skip_serializing_if = "Option::is_none")]
    cleaned_up: Option<bool>,
}

impl Serialize for Done {
    fn serialize<S: Serializer>(&self, s: S) -> Result<S::Ok, S::Error> {
        match self {
            Done::Ok { leftovers } => DoneJson {
                ok: true,
                leftovers: Some(leftovers.clone()),
                error: None,
                cleaned_up: None,
            },
            Done::Failed { error, cleaned_up } => DoneJson {
                ok: false,
                leftovers: None,
                error: Some(*error),
                cleaned_up: Some(*cleaned_up),
            },
        }
        .serialize(s)
    }
}

impl<'de> Deserialize<'de> for Done {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        let j = DoneJson::deserialize(d)?;
        match (j.ok, j.leftovers, j.error, j.cleaned_up) {
            (true, Some(leftovers), None, None) => Ok(Done::Ok { leftovers }),
            (false, None, Some(error), Some(cleaned_up)) => Ok(Done::Failed { error, cleaned_up }),
            _ => Err(D::Error::custom("not a Done")),
        }
    }
}

/// Exit codes (the plan's table).
pub const EXIT_OK: i32 = 0;
pub const EXIT_ERROR: i32 = 1;
pub const EXIT_CANCELLED: i32 = 2;
pub const EXIT_APP_OPEN: i32 = 3;
pub const EXIT_NEEDS_ADMIN: i32 = 4;
pub const EXIT_BAD_ARGS: i32 = 5;

/// A new install's choices: a Start menu shortcut, no desktop shortcut, the
/// file types linked (as the window offers them).
pub const NEW_CHOICES: Choices = Choices {
    desktop_shortcut: false,
    start_menu_shortcut: true,
    associate: true,
};

/// The program's folder for `scope` when nobody picks one.
pub fn default_dir(cfg: &ProductConfig, scope: Scope, paths: &KnownPaths) -> PathBuf {
    match scope {
        Scope::User => paths.user_programs.join(&cfg.install_dir_name),
        Scope::Machine => paths.program_files.join(&cfg.install_dir_name),
    }
}

/// What the window is told as it starts. `detected`: the installs found,
/// per-user first; the first decides the mode of an install (an update, a
/// reinstall, a refused downgrade) and gives the choices it was made with.
pub fn build_setup_info(
    cfg: &ProductConfig,
    detected: &[Installed],
    uninstall: bool,
    paths: &KnownPaths,
    system_languages: Vec<String>,
    elevated: bool,
    resume: Option<InstallPlan>,
) -> SetupInfo {
    let installed = detected.first();
    let mode = if uninstall {
        SetupMode::Uninstall
    } else {
        match mode_for(installed, &cfg.version) {
            Mode::Install => SetupMode::Install,
            Mode::Update => SetupMode::Update,
            Mode::Reinstall => SetupMode::Reinstall,
            Mode::Downgrade => SetupMode::Downgrade,
        }
    };
    SetupInfo {
        mode,
        product: ProductInfo {
            id: cfg.id.clone(),
            name: cfg.name.clone(),
            version: cfg.version.clone(),
            publisher: cfg.publisher.clone(),
            installed_size: cfg.installed_size,
            file_types: cfg
                .file_associations
                .iter()
                .map(|a| a.label.clone())
                .collect(),
        },
        installed: installed.map(|i| InstalledInfo {
            version: i.version.clone(),
            scope: i.scope,
            dir: i.dir.clone(),
            choices: i.info.as_ref().map_or(NEW_CHOICES, |info| info.choices),
            language: i.info.as_ref().and_then(|info| info.language.clone()),
        }),
        default_dirs: DefaultDirs {
            user: default_dir(cfg, Scope::User, paths),
            machine: default_dir(cfg, Scope::Machine, paths),
        },
        system_languages,
        elevated,
        resume,
    }
}

// ---------------------------------------------------------------------------
// Where the setup works: the real machine, or a test root and hive

pub struct Env {
    pub paths: KnownPaths,
    hive: Option<PathBuf>,
    test: Option<TestHooks>,
}

impl Env {
    /// The real folders and registry; with `--test-root`/`--test-hive` (test
    /// builds only) the folders below the root and the private hive.
    pub fn new(test: Option<&TestHooks>) -> io::Result<Self> {
        #[cfg(feature = "test-hooks")]
        if let Some(t) = test {
            return Ok(Self {
                paths: KnownPaths::redirected(&t.root),
                hive: Some(t.hive.clone()),
                test: Some(t.clone()),
            });
        }
        let _ = test;
        Ok(Self {
            paths: KnownPaths::system()?,
            hive: None,
            test: None,
        })
    }

    pub fn registry(&self) -> io::Result<WinRegistry> {
        match &self.hive {
            Some(hive) => WinRegistry::app_hive(hive),
            None => Ok(WinRegistry::system()),
        }
    }

    pub fn test_hooks(&self) -> Option<&TestHooks> {
        self.test.as_ref()
    }

    pub fn is_test(&self) -> bool {
        self.test.is_some()
    }

    /// This process runs with administrator rights. In a test run only
    /// `--test-elevated` says so, so the tests behave the same from an
    /// elevated prompt.
    pub fn elevated(&self) -> bool {
        match &self.test {
            Some(t) => t.elevated,
            None => is_elevated(),
        }
    }

    /// The test flags, passed on to a copy of the setup.
    pub fn test_args(&self) -> Vec<String> {
        match &self.test {
            Some(t) => {
                let mut args = vec![
                    "--test-root".into(),
                    t.root.to_string_lossy().into_owned(),
                    "--test-hive".into(),
                    t.hive.to_string_lossy().into_owned(),
                ];
                if t.elevated {
                    args.push("--test-elevated".into());
                }
                args
            }
            None => Vec::new(),
        }
    }

    /// The single-instance lock's name: `Local\Kadran.Setup.<product id>`,
    /// with a hash of the test root in a test, so tests in parallel do not
    /// take each other's lock.
    pub fn lock_name(&self, product_id: &str) -> String {
        let mut name = format!(r"Local\Kadran.Setup.{product_id}");
        if let Some(t) = &self.test {
            let mut h = DefaultHasher::new();
            t.root.to_string_lossy().to_lowercase().hash(&mut h);
            name.push_str(&format!(".{:016x}", h.finish()));
        }
        name
    }
}

/// Runs `f` with the real system parts (registry and folders as `env` says).
pub fn with_system<T>(env: &Env, f: impl FnOnce(&mut System) -> T) -> io::Result<T> {
    with_system_except(env, None, f)
}

/// [`with_system`], where process `except` (the uninstaller a silent
/// uninstall was handed over from, still waiting for its result) does not
/// count as the program running.
pub fn with_system_except<T>(
    env: &Env,
    except: Option<u32>,
    f: impl FnOnce(&mut System) -> T,
) -> io::Result<T> {
    let mut reg = env.registry()?;
    let mut shortcuts = ComShortcuts;
    let processes = Except {
        inner: WinProcesses,
        pid: except,
    };
    let fs = RealFs;
    let clock = SystemClock;
    let security = WinFolderSecurity;
    let mut sys = System {
        reg: &mut reg,
        shortcuts: &mut shortcuts,
        processes: &processes,
        fs: &fs,
        paths: &env.paths,
        clock: &clock,
        security: &security,
        elevated: env.elevated(),
    };
    Ok(f(&mut sys))
}

/// Held until the process exits: another setup of the same product sees it.
pub struct InstanceLock {
    _mutex: OwnedHandle,
}

/// Takes the named lock; None when another process holds it.
pub fn take_instance_lock(name: &str) -> io::Result<Option<InstanceLock>> {
    // SAFETY: a NUL-terminated name; the handle is owned below.
    unsafe {
        let handle = CreateMutexW(None, false, &HSTRING::from(name)).map_err(io::Error::from)?;
        let taken = GetLastError() == ERROR_ALREADY_EXISTS;
        let mutex = OwnedHandle::from_raw_handle(handle.0);
        Ok((!taken).then_some(InstanceLock { _mutex: mutex }))
    }
}

// ---------------------------------------------------------------------------
// What to do

/// What the setup is to work on.
pub enum Start {
    /// The payload of this exe. Elevated, `image` is this exe held open and
    /// checked; the payload is read only through it, and it is kept until
    /// the run ends.
    Install {
        payload: Payload,
        cfg: ProductConfig,
        image: Option<HeldImage>,
    },
    /// An installed copy, with its `install.json`.
    Uninstall { installed: Installed },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StartError {
    /// Neither a payload nor an install beside it.
    NoPayload,
    /// The payload's frame or config cannot be read.
    PayloadCorrupt,
    /// An uninstall was asked for and nothing is installed.
    NothingInstalled,
    /// This folder's install is not the one registered for its scope.
    RegisteredElsewhere,
    /// The registry (or the test hive) cannot be opened.
    Registry,
}

impl From<StartError> for Failure {
    fn from(e: StartError) -> Self {
        match e {
            StartError::NoPayload => Failure::NoPayload,
            StartError::PayloadCorrupt => Failure::PayloadCorrupt,
            StartError::NothingInstalled => Failure::NothingInstalled,
            StartError::RegisteredElsewhere => Failure::RegisteredElsewhere,
            StartError::Registry => Failure::Registry,
        }
    }
}

/// Why the setup stops without doing its work. Each has its exit code and an
/// `installer.native` text, shown in a message box in the window's modes
/// (the silent ones print one line on stderr instead).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Failure {
    BadArguments,
    NoPayload,
    PayloadCorrupt,
    NothingInstalled,
    RegisteredElsewhere,
    AlreadyRunning,
    Registry,
    RelaunchFailed,
    WebView2Missing,
    WindowFailed,
    /// Per-user work (an install for one user, its update, reinstall or
    /// uninstall) in a process with administrator rights.
    RunWithoutAdmin,
    /// Anything else: the user's folders, the exe's own path, the lock.
    Failed,
}

impl Failure {
    #[cfg(test)]
    pub const ALL: [Failure; 12] = [
        Failure::BadArguments,
        Failure::NoPayload,
        Failure::PayloadCorrupt,
        Failure::NothingInstalled,
        Failure::RegisteredElsewhere,
        Failure::AlreadyRunning,
        Failure::Registry,
        Failure::RelaunchFailed,
        Failure::WebView2Missing,
        Failure::WindowFailed,
        Failure::RunWithoutAdmin,
        Failure::Failed,
    ];

    pub fn exit_code(self) -> i32 {
        match self {
            Failure::BadArguments | Failure::NoPayload => EXIT_BAD_ARGS,
            Failure::RunWithoutAdmin => EXIT_NEEDS_ADMIN,
            _ => EXIT_ERROR,
        }
    }

    /// Its text: `installer.native.<key>`.
    pub fn native_key(self) -> &'static str {
        match self {
            Failure::BadArguments => "badArguments",
            Failure::NoPayload => "noPayload",
            Failure::PayloadCorrupt => "payloadCorrupt",
            Failure::NothingInstalled => "nothingInstalled",
            Failure::RegisteredElsewhere => "registeredElsewhere",
            Failure::AlreadyRunning => "alreadyRunning",
            Failure::Registry => "registryFailed",
            Failure::RelaunchFailed => "relaunchFailed",
            Failure::WebView2Missing => "webview2Missing",
            Failure::WindowFailed => "windowFailed",
            Failure::RunWithoutAdmin => "runWithoutAdmin",
            Failure::Failed => "failed",
        }
    }
}

/// A payload with its config, and the held image it is read through.
pub type OwnPayload = (Option<(Payload, ProductConfig)>, Option<HeldImage>);

/// This exe's payload (None: the payload-less stub) and its config.
/// `held`: elevated, this exe held open and checked to be the running image
/// ([`hold_own_image`]); the payload is then read only through it, never
/// by its path, which another process of the user could point at another
/// file. A failed check is a corrupt payload. The image is returned so the
/// caller keeps it until the run ends.
pub fn read_own_payload(
    exe: &Path,
    held: Option<io::Result<HeldImage>>,
) -> Result<OwnPayload, StartError> {
    let (opened, image) = match held {
        None => (open_payload(exe), None),
        Some(Ok(image)) => (open_payload_held(image.file(), image.path()), Some(image)),
        Some(Err(e)) => {
            eprintln!("{e}");
            return Err(StartError::PayloadCorrupt);
        }
    };
    let payload = match opened {
        Ok(Some(p)) => match p.config() {
            Ok(cfg) => Some((p, cfg)),
            Err(_) => return Err(StartError::PayloadCorrupt),
        },
        Ok(None) => None,
        Err(_) => return Err(StartError::PayloadCorrupt),
    };
    Ok((payload, image))
}

/// Finds what to work on. Only the payload's section table and config are
/// read here; its SHA-256 is checked as the install starts. Elevated, the
/// payload is read through this exe held open ([`read_own_payload`]).
/// - An uninstall (`--uninstall`, or the payload-less stub started without
///   one): the install in `--from-temp`'s folder, else in the exe's own
///   folder (its `install.json`), else the payload's product as detected.
///   Nothing found (the uninstaller without its `install.json`): nothing
///   is installed.
/// - Otherwise: the payload.
pub fn resolve(cli: &Cli, exe: &Path, env: &Env) -> Result<Start, StartError> {
    let (payload, image) = read_own_payload(exe, env.elevated().then(hold_own_image))?;
    let uninstall = match cli.command {
        Command::Uninstall { .. } => true,
        Command::Ui => payload.is_none(),
        _ => false,
    };
    if !uninstall {
        return match payload {
            Some((payload, cfg)) => Ok(Start::Install {
                payload,
                cfg,
                image,
            }),
            None => Err(StartError::NoPayload),
        };
    }
    // An uninstall reads nothing more from this exe.
    drop(image);

    let beside = exe
        .parent()
        .filter(|d| d.join(INSTALL_INFO).is_file())
        .map(Path::to_path_buf);
    let reg = env.registry().map_err(|_| StartError::Registry)?;
    if let Some(dir) = cli.from_temp.clone().or(beside) {
        let info = InstallInfo::read(&dir).ok_or(StartError::NothingInstalled)?;
        // An install registered for the same scope in another folder that
        // still exists is that one: removing this folder's would take its
        // registration away too.
        if let Some(r) = detect_in(&info.product, &reg, info.scope)
            && !same_dir(&r.dir, &dir)
            && fs::symlink_metadata(&r.dir).is_ok()
        {
            return Err(StartError::RegisteredElsewhere);
        }
        return Ok(Start::Uninstall {
            installed: Installed {
                scope: info.scope,
                version: info.version.clone(),
                dir,
                info: Some(info),
            },
        });
    }
    match payload {
        Some((_, cfg)) => detect(&cfg, &reg)
            .into_iter()
            .find(|i| i.info.is_some())
            .map(|installed| Start::Uninstall { installed })
            .ok_or(StartError::NothingInstalled),
        None => Err(StartError::NothingInstalled),
    }
}

/// The run would do per-user work: uninstall one user's copy, install one
/// silently (without `--all-users`), or in the window update, reinstall or
/// replace the copy of one user it finds first (whose scope it keeps). An
/// elevated process refuses such work: it would act by path in folders the
/// user's other processes can change, and in the administrator's profile
/// rather than the signed-in user's. The window's new install is not: it
/// offers only "everyone" when elevated.
pub fn per_user_work(command: &Command, start: &Start, env: &Env) -> bool {
    let scope = match (command, start) {
        (_, Start::Uninstall { installed }) => Some(installed.scope),
        (Command::Silent { scope, .. }, Start::Install { .. }) => Some(*scope),
        (_, Start::Install { cfg, .. }) => env
            .registry()
            .ok()
            .and_then(|reg| detect(cfg, &reg).first().map(|i| i.scope)),
    };
    scope == Some(Scope::User)
}

/// The folder check the window shows: [`check_dir`]; for everyone also every
/// folder from Program Files down must be the administrators' alone; for one
/// user the folder must be creatable without administrator rights.
pub fn dir_check(
    picked: &Path,
    scope: Scope,
    cfg: &ProductConfig,
    paths: &KnownPaths,
    security: &dyn FolderSecurity,
) -> DirCheck {
    match check_dir(picked, scope, cfg, paths) {
        Err(problem) => DirCheck {
            dir: picked.to_path_buf(),
            problem: Some(problem.into()),
            free_bytes: free_bytes(picked).ok(),
        },
        Ok(dir) => {
            let problem = match scope {
                Scope::Machine if !admin_only_chain(&paths.program_files, &dir, security) => {
                    Some(DirProblemCode::NotInProgramFiles)
                }
                Scope::User if !can_create_in(&dir) => Some(DirProblemCode::NotWritable),
                _ => None,
            };
            DirCheck {
                free_bytes: free_bytes(&dir).ok(),
                dir,
                problem,
            }
        }
    }
}

/// A folder can be made beside `dir` (as the install's staging folder is):
/// a probe folder is created and removed in the nearest existing folder above it.
fn can_create_in(dir: &Path) -> bool {
    let Some(parent) = dir.parent() else {
        return false;
    };
    let Some(existing) = parent.ancestors().find(|p| p.is_dir()) else {
        return false;
    };
    let probe = existing.join(format!(
        ".kadran-setup-probe-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.as_nanos())
    ));
    match fs::create_dir(&probe) {
        Ok(()) => {
            let _ = fs::remove_dir(&probe);
            true
        }
        Err(_) => false,
    }
}

/// Lets through one progress event in 50 ms, and always a new phase or its end.
#[derive(Default)]
pub struct Throttle {
    last: Option<(Instant, Phase)>,
}

impl Throttle {
    pub fn due(&mut self, p: &Progress) -> bool {
        let now = Instant::now();
        let due = match self.last {
            None => true,
            Some((at, phase)) => {
                phase != p.phase
                    || p.done >= p.total
                    || now.duration_since(at) >= Duration::from_millis(50)
            }
        };
        if due {
            self.last = Some((now, p.phase));
        }
        due
    }
}

/// The processes, without one: the uninstaller a silent uninstall was handed
/// over from runs from the install folder until it has the result.
struct Except {
    inner: WinProcesses,
    pid: Option<u32>,
}

impl Processes for Except {
    fn running_under(&self, dir: &Path) -> Vec<u32> {
        let mut pids = self.inner.running_under(dir);
        pids.retain(|p| Some(*p) != self.pid);
        pids
    }

    fn ask_to_close(&self, pids: &[u32]) -> usize {
        let pids: Vec<u32> = pids
            .iter()
            .copied()
            .filter(|p| Some(*p) != self.pid)
            .collect();
        self.inner.ask_to_close(&pids)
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

/// Asks the program running from `dir` to close and waits up to 30 seconds.
/// False when it is still open.
pub fn close_running_app(dir: &Path) -> bool {
    close_running_app_except(dir, None)
}

/// [`close_running_app`], leaving process `except` alone.
pub fn close_running_app_except(dir: &Path, except: Option<u32>) -> bool {
    let processes = Except {
        inner: WinProcesses,
        pid: except,
    };
    let pids = processes.running_under(dir);
    if pids.is_empty() {
        return true;
    }
    processes.ask_to_close(&pids);
    processes.wait_gone(dir, Duration::from_secs(30))
}

fn note(outcome: &Outcome) {
    for n in &outcome.notes {
        eprintln!("note: {n}");
    }
    for l in &outcome.leftovers {
        eprintln!("left in place: {}", l.display());
    }
}

// ---------------------------------------------------------------------------
// Silent

/// `--silent`: installs without a window. The folder, choices and language
/// not given keep an installed copy's (an update), else the defaults.
#[allow(clippy::too_many_arguments)]
pub fn silent_install(
    env: &Env,
    payload: &Payload,
    cfg: &ProductConfig,
    scope: Scope,
    dir: Option<PathBuf>,
    desktop: Option<bool>,
    start_menu: Option<bool>,
    associate: Option<bool>,
    language: Option<String>,
    launch: bool,
) -> i32 {
    if scope == Scope::Machine && !is_elevated() {
        eprintln!("--all-users needs administrator rights");
        return EXIT_NEEDS_ADMIN;
    }
    let reg = match env.registry() {
        Ok(reg) => reg,
        Err(e) => {
            eprintln!("the registry cannot be opened: {e}");
            return EXIT_ERROR;
        }
    };
    let live = |scope| detect_in(cfg, &reg, scope).filter(|i| fs::symlink_metadata(&i.dir).is_ok());
    // A copy for the other scope stays the only one: a second would show
    // twice in the Start menu, one user's file types hiding everyone's.
    let other = match scope {
        Scope::User => Scope::Machine,
        Scope::Machine => Scope::User,
    };
    if let Some(found) = live(other) {
        eprintln!(
            "{} is already installed {} in {}: uninstall it first",
            cfg.name,
            match other {
                Scope::User => "for one user",
                Scope::Machine => "for everyone",
            },
            found.dir.display()
        );
        return EXIT_ERROR;
    }
    let installed = live(scope);
    drop(reg);
    let before = installed.as_ref().and_then(|i| i.info.as_ref());
    let picked = dir
        .or_else(|| installed.as_ref().map(|i| i.dir.clone()))
        .unwrap_or_else(|| default_dir(cfg, scope, &env.paths));
    let dir = match check_dir(&picked, scope, cfg, &env.paths) {
        Ok(dir) => dir,
        Err(problem) => {
            eprintln!("{}: refused ({problem:?})", picked.display());
            return EXIT_ERROR;
        }
    };
    let kept = before.map_or(NEW_CHOICES, |i| i.choices);
    let plan = InstallPlan {
        scope,
        dir: dir.clone(),
        choices: Choices {
            desktop_shortcut: desktop.unwrap_or(kept.desktop_shortcut),
            start_menu_shortcut: start_menu.unwrap_or(kept.start_menu_shortcut),
            associate: associate.unwrap_or(kept.associate),
        },
        language: language.or_else(|| before.and_then(|i| i.language.clone())),
    };
    if !close_running_app(&dir) {
        eprintln!("{} is still open", cfg.name);
        return EXIT_APP_OPEN;
    }
    let cancel = AtomicBool::new(false);
    let result = with_system(env, |sys| {
        engine::install(sys, payload, &plan, Part::All, &mut |_| {}, &cancel)
    });
    match result {
        Err(e) => {
            eprintln!("{e}");
            EXIT_ERROR
        }
        Ok(Err((e, cleaned_up))) => {
            eprintln!("install failed: {e:?} (cleaned up: {cleaned_up})");
            ErrorCode::from(&e).exit_code()
        }
        Ok(Ok(outcome)) => {
            note(&outcome);
            if launch && let Err(e) = launch_app(&dir.join(&cfg.exe)) {
                eprintln!("the program could not be started: {e}");
            }
            EXIT_OK
        }
    }
}

/// `--uninstall --silent`: uninstalls without a window. `handed_over_from`:
/// the uninstaller in the install folder that started this copy and waits
/// for its result; it does not count as the program running, and the exe it
/// runs from stays (the caller removes it once that process has exited).
pub fn silent_uninstall(
    env: &Env,
    installed: &Installed,
    delete_user_data: bool,
    handed_over_from: Option<u32>,
) -> i32 {
    if installed.scope == Scope::Machine && !is_elevated() {
        eprintln!("an install for everyone is uninstalled with administrator rights");
        return EXIT_NEEDS_ADMIN;
    }
    if !close_running_app_except(&installed.dir, handed_over_from) {
        eprintln!("the program is still open");
        return EXIT_APP_OPEN;
    }
    let opts = UninstallOptions { delete_user_data };
    match with_system_except(env, handed_over_from, |sys| {
        engine::uninstall(sys, installed, &opts, Part::All, &mut |_| {})
    }) {
        Err(e) => {
            eprintln!("{e}");
            EXIT_ERROR
        }
        Ok(Err(e)) => {
            eprintln!("uninstall failed: {e:?}");
            ErrorCode::from(&e).exit_code()
        }
        Ok(Ok(outcome)) => {
            // The uninstaller still running is removed later; it is no leftover.
            let still_running = handed_over_from.map(|_| {
                let exe = installed.dir.join(uninstaller_name(installed));
                [exe, installed.dir.clone()]
            });
            let notes = Outcome {
                leftovers: outcome
                    .leftovers
                    .iter()
                    .filter(|l| !still_running.as_ref().is_some_and(|s| s.contains(l)))
                    .cloned()
                    .collect(),
                ..outcome
            };
            note(&notes);
            EXIT_OK
        }
    }
}

fn uninstaller_name(installed: &Installed) -> String {
    installed
        .info
        .as_ref()
        .map_or_else(String::new, |i| i.product.uninstaller_name.clone())
}

/// After a silent uninstall handed over from the uninstaller in the install
/// folder, once that process has exited: removes its exe (through a handle,
/// only while it lies below the folder) and the folder if it is now empty.
/// For everyone, only while every folder from Program Files down is the
/// administrators' alone.
pub fn remove_handed_over_uninstaller(env: &Env, installed: &Installed) {
    let name = uninstaller_name(installed);
    if name.is_empty() {
        return;
    }
    let dir = &installed.dir;
    if installed.scope == Scope::Machine
        && !admin_only_chain(&env.paths.program_files, dir, &WinFolderSecurity)
    {
        eprintln!("left in place: {}", dir.display());
        return;
    }
    if let Err(e) = delete_file_below(&dir.join(&name), dir) {
        eprintln!("left in place: {} ({e})", dir.join(&name).display());
        return;
    }
    if fs::remove_dir(dir).is_err() && fs::symlink_metadata(dir).is_ok() {
        eprintln!("left in place: {}", dir.display());
    }
}

// ---------------------------------------------------------------------------
// The elevated copy

/// `--elevated-continue`: the machine's share of an install or uninstall for
/// everyone, without a window. It tells the window (process `parent_pid`)
/// through its pipe and hears its cancel through its event; the exit code
/// says how it ended in any case.
pub fn elevated_child(env: &Env, plan: &ElevatedPlan, parent_pid: u32) -> i32 {
    if !is_elevated() && !env.is_test() {
        eprintln!("--elevated-continue needs administrator rights");
        return EXIT_NEEDS_ADMIN;
    }
    let mut pipe = PipeClient::connect(&pipe_name(parent_pid), parent_pid);
    let cancel = Arc::new(AtomicBool::new(false));
    if let Some(event) = CancelEvent::open(&cancel_event_name(parent_pid)) {
        let cancel = cancel.clone();
        std::thread::spawn(move || {
            if event.wait(None) {
                cancel.store(true, Ordering::SeqCst);
            }
        });
    }
    let done = {
        let mut throttle = Throttle::default();
        let mut progress = |p: Progress| {
            if throttle.due(&p)
                && let Some(pipe) = pipe.as_mut()
            {
                pipe.send(&PipeMessage::Progress(p));
            }
        };
        match plan {
            ElevatedPlan::Install(p) => elevated_install(env, plan, p, &mut progress, &cancel),
            ElevatedPlan::Uninstall { dir } => elevated_uninstall(env, plan, dir, &mut progress),
        }
    };
    if let Some(pipe) = pipe.as_mut() {
        pipe.send(&PipeMessage::Done(done.clone()));
    }
    done.exit_code()
}

fn refused(problem: PlanProblem) -> Done {
    eprintln!("the plan is refused: {problem:?}");
    Done::failed(match problem {
        PlanProblem::Folder(p) => ErrorCode::from(&InstallError::from(p)),
        _ => ErrorCode::Unknown,
    })
}

fn elevated_install(
    env: &Env,
    plan: &ElevatedPlan,
    install: &InstallPlan,
    progress: &mut dyn FnMut(Progress),
    cancel: &AtomicBool,
) -> Done {
    // The payload is read only from the file this process was started from,
    // held so that it cannot change until the install is over.
    let image = match hold_own_image() {
        Ok(image) => image,
        Err(e) => {
            eprintln!("{e}");
            return Done::failed(ErrorCode::PayloadCorrupt);
        }
    };
    let (payload, cfg) = match open_payload_held(image.file(), image.path()) {
        Ok(Some(p)) => match p.config() {
            Ok(cfg) => (p, cfg),
            Err(_) => return Done::failed(ErrorCode::PayloadCorrupt),
        },
        _ => return Done::failed(ErrorCode::PayloadCorrupt),
    };
    let result = with_system(env, |sys| {
        if let Err(problem) = validate(plan, &cfg, sys.paths, &*sys.reg, sys.security) {
            return refused(problem);
        }
        match engine::install(sys, &payload, install, Part::Machine, progress, cancel) {
            Ok(outcome) => {
                note(&outcome);
                Done::from_outcome(&outcome)
            }
            Err((e, cleaned_up)) => Done::Failed {
                error: ErrorCode::from(&e),
                cleaned_up,
            },
        }
    });
    drop(image);
    result.unwrap_or_else(|e| {
        eprintln!("{e}");
        Done::failed(ErrorCode::Unknown)
    })
}

fn elevated_uninstall(
    env: &Env,
    plan: &ElevatedPlan,
    dir: &Path,
    progress: &mut dyn FnMut(Progress),
) -> Done {
    // Nothing is read from a folder that is not below Program Files on a
    // local fixed drive: a network path would make this elevated process
    // sign in to another machine.
    if !on_local_fixed_drive(dir) || !is_below(dir, &env.paths.program_files) {
        eprintln!("{}: not a folder for everyone's programs", dir.display());
        return Done::failed(ErrorCode::FolderRefused);
    }
    let Some(info) = InstallInfo::read(dir).filter(|i| i.scope == Scope::Machine) else {
        return Done::failed(ErrorCode::Unknown);
    };
    let cfg = info.product.clone();
    let installed = Installed {
        scope: Scope::Machine,
        version: info.version.clone(),
        dir: dir.to_path_buf(),
        info: Some(info),
    };
    with_system(env, |sys| {
        if let Err(problem) = validate(plan, &cfg, sys.paths, &*sys.reg, sys.security) {
            return refused(problem);
        }
        let opts = UninstallOptions::default();
        match engine::uninstall(sys, &installed, &opts, Part::Machine, progress) {
            Ok(outcome) => {
                note(&outcome);
                Done::from_outcome(&outcome)
            }
            Err(e) => Done::failed(ErrorCode::from(&e)),
        }
    })
    .unwrap_or_else(|e| {
        eprintln!("{e}");
        Done::failed(ErrorCode::Unknown)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use kadran_install_core::system::FakeFolderSecurity;
    use serde_json::{Value, json};

    const KADRAN_PDF: &str = include_str!("../../products/kadran-pdf.json");
    const API_TS: &str = include_str!("../../ui/api.ts");

    fn cfg(version: &str) -> ProductConfig {
        let mut cfg = ProductConfig::parse(KADRAN_PDF).unwrap();
        cfg.version = version.into();
        cfg.installed_size = 555 * 1024 * 1024;
        cfg
    }

    /// The field names of `export interface <name> { … }` in api.ts.
    fn ts_fields(name: &str) -> Vec<String> {
        let start = API_TS
            .find(&format!("export interface {name} {{"))
            .unwrap_or_else(|| panic!("api.ts has no interface {name}"));
        let body = &API_TS[start..];
        let body = &body[body.find('{').unwrap() + 1..body.find("\n}").unwrap()];
        let mut fields: Vec<String> = body
            .lines()
            .map(str::trim)
            .filter(|l| !l.starts_with("/**") && !l.starts_with('*') && !l.is_empty())
            .filter_map(|l| l.split(':').next())
            .map(|f| f.trim_end_matches('?').trim().to_string())
            .collect();
        fields.sort();
        fields
    }

    /// The members of `export type <name> = 'a' | 'b'` in api.ts.
    fn ts_union(name: &str) -> Vec<String> {
        let start = API_TS
            .find(&format!("export type {name} ="))
            .unwrap_or_else(|| panic!("api.ts has no type {name}"));
        let rest = &API_TS[start + name.len() + 14..];
        let end = rest.find("\nexport").unwrap_or(rest.len());
        let code: String = rest[..end]
            .lines()
            .filter(|l| !l.trim_start().starts_with("/**"))
            .collect::<Vec<_>>()
            .join("\n");
        let mut members: Vec<String> = code
            .split('|')
            .map(|m| m.trim().trim_matches('\'').to_string())
            .filter(|m| !m.is_empty())
            .collect();
        members.sort();
        members
    }

    fn keys(v: &Value) -> Vec<String> {
        let mut k: Vec<String> = v.as_object().unwrap().keys().cloned().collect();
        k.sort();
        k
    }

    #[test]
    fn setup_info_reports_update_mode_with_previous_choices() {
        let root = kadran_install_core::test_support::turkish_temp_root();
        let paths = KnownPaths::redirected(root.path());
        let new = cfg("1.1.0");
        let dir = paths.user_programs.join("Kadran PDF");
        let old = cfg("1.0.0");
        let choices = Choices {
            desktop_shortcut: true,
            start_menu_shortcut: false,
            associate: false,
        };
        let installed = Installed {
            scope: Scope::User,
            version: "1.0.0".into(),
            dir: dir.clone(),
            info: Some(InstallInfo {
                schema: 1,
                product_id: old.id.clone(),
                version: "1.0.0".into(),
                scope: Scope::User,
                language: Some("de".into()),
                choices,
                installed_at: "2026-12-01T10:00:00Z".into(),
                product: old,
            }),
        };
        let info = build_setup_info(
            &new,
            std::slice::from_ref(&installed),
            false,
            &paths,
            vec!["tr-TR".into(), "en-US".into()],
            false,
            None,
        );
        assert_eq!(info.mode, SetupMode::Update);
        let v = serde_json::to_value(&info).unwrap();
        assert_eq!(
            v,
            json!({
                "mode": "update",
                "product": {
                    "id": "com.kadran.pdf",
                    "name": "Kadran PDF",
                    "version": "1.1.0",
                    "publisher": "Kadran",
                    "installedSize": 555u64 * 1024 * 1024,
                    "fileTypes": ["PDF"]
                },
                "installed": {
                    "version": "1.0.0",
                    "scope": "user",
                    "dir": dir.to_string_lossy(),
                    "choices": { "desktopShortcut": true, "startMenuShortcut": false, "associate": false },
                    "language": "de"
                },
                "defaultDirs": {
                    "user": paths.user_programs.join("Kadran PDF").to_string_lossy(),
                    "machine": paths.program_files.join("Kadran PDF").to_string_lossy()
                },
                "systemLanguages": ["tr-TR", "en-US"],
                "elevated": false,
                "resume": null
            })
        );
        // The names are api.ts's, one for one.
        assert_eq!(keys(&v), ts_fields("SetupInfo"));
        assert_eq!(keys(&v["product"]), ts_fields("ProductInfo"));
        assert_eq!(keys(&v["installed"]), ts_fields("InstalledInfo"));
        assert_eq!(keys(&v["installed"]["choices"]), ts_fields("Choices"));

        // The other modes.
        let mode = |version: &str, uninstall: bool| {
            build_setup_info(
                &cfg(version),
                std::slice::from_ref(&installed),
                uninstall,
                &paths,
                vec![],
                true,
                None,
            )
            .mode
        };
        assert_eq!(mode("1.0.0", false), SetupMode::Reinstall);
        assert_eq!(mode("0.9.0", false), SetupMode::Downgrade);
        assert_eq!(mode("1.0.0", true), SetupMode::Uninstall);
        let fresh = build_setup_info(&new, &[], false, &paths, vec![], false, None);
        assert_eq!(fresh.mode, SetupMode::Install);
        assert_eq!(
            serde_json::to_value(&fresh).unwrap()["installed"],
            Value::Null
        );
        // A copy without its install.json: the new install's choices.
        let bare = Installed {
            info: None,
            ..installed.clone()
        };
        let info = build_setup_info(&new, &[bare], false, &paths, vec![], false, None);
        assert_eq!(info.installed.unwrap().choices, NEW_CHOICES);
    }

    #[test]
    fn done_progress_and_dir_check_have_the_windows_json_shape() {
        let ok = serde_json::to_value(Done::Ok {
            leftovers: vec![r"C:\Users\Gökhan Işık\ödev ı.txt".into()],
        })
        .unwrap();
        assert_eq!(
            ok,
            json!({ "ok": true, "leftovers": [r"C:\Users\Gökhan Işık\ödev ı.txt"] })
        );
        let failed = serde_json::to_value(Done::Failed {
            error: ErrorCode::InstalledElsewhere,
            cleaned_up: true,
        })
        .unwrap();
        assert_eq!(
            failed,
            json!({ "ok": false, "error": "installed-elsewhere", "cleanedUp": true })
        );
        for d in [ok, failed] {
            let back: Done = serde_json::from_value(d.clone()).unwrap();
            assert_eq!(serde_json::to_value(back).unwrap(), d);
        }
        assert!(serde_json::from_value::<Done>(json!({ "ok": true })).is_err());

        let progress = serde_json::to_value(Progress {
            phase: Phase::Extract,
            done: 3,
            total: 9,
        })
        .unwrap();
        assert_eq!(
            progress,
            json!({ "phase": "extract", "done": 3, "total": 9 })
        );
        assert_eq!(keys(&progress), ts_fields("Progress"));

        let check = serde_json::to_value(DirCheck {
            dir: PathBuf::from(r"C:\Program Files\Kadran PDF"),
            problem: Some(DirProblemCode::NotInProgramFiles),
            free_bytes: Some(7),
        })
        .unwrap();
        assert_eq!(
            check,
            json!({ "dir": r"C:\Program Files\Kadran PDF", "problem": "not-in-program-files", "freeBytes": 7 })
        );
        assert_eq!(keys(&check), ts_fields("DirCheck"));

        // Every code and phase the window knows, and no other.
        let codes = |values: Vec<Value>| {
            let mut v: Vec<String> = values
                .iter()
                .map(|v| v.as_str().unwrap().to_string())
                .collect();
            v.sort();
            v
        };
        let problems = [
            DirProblem::NotAbsolute,
            DirProblem::DriveRoot,
            DirProblem::SystemFolder,
            DirProblem::NotInProgramFiles,
            DirProblem::Link,
            DirProblem::NotEmpty,
            DirProblem::NotWritable,
        ]
        .map(|p| serde_json::to_value(DirProblemCode::from(p)).unwrap());
        assert_eq!(codes(problems.to_vec()), ts_union("DirProblem"));
        let errors = [
            InstallError::DiskFull,
            InstallError::AccessDenied,
            InstallError::AppRunning,
            InstallError::PayloadCorrupt,
            InstallError::FolderNotEmpty,
            InstallError::Downgrade,
            InstallError::Cancelled,
            InstallError::InstalledElsewhere {
                dir: PathBuf::from(r"C:\x"),
            },
            InstallError::Folder(DirProblem::Link),
            InstallError::Io("x".into()),
        ]
        .map(|e| serde_json::to_value(ErrorCode::from(&e)).unwrap());
        assert_eq!(codes(errors.to_vec()), ts_union("InstallErrorCode"));
        let phases = [
            Phase::Verify,
            Phase::Extract,
            Phase::Register,
            Phase::Cleanup,
        ]
        .map(|p| serde_json::to_value(p).unwrap());
        assert_eq!(codes(phases.to_vec()), ts_union("Phase"));
        let modes = [
            SetupMode::Install,
            SetupMode::Update,
            SetupMode::Reinstall,
            SetupMode::Downgrade,
            SetupMode::Uninstall,
        ]
        .map(|m| serde_json::to_value(m).unwrap());
        assert_eq!(codes(modes.to_vec()), ts_union("SetupMode"));
        // The plan the window sends reads as the engine's.
        let plan: InstallPlan = serde_json::from_value(json!({
            "scope": "machine",
            "dir": r"C:\Program Files\Kadran PDF",
            "choices": { "desktopShortcut": false, "startMenuShortcut": true, "associate": true },
            "language": "tr"
        }))
        .unwrap();
        assert_eq!(
            keys(&serde_json::to_value(&plan).unwrap()),
            ts_fields("InstallPlan")
        );
    }

    #[test]
    fn the_folder_check_adds_program_files_rules_and_a_write_probe() {
        let root = kadran_install_core::test_support::turkish_temp_root();
        let paths = KnownPaths::redirected(root.path());
        let cfg = cfg("1.0.0");
        let security = FakeFolderSecurity::default();

        let user = dir_check(&paths.user_programs, Scope::User, &cfg, &paths, &security);
        assert_eq!(user.dir, paths.user_programs.join("Kadran PDF"));
        assert_eq!(user.problem, None);
        assert!(user.free_bytes.unwrap() > 0);
        // The probe left nothing behind.
        assert_eq!(fs::read_dir(&paths.user_programs).unwrap().count(), 0);

        let machine = dir_check(
            &paths.program_files,
            Scope::Machine,
            &cfg,
            &paths,
            &security,
        );
        assert_eq!(machine.problem, None);
        let vendor = paths.program_files.join("Vendor");
        fs::create_dir_all(&vendor).unwrap();
        let foreign = FakeFolderSecurity {
            foreign: [vendor.clone()].into_iter().collect(),
            ..Default::default()
        };
        assert_eq!(
            dir_check(&vendor, Scope::Machine, &cfg, &paths, &foreign).problem,
            Some(DirProblemCode::NotInProgramFiles)
        );
        // The real check: a temp folder is not the administrators' alone.
        assert_eq!(
            dir_check(
                &paths.program_files,
                Scope::Machine,
                &cfg,
                &paths,
                &WinFolderSecurity
            )
            .problem,
            Some(DirProblemCode::NotInProgramFiles)
        );
        let refused = dir_check(&paths.windows, Scope::User, &cfg, &paths, &security);
        assert_eq!(refused.problem, Some(DirProblemCode::SystemFolder));
        assert_eq!(refused.dir, paths.windows);
        assert_eq!(
            dir_check(Path::new("relative"), Scope::User, &cfg, &paths, &security).problem,
            Some(DirProblemCode::NotAbsolute)
        );
    }

    #[test]
    fn progress_is_sent_at_most_every_50_ms_but_never_misses_a_phase_or_its_end() {
        let mut t = Throttle::default();
        let p = |phase, done, total| Progress { phase, done, total };
        assert!(t.due(&p(Phase::Verify, 1, 100)));
        assert!(!t.due(&p(Phase::Verify, 2, 100)));
        assert!(t.due(&p(Phase::Verify, 100, 100)));
        assert!(t.due(&p(Phase::Extract, 1, 100)));
        assert!(!t.due(&p(Phase::Extract, 2, 100)));
        std::thread::sleep(Duration::from_millis(60));
        assert!(t.due(&p(Phase::Extract, 3, 100)));
    }

    #[test]
    fn the_lock_is_one_per_product_and_test_root() {
        let name = format!(r"Local\Kadran.Setup.Test.{}", std::process::id());
        let first = take_instance_lock(&name).unwrap();
        assert!(first.is_some());
        assert!(take_instance_lock(&name).unwrap().is_none());
        drop(first);
        assert!(take_instance_lock(&name).unwrap().is_some());

        let real = Env::new(None).unwrap();
        assert_eq!(
            real.lock_name("com.kadran.pdf"),
            r"Local\Kadran.Setup.com.kadran.pdf"
        );
        assert!(!real.is_test());
        assert!(real.test_args().is_empty());
    }

    #[test]
    fn elevated_the_payload_is_read_only_through_the_held_image() {
        use crate::elevate::open_held;
        use kadran_install_core::payload::{SectionKind, write_installer};
        use kadran_install_core::test_support::{fake_app_exe, turkish_temp_root};

        let root = turkish_temp_root();
        let config = root.path().join("config.json");
        fs::write(&config, KADRAN_PDF).unwrap();
        let archive = root.path().join("app.7z");
        fs::write(&archive, vec![7u8; 10_000]).unwrap();
        let setup = root.path().join("Kurulum ö.exe");
        write_installer(
            &fake_app_exe(),
            &[
                (SectionKind::Config, config.as_path()),
                (SectionKind::Archive, archive.as_path()),
            ],
            &setup,
        )
        .unwrap();

        // Unelevated: by its path, nothing held.
        let (payload, image) = read_own_payload(&setup, None).unwrap();
        assert!(image.is_none());
        assert!(!payload.expect("a payload").0.is_held());

        // Elevated: through the held file, which comes back to be kept.
        let held = HeldImage::for_test(open_held(&setup).unwrap(), setup.clone());
        let (payload, image) = read_own_payload(&setup, Some(Ok(held))).unwrap();
        let (payload, cfg) = payload.expect("a payload");
        assert!(payload.is_held());
        assert_eq!(cfg.id, "com.kadran.pdf");
        let image = image.expect("the image is kept");
        // While it is kept, the file can be neither replaced nor moved away.
        assert!(fs::write(&setup, b"another installer").is_err());
        assert!(fs::rename(&setup, root.path().join("moved.exe")).is_err());
        payload.verify(&mut |_, _| {}).unwrap();
        drop(payload);
        drop(image);
        fs::rename(&setup, root.path().join("moved.exe")).unwrap();

        // The exe is not the running image: a corrupt payload, nothing read.
        let refused = read_own_payload(
            &root.path().join("moved.exe"),
            Some(Err(io::Error::other("not the running image"))),
        );
        assert_eq!(refused.err(), Some(StartError::PayloadCorrupt));

        // This test's own exe, held for real: no payload, the image kept.
        let me = std::env::current_exe().unwrap();
        let (payload, image) = read_own_payload(&me, Some(hold_own_image())).unwrap();
        assert!(payload.is_none());
        assert!(image.is_some());
    }

    #[test]
    fn the_uninstaller_without_its_install_json_says_nothing_is_installed() {
        use kadran_install_core::test_support::{fake_app_exe, turkish_temp_root};

        let root = turkish_temp_root();
        let exe = root.path().join("Uninstall Kadran PDF.exe");
        fs::copy(fake_app_exe(), &exe).unwrap();
        let env = Env::new(None).unwrap();
        let cli = |command| Cli {
            command,
            from_temp: None,
            parent_pid: None,
            test: None,
        };
        let uninstall = Command::Uninstall {
            silent: false,
            delete_user_data: false,
        };
        // As Settings starts it, and double-clicked: nothing to remove, not "no payload".
        for command in [uninstall, Command::Ui] {
            assert_eq!(
                resolve(&cli(command), &exe, &env).err(),
                Some(StartError::NothingInstalled)
            );
        }
        // Asked to install, a file without a payload still says so.
        let silent = Command::Silent {
            scope: Scope::User,
            dir: None,
            desktop: None,
            start_menu: None,
            associate: None,
            language: None,
            launch: false,
        };
        assert_eq!(
            resolve(&cli(silent), &exe, &env).err(),
            Some(StartError::NoPayload)
        );
        assert_eq!(
            Failure::from(StartError::NothingInstalled).native_key(),
            "nothingInstalled"
        );
    }

    #[test]
    fn exit_codes_follow_the_table() {
        assert_eq!(Done::Ok { leftovers: vec![] }.exit_code(), 0);
        assert_eq!(Done::failed(ErrorCode::Unknown).exit_code(), 1);
        assert_eq!(Done::failed(ErrorCode::Cancelled).exit_code(), 2);
        assert_eq!(Done::failed(ErrorCode::AppRunning).exit_code(), 3);
        assert_eq!(ErrorCode::from_exit_code(3), ErrorCode::AppRunning);
        assert_eq!(ErrorCode::from_exit_code(2), ErrorCode::Cancelled);
        assert_eq!(ErrorCode::from_exit_code(1), ErrorCode::Unknown);
        assert_eq!(Failure::from(StartError::NoPayload).exit_code(), 5);
        assert_eq!(Failure::from(StartError::PayloadCorrupt).exit_code(), 1);
        assert_eq!(Failure::BadArguments.exit_code(), 5);
        assert_eq!(Failure::RunWithoutAdmin.exit_code(), 4);
        for f in Failure::ALL {
            if !matches!(
                f,
                Failure::BadArguments | Failure::NoPayload | Failure::RunWithoutAdmin
            ) {
                assert_eq!(f.exit_code(), 1, "{f:?}");
            }
        }
    }
}
