//! kadran-pack: builds an installer from the stub exe, the program's folder
//! and the product config, and looks inside one.
//!
//! ```text
//! kadran-pack pack --stub <exe> --app <folder> --config <json> --version <x.y.z>
//!                  --uninstaller <exe> --out <exe> [--test-build]
//!                  (--test-build: a test installer, the only kind whose stub
//!                  may be a test-hooks build)
//! kadran-pack inspect <exe>
//! kadran-pack measure-extract <exe> <empty folder> [--app <folder> --uninstaller <exe>] [--keep]
//! ```

use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::Instant;

use kadran_install_core::archive::{Control, extract, pack_tree};
use kadran_install_core::config::{ProductConfig, parse_version};
use kadran_install_core::payload::{
    PayloadError, SectionKind, is_test_build, open_payload, write_installer,
};

/// What `pack` is given.
#[derive(Debug, Clone, Default)]
pub struct PackOptions {
    pub stub: PathBuf,
    pub app: PathBuf,
    pub config: PathBuf,
    pub version: String,
    pub uninstaller: PathBuf,
    pub out: PathBuf,
    /// A test installer (`--test-build`): only then may the stub and the
    /// uninstaller be test-hooks builds. A shipped installer never carries one.
    pub test_build: bool,
}

/// Builds the installer `opts.out`; writes what it did to `log`.
pub fn pack(opts: &PackOptions, log: &mut dyn Write) -> Result<(), String> {
    let started = Instant::now();
    let json =
        fs::read_to_string(&opts.config).map_err(|e| format!("{}: {e}", opts.config.display()))?;
    let mut config =
        ProductConfig::parse(&json).map_err(|e| format!("{}: {e}", opts.config.display()))?;
    if parse_version(&opts.version).is_none() {
        return Err(format!("--version {:?}: not x.y.z", opts.version));
    }
    if !opts.app.is_dir() {
        return Err(format!("--app {}: not a folder", opts.app.display()));
    }
    for (flag, path) in [("--stub", &opts.stub), ("--uninstaller", &opts.uninstaller)] {
        if !path.is_file() {
            return Err(format!("{flag} {}: not a file", path.display()));
        }
        if !opts.test_build {
            let exe = fs::read(path).map_err(|e| format!("{flag} {}: {e}", path.display()))?;
            if is_test_build(&exe) {
                return Err(format!(
                    "{flag} {}: a test-hooks build; it goes only into a test installer (--test-build), never into one that ships",
                    path.display()
                ));
            }
        }
    }

    // The archive and the filled-in config are written beside the output and removed after.
    let temp = TempFiles::beside(&opts.out, &["app.7z", "config.json"]);
    let (archive, config_file) = (&temp.paths[0], &temp.paths[1]);
    let uninstaller = [(config.uninstaller_name.as_str(), opts.uninstaller.as_path())];
    let stats = pack_tree(&opts.app, &uninstaller, archive, &mut |_, _| {})
        .map_err(|e| format!("packing {}: {e}", opts.app.display()))?;
    config.version = opts.version.clone();
    config.installed_size = stats.bytes;
    config.validate().map_err(|e| e.to_string())?;
    let filled = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
    fs::write(config_file, filled).map_err(|e| format!("{}: {e}", config_file.display()))?;
    write_installer(
        &opts.stub,
        &[
            (SectionKind::Config, config_file.as_path()),
            (SectionKind::Archive, archive.as_path()),
        ],
        &opts.out,
    )
    .map_err(|e| format!("writing {}: {e}", opts.out.display()))?;
    let size = fs::metadata(&opts.out).map(|m| m.len()).unwrap_or(0);
    let _ = writeln!(
        log,
        "{} {}: {} files, {} bytes, archive {} bytes ({:.1}%), installer {} bytes, {:.1} s",
        config.name,
        config.version,
        stats.files,
        stats.bytes,
        stats.packed,
        100.0 * stats.packed as f64 / stats.bytes.max(1) as f64,
        size,
        started.elapsed().as_secs_f64()
    );
    Ok(())
}

/// Temp files beside a path, removed when dropped.
struct TempFiles {
    paths: Vec<PathBuf>,
}

