//! Checking the install folder the user picked.

use std::fs;
use std::path::{Component, Path, PathBuf, Prefix};

use crate::archive::safe_relative;
use crate::config::ProductConfig;
use crate::install_info::{InstallInfo, Scope};
use crate::system::{KnownPaths, is_reparse_point};

/// Why a folder cannot take the program.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DirProblem {
    /// Not a path on a local drive (`C:\…`): relative, UNC, `\\?\`, or with `..`.
    NotAbsolute,
    /// A drive's root (`D:\`).
    DriveRoot,
    /// Inside Windows' own folder.
    SystemFolder,
    /// An install for everyone outside Program Files (`FOLDERID_ProgramFiles`):
    /// only there does the folder inherit a DACL ordinary users cannot change,
    /// which the elevated uninstaller relies on when it trusts the folder's
    /// `install.json` and file list.
    NotInProgramFiles,
    /// The folder is a junction or a symbolic link (a reparse point).
    Link,
    /// It has files, and they are not an install of this product.
    NotEmpty,
    /// It cannot be written to (the setup app checks this while it runs).
    NotWritable,
}

/// The folder the program goes to: `picked`, with the product's folder
/// (`installDirName`) added unless it already ends in it. Refused: a path that
/// is not on a local drive, a drive root, a folder inside Windows' own, for
/// `Scope::Machine` a folder outside Program Files, a folder that is a link,
/// and an existing folder that is neither empty nor an install of the same
/// product.
pub fn check_dir(
    picked: &Path,
    scope: Scope,
    cfg: &ProductConfig,
    paths: &KnownPaths,
) -> Result<PathBuf, DirProblem> {
    let mut parts = picked.components();
    match parts.next() {
        Some(Component::Prefix(p)) if matches!(p.kind(), Prefix::Disk(_)) => {}
        _ => return Err(DirProblem::NotAbsolute),
    }
    if parts.next() != Some(Component::RootDir) {
        return Err(DirProblem::NotAbsolute);
    }
    let mut names = Vec::new();
    for part in parts {
        match part {
            Component::Normal(name) => names.push(name.to_string_lossy().into_owned()),
            Component::CurDir => {}
            _ => return Err(DirProblem::NotAbsolute),
        }
    }
    if names.is_empty() {
        return Err(DirProblem::DriveRoot);
    }
    if safe_relative(&names.join("\\")).is_none() {
        return Err(DirProblem::NotAbsolute);
    }

    let mut dir: PathBuf = picked.components().take(2).collect();
    for name in &names {
        dir.push(name);
    }
    let last = names.last().expect("not empty");
    if last.to_lowercase() != cfg.install_dir_name.to_lowercase() {
        dir.push(&cfg.install_dir_name);
    }

    if is_within(&dir, &paths.windows) {
        return Err(DirProblem::SystemFolder);
    }
    if scope == Scope::Machine && !is_below(&dir, &paths.program_files) {
        return Err(DirProblem::NotInProgramFiles);
    }
    if is_reparse_point(&dir) {
        return Err(DirProblem::Link);
    }
    match fs::symlink_metadata(&dir) {
        Err(_) => Ok(dir),
        Ok(meta) if !meta.is_dir() => Err(DirProblem::NotEmpty),
        Ok(_) => {
            let empty = fs::read_dir(&dir)
                .map(|mut entries| entries.next().is_none())
                .unwrap_or(false);
            let ours = InstallInfo::read(&dir).is_some_and(|i| i.product_id == cfg.id);
            if empty || ours {
                Ok(dir)
            } else {
                Err(DirProblem::NotEmpty)
            }
        }
    }
}

/// `path` is strictly below `folder`, compared without case.
pub fn is_below(path: &Path, folder: &Path) -> bool {
    is_within(path, folder) && !is_within(folder, path)
}

/// `a` and `b` name the same folder, compared without case.
pub fn same_dir(a: &Path, b: &Path) -> bool {
    is_within(a, b) && is_within(b, a)
}

/// `path` is `folder` or below it, compared without case.
pub(crate) fn is_within(path: &Path, folder: &Path) -> bool {
    let fold = |p: &Path| -> Vec<String> {
        p.components()
            .filter(|c| !matches!(c, Component::CurDir))
            .map(|c| c.as_os_str().to_string_lossy().to_lowercase())
            .collect()
    };
    let (path, folder) = (fold(path), fold(folder));
    !folder.is_empty() && path.len() >= folder.len() && path[..folder.len()] == folder[..]
}
