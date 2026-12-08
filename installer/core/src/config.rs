//! The product an installer installs. Everything the installer knows about
//! the product (its name, exe, icon, file types, folders) comes from one JSON
//! file per product, `installer/products/<product>.json`: the installer's
//! code names no product. The packer fills in `version` and `installedSize`.

use std::fmt;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};

use crate::archive::safe_relative;

/// A file type the product opens.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct FileAssociation {
    /// The extension with its dot, lower case: ".pdf".
    pub ext: String,
    /// The ProgID that opens it: "Kadran.PDF.Document".
    pub prog_id: String,
    /// The ProgID's default value, the type's name: "PDF".
    pub type_name: String,
    /// What the installer's screens show for it, as `{{types}}`.
    pub label: String,
}

/// One product, as `installer/products/<product>.json` describes it (camelCase).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProductConfig {
    /// The file's format: 1.
    pub schema: u32,
    /// `[a-z0-9.]+`, e.g. "com.kadran.pdf".
    pub id: String,
    /// The series the product belongs to: "Kadran".
    pub series: String,
    pub name: String,
    pub publisher: String,
    /// "x.y.z"; "0.0.0" until the packer fills it in.
    pub version: String,
    /// Bytes on disk once installed; 0 until the packer fills it in.
    pub installed_size: u64,
    /// The program's file name, directly in the install folder.
    pub exe: String,
    /// The icon's path, relative to the install folder.
    pub icon: String,
    pub install_dir_name: String,
    pub uninstaller_name: String,
    pub app_user_model_id: String,
    /// Under HKCU or HKLM; the Capabilities key is below it.
    pub capabilities_key: String,
    pub registered_app_name: String,
    pub app_description: String,
    pub file_associations: Vec<FileAssociation>,
    /// The user's data folders, removed only when the user asks.
    pub user_data_dirs: Vec<String>,
    /// Folders the program leaves in the temp folder.
    pub temp_dirs: Vec<String>,
    pub licence: String,
}

/// A config that could not be read, or one with a value the installer must not use.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ConfigError {
    /// Not JSON, or not this shape.
    Json(String),
    /// `field` holds a value the installer refuses, for `reason`.
    Invalid { field: String, reason: &'static str },
}

impl fmt::Display for ConfigError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ConfigError::Json(e) => write!(f, "product config: {e}"),
            ConfigError::Invalid { field, reason } => {
                write!(f, "product config: {field}: {reason}")
            }
        }
    }
}

impl std::error::Error for ConfigError {}

/// The only folders a path in the config may start from.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KnownFolder {
    /// `{AppData}`: the user's roaming application data.
    AppData,
    /// `{LocalAppData}`: the user's local application data.
    LocalAppData,
    /// `{Temp}`: the user's temp folder.
    Temp,
}

impl ProductConfig {
    /// Reads a config and checks it with [`ProductConfig::validate`].
    pub fn parse(json: &str) -> Result<Self, ConfigError> {
        let config: ProductConfig =
            serde_json::from_str(json).map_err(|e| ConfigError::Json(e.to_string()))?;
        config.validate()?;
        Ok(config)
    }

