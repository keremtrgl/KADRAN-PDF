//! Install, update and uninstall.
//!
//! An install unpacks into a staging folder beside the install folder, swaps
//! it in with renames, then registers (shortcuts, file associations, the
//! Uninstall entry, the hub's file). Every change after the unpacking is
//! journaled first; a failure rolls it all back, so the old version keeps
//! working. Only files the archive put there (`install-files.txt`) are ever
//! deleted from an install folder; anything else is kept or moved along.
//!
//! An install for everyone runs in two processes: the elevated one does
//! [`Part::Machine`] and never touches HKCU or the user's folders; the
//! unelevated one does [`Part::User`] (for an install: nothing).

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};

use crate::archive::{Control, ExtractError, extract};
use crate::associations::{
    Removal, association_removals, association_writes, prune_series_key, remove_associations,
};
use crate::config::ProductConfig;
use crate::detect::{Installed, Mode, detect_in, mode_for, required_space};
use crate::dirs::{DirProblem, check_dir, is_below, same_dir};
use crate::hub::{hub_entry, hub_file};
use crate::install_info::{
    Choices, FILE_LIST, INSTALL_INFO, INSTALL_INFO_SCHEMA, InstallInfo, Scope, read_file_list,
    write_file_list,
};
use crate::journal::{Journal, Undo, remove_path};
use crate::payload::{Payload, PayloadError, SectionKind};
use crate::system::{
    Clock, FolderSecurity, FsOps, HeldDir, Hive, KnownPaths, Processes, RegValue, Registry,
    Shortcut, Shortcuts, delete_file_below, expand, free_bytes, is_reparse_point, no_reparse_below,
    rename_with_retry,
};
use crate::uninstall_entry::{uninstall_key, uninstall_values};

/// The parts of Windows the engine works through.
pub struct System<'a> {
    pub reg: &'a mut dyn Registry,
    pub shortcuts: &'a mut dyn Shortcuts,
    pub processes: &'a dyn Processes,
    pub fs: &'a dyn FsOps,
    pub paths: &'a KnownPaths,
    /// `InstallDate` (local) and `installedAt` (UTC).
    pub clock: &'a dyn Clock,
    /// Owner checks and admin-only folders for the hub's folder under ProgramData.
    pub security: &'a dyn FolderSecurity,
    /// The caller runs with administrator rights. Per-user work is then
    /// refused ([`InstallError::UserScopeElevated`]): an elevated process never
    /// acts by path in the user's own folders, which the user's other
    /// processes can change under it.
    pub elevated: bool,
}

/// What to install, and how.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallPlan {
    pub scope: Scope,
    /// The install folder, as [`check_dir`] gave it.
    pub dir: PathBuf,
    pub choices: Choices,
    pub language: Option<String>,
}

