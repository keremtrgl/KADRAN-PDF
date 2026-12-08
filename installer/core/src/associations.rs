//! File associations: the registry values that let Windows offer the program
//! for its file types, the same ones the app's "Make default" button writes
//! (`src/main/defaultApp.ts`, `registrationArgs`), under HKCU or HKLM.
//! `tests/fixtures/registration-golden.json` holds that list once; both the
//! app's test and this crate's test compare against it.

use std::io;
use std::path::Path;

use crate::config::ProductConfig;
use crate::system::{Hive, RegValue, Registry};

/// One registry value to write.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RegWrite {
    pub hive: Hive,
    pub key: String,
    /// None: the key's default value.
    pub name: Option<String>,
    pub value: RegValue,
}

/// One thing to remove when the program goes.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Removal {
    /// The key with everything below it.
    Tree { hive: Hive, key: String },
    /// One value; the key stays (other programs use it too).
    Value {
        hive: Hive,
        key: String,
        name: String,
    },
}

const CLASSES: &str = r"Software\Classes";
const REGISTERED_APPLICATIONS: &str = r"Software\RegisteredApplications";

/// The Capabilities key: `<capabilitiesKey>\Capabilities`.
fn capabilities(cfg: &ProductConfig) -> String {
    format!(r"{}\Capabilities", cfg.capabilities_key)
}

/// The exe's file name, as the Applications key names it.
fn exe_name(cfg: &ProductConfig, exe: &Path) -> String {
    exe.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| cfg.exe.clone())
}

/// The values, in the order the app writes them: for one file type exactly
/// its 16. With more file types each one's ProgID group, `SupportedTypes`,
/// `OpenWithProgids` and `FileAssociations` values follow in the config's order.
pub fn association_writes(
    cfg: &ProductConfig,
    hive: Hive,
    exe: &Path,
    icon: &Path,
) -> Vec<RegWrite> {
    let icon = format!("\"{}\",0", icon.to_string_lossy());
    let command = format!("\"{}\" \"%1\"", exe.to_string_lossy());
    let application = format!(r"{CLASSES}\Applications\{}", exe_name(cfg, exe));
    let caps = capabilities(cfg);
    let mut out = Vec::new();
    let mut put = |key: String, name: Option<&str>, data: &str| {
        out.push(RegWrite {
            hive,
            key,
            name: name.map(str::to_string),
            value: RegValue::Str(data.to_string()),
        })
    };
    for a in &cfg.file_associations {
        let prog_id = format!(r"{CLASSES}\{}", a.prog_id);
        put(prog_id.clone(), None, &a.type_name);
        put(format!(r"{prog_id}\DefaultIcon"), None, &icon);
        put(
            format!(r"{prog_id}\Application"),
            Some("ApplicationName"),
            &cfg.name,
        );
        put(
            format!(r"{prog_id}\Application"),
            Some("ApplicationIcon"),
            &icon,
        );
        put(
            format!(r"{prog_id}\Application"),
            Some("ApplicationDescription"),
            &cfg.app_description,
        );
        put(
            format!(r"{prog_id}\shell\open"),
            Some("FriendlyAppName"),
            &cfg.name,
        );
        put(format!(r"{prog_id}\shell\open\command"), None, &command);
    }
    put(application.clone(), Some("FriendlyAppName"), &cfg.name);
    put(format!(r"{application}\DefaultIcon"), None, &icon);
    for a in &cfg.file_associations {
        put(format!(r"{application}\SupportedTypes"), Some(&a.ext), "");
    }
    for a in &cfg.file_associations {
        put(
            format!(r"{CLASSES}\{}\OpenWithProgids", a.ext),
            Some(&a.prog_id),
            "",
        );
    }
    put(caps.clone(), Some("ApplicationName"), &cfg.name);
    put(
        caps.clone(),
        Some("ApplicationDescription"),
        &cfg.app_description,
    );
    put(caps.clone(), Some("ApplicationIcon"), &icon);
    for a in &cfg.file_associations {
        put(
            format!(r"{caps}\FileAssociations"),
            Some(&a.ext),
            &a.prog_id,
        );
    }
    put(
        REGISTERED_APPLICATIONS.to_string(),
        Some(&cfg.registered_app_name),
        &caps,
    );
    out
}

/// The five groups `defaultApp.ts` lists: the ProgID key(s), the exe's
/// Applications key, the `OpenWithProgids` value(s), the capabilities key and
/// the `RegisteredApplications` value.
pub fn association_removals(cfg: &ProductConfig, hive: Hive) -> Vec<Removal> {
    let mut out = Vec::new();
    for a in &cfg.file_associations {
        out.push(Removal::Tree {
            hive,
            key: format!(r"{CLASSES}\{}", a.prog_id),
        });
    }
    out.push(Removal::Tree {
        hive,
        key: format!(r"{CLASSES}\Applications\{}", cfg.exe),
    });
    for a in &cfg.file_associations {
        out.push(Removal::Value {
            hive,
            key: format!(r"{CLASSES}\{}\OpenWithProgids", a.ext),
            name: a.prog_id.clone(),
        });
    }
    out.push(Removal::Tree {
        hive,
        key: cfg.capabilities_key.clone(),
    });
    out.push(Removal::Value {
        hive,
        key: REGISTERED_APPLICATIONS.to_string(),
        name: cfg.registered_app_name.clone(),
    });
    out
}

/// Removes the five groups from `hive`, then the series key above the
/// capabilities key when nothing is left in it.
pub fn remove_associations(
    reg: &mut dyn Registry,
    cfg: &ProductConfig,
    hive: Hive,
) -> io::Result<()> {
    for r in association_removals(cfg, hive) {
        match r {
            Removal::Tree { hive, key } => reg.delete_tree(hive, &key)?,
            Removal::Value { hive, key, name } => reg.delete_value(hive, &key, &name)?,
        }
    }
    prune_series_key(reg, cfg, hive)
}

/// Removes the keys between `Software` and the capabilities key
/// (`Software\Kadran`) that have neither subkeys nor values left: another
/// product of the series may still use them.
pub fn prune_series_key(reg: &mut dyn Registry, cfg: &ProductConfig, hive: Hive) -> io::Result<()> {
    let parts: Vec<&str> = cfg.capabilities_key.split('\\').collect();
    for n in (2..parts.len()).rev() {
        let key = parts[..n].join("\\");
        if !reg.key_exists(hive, &key)? {
            continue;
        }
        if !reg.subkeys(hive, &key)?.is_empty() || !reg.value_names(hive, &key)?.is_empty() {
            break;
        }
        reg.delete_tree(hive, &key)?;
    }
    Ok(())
}
