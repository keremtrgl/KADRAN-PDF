//! The window: the commands and events of installer/ui/api.ts. The commands
//! stay thin; the work is kadran-install-core's (through modes.rs). Long jobs
//! run off the window's thread and report through `setup://progress` (at
//! most every 50 ms) and `setup://done`.
//!
//! An install or uninstall for everyone from an unelevated window: the
//! machine's share runs in an elevated copy of this exe without a window
//! (`--elevated-continue`); it reports through a pipe only this process
//! serves and hears a cancel through an event (see elevate.rs). The window
//! keeps showing its progress, then does the user's share itself.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use kadran_install_core::config::ProductConfig;
use kadran_install_core::detect::Installed;
use kadran_install_core::engine::{self, InstallPlan, Part, Progress, UninstallOptions};
use kadran_install_core::install_info::Scope;
use kadran_install_core::payload::Payload;
use kadran_install_core::system::{Processes, WinFolderSecurity, WinProcesses};
use tauri::{
    AppHandle, Emitter, RunEvent, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder,
    WindowEvent,
};
use tauri_plugin_dialog::DialogExt;
use windows::Win32::Foundation::HWND;

use crate::cli::LANGS;
use crate::elevate::{
    CancelEvent, ElevatedChild, ElevatedPlan, HeldImage, PipeMessage, PipeServer,
    cancel_event_name, encode, is_elevated, pipe_name, start_elevated,
};
use crate::launch::launch_app;
use crate::modes::{
    DirCheck, Done, EXIT_CANCELLED, Env, ErrorCode, SetupInfo, Throttle, close_running_app,
    dir_check, with_system,
};
use crate::relaunch::webview_data_dir;

const PROGRESS: &str = "setup://progress";
const DONE: &str = "setup://done";

/// What the window works on.
pub enum Work {
    /// `_image`: elevated, this exe held open, its payload read only
    /// through it; only kept, for as long as the window runs.
    Install {
        payload: Payload,
        _image: Option<HeldImage>,
    },
    Uninstall {
        installed: Box<Installed>,
    },
}

/// The window's state.
pub struct Setup {
    pub env: Env,
    pub cfg: ProductConfig,
    pub work: Work,
    pub info: SetupInfo,
    busy: AtomicBool,
    cancel: Arc<AtomicBool>,
    cancel_event: Mutex<Option<CancelEvent>>,
    /// Where the program is after an install that ended well.
    installed: Mutex<Option<(Scope, PathBuf)>>,
    /// Cancelled until an install or uninstall ends; then how it ended.
    exit_code: AtomicI32,
}

impl Setup {
    pub fn new(env: Env, cfg: ProductConfig, work: Work, info: SetupInfo) -> Self {
        Self {
            env,
            cfg,
            work,
            info,
            busy: AtomicBool::new(false),
            cancel: Arc::new(AtomicBool::new(false)),
            cancel_event: Mutex::new(None),
            installed: Mutex::new(None),
            exit_code: AtomicI32::new(EXIT_CANCELLED),
        }
    }

    /// The folder the program runs from now (the one being replaced or removed).
    fn app_dir(&self) -> Option<PathBuf> {
        match &self.work {
            Work::Install { .. } => self.info.installed.as_ref().map(|i| i.dir.clone()),
            Work::Uninstall { installed } => Some(installed.dir.clone()),
        }
    }

    fn set_cancel(&self) {
        self.cancel.store(true, Ordering::SeqCst);
        if let Some(event) = self.cancel_event.lock().unwrap().as_ref() {
            event.set();
        }
    }
}

type Shared<'a> = State<'a, Arc<Setup>>;

fn emit_progress(app: &AppHandle, throttle: &mut Throttle, p: Progress) {
    if throttle.due(&p) {
        let _ = app.emit(PROGRESS, p);
    }
}