    /// Checks every value the installer will use in a path, a registry key or a name.
    pub fn validate(&self) -> Result<(), ConfigError> {
        check(self.schema == 1, "schema", "only format 1 is known")?;
        check(
            is_id(&self.id),
            "id",
            "must be [a-z0-9.]+ without an empty part",
        )?;
        check(
            plain_name(&self.series),
            "series",
            "must be a plain folder name",
        )?;
        check(
            plain_name(&self.name),
            "name",
            "must be a plain file name (it names the shortcut)",
        )?;
        check(
            is_text(&self.publisher),
            "publisher",
            "must be one line of text",
        )?;
        check(
            parse_version(&self.version).is_some(),
            "version",
            "must be x.y.z",
        )?;
        check(
            is_exe(&self.exe),
            "exe",
            "must be an .exe directly in the install folder",
        )?;
        check(
            safe_relative(&self.icon).is_some(),
            "icon",
            "must be a path inside the install folder",
        )?;
        check(
            plain_name(&self.install_dir_name),
            "installDirName",
            "must be a plain folder name",
        )?;
        check(
            is_exe(&self.uninstaller_name)
                && !self.uninstaller_name.eq_ignore_ascii_case(&self.exe),
            "uninstallerName",
            "must be an .exe directly in the install folder, not the program's",
        )?;
        check(
            is_aumid(&self.app_user_model_id),
            "appUserModelId",
            "must be at most 128 letters, digits and dots",
        )?;
        check(
            is_software_key(&self.capabilities_key),
            "capabilitiesKey",
            "must be a key below Software\\",
        )?;
        check(
            is_text(&self.registered_app_name),
            "registeredAppName",
            "must be one line of text",
        )?;
        check(
            is_text(&self.app_description),
            "appDescription",
            "must be one line of text",
        )?;
        check(
            is_text(&self.licence),
            "licence",
            "must be one line of text",
        )?;
        for (i, a) in self.file_associations.iter().enumerate() {
            let field = |name: &str| format!("fileAssociations[{i}].{name}");
            check_at(
                is_extension(&a.ext),
                field("ext"),
                "must be a dot and lower-case letters or digits",
            )?;
            check_at(
                is_prog_id(&a.prog_id),
                field("progId"),
                "must be at most 39 letters, digits and dots",
            )?;
            check_at(
                is_text(&a.type_name),
                field("typeName"),
                "must be one line of text",
            )?;
            check_at(
                is_text(&a.label),
                field("label"),
                "must be one line of text",
            )?;
            check_at(
                !self.file_associations[..i].iter().any(|b| b.ext == a.ext),
                field("ext"),
                "is listed twice",
            )?;
        }
        for (i, dir) in self.user_data_dirs.iter().enumerate() {
            check_at(
                split_placeholder(dir).is_some(),
                format!("userDataDirs[{i}]"),
                PLACEHOLDER,
            )?;
        }
        for (i, dir) in self.temp_dirs.iter().enumerate() {
            check_at(
                split_placeholder(dir).is_some(),
                format!("tempDirs[{i}]"),
                PLACEHOLDER,
            )?;
        }
        Ok(())
    }
}

const PLACEHOLDER: &str =
    "must be {AppData}, {LocalAppData} or {Temp}, a backslash and a folder below it";

fn check(ok: bool, field: &str, reason: &'static str) -> Result<(), ConfigError> {
    check_at(ok, field.to_string(), reason)
}

fn check_at(ok: bool, field: String, reason: &'static str) -> Result<(), ConfigError> {
    if ok {
        Ok(())
    } else {
        Err(ConfigError::Invalid { field, reason })
    }
}

/// One line: not empty, no control character.
fn is_text(s: &str) -> bool {
    !s.trim().is_empty() && !s.chars().any(char::is_control)
}

/// A name that can stand alone as a file or folder name in Windows.
fn plain_name(s: &str) -> bool {
    !s.contains(['\\', '/']) && safe_relative(s).is_some()
}

fn is_exe(s: &str) -> bool {
    plain_name(s) && s.len() > 4 && s[s.len() - 4..].eq_ignore_ascii_case(".exe")
}

fn is_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 64
        && s.split('.').all(|part| !part.is_empty())
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'.')
}

fn is_aumid(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 128
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'))
}

fn is_prog_id(s: &str) -> bool {
    !s.is_empty() && s.len() <= 39 && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.')
}

fn is_extension(s: &str) -> bool {
    match s.strip_prefix('.') {
        Some(rest) => {
            !rest.is_empty()
                && rest
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        }
        None => false,
    }
}

/// "Software\\A\\B": below Software, no empty part, no control character.
fn is_software_key(s: &str) -> bool {
    match s.strip_prefix("Software\\") {
        Some(rest) => rest
            .split('\\')
            .all(|part| !part.trim().is_empty() && !part.chars().any(char::is_control)),
        None => false,
    }
}

/// "x.y.z" as three numbers.
pub fn parse_version(version: &str) -> Option<(u32, u32, u32)> {
    let mut parts = version.split('.').map(|part| {
        if part.is_empty() || part.len() > 9 || !part.bytes().all(|b| b.is_ascii_digit()) {
            None
        } else {
            part.parse::<u32>().ok()
        }
    });
    let v = (parts.next()??, parts.next()??, parts.next()??);
    if parts.next().is_some() {
        None
    } else {
        Some(v)
    }
}

