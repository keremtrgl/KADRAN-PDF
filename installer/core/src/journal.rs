//! The rollback journal: every change an install makes outside its staging
//! folder is recorded first, so a failure can put the machine back.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::engine::System;
use crate::system::{Hive, RegValue, Shortcut, rename_with_retry};

/// How to undo one change.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Undo {
    /// A value was set or deleted: put `previous` back (None: delete it).
    Value {
        hive: Hive,
        key: String,
        name: Option<String>,
        previous: Option<RegValue>,
    },
    /// The key did not exist: delete it with everything below.
    CreatedKey { hive: Hive, key: String },
    /// A file or folder was written: put `backup` back, or remove it.
    File {
        path: PathBuf,
        backup: Option<PathBuf>,
    },
    /// A shortcut was written or removed: put `previous` back (None: remove it).
    /// `stage`: for a folder every user shares, the folder only the
    /// administrators can change that a shortcut is written in before it is
    /// moved to `lnk` ([`Shortcuts::create_shared`](crate::system::Shortcuts::create_shared));
    /// None for the user's own folders.
    Shortcut {
        lnk: PathBuf,
        previous: Option<Shortcut>,
        stage: Option<PathBuf>,
    },
    /// `from` was renamed to `to`: rename it back.
    Rename { from: PathBuf, to: PathBuf },
}

/// The changes made so far, in order.
#[derive(Debug, Default)]
pub struct Journal {
    undos: Vec<Undo>,
}

impl Journal {
    pub fn new() -> Self {
        Self::default()
    }

    /// Records a change; call it before making the change.
    pub fn record(&mut self, u: Undo) {
        self.undos.push(u);
    }

    pub fn entries(&self) -> &[Undo] {
        &self.undos
    }

    /// Undoes every change, the last first. Returns what could not be undone.
    pub fn roll_back(self, sys: &mut System) -> Vec<String> {
        let mut failed = Vec::new();
        for u in self.undos.into_iter().rev() {
            if let Err(e) = undo(sys, &u) {
                failed.push(format!("{u:?}: {e}"));
            }
        }
        failed
    }

    /// The changes stay: the backups are no longer needed.
    pub fn commit(self) {
        for u in self.undos {
            if let Undo::File {
                backup: Some(backup),
                ..
            } = u
            {
                let _ = fs::remove_file(backup);
            }
        }
    }
}

fn undo(sys: &mut System, u: &Undo) -> io::Result<()> {
    match u {
        Undo::Value {
            hive,
            key,
            name,
            previous,
        } => match previous {
            Some(v) => sys.reg.set(*hive, key, name.as_deref(), v),
            None => sys
                .reg
                .delete_value(*hive, key, name.as_deref().unwrap_or("")),
        },
        Undo::CreatedKey { hive, key } => sys.reg.delete_tree(*hive, key),
        Undo::File { path, backup } => {
            remove_path(path)?;
            match backup {
                Some(b) => fs::rename(b, path),
                None => Ok(()),
            }
        }
        Undo::Shortcut {
            lnk,
            previous,
            stage,
        } => match (previous, stage) {
            (Some(s), Some(stage)) => sys.shortcuts.create_shared(lnk, s, stage),
            (Some(s), None) => sys.shortcuts.create(lnk, s),
            (None, Some(_)) => sys.shortcuts.remove_shared(lnk),
            (None, None) => sys.shortcuts.remove(lnk),
        },
        Undo::Rename { from, to } => {
            if to.symlink_metadata().is_err() && from.symlink_metadata().is_ok() {
                return Ok(()); // never happened
            }
            rename_with_retry(sys.fs, to, from)
        }
    }
}

