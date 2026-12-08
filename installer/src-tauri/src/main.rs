//! Kadran Setup: one stub that installs (with its payload), uninstalls
//! (payload-less, beside an install's `install.json`), with or without a
//! window. See cli.rs for the command line and modes.rs for each mode.
//!
//! Exit codes: 0 done, 1 error, 2 cancelled, 3 the program stayed open,
//! 4 administrator rights needed (or, for one user's copy, in the way: an
//! elevated setup refuses per-user work), 5 bad arguments or nothing to install.

#![cfg_attr(not(test), windows_subsystem = "windows")]

mod cli;
mod commands;
mod elevate;
mod launch;
mod modes;
mod native_text;
mod relaunch;
mod webview2;

use std::path::Path;
use std::time::Duration;

use kadran_install_core::detect::detect;
use kadran_install_core::system::{WinFolderSecurity, WinRegistry};
use windows::Win32::System::LibraryLoader::{
    LOAD_LIBRARY_SEARCH_SYSTEM32, SetDefaultDllDirectories,
};

use crate::cli::Command;
use crate::commands::{Setup, Work, run_ui};
use crate::elevate::is_elevated;
use crate::modes::{
    EXIT_OK, Env, Failure, Start, build_setup_info, elevated_child, per_user_work,
    remove_handed_over_uninstaller, resolve, silent_install, silent_uninstall, take_instance_lock,
};
use crate::native_text::{message_box, native_text, pick_language, windows_languages};
use crate::relaunch::{
    needs_temp_relaunch, own_copy_folder, relaunch_from_temp, report_result, schedule_self_cleanup,
    wait_for_exit, webview_data_dir,
};
use crate::webview2::webview2_version;

/// The native message boxes' title.
const TITLE: &str = "Kadran Setup";

/// Only in a test-hooks build: kadran-pack finds this in the exe and refuses
/// to pack it into an installer that ships (`payload::is_test_build`).
#[cfg(feature = "test-hooks")]
static TEST_BUILD_MARKER: &str = "KADRAN-SETUP-TEST-HOOKS-BUILD-DO-NOT-SHIP";

fn main() {
    // Keeps the marker's bytes in the exe through LTO and the linker.
    #[cfg(feature = "test-hooks")]
    std::hint::black_box(TEST_BUILD_MARKER);
    // DLLs this process loads by name come from System32 only: a setup is
    // often run from Downloads, where anything may lie beside it. (The
    // linker's /DEPENDENTLOADFLAG does the same for the exe's own imports.)
    // SAFETY: a plain flag call, before any other thread exists.
    unsafe {
        let _ = SetDefaultDllDirectories(LOAD_LIBRARY_SEARCH_SYSTEM32);
    }
    std::process::exit(run());
}

/// How a run that stops early tells why: a message box with its
/// `installer.native` text in the window's modes, one line on stderr in the
/// silent ones. Returns the failure's exit code.
///
/// A test-hooks build started with `--test-root` shows no box: it prints
/// `native box: <key>` on stderr instead, for the tests to read.
struct Teller {
    silent: bool,
    lang: &'static str,
}

impl Teller {
    fn tell(&self, failure: Failure, line: &str) -> i32 {
        eprintln!("{line}");
        if !self.silent {
            if test_run() {
                eprintln!("native box: {}", failure.native_key());
            } else {
                message_box(TITLE, &native_text(self.lang, failure.native_key()));
            }
        }
        failure.exit_code()
    }
}

/// A test-hooks build run by a test (`--test-root` among its arguments).
fn test_run() -> bool {
    cfg!(feature = "test-hooks") && std::env::args_os().any(|a| a == "--test-root")
}

