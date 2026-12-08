//! The setup's command line.
//!
//! ```text
//! (nothing)                         the window: install (a setup with a payload) or
//!                                   uninstall (the uninstaller beside its install.json)
//! --silent [--all-users] [--dir <folder>] [--desktop | --no-desktop] [--no-start-menu]
//!          [--no-associate] [--lang <xx>] [--launch]
//! --uninstall [--silent] [--delete-user-data]
//! internal: --from-temp <install folder> [--parent-pid <n>]   (the uninstaller's copy in %TEMP%)
//!           --elevated-continue <hex(json)> --parent-pid <n>  (the elevated part of an install
//!                                                              or uninstall for everyone)
//! tests:    --test-root <folder> --test-hive <file>           (feature "test-hooks" only)
//!           [--test-elevated]                                 (acts as if run as administrator)
//! ```
//!
//! A flag the setup does not know, one given twice, a flag that does not fit
//! the others or a missing value is refused (exit code 5).

use std::collections::BTreeMap;
use std::fmt;
use std::path::PathBuf;

use kadran_install_core::install_info::Scope;

use crate::elevate::{ElevatedPlan, decode};

/// The languages the setup speaks (the app's locales).
pub const LANGS: [&str; 21] = [
    "tr", "en", "de", "it", "fr", "es", "pt", "ru", "uk", "zh", "ja", "ko", "pl", "cs", "ro", "nl",
    "sv", "el", "az", "id", "vi",
];

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Command {
    /// The window: an install if the exe has a payload, an uninstall if it
    /// is the payload-less stub beside an `install.json`.
    Ui,
    /// An install without a window. `None` choices keep what an installed
    /// copy was installed with, else the window's defaults (Start menu and
    /// file types on, desktop off).
    Silent {
        scope: Scope,
        dir: Option<PathBuf>,
        desktop: Option<bool>,
        start_menu: Option<bool>,
        associate: Option<bool>,
        language: Option<String>,
        launch: bool,
    },
    Uninstall {
        silent: bool,
        delete_user_data: bool,
    },
    /// The elevated copy started for the machine's share of an install or
    /// uninstall for everyone. It has no window.
    ElevatedContinue { plan: ElevatedPlan, parent_pid: u32 },
}