/// Ends a job: remembers how it went and tells the window.
fn job_done(app: &AppHandle, setup: &Setup, done: Done, place: Option<(Scope, PathBuf)>) {
    if let Done::Failed { error, .. } = &done {
        eprintln!("the job failed: {error:?}");
    }
    setup.exit_code.store(done.exit_code(), Ordering::SeqCst);
    if matches!(done, Done::Ok { .. }) {
        *setup.installed.lock().unwrap() = place;
    }
    *setup.cancel_event.lock().unwrap() = None;
    setup.busy.store(false, Ordering::SeqCst);
    let _ = app.emit(DONE, done);
}

fn io_failed(e: std::io::Error) -> Done {
    eprintln!("{e}");
    Done::failed(ErrorCode::Unknown)
}

#[tauri::command]
fn setup_info(setup: Shared) -> SetupInfo {
    setup.info.clone()
}

#[tauri::command]
async fn check_dir(setup: Shared<'_>, picked: String, scope: Scope) -> Result<DirCheck, String> {
    let setup = setup.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        dir_check(
            Path::new(&picked),
            scope,
            &setup.cfg,
            &setup.env.paths,
            &WinFolderSecurity,
        )
    })
    .await
    .map_err(|e| e.to_string())
}

/// Runs on a worker thread (the dialog must not block the window's thread).
#[tauri::command]
async fn pick_folder(app: AppHandle, window: WebviewWindow, start: String) -> Option<String> {
    let mut dialog = app.dialog().file().set_parent(&window);
    if let Some(existing) = Path::new(&start).ancestors().find(|p| p.is_dir()) {
        dialog = dialog.set_directory(existing);
    }
    dialog
        .blocking_pick_folder()
        .and_then(|p| p.into_path().ok())
        .map(|p| p.to_string_lossy().into_owned())
}

#[tauri::command]
fn app_running(setup: Shared) -> bool {
    setup
        .app_dir()
        .is_some_and(|dir| !WinProcesses.running_under(&dir).is_empty())
}

#[tauri::command]
async fn close_app(setup: Shared<'_>) -> Result<bool, String> {
    let Some(dir) = setup.app_dir() else {
        return Ok(true);
    };
    tauri::async_runtime::spawn_blocking(move || close_running_app(&dir))
        .await
        .map_err(|e| e.to_string())
}

/// The elevated copy, started; its pipe and cancel event are made first.
struct Elevated {
    child: ElevatedChild,
    server: PipeServer,
}

/// Starts the elevated copy for `plan`. Ok(None) when the user said no.
fn start_child(
    setup: &Setup,
    plan: &ElevatedPlan,
    owner: isize,
) -> std::io::Result<Option<Elevated>> {
    let me = std::process::id();
    let server = PipeServer::create(&pipe_name(me))?;
    let event = CancelEvent::create(&cancel_event_name(me))?;
    if setup.cancel.load(Ordering::SeqCst) {
        event.set();
    }
    *setup.cancel_event.lock().unwrap() = Some(event);
    let mut args = vec![
        "--elevated-continue".to_string(),
        encode(plan),
        "--parent-pid".to_string(),
        me.to_string(),
    ];
    args.extend(setup.env.test_args());
    let owner = (owner != 0).then_some(HWND(owner as *mut _));
    match start_elevated(&args, owner) {
        Ok(Some(child)) => Ok(Some(Elevated { child, server })),
        Ok(None) => {
            *setup.cancel_event.lock().unwrap() = None;
            Ok(None)
        }
        Err(e) => {
            *setup.cancel_event.lock().unwrap() = None;
            Err(e)
        }
    }
}