/// Which share of the work a process does. A per-user install or uninstall:
/// `All`. For everyone: the elevated process `Machine`, the unelevated one `User`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Part {
    All,
    Machine,
    User,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Verify,
    Extract,
    Register,
    Cleanup,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Progress {
    pub phase: Phase,
    pub done: u64,
    pub total: u64,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum InstallError {
    DiskFull,
    AccessDenied,
    AppRunning,
    PayloadCorrupt,
    FolderNotEmpty,
    Downgrade,
    Cancelled,
    /// The product is already installed for this scope, in `dir`: an install
    /// goes there (update), or that one is uninstalled first; never a second
    /// copy that would leave the first without an Uninstall entry.
    InstalledElsewhere {
        dir: PathBuf,
    },
    /// The install folder is refused for this reason (see [`check_dir`]).
    Folder(DirProblem),
    /// Per-user work asked of an elevated process: the setup must run
    /// without administrator rights for it.
    UserScopeElevated,
    Io(String),
}

impl From<io::Error> for InstallError {
    fn from(e: io::Error) -> Self {
        const ACCESS_DENIED: i32 = 5;
        const SHARING_VIOLATION: i32 = 32;
        const LOCK_VIOLATION: i32 = 33;
        const HANDLE_DISK_FULL: i32 = 39;
        const DISK_FULL: i32 = 112;
        match e.raw_os_error() {
            Some(HANDLE_DISK_FULL | DISK_FULL) => InstallError::DiskFull,
            Some(ACCESS_DENIED | SHARING_VIOLATION | LOCK_VIOLATION) => InstallError::AccessDenied,
            _ => match e.kind() {
                io::ErrorKind::StorageFull => InstallError::DiskFull,
                io::ErrorKind::PermissionDenied => InstallError::AccessDenied,
                _ => InstallError::Io(e.to_string()),
            },
        }
    }
}

impl From<PayloadError> for InstallError {
    fn from(e: PayloadError) -> Self {
        match e {
            PayloadError::Io(e) => e.into(),
            _ => InstallError::PayloadCorrupt,
        }
    }
}

impl From<ExtractError> for InstallError {
    fn from(e: ExtractError) -> Self {
        match e {
            ExtractError::Stopped => InstallError::Cancelled,
            ExtractError::Io(e) => e.into(),
            ExtractError::Archive(_) | ExtractError::UnsafeName(_) => InstallError::PayloadCorrupt,
        }
    }
}

impl From<DirProblem> for InstallError {
    fn from(p: DirProblem) -> Self {
        match p {
            DirProblem::NotEmpty => InstallError::FolderNotEmpty,
            DirProblem::NotWritable => InstallError::AccessDenied,
            other => InstallError::Folder(other),
        }
    }
}

/// How it ended.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Outcome {
    /// What could not be removed and was left in place.
    pub leftovers: Vec<PathBuf>,
    /// Nothing was left behind.
    pub cleaned_up: bool,
    /// What was skipped on purpose, and why (the hub's file in a folder that
    /// is not the administrators', a link on its way); the install succeeded.
    pub notes: Vec<String>,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct UninstallOptions {
    /// Also the user's settings and signatures (`userDataDirs`).
    pub delete_user_data: bool,
}

/// The Start menu and desktop shortcuts of `scope`.
pub fn shortcut_paths(cfg: &ProductConfig, scope: Scope, paths: &KnownPaths) -> [PathBuf; 2] {
    let name = format!("{}.lnk", cfg.name);
    match scope {
        Scope::User => [
            paths.user_start_menu.join(&name),
            paths.user_desktop.join(&name),
        ],
        Scope::Machine => [
            paths.common_start_menu.join(&name),
            paths.public_desktop.join(&name),
        ],
    }
}

/// The shortcut to the program installed in `dir`.
pub fn shortcut_for(cfg: &ProductConfig, dir: &Path) -> Shortcut {
    Shortcut {
        target: dir.join(&cfg.exe),
        args: String::new(),
        working_dir: dir.to_path_buf(),
        icon: dir.join(&cfg.icon),
        icon_index: 0,
        app_user_model_id: cfg.app_user_model_id.clone(),
        description: cfg.app_description.clone(),
    }
}

/// Installs (or updates, or reinstalls) the payload's program as `plan`
/// says. On an error the second value tells whether everything written was
/// removed again (false also when nothing had been written yet).
pub fn install(
    sys: &mut System,
    payload: &Payload,
    plan: &InstallPlan,
    part: Part,
    progress: &mut dyn FnMut(Progress),
    cancel: &AtomicBool,
) -> Result<Outcome, (InstallError, bool)> {
    if part == Part::User {
        return Ok(Outcome {
            leftovers: Vec::new(),
            cleaned_up: true,
            notes: Vec::new(),
        });
    }
    let nothing_written = |e: InstallError| (e, false);
    if plan.scope == Scope::User && sys.elevated {
        return Err(nothing_written(InstallError::UserScopeElevated));
    }

    // Checks: nothing is written until they pass.
    let cfg = payload.config().map_err(|e| nothing_written(e.into()))?;
    let dir =
        check_dir(&plan.dir, plan.scope, &cfg, sys.paths).map_err(|p| nothing_written(p.into()))?;
    // For everyone: every existing folder from Program Files down to the
    // install folder can be changed only by the administrators, so nobody
    // else can swap a path this elevated process writes, renames or deletes.
    if plan.scope == Scope::Machine
        && !admin_only_chain(&sys.paths.program_files, &dir, sys.security)
    {
        return Err(nothing_written(InstallError::Folder(
            DirProblem::NotInProgramFiles,
        )));
    }
    // The install registered for this scope (whose folder is still there) is
    // the one replaced: in another folder it is refused, never orphaned, and
    // its version decides about a downgrade. Reads only the scope's hive.
    let registered =
        detect_in(&cfg, &*sys.reg, plan.scope).filter(|r| fs::symlink_metadata(&r.dir).is_ok());
    if let Some(r) = &registered
        && !same_dir(&r.dir, &dir)
    {
        return Err(nothing_written(InstallError::InstalledElsewhere {
            dir: r.dir.clone(),
        }));
    }
    let in_dir = InstallInfo::read(&dir).filter(|i| i.product_id == cfg.id);
    if in_dir.as_ref().is_some_and(|i| i.scope != plan.scope) {
        // The other scope's install: its own registration points here.
        return Err(nothing_written(InstallError::FolderNotEmpty));
    }
    let installed = registered.or_else(|| {
        in_dir.map(|info| Installed {
            scope: info.scope,
            version: info.version.clone(),
            dir: dir.clone(),
            info: Some(info),
        })
    });
    let mode = mode_for(installed.as_ref(), &cfg.version);
    if mode == Mode::Downgrade {
        return Err(nothing_written(InstallError::Downgrade));
    }
    if !sys.processes.running_under(&dir).is_empty() {
        return Err(nothing_written(InstallError::AppRunning));
    }
    let free = free_bytes(&dir).map_err(|e| nothing_written(e.into()))?;
    if free < required_space(cfg.installed_size, mode) {
        return Err(nothing_written(InstallError::DiskFull));
    }
    payload
        .verify(&mut |done, total| {
            progress(Progress {
                phase: Phase::Verify,
                done,
                total,
            })
        })
        .map_err(|e| nothing_written(e.into()))?;
    if cancel.load(Ordering::SeqCst) {
        return Err(nothing_written(InstallError::Cancelled));
    }

    let mut journal = Journal::new();
    match put_in_place(
        sys,
        payload,
        &cfg,
        plan,
        &dir,
        mode,
        &mut journal,
        progress,
        cancel,
    ) {
        Ok((old, notes)) => {
            journal.commit();
            let leftovers = match old {
                Some(old) => {
                    progress(Progress {
                        phase: Phase::Cleanup,
                        done: 0,
                        total: 1,
                    });
                    let left = clean_old_folder(&old, &dir, &cfg);
                    progress(Progress {
                        phase: Phase::Cleanup,
                        done: 1,
                        total: 1,
                    });
                    left
                }
                None => Vec::new(),
            };
            Ok(Outcome {
                cleaned_up: leftovers.is_empty(),
                leftovers,
                notes,
            })
        }
        Err(e) => {
            let failed = journal.roll_back(sys);
            Err((e, failed.is_empty()))
        }
    }
}

/// Unpacks, swaps the folders and registers. Returns the old folder, now
/// renamed beside the new one, if there was one, and the notes.
#[allow(clippy::too_many_arguments)]
fn put_in_place(
    sys: &mut System,
    payload: &Payload,
    cfg: &ProductConfig,
    plan: &InstallPlan,
    dir: &Path,
    mode: Mode,
    journal: &mut Journal,
    progress: &mut dyn FnMut(Progress),
    cancel: &AtomicBool,
) -> Result<(Option<PathBuf>, Vec<String>), InstallError> {
    let parent = dir
        .parent()
        .ok_or_else(|| InstallError::Io("the install folder has no parent".into()))?;
    // For everyone the folders made here get the admin-only DACL: whatever
    // the folder above passes on, nobody else can change what is put in them.
    let admin_only = (plan.scope == Scope::Machine).then_some(sys.security);
    create_dirs(parent, journal, admin_only)?;
    let tag = unique_tag();
    let staging = parent.join(format!(".{}-new-{tag}", cfg.install_dir_name));
    journal.record(Undo::File {
        path: staging.clone(),
        backup: None,
    });
    match admin_only {
        Some(security) => security.create_admin_only(&staging)?,
        None => fs::create_dir(&staging)?,
    }

    let reader = payload
        .section(SectionKind::Archive)?
        .ok_or(InstallError::PayloadCorrupt)?;
    let files = extract(reader, &staging, cfg.installed_size, &mut |done, total| {
        progress(Progress {
            phase: Phase::Extract,
            done,
            total,
        });
        if cancel.load(Ordering::SeqCst) {
            Control::Stop
        } else {
            Control::Go
        }
    })?;
    write_file_list(&staging, &files)?;
    let info = InstallInfo {
        schema: INSTALL_INFO_SCHEMA,
        product_id: cfg.id.clone(),
        version: cfg.version.clone(),
        scope: plan.scope,
        language: plan.language.clone(),
        choices: plan.choices,
        installed_at: sys.clock.utc_now().iso8601_utc(),
        product: cfg.clone(),
    };
    fs::write(staging.join(INSTALL_INFO), info.to_json())?;
    if cancel.load(Ordering::SeqCst) {
        return Err(InstallError::Cancelled);
    }

    let old = if fs::symlink_metadata(dir).is_ok() {
        let old = parent.join(format!(".{}-old-{tag}", cfg.install_dir_name));
        rename_with_retry(sys.fs, dir, &old)?;
        journal.record(Undo::Rename {
            from: dir.to_path_buf(),
            to: old.clone(),
        });
        Some(old)
    } else {
        None
    };
    rename_with_retry(sys.fs, &staging, dir)?;
    journal.record(Undo::Rename {
        from: staging,
        to: dir.to_path_buf(),
    });

    let notes = register(sys, cfg, plan, dir, mode, journal, progress)?;
    Ok((old, notes))
}

/// Shortcuts, associations, the Uninstall entry and the hub's file, journaled.
fn register(
    sys: &mut System,
    cfg: &ProductConfig,
    plan: &InstallPlan,
    dir: &Path,
    mode: Mode,
    journal: &mut Journal,
    progress: &mut dyn FnMut(Progress),
) -> Result<Vec<String>, InstallError> {
    const STEPS: u64 = 5;
    let mut step = 0;
    let mut tick = |progress: &mut dyn FnMut(Progress)| {
        progress(Progress {
            phase: Phase::Register,
            done: step,
            total: STEPS,
        });
        step += 1;
    };
    let update = mode != Mode::Install;
    let hive = plan.scope.hive();

    tick(progress);
    let mut notes = Vec::new();
    let link = shortcut_for(cfg, dir);
    let [start, desktop] = shortcut_paths(cfg, plan.scope, sys.paths);
    for (wanted, lnk) in [
        (plan.choices.start_menu_shortcut, start),
        (plan.choices.desktop_shortcut, desktop),
    ] {
        match plan.scope {
            Scope::User => {
                let previous = sys.shortcuts.read(&lnk)?;
                if wanted {
                    journal.record(Undo::Shortcut {
                        lnk: lnk.clone(),
                        previous,
                        stage: None,
                    });
                    sys.shortcuts.create(&lnk, &link)?;
                } else if update && previous.is_some() {
                    journal.record(Undo::Shortcut {
                        lnk: lnk.clone(),
                        previous,
                        stage: None,
                    });
                    sys.shortcuts.remove(&lnk)?;
                }
            }
            Scope::Machine => {
                if let Some(note) = shared_shortcut(
                    sys.shortcuts,
                    &lnk,
                    wanted.then_some(&link),
                    update,
                    dir,
                    journal,
                ) {
                    notes.push(note);
                }
            }
        }
        tick(progress);
    }

    if plan.choices.associate {
        let exe = dir.join(&cfg.exe);
        let icon = dir.join(&cfg.icon);
        for w in association_writes(cfg, hive, &exe, &icon) {
            set_value(
                sys.reg,
                journal,
                w.hive,
                &w.key,
                w.name.as_deref(),
                &w.value,
            )?;
        }
    } else if update {
        remove_associations_journaled(sys.reg, journal, cfg, hive)?;
    }
    tick(progress);

    let key = uninstall_key(cfg);
    let date = sys.clock.local_now().yyyymmdd();
    for (name, value) in uninstall_values(cfg, dir, &date) {
        set_value(sys.reg, journal, hive, &key, Some(&name), &value)?;
    }
    tick(progress);

    notes.extend(write_hub_file(
        sys.paths,
        sys.security,
        cfg,
        plan.scope,
        dir,
        journal,
    )?);
    tick(progress);
    Ok(notes)
}

/// A shortcut in a folder every user shares (an install for everyone): other
/// users may add, rename or delete entries there, and put a link in place of
/// the folder, so the .lnk is written in the install folder `dir` (only the
/// administrators can change it) and moved in through a handle on the
/// checked folder; it is removed through its own handle. `link`: the
/// shortcut wanted, or None for none (on an update, one that is there goes).
/// Any refusal leaves the shortcut as it is and gives a note; the change is
/// journaled once made.
fn shared_shortcut(
    shortcuts: &mut dyn Shortcuts,
    lnk: &Path,
    link: Option<&Shortcut>,
    update: bool,
    dir: &Path,
    journal: &mut Journal,
) -> Option<String> {
    let skipped = |e: io::Error| Some(format!("shortcut {} skipped: {e}", lnk.display()));
    let previous = match shortcuts.read_shared(lnk) {
        Ok(previous) => previous,
        Err(e) => return skipped(e),
    };
    let done = match link {
        Some(link) => shortcuts.create_shared(lnk, link, dir),
        None if update && previous.is_some() => shortcuts.remove_shared(lnk),
        None => return None,
    };
    match done {
        Ok(()) => {
            journal.record(Undo::Shortcut {
                lnk: lnk.to_path_buf(),
                previous,
                stage: Some(dir.to_path_buf()),
            });
            None
        }
        Err(e) => skipped(e),
    }
}

/// Sets a value, journaling what was there (or the topmost key it created).
fn set_value(
    reg: &mut dyn Registry,
    journal: &mut Journal,
    hive: Hive,
    key: &str,
    name: Option<&str>,
    value: &RegValue,
) -> io::Result<()> {
    if reg.key_exists(hive, key)? {
        let previous = reg.get(hive, key, name)?;
        reg.set(hive, key, name, value)?;
        // After the write: a write that failed changed nothing.
        journal.record(Undo::Value {
            hive,
            key: key.to_string(),
            name: name.map(str::to_string),
            previous,
        });
        Ok(())
    } else {
        // Before the write: a failed write may have created some parents.
        journal.record(Undo::CreatedKey {
            hive,
            key: topmost_missing(reg, hive, key)?,
        });
        reg.set(hive, key, name, value)
    }
}

/// The shortest prefix of `key` that does not exist.
fn topmost_missing(reg: &dyn Registry, hive: Hive, key: &str) -> io::Result<String> {
    let parts: Vec<&str> = key.split('\\').collect();
    for n in 1..=parts.len() {
        let prefix = parts[..n].join("\\");
        if !reg.key_exists(hive, &prefix)? {
            return Ok(prefix);
        }
    }
    Ok(key.to_string())
}

/// Every value below `key`: (key, name, value); the default value's name is None.
fn snapshot(
    reg: &dyn Registry,
    hive: Hive,
    key: &str,
    out: &mut Vec<(String, Option<String>, RegValue)>,
) -> io::Result<()> {
    for name in reg.value_names(hive, key)? {
        let name = (!name.is_empty()).then_some(name);
        if let Some(v) = reg.get(hive, key, name.as_deref())? {
            out.push((key.to_string(), name, v));
        }
    }
    for sub in reg.subkeys(hive, key)? {
        snapshot(reg, hive, &format!(r"{key}\{sub}"), out)?;
    }
    Ok(())
}

/// [`remove_associations`], with every removed value journaled.
fn remove_associations_journaled(
    reg: &mut dyn Registry,
    journal: &mut Journal,
    cfg: &ProductConfig,
    hive: Hive,
) -> io::Result<()> {
    for r in association_removals(cfg, hive) {
        match r {
            Removal::Value { hive, key, name } => {
                if let Some(previous) = reg.get(hive, &key, Some(&name))? {
                    journal.record(Undo::Value {
                        hive,
                        key: key.clone(),
                        name: Some(name.clone()),
                        previous: Some(previous),
                    });
                    reg.delete_value(hive, &key, &name)?;
                }
            }
            Removal::Tree { hive, key } => {
                if reg.key_exists(hive, &key)? {
                    let mut values = Vec::new();
                    snapshot(reg, hive, &key, &mut values)?;
                    for (key, name, value) in values {
                        journal.record(Undo::Value {
                            hive,
                            key,
                            name,
                            previous: Some(value),
                        });
                    }
                    reg.delete_tree(hive, &key)?;
                }
            }
        }
    }
    prune_series_key(reg, cfg, hive)
}

/// The known folder the hub's folder lies in: LocalAppData or ProgramData.
fn hub_base(scope: Scope, paths: &KnownPaths) -> &Path {
    match scope {
        Scope::User => &paths.local_app_data,
        Scope::Machine => &paths.program_data,
    }
}

/// The hub file's path below [`hub_base`]: `<series>\apps\<id>.json`.
fn hub_rel(cfg: &ProductConfig, scope: Scope, paths: &KnownPaths) -> PathBuf {
    let file = hub_file(cfg, scope, paths);
    file.strip_prefix(hub_base(scope, paths))
        .map(Path::to_path_buf)
        .unwrap_or(file)
}

/// Holds open every folder between `base` and the file `rel` that exists,
/// outermost first; each must be a real folder (no link), still at its path,
/// owned by Administrators or SYSTEM. While they are held nobody can rename
/// them, so the file's path cannot be sent elsewhere. None when one fails.
fn hold_hub_folders(
    base: &Path,
    rel: &Path,
    security: &dyn FolderSecurity,
) -> Option<Vec<HeldDir>> {
    let mut held = Vec::new();
    let mut folder = base.to_path_buf();
    let parts: Vec<_> = rel.components().collect();
    for part in &parts[..parts.len().saturating_sub(1)] {
        folder.push(part);
        match fs::symlink_metadata(&folder) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => break,
            _ => match security.hold_admin_dir(&folder) {
                Ok(Some(dir)) => held.push(dir),
                Ok(None) | Err(_) => return None,
            },
        }
    }
    Some(held)
}