impl TempFiles {
    fn beside(out: &Path, suffixes: &[&str]) -> Self {
        let name = out
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let paths = suffixes
            .iter()
            .map(|suffix| out.with_file_name(format!(".{name}.{}.{suffix}", std::process::id())))
            .collect();
        TempFiles { paths }
    }
}

impl Drop for TempFiles {
    fn drop(&mut self) {
        for path in &self.paths {
            let _ = fs::remove_file(path);
        }
    }
}

/// `inspect <exe>`: the sections, the version and whether the SHA-256 holds.
fn inspect(exe: &Path, out: &mut dyn Write) -> Result<u8, String> {
    let payload = open_payload(exe)
        .map_err(|e| e.to_string())?
        .ok_or("no payload: a plain stub")?;
    for s in payload.sections() {
        let _ = writeln!(
            out,
            "section {:?}: offset {}, {} bytes",
            s.kind, s.offset, s.len
        );
    }
    match payload.config() {
        Ok(c) => {
            let _ = writeln!(
                out,
                "product {} ({}), version {}, installed size {} bytes",
                c.name, c.id, c.version, c.installed_size
            );
        }
        Err(e) => {
            let _ = writeln!(out, "config: {e}");
        }
    }
    match payload.verify(&mut |_, _| {}) {
        Ok(()) => {
            let _ = writeln!(out, "sha256 ok");
            Ok(if payload.config().is_ok() { 0 } else { 1 })
        }
        Err(PayloadError::Mismatch) => {
            let _ = writeln!(out, "sha256 BAD");
            Ok(1)
        }
        Err(e) => Err(e.to_string()),
    }
}

/// What `measure-extract` compares the unpacked folder with.
struct Source<'a> {
    app: &'a Path,
    uninstaller: Option<&'a Path>,
}

/// `measure-extract`: verifies and unpacks into `dest` (absent or empty),
/// times both, compares with the source if given, then removes what it unpacked.
fn measure_extract(
    exe: &Path,
    dest: &Path,
    source: Option<Source>,
    keep: bool,
    out: &mut dyn Write,
) -> Result<u8, String> {
    if dest.exists()
        && fs::read_dir(dest)
            .map_err(|e| e.to_string())?
            .next()
            .is_some()
    {
        return Err(format!("{} is not empty", dest.display()));
    }
    let payload = open_payload(exe)
        .map_err(|e| e.to_string())?
        .ok_or("no payload: a plain stub")?;
    let config = payload.config().map_err(|e| e.to_string())?;
    let started = Instant::now();
    payload.verify(&mut |_, _| {}).map_err(|e| e.to_string())?;
    let verified = started.elapsed();
    let archive = payload
        .section(SectionKind::Archive)
        .map_err(|e| e.to_string())?
        .ok_or("no archive section")?;
    let packed = archive.len();
    let started = Instant::now();
    let unpacked = extract(archive, dest, config.installed_size, &mut |_, _| {
        Control::Go
    });
    let took = started.elapsed();
    let result = (|| {
        let files = unpacked.map_err(|e| e.to_string())?;
        let _ = writeln!(
            out,
            "archive {packed} bytes; sha256 check {:.2} s; extract {:.2} s; {} files",
            verified.as_secs_f64(),
            took.as_secs_f64(),
            files.len()
        );
        let verdict = match &source {
            Some(source) => compare(source, &config.uninstaller_name, dest),
            None => {
                let bytes = tree_bytes(dest).map_err(|e| e.to_string())?;
                if bytes == config.installed_size {
                    Ok(format!(
                        "{bytes} bytes, as the config says (no --app to compare with)"
                    ))
                } else {
                    Err(format!(
                        "{bytes} bytes, the config says {}",
                        config.installed_size
                    ))
                }
            }
        };
        Ok::<_, String>(match verdict {
            Ok(what) => {
                let _ = writeln!(out, "round trip: identical: {what}");
                0
            }
            Err(what) => {
                let _ = writeln!(out, "round trip: DIFFERENT: {what}");
                1
            }
        })
    })();
    if !keep {
        let _ = fs::remove_dir_all(dest);
    }
    result
}