/// `"{AppData}\\pdf-viewer"` → (AppData, "pdf-viewer"). None for any other
/// placeholder, for a path that does not start with one, and for the known
/// folder itself (a folder below it is required).
pub fn split_placeholder(path: &str) -> Option<(KnownFolder, PathBuf)> {
    let (folder, rest) = [
        ("{AppData}\\", KnownFolder::AppData),
        ("{LocalAppData}\\", KnownFolder::LocalAppData),
        ("{Temp}\\", KnownFolder::Temp),
    ]
    .into_iter()
    .find_map(|(prefix, folder)| path.strip_prefix(prefix).map(|rest| (folder, rest)))?;
    if rest.contains(['{', '}']) {
        return None;
    }
    Some((folder, safe_relative(rest)?))
}

#[cfg(test)]
mod tests {
    use super::*;

    const KADRAN_PDF: &str = include_str!("../../products/kadran-pdf.json");

    fn kadran() -> ProductConfig {
        ProductConfig::parse(KADRAN_PDF).expect("the committed config parses")
    }

    fn refused(config: &ProductConfig) -> bool {
        matches!(config.validate(), Err(ConfigError::Invalid { .. }))
    }

    #[test]
    fn parses_the_kadran_pdf_config() {
        let c = kadran();
        assert_eq!(c.schema, 1);
        assert_eq!(c.id, "com.kadran.pdf");
        assert_eq!(c.series, "Kadran");
        assert_eq!(c.name, "Kadran PDF");
        assert_eq!(c.publisher, "Kadran");
        // Filled in by the packer; committed as placeholders.
        assert_eq!(c.version, "0.0.0");
        assert_eq!(c.installed_size, 0);
        assert_eq!(c.exe, "pdf-viewer.exe");
        assert_eq!(c.icon, "resources\\icons\\kadran-pdf.ico");
        assert_eq!(c.install_dir_name, "Kadran PDF");
        assert_eq!(c.uninstaller_name, "Uninstall Kadran PDF.exe");
        assert_eq!(c.app_user_model_id, "com.kadran.pdf");
        assert_eq!(c.capabilities_key, "Software\\Kadran\\PDF");
        assert_eq!(c.registered_app_name, "Kadran PDF");
        assert_eq!(c.app_description, "View, edit and print PDF documents.");
        assert_eq!(
            c.file_associations,
            vec![FileAssociation {
                ext: ".pdf".into(),
                prog_id: "Kadran.PDF.Document".into(),
                type_name: "PDF".into(),
                label: "PDF".into(),
            }]
        );
        assert_eq!(c.user_data_dirs, vec!["{AppData}\\pdf-viewer".to_string()]);
        assert_eq!(
            c.temp_dirs,
            vec!["{Temp}\\com.kadran.pdf-convert".to_string()]
        );
        assert_eq!(c.licence, "AGPL-3.0-or-later");
        assert_eq!(
            split_placeholder(&c.user_data_dirs[0]),
            Some((KnownFolder::AppData, PathBuf::from("pdf-viewer")))
        );
        assert_eq!(
            split_placeholder(&c.temp_dirs[0]),
            Some((KnownFolder::Temp, PathBuf::from("com.kadran.pdf-convert")))
        );
    }

    #[test]
    fn round_trips_through_json_in_camel_case() {
        let c = kadran();
        let json = serde_json::to_string(&c).unwrap();
        assert!(json.contains("\"installedSize\":0"));
        assert!(json.contains("\"progId\":\"Kadran.PDF.Document\""));
        assert_eq!(ProductConfig::parse(&json).unwrap(), c);
    }

    #[test]
    fn rejects_json_it_does_not_know() {
        assert!(matches!(
            ProductConfig::parse("{"),
            Err(ConfigError::Json(_))
        ));
        let extra = KADRAN_PDF.replacen('{', "{\"surprise\": 1,", 1);
        assert!(matches!(
            ProductConfig::parse(&extra),
            Err(ConfigError::Json(_))
        ));
        let missing = KADRAN_PDF.replace("\"licence\": \"AGPL-3.0-or-later\"", "\"x\": 1");
        assert!(ProductConfig::parse(&missing).is_err());
    }