/// Passes the elevated copy's progress on until it exits; how it ended
/// (from its exit code when it said nothing).
fn pump(app: &AppHandle, mut elevated: Elevated) -> Done {
    let pid = elevated.child.pid();
    let mut throttle = Throttle::default();
    let mut done = None;
    loop {
        let exited = elevated.child.exited();
        for m in elevated.server.poll(pid) {
            match m {
                PipeMessage::Progress(p) => emit_progress(app, &mut throttle, p),
                PipeMessage::Done(d) => done = Some(d),
            }
        }
        if exited {
            break;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    let code = elevated.child.wait();
    done.unwrap_or_else(|| match code {
        0 => Done::Ok {
            leftovers: Vec::new(),
        },
        code => Done::failed(ErrorCode::from_exit_code(code)),
    })
}

fn owner_of(window: &WebviewWindow) -> isize {
    window.hwnd().map_or(0, |h| h.0 as isize)
}

#[tauri::command]
async fn start_install(
    app: AppHandle,
    window: WebviewWindow,
    setup: Shared<'_>,
    plan: InstallPlan,
) -> Result<&'static str, String> {
    let setup = setup.inner().clone();
    if !matches!(setup.work, Work::Install { .. }) {
        return Err("this setup uninstalls".into());
    }
    if !plan.language.as_deref().is_some_and(|l| LANGS.contains(&l)) {
        return Err("unknown language".into());
    }
    if setup.busy.swap(true, Ordering::SeqCst) {
        return Err("busy".into());
    }
    setup.cancel.store(false, Ordering::SeqCst);
    let place = Some((plan.scope, plan.dir.clone()));

    if plan.scope == Scope::Machine && !is_elevated() {
        let owner = owner_of(&window);
        let started = {
            let setup = setup.clone();
            let plan = ElevatedPlan::Install(plan);
            tauri::async_runtime::spawn_blocking(move || start_child(&setup, &plan, owner))
                .await
                .map_err(|e| e.to_string())
        };
        let elevated = match started {
            Ok(Ok(Some(e))) => e,
            Ok(Ok(None)) => {
                setup.busy.store(false, Ordering::SeqCst);
                return Ok("elevation-refused");
            }
            Ok(Err(e)) => {
                setup.busy.store(false, Ordering::SeqCst);
                return Err(e.to_string());
            }
            Err(e) => {
                setup.busy.store(false, Ordering::SeqCst);
                return Err(e);
            }
        };
        tauri::async_runtime::spawn_blocking(move || {
            let done = pump(&app, elevated);
            job_done(&app, &setup, done, place);
        });
        return Ok("started");
    }

    tauri::async_runtime::spawn_blocking(move || {
        let Work::Install { payload, .. } = &setup.work else {
            return;
        };
        let mut throttle = Throttle::default();
        let done = with_system(&setup.env, |sys| {
            let mut progress = |p| emit_progress(&app, &mut throttle, p);
            match engine::install(sys, payload, &plan, Part::All, &mut progress, &setup.cancel) {
                Ok(outcome) => {
                    for n in &outcome.notes {
                        eprintln!("note: {n}");
                    }
                    Done::from_outcome(&outcome)
                }
                Err((e, cleaned_up)) => Done::Failed {
                    error: ErrorCode::from(&e),
                    cleaned_up,
                },
            }
        })
        .unwrap_or_else(io_failed);
        job_done(&app, &setup, done, place);
    });
    Ok("started")
}

/// The user's share of an uninstall, in this process.
fn uninstall_here(
    app: &AppHandle,
    setup: &Setup,
    installed: &Installed,
    part: Part,
    delete_user_data: bool,
) -> Done {
    let mut throttle = Throttle::default();
    let opts = UninstallOptions { delete_user_data };
    with_system(&setup.env, |sys| {
        let mut progress = |p| emit_progress(app, &mut throttle, p);
        match engine::uninstall(sys, installed, &opts, part, &mut progress) {
            Ok(outcome) => {
                for n in &outcome.notes {
                    eprintln!("note: {n}");
                }
                Done::from_outcome(&outcome)
            }
            Err(e) => Done::failed(ErrorCode::from(&e)),
        }
    })
    .unwrap_or_else(io_failed)
}

#[tauri::command]
async fn start_uninstall(
    app: AppHandle,
    window: WebviewWindow,
    setup: Shared<'_>,
    delete_user_data: bool,
) -> Result<&'static str, String> {
    let setup = setup.inner().clone();
    let Work::Uninstall { installed } = &setup.work else {
        return Err("this setup installs".into());
    };
    if setup.busy.swap(true, Ordering::SeqCst) {
        return Err("busy".into());
    }
    setup.cancel.store(false, Ordering::SeqCst);
    let for_everyone = installed.scope == Scope::Machine && !is_elevated();

    if for_everyone {
        let owner = owner_of(&window);
        let started = {
            let setup = setup.clone();
            let plan = ElevatedPlan::Uninstall {
                dir: installed.dir.clone(),
            };
            tauri::async_runtime::spawn_blocking(move || start_child(&setup, &plan, owner))
                .await
                .map_err(|e| e.to_string())
        };
        let elevated = match started {
            Ok(Ok(Some(e))) => e,
            Ok(Ok(None)) => {
                setup.busy.store(false, Ordering::SeqCst);
                return Ok("elevation-refused");
            }
            Ok(Err(e)) => {
                setup.busy.store(false, Ordering::SeqCst);
                return Err(e.to_string());
            }
            Err(e) => {
                setup.busy.store(false, Ordering::SeqCst);
                return Err(e);
            }
        };
        tauri::async_runtime::spawn_blocking(move || {
            let Work::Uninstall { installed } = &setup.work else {
                return;
            };
            let mut done = pump(&app, elevated);
            // The machine's share went well: this user's share (the user's
            // own registrations, temp folders and, if asked, the data).
            if let Done::Ok { leftovers } = &done {
                let mut leftovers = leftovers.clone();
                done = match uninstall_here(&app, &setup, installed, Part::User, delete_user_data) {
                    Done::Ok { leftovers: more } => {
                        leftovers.extend(more);
                        Done::Ok { leftovers }
                    }
                    failed => failed,
                };
            }
            job_done(&app, &setup, done, None);
        });
        return Ok("started");
    }

    tauri::async_runtime::spawn_blocking(move || {
        let Work::Uninstall { installed } = &setup.work else {
            return;
        };
        let done = uninstall_here(&app, &setup, installed, Part::All, delete_user_data);
        job_done(&app, &setup, done, None);
    });
    Ok("started")
}