/// Every file and folder below `root`: relative path ('/') → size, or None for a folder.
fn listing(root: &Path) -> io::Result<BTreeMap<String, Option<u64>>> {
    fn walk(root: &Path, dir: &Path, out: &mut BTreeMap<String, Option<u64>>) -> io::Result<()> {
        for entry in fs::read_dir(dir)? {
            let path = entry?.path();
            let rel = path
                .strip_prefix(root)
                .unwrap_or(&path)
                .to_string_lossy()
                .replace('\\', "/");
            let meta = fs::symlink_metadata(&path)?;
            if meta.is_dir() {
                out.insert(rel, None);
                walk(root, &path, out)?;
            } else {
                out.insert(rel, Some(meta.len()));
            }
        }
        Ok(())
    }
    let mut out = BTreeMap::new();
    walk(root, root, &mut out)?;
    Ok(out)
}

fn tree_bytes(root: &Path) -> io::Result<u64> {
    Ok(listing(root)?.values().flatten().sum())
}

/// The unpacked folder against the app folder plus the uninstaller: the same
/// names, sizes and bytes.
fn compare(source: &Source, uninstaller_name: &str, dest: &Path) -> Result<String, String> {
    let mut expected = listing(source.app).map_err(|e| e.to_string())?;
    let got = listing(dest).map_err(|e| e.to_string())?;
    if let Some(u) = source.uninstaller {
        expected.insert(
            uninstaller_name.to_string(),
            Some(fs::metadata(u).map_err(|e| e.to_string())?.len()),
        );
    } else if got.contains_key(uninstaller_name) {
        expected.insert(uninstaller_name.to_string(), got[uninstaller_name]);
    }
    if let Some(name) = expected.keys().find(|k| !got.contains_key(*k)) {
        return Err(format!("{name} is missing"));
    }
    if let Some(name) = got.keys().find(|k| !expected.contains_key(*k)) {
        return Err(format!("{name} was not in the source"));
    }
    let mut bytes = 0;
    for (name, size) in &expected {
        if *size != got[name] {
            return Err(format!("{name}: {size:?} bytes, unpacked {:?}", got[name]));
        }
        let Some(size) = size else { continue };
        let original = match source.uninstaller {
            Some(u) if name == uninstaller_name => u.to_path_buf(),
            None if name == uninstaller_name => continue,
            _ => source.app.join(name),
        };
        if !same_bytes(&original, &dest.join(name)).map_err(|e| format!("{name}: {e}"))? {
            return Err(format!("{name}: the bytes differ"));
        }
        bytes += size;
    }
    let files = expected.values().filter(|v| v.is_some()).count();
    let folders = expected.len() - files;
    Ok(format!("{files} files, {folders} folders, {bytes} bytes"))
}

fn same_bytes(a: &Path, b: &Path) -> io::Result<bool> {
    let (mut a, mut b) = (File::open(a)?, File::open(b)?);
    let (mut x, mut y) = (vec![0u8; 1 << 20], vec![0u8; 1 << 20]);
    loop {
        let n = read_full(&mut a, &mut x)?;
        let m = read_full(&mut b, &mut y)?;
        if n != m || x[..n] != y[..m] {
            return Ok(false);
        }
        if n == 0 {
            return Ok(true);
        }
    }
}

/// Reads until `buf` is full or the file ends.
fn read_full(file: &mut File, buf: &mut [u8]) -> io::Result<usize> {
    let mut n = 0;
    while n < buf.len() {
        match file.read(&mut buf[n..])? {
            0 => break,
            k => n += k,
        }
    }
    Ok(n)
}

const USAGE: &str = "usage:
  kadran-pack pack --stub <exe> --app <folder> --config <json> --version <x.y.z> --uninstaller <exe> --out <exe> [--test-build]
  kadran-pack inspect <exe>
  kadran-pack measure-extract <exe> <empty folder> [--app <folder> [--uninstaller <exe>]] [--keep]";

/// Reads `--flag value` pairs; `switches` take no value. Errors name what is wrong.
fn flags<'a>(
    args: &'a [String],
    known: &[&str],
    switches: &[&str],
) -> Result<BTreeMap<&'a str, &'a str>, String> {
    let mut out = BTreeMap::new();
    let mut i = 0;
    while i < args.len() {
        let flag = args[i].as_str();
        if switches.contains(&flag) {
            out.insert(flag, "");
            i += 1;
        } else if known.contains(&flag) {
            let value = args.get(i + 1).ok_or(format!("{flag} needs a value"))?;
            if out.insert(flag, value.as_str()).is_some() {
                return Err(format!("{flag} given twice"));
            }
            i += 2;
        } else {
            return Err(format!("unknown argument {flag:?}"));
        }
    }
    Ok(out)
}