    #[test]
    fn rejects_unknown_placeholders_and_bad_ids() {
        for dir in [
            "{Home}\\x",
            "{appdata}\\x",
            "{ProgramFiles}\\x",
            "{AppData}",
            "{AppData}\\",
            "{AppData}x",
            "{AppData}\\..\\x",
            "{AppData}\\{Temp}\\x",
            "{AppData}\\a\\\\b",
            "C:\\Users\\x",
            "\\\\server\\share\\x",
            "x",
            "",
        ] {
            let mut c = kadran();
            c.user_data_dirs = vec![dir.into()];
            assert!(refused(&c), "user data dir {dir:?}");
            let mut c = kadran();
            c.temp_dirs = vec![dir.into()];
            assert!(refused(&c), "temp dir {dir:?}");
        }
        for dir in ["{LocalAppData}\\Kadran\\x", "{Temp}\\a b", "{AppData}\\ö ı"] {
            let mut c = kadran();
            c.user_data_dirs = vec![dir.into()];
            assert_eq!(c.validate(), Ok(()), "{dir:?}");
        }

        for id in [
            "",
            "Com.kadran.pdf",
            "com kadran",
            "com-kadran",
            ".com",
            "com.",
            "com..pdf",
            "ö",
        ] {
            let mut c = kadran();
            c.id = id.into();
            assert!(refused(&c), "id {id:?}");
        }
        for aumid in ["", "com kadran", "a\\b"] {
            let mut c = kadran();
            c.app_user_model_id = aumid.into();
            assert!(refused(&c), "aumid {aumid:?}");
        }
        for version in ["", "1", "1.2", "1.2.3.4", "1.x.3", "-1.2.3", "1.2.3 "] {
            let mut c = kadran();
            c.version = version.into();
            assert!(refused(&c), "version {version:?}");
        }
        let mut c = kadran();
        c.schema = 2;
        assert!(refused(&c));
        for key in [
            "",
            "Software",
            "HKCU\\Software\\x",
            "Software\\\\x",
            "Software\\x\\",
        ] {
            let mut c = kadran();
            c.capabilities_key = key.into();
            assert!(refused(&c), "key {key:?}");
        }
        for name in ["", "a\\b", "a/b", "CON", "x.", "a:b"] {
            let mut c = kadran();
            c.install_dir_name = name.into();
            assert!(refused(&c), "install dir {name:?}");
            let mut c = kadran();
            c.name = name.into();
            assert!(refused(&c), "name {name:?}");
        }
        for (ext, prog_id) in [
            (".PDF", "A.B"),
            ("pdf", "A.B"),
            (".", "A.B"),
            (".pdf", ""),
            (".pdf", "A B"),
        ] {
            let mut c = kadran();
            c.file_associations[0].ext = ext.into();
            c.file_associations[0].prog_id = prog_id.into();
            assert!(refused(&c), "{ext:?} {prog_id:?}");
        }
        let mut c = kadran();
        c.file_associations.push(c.file_associations[0].clone());
        assert!(refused(&c), "the same extension twice");
    }

    #[test]
    fn rejects_an_exe_or_icon_outside_the_install_folder() {
        for exe in [
            "..\\pdf-viewer.exe",
            "C:\\pdf-viewer.exe",
            "\\\\s\\x\\pdf-viewer.exe",
            "\\pdf-viewer.exe",
            "bin\\pdf-viewer.exe",
            "pdf-viewer.exe:stream",
            "pdf-viewer.txt",
            "",
        ] {
            let mut c = kadran();
            c.exe = exe.into();
            assert!(refused(&c), "exe {exe:?}");
        }
        for icon in [
            "..\\x.ico",
            "resources\\..\\..\\x.ico",
            "C:\\x.ico",
            "C:x.ico",
            "\\\\s\\x\\x.ico",
            "\\x.ico",
            "",
        ] {
            let mut c = kadran();
            c.icon = icon.into();
            assert!(refused(&c), "icon {icon:?}");
        }
        for uninstaller in ["..\\u.exe", "u.txt", "pdf-viewer.exe", "PDF-VIEWER.EXE"] {
            let mut c = kadran();
            c.uninstaller_name = uninstaller.into();
            assert!(refused(&c), "uninstaller {uninstaller:?}");
        }
        let mut c = kadran();
        c.icon = "kadran-pdf.ico".into();
        c.exe = "Pdf Viewer.EXE".into();
        assert_eq!(c.validate(), Ok(()));
    }

    #[test]
    fn reads_versions() {
        assert_eq!(parse_version("0.1.0"), Some((0, 1, 0)));
        assert_eq!(parse_version("10.20.300"), Some((10, 20, 300)));
        assert_eq!(parse_version("1.2"), None);
        assert_eq!(parse_version("1.2.+3"), None);
        assert_eq!(parse_version("1.2.99999999999"), None);
    }
}