#[tauri::command]
fn cancel(setup: Shared) {
    setup.set_cancel();
}

#[tauri::command]
fn open_default_apps(setup: Shared) -> bool {
    let scope = setup
        .installed
        .lock()
        .unwrap()
        .as_ref()
        .map(|(scope, _)| *scope)
        .or(setup.info.installed.as_ref().map(|i| i.scope))
        .unwrap_or(Scope::User);
    crate::launch::open_default_apps(scope, &setup.cfg.registered_app_name)
}

/// Closes the window (and the setup), first starting the program if asked
/// and an install went well.
#[tauri::command]
fn finish(app: AppHandle, setup: Shared, launch: bool) {
    if launch
        && let Some((_, dir)) = setup.installed.lock().unwrap().as_ref()
        && let Err(e) = launch_app(&dir.join(&setup.cfg.exe))
    {
        eprintln!("the program could not be started: {e}");
    }
    app.exit(setup.exit_code.load(Ordering::SeqCst));
}

/// The page is drawn: the window shows.
#[tauri::command]
fn ready(window: WebviewWindow) {
    let _ = window.show();
    let _ = window.set_focus();
}

/// Opens the window and runs until it closes; the setup's exit code, or
/// why the window could not be made.
pub fn run_ui(setup: Setup) -> Result<i32, String> {
    let data_dir = webview_data_dir(&setup.env.paths);
    let title = setup.cfg.name.clone();
    let setup = Arc::new(setup);
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(setup.clone())
        .invoke_handler(tauri::generate_handler![
            setup_info,
            check_dir,
            pick_folder,
            app_running,
            close_app,
            start_install,
            start_uninstall,
            cancel,
            open_default_apps,
            finish,
            ready
        ])
        .setup(move |app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title(title)
                .inner_size(760.0, 540.0)
                .resizable(false)
                .maximizable(false)
                .center()
                .visible(false)
                .data_directory(data_dir)
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!());
    let app = app.map_err(|e| format!("the window could not be made: {e}"))?;
    let state = setup.clone();
    app.run_return(move |_, event| {
        if let RunEvent::WindowEvent {
            event: WindowEvent::CloseRequested { api, .. },
            ..
        } = event
            && state.busy.load(Ordering::SeqCst)
        {
            // Closing while it works cancels; the window closes once it has stopped.
            api.prevent_close();
            state.set_cancel();
        }
    });
    Ok(setup.exit_code.load(Ordering::SeqCst))
}