fn run() -> i32 {
    let args: Option<Vec<String>> = std::env::args_os()
        .skip(1)
        .map(|a| a.into_string().ok())
        .collect();
    // Arguments that cannot be read: silent only if `--silent` is among them.
    let early = |raw_silent: bool| Teller {
        silent: raw_silent,
        lang: pick_language(None, &windows_languages()),
    };
    let Some(args) = args else {
        let raw_silent = std::env::args_os().any(|a| a == "--silent");
        return early(raw_silent).tell(Failure::BadArguments, "an argument is not valid Unicode");
    };
    let cli = match cli::parse(&args) {
        Ok(cli) => cli,
        Err(e) => {
            let raw_silent = args.iter().any(|a| a == "--silent");
            return early(raw_silent).tell(Failure::BadArguments, &e.to_string());
        }
    };
    let silent = matches!(
        cli.command,
        Command::Silent { .. } | Command::Uninstall { silent: true, .. }
    );
    let chosen = match &cli.command {
        Command::Silent { language, .. } => language.clone(),
        _ => None,
    };
    let teller = Teller {
        // The elevated copy has no window of its own: its window tells.
        silent: silent || matches!(cli.command, Command::ElevatedContinue { .. }),
        lang: pick_language(chosen.as_deref(), &windows_languages()),
    };
    let env = match Env::new(cli.test.as_ref()) {
        Ok(env) => env,
        Err(e) => {
            return teller.tell(
                Failure::Failed,
                &format!("the user's folders cannot be found: {e}"),
            );
        }
    };
    // The elevated copy: no window, no lock (its window holds it), nothing
    // of the user's %TEMP% touched.
    if let Command::ElevatedContinue { plan, parent_pid } = &cli.command {
        return elevated_child(&env, plan, *parent_pid);
    }

    let exe = match std::env::current_exe() {
        Ok(exe) => exe,
        Err(e) => return teller.tell(Failure::Failed, &e.to_string()),
    };
    let code = run_mode(&cli, &args, &env, &exe, silent, &teller);

    // What this run leaves in %TEMP%: the window's WebView profile, and the
    // copy of the uninstaller this is.
    let mut leftovers = Vec::new();
    if !silent {
        leftovers.push(webview_data_dir(&env.paths));
    }
    if cli.from_temp.is_some()
        && let Some(copy) = own_copy_folder(&exe, &env.paths)
    {
        leftovers.push(copy);
    }
    schedule_self_cleanup(&leftovers);
    code
}

