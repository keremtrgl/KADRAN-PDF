//! The registry, behind a trait: the real one, a private hive file for tests,
//! and an in-memory fake.
//!
//! Key paths are relative to the hive root and use `\` (`Software\Kadran\PDF`).
//! An empty path or an empty part (`a\\b`, a leading or trailing `\`) is refused
//! with `InvalidInput`, so a slip can never address the hive root itself.

use std::collections::BTreeMap;
use std::io;
use std::path::Path;

use winreg::RegKey;
use winreg::enums::{
    HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_ALL_ACCESS, KEY_READ, KEY_WOW64_64KEY, REG_DWORD,
    REG_EXPAND_SZ, REG_SZ,
};

/// Which part of the registry a key lives in.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub enum Hive {
    /// HKCU: a per-user install.
    CurrentUser,
    /// HKLM: an install for everyone.
    LocalMachine,
}

/// The only value types the installer writes.
#[derive(Clone, PartialEq, Eq, Debug)]
pub enum RegValue {
    /// REG_SZ (REG_EXPAND_SZ is read as `Str` too, without expanding it).
    Str(String),
    /// REG_DWORD.
    Dword(u32),
}

/// What the installer needs from the registry.
///
/// `name: None` is the key's default value. A missing key is never an error:
/// `get` gives `None`, `subkeys`/`value_names` give an empty list, and the
/// deletes do nothing.
pub trait Registry {
    fn get(&self, hive: Hive, key: &str, name: Option<&str>) -> io::Result<Option<RegValue>>;
    fn key_exists(&self, hive: Hive, key: &str) -> io::Result<bool>;
    /// Creates the key and every missing parent.
    fn set(
        &mut self,
        hive: Hive,
        key: &str,
        name: Option<&str>,
        value: &RegValue,
    ) -> io::Result<()>;
    /// Ok when the key or the value does not exist.
    fn delete_value(&mut self, hive: Hive, key: &str, name: &str) -> io::Result<()>;
    /// Deletes the key with everything below it. Ok when it does not exist.
    fn delete_tree(&mut self, hive: Hive, key: &str) -> io::Result<()>;
    /// The names of the key's direct subkeys.
    fn subkeys(&self, hive: Hive, key: &str) -> io::Result<Vec<String>>;
    /// The names of the key's values; the default value, when set, is `""`.
    /// (Added beyond the plan's interface: an emptied series key such as
    /// `Software\Kadran` may only be removed when it has no values left.)
    fn value_names(&self, hive: Hive, key: &str) -> io::Result<Vec<String>>;
}

fn check_key(key: &str) -> io::Result<()> {
    if key.is_empty() || key.split('\\').any(str::is_empty) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            format!("bad registry key path {key:?}"),
        ));
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// In memory

#[derive(Default, Debug, Clone)]
struct MemKey {
    /// The name as it was first written.
    name: String,
    /// Lower-case value name → (name as written, value).
    values: BTreeMap<String, (String, RegValue)>,
}

/// An in-memory registry for tests. Key and value names are case-insensitive,
/// as in Windows; their first spelling is kept.
#[derive(Default, Debug, Clone)]
pub struct MemRegistry {
    /// (hive, lower-case path) → key.
    keys: BTreeMap<(Hive, String), MemKey>,
}

fn fold(s: &str) -> String {
    s.to_lowercase()
}

impl MemRegistry {
    pub fn new() -> Self {
        Self::default()
    }

    /// Every key path in a hive (as first written), sorted case-insensitively.
    /// For assertions in tests.
    pub fn keys(&self, hive: Hive) -> Vec<String> {
        self.keys
            .keys()
            .filter(|(h, _)| *h == hive)
            .map(|(_, folded)| self.display_path(hive, folded))
            .collect()
    }

    fn display_path(&self, hive: Hive, folded: &str) -> String {
        let mut shown = Vec::new();
        let mut prefix = String::new();
        for part in folded.split('\\') {
            if !prefix.is_empty() {
                prefix.push('\\');
            }
            prefix.push_str(part);
            shown.push(
                self.keys
                    .get(&(hive, prefix.clone()))
                    .map(|k| k.name.clone())
                    .unwrap_or_else(|| part.to_string()),
            );
        }
        shown.join("\\")
    }

    fn key(&self, hive: Hive, key: &str) -> io::Result<Option<&MemKey>> {
        check_key(key)?;
        Ok(self.keys.get(&(hive, fold(key))))
    }

    fn is_below(folded_parent: &str, folded: &str) -> bool {
        folded.len() > folded_parent.len()
            && folded.starts_with(folded_parent)
            && folded.as_bytes()[folded_parent.len()] == b'\\'
    }
}

impl Registry for MemRegistry {
    fn get(&self, hive: Hive, key: &str, name: Option<&str>) -> io::Result<Option<RegValue>> {
        Ok(self
            .key(hive, key)?
            .and_then(|k| k.values.get(&fold(name.unwrap_or(""))))
            .map(|(_, v)| v.clone()))
    }