/// Runs one command line (without the program's name); returns the exit code:
/// 0 done, 1 failed, 2 a bad command line.
fn run(args: &[String], out: &mut dyn Write) -> u8 {
    let usage = |out: &mut dyn Write, why: &str| {
        let _ = writeln!(out, "{why}\n{USAGE}");
        2
    };
    let failed = |out: &mut dyn Write, why: String| {
        let _ = writeln!(out, "error: {why}");
        1
    };
    match args.first().map(String::as_str) {
        Some("pack") => {
            let known = [
                "--stub",
                "--app",
                "--config",
                "--version",
                "--uninstaller",
                "--out",
            ];
            let f = match flags(&args[1..], &known, &["--test-build"]) {
                Ok(f) => f,
                Err(why) => return usage(out, &why),
            };
            if let Some(missing) = known.iter().find(|k| !f.contains_key(**k)) {
                return usage(out, &format!("{missing} is required"));
            }
            let opts = PackOptions {
                stub: f["--stub"].into(),
                app: f["--app"].into(),
                config: f["--config"].into(),
                version: f["--version"].into(),
                uninstaller: f["--uninstaller"].into(),
                out: f["--out"].into(),
                test_build: f.contains_key("--test-build"),
            };
            match pack(&opts, out) {
                Ok(()) => 0,
                Err(why) => failed(out, why),
            }
        }
        Some("inspect") if args.len() == 2 => match inspect(Path::new(&args[1]), out) {
            Ok(code) => code,
            Err(why) => failed(out, why),
        },
        Some("measure-extract") if args.len() >= 3 => {
            let f = match flags(&args[3..], &["--app", "--uninstaller"], &["--keep"]) {
                Ok(f) => f,
                Err(why) => return usage(out, &why),
            };
            if f.contains_key("--uninstaller") && !f.contains_key("--app") {
                return usage(out, "--uninstaller needs --app");
            }
            let source = f.get("--app").map(|app| Source {
                app: Path::new(app),
                uninstaller: f.get("--uninstaller").map(Path::new),
            });
            let keep = f.contains_key("--keep");
            match measure_extract(Path::new(&args[1]), Path::new(&args[2]), source, keep, out) {
                Ok(code) => code,
                Err(why) => failed(out, why),
            }
        }
        _ => usage(out, "unknown or incomplete command"),
    }
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    ExitCode::from(run(&args, &mut std::io::stdout()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use kadran_install_core::archive::{Control, extract};
    use kadran_install_core::payload::{SectionKind, open_payload};
    use std::fs;

    const CONFIG: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../products/kadran-pdf.json");

    fn app_folder(root: &Path) -> PathBuf {
        let app = root.join("win-unpacked");
        fs::create_dir_all(app.join("resources").join("icons")).unwrap();
        fs::write(app.join("pdf-viewer.exe"), vec![7u8; 4000]).unwrap();
        fs::write(
            app.join("resources").join("icons").join("kadran-pdf.ico"),
            vec![1u8; 300],
        )
        .unwrap();
        fs::write(app.join("resources").join("ödev ı.txt"), "çğıöşü").unwrap();
        app
    }

    fn args(a: &[&str]) -> Vec<String> {
        a.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn pack_fills_version_and_installed_size() {
        let tmp = tempfile::tempdir().unwrap();
        let app = app_folder(tmp.path());
        let stub = tmp.path().join("stub.exe");
        fs::write(&stub, b"MZ a stub that is not a real PE").unwrap();
        let uninstaller = tmp.path().join("kadran-setup.exe");
        fs::write(&uninstaller, vec![9u8; 1234]).unwrap();
        let out = tmp
            .path()
            .join("out ö")
            .join("KadranPDF-Setup-1.2.3-x64.exe");
        fs::create_dir_all(out.parent().unwrap()).unwrap();
        let opts = PackOptions {
            stub: stub.clone(),
            app: app.clone(),
            config: PathBuf::from(CONFIG),
            version: "1.2.3".into(),
            uninstaller: uninstaller.clone(),
            out: out.clone(),
            test_build: false,
        };
        let mut log = Vec::new();
        pack(&opts, &mut log).unwrap();

        let p = open_payload(&out).unwrap().expect("a payload");
        p.verify(&mut |_, _| {}).unwrap();
        let config = p.config().unwrap();
        assert_eq!(config.version, "1.2.3");
        let app_bytes = 4000 + 300 + "çğıöşü".len() as u64;
        assert_eq!(config.installed_size, app_bytes + 1234);
        assert_eq!(config.id, "com.kadran.pdf");

        let dest = tmp.path().join("dest");
        let archive = p.section(SectionKind::Archive).unwrap().unwrap();
        let files = extract(archive, &dest, config.installed_size, &mut |_, _| {
            Control::Go
        })
        .unwrap();
        assert!(
            files.contains(&"Uninstall Kadran PDF.exe".to_string()),
            "{files:?}"
        );
        assert_eq!(
            fs::read(dest.join("Uninstall Kadran PDF.exe")).unwrap(),
            vec![9u8; 1234]
        );
        assert_eq!(
            fs::read(dest.join("resources").join("ödev ı.txt")).unwrap(),
            "çğıöşü".as_bytes()
        );
        // No temp file is left beside the output.
        let beside: Vec<_> = fs::read_dir(out.parent().unwrap())
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(beside, vec![out.file_name().unwrap().to_os_string()]);
        assert!(String::from_utf8(log).unwrap().contains("1.2.3"));
    }

    #[test]
    fn a_test_hooks_stub_goes_only_into_a_test_installer() {
        use kadran_install_core::payload::test_build_marker;

        let tmp = tempfile::tempdir().unwrap();
        let app = app_folder(tmp.path());
        let plain = tmp.path().join("stub.exe");
        fs::write(&plain, b"MZ a release stub").unwrap();
        // A test-hooks build carries the marker somewhere in its data.
        let mut bytes = b"MZ a test-hooks stub ".to_vec();
        bytes.extend_from_slice(&test_build_marker());
        bytes.extend_from_slice(b" and more");
        let test_stub = tmp.path().join("test-stub.exe");
        fs::write(&test_stub, &bytes).unwrap();
        let out = tmp.path().join("out").join("setup.exe");
        fs::create_dir_all(out.parent().unwrap()).unwrap();
        let release = |stub: &Path, uninstaller: &Path| PackOptions {
            stub: stub.to_path_buf(),
            app: app.clone(),
            config: PathBuf::from(CONFIG),
            version: "0.1.0".into(),
            uninstaller: uninstaller.to_path_buf(),
            out: out.clone(),
            test_build: false,
        };

        // As the stub or as the uninstaller: refused, nothing written.
        for (flag, opts) in [
            ("--stub", release(&test_stub, &plain)),
            ("--uninstaller", release(&plain, &test_stub)),
        ] {
            let why = pack(&opts, &mut Vec::new()).unwrap_err();
            assert!(why.starts_with(flag) && why.contains("test-hooks"), "{why}");
            assert_eq!(fs::read_dir(out.parent().unwrap()).unwrap().count(), 0);
        }
        // The same through the command line, which exits 1.
        let line = |extra: &[&str]| {
            let mut a = vec![
                "pack",
                "--stub",
                test_stub.to_str().unwrap(),
                "--app",
                app.to_str().unwrap(),
                "--config",
                CONFIG,
                "--version",
                "0.1.0",
                "--uninstaller",
                test_stub.to_str().unwrap(),
                "--out",
                out.to_str().unwrap(),
            ];
            a.extend_from_slice(extra);
            args(&a)
        };
        let mut log = Vec::new();
        assert_eq!(run(&line(&[]), &mut log), 1);
        assert!(String::from_utf8(log).unwrap().contains("test-hooks build"));
        assert!(!out.exists());

        // A test installer takes it; a release stub packs as before.
        assert_eq!(run(&line(&["--test-build"]), &mut Vec::new()), 0);
        assert!(open_payload(&out).unwrap().is_some());
        fs::remove_file(&out).unwrap();
        pack(&release(&plain, &plain), &mut Vec::new()).unwrap();
        assert!(out.is_file());
    }

    #[test]
    fn pack_refuses_a_bad_version_and_a_clashing_uninstaller() {
        let tmp = tempfile::tempdir().unwrap();
        let app = app_folder(tmp.path());
        let stub = tmp.path().join("stub.exe");
        fs::write(&stub, b"MZ").unwrap();
        let opts = PackOptions {
            stub,
            app: app.clone(),
            config: PathBuf::from(CONFIG),
            version: "1.2".into(),
            uninstaller: app.join("pdf-viewer.exe"),
            out: tmp.path().join("out.exe"),
            test_build: false,
        };
        assert!(pack(&opts, &mut Vec::new()).is_err());
        fs::write(app.join("Uninstall Kadran PDF.exe"), b"already here").unwrap();
        let opts = PackOptions {
            version: "1.2.3".into(),
            ..opts
        };
        assert!(pack(&opts, &mut Vec::new()).is_err());
        assert!(!opts.out.exists());
        let leftovers: Vec<_> = fs::read_dir(tmp.path())
            .unwrap()
            .map(|e| e.unwrap().file_name())
            .collect();
        assert_eq!(
            leftovers.len(),
            2,
            "only the app and the stub: {leftovers:?}"
        );
    }

    #[test]
    fn inspect_and_measure_extract_report_a_sound_installer() {
        let tmp = tempfile::tempdir().unwrap();
        let app = app_folder(tmp.path());
        let stub = tmp.path().join("stub.exe");
        fs::write(&stub, b"MZ").unwrap();
        let uninstaller = tmp.path().join("u.exe");
        fs::write(&uninstaller, b"MZ u").unwrap();
        let out = tmp.path().join("setup.exe");
        let opts = PackOptions {
            stub,
            app: app.clone(),
            config: PathBuf::from(CONFIG),
            version: "0.1.0".into(),
            uninstaller: uninstaller.clone(),
            out: out.clone(),
            test_build: false,
        };
        pack(&opts, &mut Vec::new()).unwrap();

        let mut log = Vec::new();
        assert_eq!(run(&args(&["inspect", out.to_str().unwrap()]), &mut log), 0);
        let text = String::from_utf8(log).unwrap();
        assert!(
            text.contains("sha256 ok") && text.contains("0.1.0"),
            "{text}"
        );

        let dest = tmp.path().join("measure");
        let mut log = Vec::new();
        let code = run(
            &args(&[
                "measure-extract",
                out.to_str().unwrap(),
                dest.to_str().unwrap(),
                "--app",
                app.to_str().unwrap(),
                "--uninstaller",
                uninstaller.to_str().unwrap(),
            ]),
            &mut log,
        );
        let text = String::from_utf8(log).unwrap();
        assert_eq!(code, 0, "{text}");
        assert!(text.contains("round trip: identical"), "{text}");
        assert!(!dest.exists(), "the measured folder is removed");

        // A different source: the round trip says so.
        fs::write(app.join("pdf-viewer.exe"), vec![8u8; 4000]).unwrap();
        let mut log = Vec::new();
        let code = run(
            &args(&[
                "measure-extract",
                out.to_str().unwrap(),
                dest.to_str().unwrap(),
                "--app",
                app.to_str().unwrap(),
                "--uninstaller",
                uninstaller.to_str().unwrap(),
            ]),
            &mut log,
        );
        assert_eq!(code, 1, "{}", String::from_utf8_lossy(&log));
        assert!(!dest.exists());

        let mut bytes = fs::read(&out).unwrap();
        let mid = bytes.len() / 2;
        bytes[mid] ^= 0xff;
        fs::write(&out, &bytes).unwrap();
        let mut log = Vec::new();
        assert_eq!(run(&args(&["inspect", out.to_str().unwrap()]), &mut log), 1);
        assert!(String::from_utf8(log).unwrap().contains("sha256 BAD"));
    }

    #[test]
    fn a_bad_command_line_is_refused() {
        assert_eq!(run(&args(&[]), &mut Vec::new()), 2);
        assert_eq!(run(&args(&["frobnicate"]), &mut Vec::new()), 2);
        assert_eq!(run(&args(&["pack", "--stub"]), &mut Vec::new()), 2);
        assert_eq!(run(&args(&["pack", "--webview2", "x"]), &mut Vec::new()), 2);
        assert_eq!(run(&args(&["inspect"]), &mut Vec::new()), 2);
    }
}