fn run_mode(
    cli: &cli::Cli,
    args: &[String],
    env: &Env,
    exe: &Path,
    silent: bool,
    teller: &Teller,
) -> i32 {
    // A silent uninstall's copy runs while the uninstaller it was copied
    // from waits for its result (and holds the lock); the window's copy
    // waits until that one has exited, so that the install folder can go.
    let handed_over = if silent {
        cli.from_temp.as_ref().and(cli.parent_pid)
    } else {
        None
    };
    if handed_over.is_none()
        && cli.from_temp.is_some()
        && let Some(parent) = cli.parent_pid
        && !wait_for_exit(parent, Duration::from_secs(10))
    {
        eprintln!("the uninstaller it was started from is still running");
    }

    let start = match resolve(cli, exe, env) {
        Ok(start) => start,
        Err(e) => return teller.tell(e.into(), &format!("nothing to do: {e:?}")),
    };
    // One user's copy is installed, updated or removed only without
    // administrator rights (the box says so; silent: exit code 4).
    if env.elevated() && per_user_work(&cli.command, &start, env) {
        return teller.tell(
            Failure::RunWithoutAdmin,
            "this is one user's copy: run the setup without administrator rights",
        );
    }
    let product_id = match &start {
        Start::Install { cfg, .. } => cfg.id.clone(),
        Start::Uninstall { installed } => installed
            .info
            .as_ref()
            .map_or_else(String::new, |i| i.product_id.clone()),
    };
    let _lock = if handed_over.is_some() {
        None
    } else {
        match take_instance_lock(&env.lock_name(&product_id)) {
            Ok(Some(lock)) => Some(lock),
            Ok(None) => {
                return teller.tell(
                    Failure::AlreadyRunning,
                    "another setup of this product is running",
                );
            }
            Err(e) => {
                return teller.tell(
                    Failure::Failed,
                    &format!("the single-instance lock cannot be made: {e}"),
                );
            }
        }
    };

    // The uninstaller cannot delete the folder it runs from: a copy does.
    if let Start::Uninstall { installed } = &start
        && cli.from_temp.is_none()
        && needs_temp_relaunch(exe, &installed.dir)
    {
        return match relaunch_from_temp(
            &env.paths,
            &WinFolderSecurity,
            is_elevated(),
            args,
            &installed.dir,
            silent,
        ) {
            Ok(code) => code,
            Err(e) => teller.tell(
                Failure::RelaunchFailed,
                &format!("the uninstaller could not move to a temp folder: {e}"),
            ),
        };
    }

    match (&cli.command, start) {
        (
            Command::Silent {
                scope,
                dir,
                desktop,
                start_menu,
                associate,
                language,
                launch,
            },
            // The held image stays until the install is over.
            Start::Install {
                payload,
                cfg,
                image: _image,
            },
        ) => silent_install(
            env,
            &payload,
            &cfg,
            *scope,
            dir.clone(),
            *desktop,
            *start_menu,
            *associate,
            language.clone(),
            *launch,
        ),
        (
            Command::Uninstall {
                delete_user_data, ..
            },
            Start::Uninstall { installed },
        ) if silent => {
            let code = silent_uninstall(env, &installed, *delete_user_data, handed_over);
            if let Some(parent) = handed_over {
                // Tell the waiting uninstaller, then remove it once it has exited.
                report_result(code);
                if code == EXIT_OK {
                    if wait_for_exit(parent, Duration::from_secs(30)) {
                        remove_handed_over_uninstaller(env, &installed);
                    } else {
                        eprintln!("the uninstaller it was started from is still running");
                    }
                }
            }
            code
        }
        (_, start) => {
            // The window needs WebView2 (no download: the box names
            // Microsoft's page). This reads the real registry even in a test.
            if webview2_version(&WinRegistry::system()).is_none() {
                return teller.tell(Failure::WebView2Missing, "the WebView2 Runtime is missing");
            }
            run_window(env, start, teller)
        }
    }
}

fn run_window(env: &Env, start: Start, teller: &Teller) -> i32 {
    let reg = match env.registry() {
        Ok(reg) => reg,
        Err(e) => {
            return teller.tell(
                Failure::Registry,
                &format!("the registry cannot be opened: {e}"),
            );
        }
    };
    let (cfg, work, detected, uninstall) = match start {
        Start::Install {
            payload,
            cfg,
            image,
        } => {
            let detected = detect(&cfg, &reg);
            (
                cfg,
                Work::Install {
                    payload,
                    _image: image,
                },
                detected,
                false,
            )
        }
        Start::Uninstall { installed } => {
            let Some(cfg) = installed.info.as_ref().map(|i| i.product.clone()) else {
                return teller.tell(Failure::NothingInstalled, "the install has no install.json");
            };
            let detected = vec![installed.clone()];
            (
                cfg,
                Work::Uninstall {
                    installed: Box::new(installed),
                },
                detected,
                true,
            )
        }
    };
    drop(reg);
    let info = build_setup_info(
        &cfg,
        &detected,
        uninstall,
        &env.paths,
        windows_languages(),
        env.elevated(),
        None,
    );
    let env = match Env::new(env.test_hooks()) {
        Ok(env) => env,
        Err(e) => return teller.tell(Failure::Failed, &e.to_string()),
    };
    match run_ui(Setup::new(env, cfg, work, info)) {
        Ok(code) => code,
        Err(line) => teller.tell(Failure::WindowFailed, &line),
    }
}

#[cfg(all(test, feature = "test-hooks"))]
mod tests {
    #[test]
    fn a_test_build_carries_the_marker_kadran_pack_refuses() {
        assert_eq!(
            super::TEST_BUILD_MARKER.as_bytes(),
            kadran_install_core::payload::test_build_marker()
        );
    }
}