    fn key_exists(&self, hive: Hive, key: &str) -> io::Result<bool> {
        Ok(self.key(hive, key)?.is_some())
    }

    fn set(
        &mut self,
        hive: Hive,
        key: &str,
        name: Option<&str>,
        value: &RegValue,
    ) -> io::Result<()> {
        check_key(key)?;
        let mut folded = String::new();
        let mut last = None;
        for part in key.split('\\') {
            if !folded.is_empty() {
                folded.push('\\');
            }
            folded.push_str(&fold(part));
            self.keys
                .entry((hive, folded.clone()))
                .or_insert_with(|| MemKey {
                    name: part.to_string(),
                    values: BTreeMap::new(),
                });
            last = Some(folded.clone());
        }
        let entry = self
            .keys
            .get_mut(&(hive, last.expect("a checked key has a part")))
            .expect("just inserted");
        let name = name.unwrap_or("");
        let slot = entry
            .values
            .entry(fold(name))
            .or_insert_with(|| (name.to_string(), value.clone()));
        slot.1 = value.clone();
        Ok(())
    }

    fn delete_value(&mut self, hive: Hive, key: &str, name: &str) -> io::Result<()> {
        check_key(key)?;
        if let Some(k) = self.keys.get_mut(&(hive, fold(key))) {
            k.values.remove(&fold(name));
        }
        Ok(())
    }

    fn delete_tree(&mut self, hive: Hive, key: &str) -> io::Result<()> {
        check_key(key)?;
        let folded = fold(key);
        self.keys
            .retain(|(h, k), _| !(*h == hive && (*k == folded || Self::is_below(&folded, k))));
        Ok(())
    }

    fn subkeys(&self, hive: Hive, key: &str) -> io::Result<Vec<String>> {
        check_key(key)?;
        let folded = fold(key);
        Ok(self
            .keys
            .iter()
            .filter(|((h, k), _)| {
                *h == hive && Self::is_below(&folded, k) && !k[folded.len() + 1..].contains('\\')
            })
            .map(|(_, v)| v.name.clone())
            .collect())
    }

    fn value_names(&self, hive: Hive, key: &str) -> io::Result<Vec<String>> {
        Ok(self
            .key(hive, key)?
            .map(|k| k.values.values().map(|(n, _)| n.clone()).collect())
            .unwrap_or_default())
    }
}

// ---------------------------------------------------------------------------
// Windows

/// The Windows registry: the real HKCU/HKLM, or a private hive file whose
/// `HKCU` and `HKLM` subkeys stand in for them.
pub struct WinRegistry {
    current_user: RegKey,
    local_machine: RegKey,
}

impl WinRegistry {
    /// The real HKCU and HKLM. HKLM is always reached through its 64-bit view.
    pub fn system() -> Self {
        Self {
            current_user: RegKey::predef(HKEY_CURRENT_USER),
            local_machine: RegKey::predef(HKEY_LOCAL_MACHINE),
        }
    }

    /// A private hive file (RegLoadAppKeyW; created when missing, no privilege
    /// needed). `CurrentUser` maps to its `HKCU` subkey and `LocalMachine` to
    /// its `HKLM` subkey. The hive is not locked to this process, so a test
    /// can open it again after a child process has used it. The file stays
    /// in use until this value (every key handle) is dropped.
    pub fn app_hive(file: &Path) -> io::Result<Self> {
        let root = RegKey::load_app_key(file, false)?;
        let (current_user, _) = root.create_subkey_with_flags("HKCU", KEY_ALL_ACCESS)?;
        let (local_machine, _) = root.create_subkey_with_flags("HKLM", KEY_ALL_ACCESS)?;
        Ok(Self {
            current_user,
            local_machine,
        })
    }

    fn root(&self, hive: Hive) -> &RegKey {
        match hive {
            Hive::CurrentUser => &self.current_user,
            Hive::LocalMachine => &self.local_machine,
        }
    }

    /// Opens a key; `None` when it does not exist.
    fn open(&self, hive: Hive, key: &str, access: u32) -> io::Result<Option<RegKey>> {
        check_key(key)?;
        match self
            .root(hive)
            .open_subkey_with_flags(key, access | KEY_WOW64_64KEY)
        {
            Ok(k) => Ok(Some(k)),
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(e),
        }
    }
}

fn decode_str(bytes: &[u8]) -> String {
    let mut wide: Vec<u16> = bytes
        .as_chunks::<2>()
        .0
        .iter()
        .map(|c| u16::from_le_bytes(*c))
        .collect();
    while wide.last() == Some(&0) {
        wide.pop();
    }
    String::from_utf16_lossy(&wide)
}