/// Every existing folder from `top` (Program Files) down to `dir` can be
/// changed only by the administrators ([`FolderSecurity::admins_only`]). They
/// are checked from the top down: once a folder is known to be the
/// administrators' alone, nobody else can swap the next one below it.
pub fn admin_only_chain(top: &Path, dir: &Path, security: &dyn FolderSecurity) -> bool {
    let depth = top.components().count();
    let mut folder: PathBuf = dir.components().take(depth).collect();
    let rest: Vec<_> = dir.components().skip(depth).collect();
    for i in 0..=rest.len() {
        if i > 0 {
            folder.push(rest[i - 1]);
        }
        match fs::symlink_metadata(&folder) {
            Err(e) if e.kind() == io::ErrorKind::NotFound => return true,
            _ => {
                if !security.admins_only(&folder).unwrap_or(false) {
                    return false;
                }
            }
        }
    }
    true
}

/// Writes the hub's file, keeping a backup of the one it replaces until the
/// journal is committed. The file is written beside its place and renamed in.
/// Skipped, with a note, when a link lies on its way, or (for everyone) when
/// the series or `apps` folder under ProgramData is not the administrators':
/// a folder this install creates there gets an admin-only DACL, and one it
/// finds gets that DACL again (both through one handle each).
fn write_hub_file(
    paths: &KnownPaths,
    security: &dyn FolderSecurity,
    cfg: &ProductConfig,
    scope: Scope,
    dir: &Path,
    journal: &mut Journal,
) -> io::Result<Option<String>> {
    let base = hub_base(scope, paths);
    let rel = hub_rel(cfg, scope, paths);
    let file = base.join(&rel);
    let skipped = |why: &str| Ok(Some(format!("hub file {} skipped: {why}", file.display())));
    if scope == Scope::User {
        create_dirs(base, journal, None)?;
    } else if !base.is_dir() {
        return skipped("no such folder above it");
    }
    if !no_reparse_below(base, &rel) {
        return skipped("a link lies on its way");
    }

    // The series folder, then `apps`. For everyone, each ends up with the
    // admin-only DACL (set through one handle, owner checked on it), so once
    // a folder is done nobody else can add, rename or remove what is in it.
    let mut folder = base.to_path_buf();
    let parts: Vec<_> = rel.components().collect();
    for part in &parts[..parts.len().saturating_sub(1)] {
        folder.push(part);
        match fs::symlink_metadata(&folder) {
            Ok(meta) if !meta.is_dir() => return skipped("a file stands in for its folder"),
            Ok(_) => {}
            Err(e) if e.kind() == io::ErrorKind::NotFound => {
                let made = match scope {
                    Scope::Machine => security.create_admin_only(&folder),
                    Scope::User => fs::create_dir(&folder),
                };
                match made {
                    Ok(()) => {
                        journal.record(Undo::File {
                            path: folder.clone(),
                            backup: None,
                        });
                        continue;
                    }
                    // Someone was quicker: checked below like any folder found.
                    Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
                    Err(e) => return Err(e),
                }
            }
            Err(e) => return Err(e),
        }
        if scope == Scope::Machine {
            match security.apply_admin_only(&folder) {
                Ok(true) => {}
                Ok(false) => {
                    return skipped("its folder is not owned by Administrators or SYSTEM");
                }
                Err(e) => {
                    return skipped(&format!("its folder's permissions could not be reset: {e}"));
                }
            }
        }
    }

    // The file it replaces is renamed aside, never read: a link is moved as
    // a link, not followed.
    let name = file.file_name().unwrap_or_default().to_string_lossy();
    let tag = unique_tag();
    let backup = match fs::symlink_metadata(&file) {
        Ok(_) => {
            let backup = file.with_file_name(format!(".{name}.{tag}.bak"));
            fs::rename(&file, &backup)?;
            Some(backup)
        }
        Err(e) if e.kind() == io::ErrorKind::NotFound => None,
        Err(e) => return Err(e),
    };
    journal.record(Undo::File {
        path: file.clone(),
        backup,
    });
    let mut text =
        serde_json::to_string_pretty(&hub_entry(cfg, scope, dir)).map_err(io::Error::other)?;
    text.push('\n');
    let temp = file.with_file_name(format!(".{name}.{tag}.tmp"));
    let written = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)
        .and_then(|mut f| {
            io::Write::write_all(&mut f, text.as_bytes())?;
            f.sync_all()
        })
        .and_then(|()| fs::rename(&temp, &file));
    if written.is_err() {
        let _ = fs::remove_file(&temp);
    }
    written.map(|()| None)
}