/// The folder tree and registry hive the setup works in instead of the real ones.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TestHooks {
    pub root: PathBuf,
    pub hive: PathBuf,
    /// `--test-elevated`: the setup takes itself to be elevated (and only
    /// then): its refusals of per-user work can be tested unelevated.
    pub elevated: bool,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Cli {
    pub command: Command,
    /// The uninstaller's copy in %TEMP%: the install folder it was started from.
    pub from_temp: Option<PathBuf>,
    /// With `from_temp`: the process that started this copy; it is waited
    /// for, so its exe (in the install folder) can be deleted.
    pub parent_pid: Option<u32>,
    /// Only with the feature "test-hooks".
    pub test: Option<TestHooks>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CliError(pub String);

impl fmt::Display for CliError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for CliError {}

fn err<T>(text: impl Into<String>) -> Result<T, CliError> {
    Err(CliError(text.into()))
}

const SWITCHES: [&str; 10] = [
    "--silent",
    "--all-users",
    "--no-desktop",
    "--desktop",
    "--no-start-menu",
    "--no-associate",
    "--launch",
    "--uninstall",
    "--delete-user-data",
    "--test-elevated",
];
const VALUES: [&str; 7] = [
    "--dir",
    "--lang",
    "--from-temp",
    "--elevated-continue",
    "--parent-pid",
    "--test-root",
    "--test-hive",
];
/// Flags only a silent install takes.
const INSTALL_FLAGS: [&str; 8] = [
    "--all-users",
    "--no-desktop",
    "--desktop",
    "--no-start-menu",
    "--no-associate",
    "--launch",
    "--dir",
    "--lang",
];

/// Parses the arguments after the program's name.
pub fn parse(args: &[String]) -> Result<Cli, CliError> {
    // flag → value ("" for a switch)
    let mut seen: BTreeMap<&str, String> = BTreeMap::new();
    let mut i = 0;
    while i < args.len() {
        let arg = args[i].as_str();
        let (flag, value) = if let Some(&flag) = SWITCHES.iter().find(|&&s| s == arg) {
            (flag, String::new())
        } else if let Some(&flag) = VALUES.iter().find(|&&s| s == arg) {
            i += 1;
            match args.get(i) {
                Some(v) if !v.is_empty() && !v.starts_with("--") => (flag, v.clone()),
                _ => return err(format!("{flag} needs a value")),
            }
        } else {
            return err(format!("unknown argument {arg:?}"));
        };
        if seen.insert(flag, value).is_some() {
            return err(format!("{flag} is given twice"));
        }
        i += 1;
    }
    let has = |flag: &str| seen.contains_key(flag);
    let value = |flag: &str| seen.get(flag).cloned();

    let test = match (value("--test-root"), value("--test-hive")) {
        (None, None) if has("--test-elevated") => {
            return err("--test-elevated goes with --test-root and --test-hive");
        }
        (None, None) => None,
        (Some(root), Some(hive)) => Some(test_hooks(root, hive, has("--test-elevated"))?),
        _ => return err("--test-root and --test-hive go together"),
    };
    let others = |allowed: &[&str]| -> Result<(), CliError> {
        let allowed: Vec<&str> = allowed
            .iter()
            .copied()
            .chain(["--test-root", "--test-hive", "--test-elevated"])
            .collect();
        match seen.keys().find(|f| !allowed.contains(f)) {
            Some(f) => err(format!("{f} does not fit here")),
            None => Ok(()),
        }
    };
    let pid = |text: String| -> Result<u32, CliError> {
        match text.parse::<u32>() {
            Ok(n) if n > 0 => Ok(n),
            _ => err(format!("--parent-pid {text:?} is not a process id")),
        }
    };

    if let Some(hex) = value("--elevated-continue") {
        others(&["--elevated-continue", "--parent-pid"])?;
        let Some(parent) = value("--parent-pid") else {
            return err("--elevated-continue needs --parent-pid");
        };
        return Ok(Cli {
            command: Command::ElevatedContinue {
                plan: decode(&hex)?,
                parent_pid: pid(parent)?,
            },
            from_temp: None,
            parent_pid: None,
            test,
        });
    }

    if has("--uninstall") {
        others(&[
            "--uninstall",
            "--silent",
            "--delete-user-data",
            "--from-temp",
            "--parent-pid",
        ])?;
        if has("--parent-pid") && !has("--from-temp") {
            return err("--parent-pid goes with --from-temp");
        }
        return Ok(Cli {
            command: Command::Uninstall {
                silent: has("--silent"),
                delete_user_data: has("--delete-user-data"),
            },
            from_temp: value("--from-temp").map(PathBuf::from),
            parent_pid: value("--parent-pid").map(pid).transpose()?,
            test,
        });
    }

    if has("--silent") {
        let allowed: Vec<&str> = INSTALL_FLAGS.into_iter().chain(["--silent"]).collect();
        others(&allowed)?;
        if has("--desktop") && has("--no-desktop") {
            return err("--desktop and --no-desktop exclude each other");
        }
        let language = value("--lang");
        if let Some(lang) = &language
            && !LANGS.contains(&lang.as_str())
        {
            return err(format!(
                "--lang {lang:?}: one of {} expected",
                LANGS.join(", ")
            ));
        }
        let desktop = if has("--desktop") {
            Some(true)
        } else if has("--no-desktop") {
            Some(false)
        } else {
            None
        };
        return Ok(Cli {
            command: Command::Silent {
                scope: if has("--all-users") {
                    Scope::Machine
                } else {
                    Scope::User
                },
                dir: value("--dir").map(PathBuf::from),
                desktop,
                start_menu: has("--no-start-menu").then_some(false),
                associate: has("--no-associate").then_some(false),
                language,
                launch: has("--launch"),
            },
            from_temp: None,
            parent_pid: None,
            test,
        });
    }

    if let Some(flag) = seen
        .keys()
        .find(|f| INSTALL_FLAGS.contains(f) || **f == "--delete-user-data")
    {
        return err(format!("{flag} needs --silent or --uninstall"));
    }
    others(&[])?;
    Ok(Cli {
        command: Command::Ui,
        from_temp: None,
        parent_pid: None,
        test,
    })
}

#[cfg(feature = "test-hooks")]
fn test_hooks(root: String, hive: String, elevated: bool) -> Result<TestHooks, CliError> {
    Ok(TestHooks {
        root: PathBuf::from(root),
        hive: PathBuf::from(hive),
        elevated,
    })
}

#[cfg(not(feature = "test-hooks"))]
fn test_hooks(_root: String, _hive: String, _elevated: bool) -> Result<TestHooks, CliError> {
    err("--test-root and --test-hive exist only in a test build")
}

#[cfg(test)]
mod tests {
    use super::*;
    use kadran_install_core::engine::InstallPlan;
    use kadran_install_core::install_info::Choices;

    use crate::elevate::encode;

    fn args(list: &[&str]) -> Vec<String> {
        list.iter().map(|s| s.to_string()).collect()
    }

    fn command(list: &[&str]) -> Command {
        parse(&args(list)).unwrap().command
    }

    #[test]
    fn parses_install_uninstall_and_silent_options() {
        assert_eq!(command(&[]), Command::Ui);
        assert_eq!(
            command(&["--silent"]),
            Command::Silent {
                scope: Scope::User,
                dir: None,
                desktop: None,
                start_menu: None,
                associate: None,
                language: None,
                launch: false,
            }
        );
        assert_eq!(
            command(&[
                "--silent",
                "--all-users",
                "--dir",
                r"C:\Program Files\Kadran ö ı",
                "--desktop",
                "--no-start-menu",
                "--no-associate",
                "--lang",
                "tr",
                "--launch",
            ]),
            Command::Silent {
                scope: Scope::Machine,
                dir: Some(PathBuf::from(r"C:\Program Files\Kadran ö ı")),
                desktop: Some(true),
                start_menu: Some(false),
                associate: Some(false),
                language: Some("tr".into()),
                launch: true,
            }
        );
        assert!(matches!(
            command(&["--silent", "--no-desktop"]),
            Command::Silent {
                desktop: Some(false),
                ..
            }
        ));
        assert_eq!(
            command(&["--uninstall"]),
            Command::Uninstall {
                silent: false,
                delete_user_data: false
            }
        );
        assert_eq!(
            command(&["--delete-user-data", "--silent", "--uninstall"]),
            Command::Uninstall {
                silent: true,
                delete_user_data: true
            }
        );
        let cli = parse(&args(&[
            "--uninstall",
            "--from-temp",
            r"C:\Users\Gökhan Işık\AppData\Local\Programs\Kadran PDF",
            "--parent-pid",
            "4242",
        ]))
        .unwrap();
        assert_eq!(
            cli.from_temp,
            Some(PathBuf::from(
                r"C:\Users\Gökhan Işık\AppData\Local\Programs\Kadran PDF"
            ))
        );
        assert_eq!(cli.parent_pid, Some(4242));
        assert_eq!(cli.test, None);

        let plan = ElevatedPlan::Uninstall {
            dir: PathBuf::from(r"C:\Program Files\Kadran PDF"),
        };
        assert_eq!(
            command(&["--elevated-continue", &encode(&plan), "--parent-pid", "77"]),
            Command::ElevatedContinue {
                plan,
                parent_pid: 77
            }
        );
    }

    #[test]
    fn rejects_unknown_and_repeated_flags() {
        let plan = encode(&ElevatedPlan::Install(InstallPlan {
            scope: Scope::Machine,
            dir: PathBuf::from(r"C:\Program Files\Kadran PDF"),
            choices: Choices {
                desktop_shortcut: false,
                start_menu_shortcut: true,
                associate: true,
            },
            language: Some("en".into()),
        }));
        for bad in [
            &["--quiet"][..],
            &["install"],
            &["/S"],
            &["--silent", "--silent"],
            &["--silent", "--lang", "tr", "--lang", "en"],
            &["--uninstall", "--uninstall"],
            &["--silent", "--dir"],
            &["--silent", "--dir", "--launch"],
            &["--silent", "--lang", "ar"],
            &["--silent", "--desktop", "--no-desktop"],
            &["--all-users"],
            &["--launch"],
            &["--delete-user-data"],
            &["--silent", "--delete-user-data"],
            &["--uninstall", "--all-users"],
            &["--uninstall", "--dir", r"C:\x"],
            &["--from-temp", r"C:\x"],
            &["--uninstall", "--parent-pid", "5"],
            &["--parent-pid", "5"],
            &["--elevated-continue", &plan],
            &["--elevated-continue", &plan, "--parent-pid", "0"],
            &["--elevated-continue", &plan, "--parent-pid", "x"],
            &[
                "--elevated-continue",
                &plan,
                "--parent-pid",
                "5",
                "--silent",
            ],
            &["--elevated-continue", "zz", "--parent-pid", "5"],
            &["--test-root", r"C:\t"],
            &["--silent", "--test-elevated"],
            &["--test-elevated"],
        ] {
            assert!(parse(&args(bad)).is_err(), "{bad:?} was accepted");
        }
    }

    #[cfg(not(feature = "test-hooks"))]
    #[test]
    fn test_flags_are_refused_without_the_test_hooks_feature() {
        for list in [
            &["--silent", "--test-root", r"C:\t", "--test-hive", r"C:\t\h"][..],
            &["--test-root", r"C:\t", "--test-hive", r"C:\t\h"],
            &[
                "--uninstall",
                "--test-root",
                r"C:\t",
                "--test-hive",
                r"C:\t\h",
            ],
            &[
                "--silent",
                "--test-root",
                r"C:\t",
                "--test-hive",
                r"C:\t\h",
                "--test-elevated",
            ],
        ] {
            let e = parse(&args(list)).unwrap_err();
            assert!(e.0.contains("test build"), "{e}");
        }
    }

    #[cfg(feature = "test-hooks")]
    #[test]
    fn test_flags_set_the_test_root_and_hive() {
        let cli = parse(&args(&[
            "--silent",
            "--test-root",
            r"C:\t ö",
            "--test-hive",
            r"C:\h ı\hive",
        ]))
        .unwrap();
        assert_eq!(
            cli.test,
            Some(TestHooks {
                root: PathBuf::from(r"C:\t ö"),
                hive: PathBuf::from(r"C:\h ı\hive"),
                elevated: false,
            })
        );
        let cli = parse(&args(&[
            "--uninstall",
            "--test-root",
            r"C:\t",
            "--test-hive",
            r"C:\h",
            "--test-elevated",
        ]))
        .unwrap();
        assert!(cli.test.unwrap().elevated);
    }
}