impl Registry for WinRegistry {
    fn get(&self, hive: Hive, key: &str, name: Option<&str>) -> io::Result<Option<RegValue>> {
        let Some(k) = self.open(hive, key, KEY_READ)? else {
            return Ok(None);
        };
        let raw = match k.get_raw_value(name.unwrap_or("")) {
            Ok(raw) => raw,
            Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(None),
            Err(e) => return Err(e),
        };
        match raw.vtype {
            REG_SZ | REG_EXPAND_SZ => Ok(Some(RegValue::Str(decode_str(&raw.bytes)))),
            REG_DWORD if raw.bytes.len() == 4 => Ok(Some(RegValue::Dword(u32::from_le_bytes([
                raw.bytes[0],
                raw.bytes[1],
                raw.bytes[2],
                raw.bytes[3],
            ])))),
            other => Err(io::Error::new(
                io::ErrorKind::InvalidData,
                format!(
                    "{key}\\{}: unexpected value type {other:?}",
                    name.unwrap_or("")
                ),
            )),
        }
    }

    fn key_exists(&self, hive: Hive, key: &str) -> io::Result<bool> {
        Ok(self.open(hive, key, KEY_READ)?.is_some())
    }

    fn set(
        &mut self,
        hive: Hive,
        key: &str,
        name: Option<&str>,
        value: &RegValue,
    ) -> io::Result<()> {
        check_key(key)?;
        let (k, _) = self
            .root(hive)
            .create_subkey_with_flags(key, KEY_ALL_ACCESS | KEY_WOW64_64KEY)?;
        let name = name.unwrap_or("");
        match value {
            RegValue::Str(s) => k.set_value(name, s),
            RegValue::Dword(d) => k.set_value(name, d),
        }
    }

    fn delete_value(&mut self, hive: Hive, key: &str, name: &str) -> io::Result<()> {
        let Some(k) = self.open(hive, key, KEY_ALL_ACCESS)? else {
            return Ok(());
        };
        match k.delete_value(name) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            other => other,
        }
    }

    fn delete_tree(&mut self, hive: Hive, key: &str) -> io::Result<()> {
        check_key(key)?;
        // Open the parent through the 64-bit view, then delete the leaf below
        // that handle: RegDeleteTreeW itself takes no view flag.
        let (parent, leaf) = match key.rsplit_once('\\') {
            Some((parent, leaf)) => (self.open(hive, parent, KEY_ALL_ACCESS)?, leaf),
            None => (
                Some(
                    self.root(hive)
                        .open_subkey_with_flags("", KEY_ALL_ACCESS | KEY_WOW64_64KEY)?,
                ),
                key,
            ),
        };
        let Some(parent) = parent else {
            return Ok(());
        };
        match parent.delete_subkey_all(leaf) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
            other => other,
        }
    }

    fn subkeys(&self, hive: Hive, key: &str) -> io::Result<Vec<String>> {
        let Some(k) = self.open(hive, key, KEY_READ)? else {
            return Ok(Vec::new());
        };
        k.enum_keys().collect()
    }

    fn value_names(&self, hive: Hive, key: &str) -> io::Result<Vec<String>> {
        let Some(k) = self.open(hive, key, KEY_READ)? else {
            return Ok(Vec::new());
        };
        k.enum_values().map(|v| v.map(|(name, _)| name)).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_an_empty_key_or_an_empty_part() {
        let mut reg = MemRegistry::new();
        for bad in ["", "\\a", "a\\", "a\\\\b"] {
            let err = reg
                .set(Hive::CurrentUser, bad, None, &RegValue::Dword(1))
                .unwrap_err();
            assert_eq!(err.kind(), io::ErrorKind::InvalidInput, "{bad:?}");
            assert_eq!(
                reg.delete_tree(Hive::CurrentUser, bad).unwrap_err().kind(),
                io::ErrorKind::InvalidInput
            );
        }
        assert!(reg.keys(Hive::CurrentUser).is_empty());
    }

    #[test]
    fn mem_keeps_hives_apart_and_lists_keys_as_written() {
        let mut reg = MemRegistry::new();
        reg.set(
            Hive::CurrentUser,
            "Software\\Kadran",
            Some("x"),
            &RegValue::Dword(1),
        )
        .unwrap();
        assert!(
            !reg.key_exists(Hive::LocalMachine, "Software\\Kadran")
                .unwrap()
        );
        reg.set(
            Hive::CurrentUser,
            "SOFTWARE\\kadran\\PDF",
            None,
            &RegValue::Str("a".into()),
        )
        .unwrap();
        assert_eq!(
            reg.keys(Hive::CurrentUser),
            vec!["Software", "Software\\Kadran", "Software\\Kadran\\PDF"]
        );
        // A sibling whose name merely starts the same is not below the key.
        reg.set(
            Hive::CurrentUser,
            "Software\\KadranX",
            None,
            &RegValue::Dword(2),
        )
        .unwrap();
        reg.delete_tree(Hive::CurrentUser, "Software\\Kadran")
            .unwrap();
        assert_eq!(
            reg.keys(Hive::CurrentUser),
            vec!["Software", "Software\\KadranX"]
        );
    }
}