/// Creates `dir` and its missing parents, journaling the topmost one created;
/// with `admin_only`, each gets the admin-only DACL.
fn create_dirs(
    dir: &Path,
    journal: &mut Journal,
    admin_only: Option<&dyn FolderSecurity>,
) -> io::Result<()> {
    if dir.is_dir() {
        return Ok(());
    }
    let missing: Vec<&Path> = dir
        .ancestors()
        .take_while(|p| fs::symlink_metadata(p).is_err())
        .collect();
    if let Some(top) = missing.last() {
        journal.record(Undo::File {
            path: top.to_path_buf(),
            backup: None,
        });
    }
    match admin_only {
        Some(security) => missing
            .iter()
            .rev()
            .try_for_each(|p| security.create_admin_only(p)),
        None => fs::create_dir_all(dir),
    }
}

/// `<pid><nanoseconds>`: a name part no other run uses.
fn unique_tag() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{}{nanos}", std::process::id())
}

/// After an update: deletes the old version's own files from `old`, moves
/// what is left (the user's files) to the same place in `new` where that is
/// free, and removes `old` when it is empty. Returns `[old]` if it stays.
///
/// Nothing reached through a link is deleted or moved: a link stays where it
/// is, so `old` stays too. If the old list cannot be read, nothing is moved:
/// the old version's files must not pass for the user's.
fn clean_old_folder(old: &Path, new: &Path, cfg: &ProductConfig) -> Vec<PathBuf> {
    if is_reparse_point(old) {
        return vec![old.to_path_buf()];
    }
    let Ok(mut ours) = read_file_list(old) else {
        return vec![old.to_path_buf()];
    };
    ours.extend([INSTALL_INFO, FILE_LIST, cfg.uninstaller_name.as_str()].map(PathBuf::from));
    for rel in &ours {
        if no_reparse_below(old, rel) {
            let _ = fs::remove_file(old.join(rel));
        }
    }
    move_rest(old, old, new);
    remove_empty_dirs(old);
    if fs::symlink_metadata(old).is_ok() {
        vec![old.to_path_buf()]
    } else {
        Vec::new()
    }
}