/// Removes a file, or a folder with what is in it (links are removed, not
/// followed). Ok when it is not there.
pub(crate) fn remove_path(path: &Path) -> io::Result<()> {
    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e),
    };
    let result = if meta.is_dir() {
        fs::remove_dir_all(path)
    } else if meta.file_type().is_symlink() && fs::remove_dir(path).is_ok() {
        Ok(()) // a junction or a folder link
    } else {
        fs::remove_file(path)
    };
    match result {
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(()),
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::system::{
        DateTime, FakeFolderSecurity, FakeProcesses, FixedClock, KnownPaths, MemRegistry,
        MemShortcuts, RealFs, Registry, Shortcuts,
    };

    #[test]
    fn rolls_back_files_values_keys_shortcuts_and_renames_last_first() {
        let root = tempfile::tempdir().unwrap();
        let paths = KnownPaths::redirected(root.path());
        let mut reg = MemRegistry::new();
        let mut links = MemShortcuts::new();
        let procs = FakeProcesses::new();
        let t = DateTime {
            year: 2026,
            month: 1,
            day: 2,
            hour: 3,
            minute: 4,
            second: 5,
        };
        let clock = FixedClock { local: t, utc: t };
        let hive = Hive::CurrentUser;

        // A replaced file with its backup, a new file, a set value, a created
        // key, a replaced shortcut and a rename.
        let kept = root.path().join("ö.json");
        let backup = root.path().join(".ö.json.bak");
        fs::write(&kept, b"new").unwrap();
        fs::write(&backup, b"old").unwrap();
        let fresh = root.path().join("yeni");
        fs::create_dir_all(fresh.join("iç")).unwrap();
        reg.set(hive, r"Software\A", Some("v"), &RegValue::Str("new".into()))
            .unwrap();
        reg.set(hive, r"Software\B\C", None, &RegValue::Dword(1))
            .unwrap();
        let lnk = root.path().join("x.lnk");
        let old_link = Shortcut {
            args: "old".into(),
            ..Shortcut::default()
        };
        links.create(&lnk, &Shortcut::default()).unwrap();
        let (from, to) = (root.path().join("from"), root.path().join("to"));
        fs::create_dir(&to).unwrap();

        let mut journal = Journal::new();
        journal.record(Undo::Rename {
            from: from.clone(),
            to: to.clone(),
        });
        journal.record(Undo::File {
            path: kept.clone(),
            backup: Some(backup.clone()),
        });
        journal.record(Undo::File {
            path: fresh.clone(),
            backup: None,
        });
        journal.record(Undo::Value {
            hive,
            key: r"Software\A".into(),
            name: Some("v".into()),
            previous: Some(RegValue::Str("old".into())),
        });
        journal.record(Undo::CreatedKey {
            hive,
            key: r"Software\B".into(),
        });
        journal.record(Undo::Shortcut {
            lnk: lnk.clone(),
            previous: Some(old_link.clone()),
            stage: None,
        });
        assert_eq!(journal.entries().len(), 6);

        let mut sys = System {
            reg: &mut reg,
            shortcuts: &mut links,
            processes: &procs,
            fs: &RealFs,
            paths: &paths,
            clock: &clock,
            security: &FakeFolderSecurity::default(),
            elevated: false,
        };
        assert!(journal.roll_back(&mut sys).is_empty());
        assert_eq!(fs::read(&kept).unwrap(), b"old");
        assert!(!backup.exists());
        assert!(!fresh.exists());
        assert_eq!(
            reg.get(hive, r"Software\A", Some("v")).unwrap(),
            Some(RegValue::Str("old".into()))
        );
        assert!(!reg.key_exists(hive, r"Software\B").unwrap());
        assert_eq!(links.links[&lnk], old_link);
        assert!(from.is_dir() && !to.exists());
    }

    #[test]
    fn commit_drops_the_backups_and_keeps_the_changes() {
        let root = tempfile::tempdir().unwrap();
        let (file, backup) = (root.path().join("a"), root.path().join("a.bak"));
        fs::write(&file, b"new").unwrap();
        fs::write(&backup, b"old").unwrap();
        let mut journal = Journal::new();
        journal.record(Undo::File {
            path: file.clone(),
            backup: Some(backup.clone()),
        });
        journal.commit();
        assert_eq!(fs::read(&file).unwrap(), b"new");
        assert!(!backup.exists());
    }
}
