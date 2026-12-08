//! What an install leaves in its folder: `install.json` (for the uninstaller,
//! the next setup and the app itself, which reads `productId`, `version`,
//! `scope` and `language`: `src/main/installInfo.ts`) and `install-files.txt`,
//! the files the archive put there, the only ones uninstall and update delete.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::archive::safe_relative;
use crate::config::ProductConfig;
use crate::system::Hive;

/// The install's description, beside the exe.
pub const INSTALL_INFO: &str = "install.json";
/// The installed files, one relative path per line.
pub const FILE_LIST: &str = "install-files.txt";

/// The `install.json` format this code writes and reads.
pub const INSTALL_INFO_SCHEMA: u32 = 1;

/// For whom the program is installed.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Scope {
    /// This user only: no admin rights, HKCU.
    User,
    /// Everyone on the computer: admin rights, HKLM.
    Machine,
}

impl Scope {
    /// The registry hive the install's keys live in.
    pub fn hive(self) -> Hive {
        match self {
            Scope::User => Hive::CurrentUser,
            Scope::Machine => Hive::LocalMachine,
        }
    }
}

/// What the user chose on the options screen; an update offers them again.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Choices {
    pub desktop_shortcut: bool,
    pub start_menu_shortcut: bool,
    pub associate: bool,
}

/// `<install folder>\install.json`, camelCase.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallInfo {
    /// 1.
    pub schema: u32,
    pub product_id: String,
    pub version: String,
    pub scope: Scope,
    /// The installer's language; null when none was chosen.
    pub language: Option<String>,
    pub choices: Choices,
    /// ISO 8601, UTC.
    pub installed_at: String,
    /// The product config the install was made from.
    pub product: ProductConfig,
}

impl InstallInfo {
    /// The file's text.
    pub fn to_json(&self) -> String {
        let mut text = serde_json::to_string_pretty(self).expect("install info serializes");
        text.push('\n');
        text
    }

    /// `<dir>\install.json`. None when it is missing, unreadable, of another
    /// schema, or its product config does not pass validation (its folders
    /// are what uninstall deletes).
    pub fn read(dir: &Path) -> Option<InstallInfo> {
        let text = fs::read_to_string(dir.join(INSTALL_INFO)).ok()?;
        let info: InstallInfo = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
        if info.schema != INSTALL_INFO_SCHEMA
            || info.product_id != info.product.id
            || info.product.validate().is_err()
        {
            return None;
        }
        Some(info)
    }
}

/// Writes `<dir>\install-files.txt`: one path per line, `\` separated, CRLF.
pub fn write_file_list(dir: &Path, files: &[String]) -> io::Result<()> {
    let mut text = String::new();
    for f in files {
        text.push_str(f);
        text.push_str("\r\n");
    }
    fs::write(dir.join(FILE_LIST), text)
}

/// The paths in `<dir>\install-files.txt`. A line that is not a safe relative
/// path (absolute, `..`, a device name) is skipped: nothing outside the
/// folder is ever deleted because of this file. A missing list is empty.
pub fn read_file_list(dir: &Path) -> io::Result<Vec<PathBuf>> {
    let text = match fs::read_to_string(dir.join(FILE_LIST)) {
        Ok(text) => text,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    Ok(text
        .lines()
        .map(|l| l.trim_end_matches('\r'))
        .filter(|l| !l.is_empty())
        .filter_map(safe_relative)
        .collect())
}