/// Moves every file below `dir` to the same path below `new`, when nothing is
/// there yet. Links (reparse points) are neither entered nor moved.
fn move_rest(old: &Path, dir: &Path, new: &Path) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if is_reparse_point(&path) {
            continue;
        }
        let Ok(meta) = fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.is_dir() {
            move_rest(old, &path, new);
            continue;
        }
        let Ok(rel) = path.strip_prefix(old) else {
            continue;
        };
        let target = new.join(rel);
        if fs::symlink_metadata(&target).is_ok() || !no_reparse_below(new, rel) {
            continue;
        }
        if let Some(parent) = target.parent()
            && fs::create_dir_all(parent).is_err()
        {
            continue;
        }
        let _ = fs::rename(&path, &target);
    }
}

/// Removes the empty folders below `dir`, deepest first, then `dir` if empty.
/// Links (reparse points) are neither entered nor removed.
fn remove_empty_dirs(dir: &Path) {
    if is_reparse_point(dir) {
        return;
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !is_reparse_point(&path) && fs::symlink_metadata(&path).is_ok_and(|m| m.is_dir()) {
                remove_empty_dirs(&path);
            }
        }
    }
    let _ = fs::remove_dir(dir);
}

fn remove_file(path: &Path, leftovers: &mut Vec<PathBuf>) {
    match fs::remove_file(path) {
        Ok(()) => {}
        Err(e) if e.kind() == io::ErrorKind::NotFound => {}
        Err(_) => leftovers.push(path.to_path_buf()),
    }
}

/// Uninstalls. `Machine`/`All`: shortcuts, the scope hive's associations, the
/// Uninstall entry, the hub's file and the install's own files. `User`/`All`:
/// this user's associations ("Make default"), the temp folders and, when
/// asked, the user's data.
pub fn uninstall(
    sys: &mut System,
    installed: &Installed,
    opts: &UninstallOptions,
    part: Part,
    progress: &mut dyn FnMut(Progress),
) -> Result<Outcome, InstallError> {
    if installed.scope == Scope::User && sys.elevated {
        return Err(InstallError::UserScopeElevated);
    }
    let info = installed.info.as_ref().ok_or_else(|| {
        InstallError::Io(format!("{} has no {INSTALL_INFO}", installed.dir.display()))
    })?;
    let cfg = &info.product;
    let mut leftovers = Vec::new();

    if part != Part::User {
        let dir = &installed.dir;
        // An install for everyone is trusted (its install.json and file list
        // drive what the elevated process deletes) only inside Program Files,
        // whose DACL ordinary users cannot change.
        // Inside Program Files every folder down to the install's own must be
        // one only the administrators can change: then nobody else can swap
        // a path the elevated process deletes by.
        if installed.scope == Scope::Machine
            && (!is_below(dir, &sys.paths.program_files)
                || !admin_only_chain(&sys.paths.program_files, dir, sys.security))
        {
            return Err(InstallError::Folder(DirProblem::NotInProgramFiles));
        }
        if !sys.processes.running_under(dir).is_empty() {
            return Err(InstallError::AppRunning);
        }
        // Read before anything is removed: an unreadable list must not leave
        // the folder without its Uninstall entry. A linked folder is not entered.
        let ours = if is_reparse_point(dir) {
            None
        } else {
            let mut ours = read_file_list(dir)?;
            ours.extend(
                [cfg.uninstaller_name.as_str(), INSTALL_INFO, FILE_LIST].map(PathBuf::from),
            );
            Some(ours)
        };
        let hive = installed.scope.hive();
        progress(Progress {
            phase: Phase::Register,
            done: 0,
            total: 2,
        });
        for lnk in shortcut_paths(cfg, installed.scope, sys.paths) {
            match installed.scope {
                Scope::User => sys.shortcuts.remove(&lnk)?,
                // A folder every user shares: through handles; a link or a
                // folder at its name, or in place of the folder, stays.
                Scope::Machine => {
                    if sys.shortcuts.remove_shared(&lnk).is_err() {
                        leftovers.push(lnk);
                    }
                }
            }
        }
        remove_associations(sys.reg, cfg, hive)?;
        sys.reg.delete_tree(hive, &uninstall_key(cfg))?;
        progress(Progress {
            phase: Phase::Register,
            done: 1,
            total: 2,
        });
        let hub = hub_file(cfg, installed.scope, sys.paths);
        let base = hub_base(installed.scope, sys.paths);
        let rel = hub_rel(cfg, installed.scope, sys.paths);
        if !no_reparse_below(base, &rel) {
            leftovers.push(hub.clone());
        } else if installed.scope == Scope::Machine {
            // The folders are held open (checked on their handles) while the
            // file is deleted by handle, then removed through those handles.
            match hold_hub_folders(base, &rel, sys.security) {
                Some(held) => {
                    if delete_file_below(&hub, base).is_err() {
                        leftovers.push(hub.clone());
                    }
                    for folder in held.into_iter().rev() {
                        folder.remove_if_empty();
                    }
                }
                None => leftovers.push(hub.clone()),
            }
        } else {
            remove_file(&hub, &mut leftovers);
            if let Some(apps) = hub.parent() {
                let _ = fs::remove_dir(apps);
                if let Some(series) = apps.parent() {
                    let _ = fs::remove_dir(series);
                }
            }
        }
        progress(Progress {
            phase: Phase::Register,
            done: 2,
            total: 2,
        });

        let ours = ours.unwrap_or_default();
        let total = ours.len() as u64;
        for (i, rel) in ours.iter().enumerate() {
            if no_reparse_below(dir, rel) {
                remove_file(&dir.join(rel), &mut leftovers);
            } else {
                leftovers.push(dir.join(rel));
            }
            progress(Progress {
                phase: Phase::Cleanup,
                done: i as u64 + 1,
                total,
            });
        }
        remove_empty_dirs(dir);
        if fs::symlink_metadata(dir).is_ok() {
            leftovers.push(dir.clone());
        }
    }

    if part != Part::Machine {
        remove_associations(sys.reg, cfg, Hive::CurrentUser)?;
        let mut folders: Vec<&String> = cfg.temp_dirs.iter().collect();
        if opts.delete_user_data {
            folders.extend(&cfg.user_data_dirs);
        }
        for template in folders {
            if let Some(path) = expand(template, sys.paths)
                && remove_path(&path).is_err()
            {
                leftovers.push(path);
            }
        }
    }

    Ok(Outcome {
        cleaned_up: leftovers.is_empty(),
        leftovers,
        notes: Vec::new(),
    })
}
