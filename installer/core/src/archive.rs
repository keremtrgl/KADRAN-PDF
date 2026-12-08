//! The program's files as one 7z archive: LZMA2, solid, compressed on every
//! core. Unpacking refuses any entry whose name could leave the target folder.

use std::cell::RefCell;
use std::collections::HashSet;
use std::fmt;
use std::fs::{self, File};
use std::io::{self, BufWriter, Read, Seek, Write};
use std::path::{Component, Path, PathBuf};

use sevenz_rust2::encoder_options::Lzma2Options;
use sevenz_rust2::{
    ArchiveEntry, ArchiveReader, ArchiveWriter, EntryDecision, Password, SourceReader,
};

/// What a progress callback tells the unpacker.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Control {
    Go,
    /// End after the file being written, leaving no half-written file.
    Stop,
}

/// What [`pack_dir`] put into the archive.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ArchiveStats {
    /// Files (not folders).
    pub files: u64,
    /// The files' bytes, unpacked.
    pub bytes: u64,
    /// The archive's size.
    pub packed: u64,
}

/// Why [`extract`] ended without unpacking everything.
#[derive(Debug)]
pub enum ExtractError {
    Io(io::Error),
    /// Not a 7z archive, or a damaged one.
    Archive(String),
    /// An entry whose name could leave the target folder or that Windows cannot hold.
    UnsafeName(String),
    /// The progress callback said [`Control::Stop`].
    Stopped,
}

impl fmt::Display for ExtractError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ExtractError::Io(e) => write!(f, "unpacking: {e}"),
            ExtractError::Archive(e) => write!(f, "unpacking: damaged archive: {e}"),
            ExtractError::UnsafeName(name) => write!(f, "unpacking: unsafe entry name {name:?}"),
            ExtractError::Stopped => write!(f, "unpacking: stopped"),
        }
    }
}

impl std::error::Error for ExtractError {}

impl From<io::Error> for ExtractError {
    fn from(e: io::Error) -> Self {
        ExtractError::Io(e)
    }
}

/// `name` as a relative path below a folder, or None if it is not one:
/// absolute, with a drive, UNC, "." or "..", an empty part, a ':' (drive or
/// stream), a character Windows refuses, a device name (CON, PRN, AUX, NUL,
/// COM1-9, LPT1-9) or a part ending in a dot or a space. '/' and '\\' both separate.
pub fn safe_relative(name: &str) -> Option<PathBuf> {
    if name.is_empty() || name.len() > MAX_NAME {
        return None;
    }
    let mut path = PathBuf::new();
    for part in name.split(['/', '\\']) {
        if !safe_part(part) {
            return None;
        }
        path.push(part);
    }
    Some(path)
}

/// The longest entry name accepted (Windows' long-path limit).
const MAX_NAME: usize = 32_767;

/// One part of a path that Windows can hold as a file or folder name of its own.
fn safe_part(part: &str) -> bool {
    if part.is_empty() || part == "." || part == ".." || part.len() > 255 {
        return false;
    }
    if part.ends_with(['.', ' ']) {
        return false;
    }
    if part
        .chars()
        .any(|c| c.is_control() || matches!(c, '<' | '>' | ':' | '"' | '|' | '?' | '*'))
    {
        return false;
    }
    // A device name stays one with an extension: "con.txt" is CON.
    let stem = part.split('.').next().unwrap_or(part).trim_end_matches(' ');
    !is_device(stem)
}

fn is_device(stem: &str) -> bool {
    let upper = stem.to_ascii_uppercase();
    if matches!(
        upper.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) {
        return true;
    }
    let mut chars = upper.chars();
    let prefix: String = chars.by_ref().take(3).collect();
    let rest: String = chars.collect();
    (prefix == "COM" || prefix == "LPT")
        && matches!(
            rest.as_str(),
            "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
        )
}

/// Packs every file and folder below `src` into the archive `out`.
/// `progress(done, total)` counts the files' bytes.
pub fn pack_dir(
    src: &Path,
    out: &Path,
    progress: &mut dyn FnMut(u64, u64),
) -> io::Result<ArchiveStats> {
    pack_tree(src, &[], out, progress)
}

/// [`pack_dir`] plus `extra` files: (name in the archive, file on disk).
pub fn pack_tree(
    src: &Path,
    extra: &[(&str, &Path)],
    out: &Path,
    progress: &mut dyn FnMut(u64, u64),
) -> io::Result<ArchiveStats> {
    let mut items = Vec::new();
    collect(src, src, &mut items)?;
    let mut seen: HashSet<String> = items.iter().map(|item| item.name.to_lowercase()).collect();
    for (name, path) in extra {
        if safe_relative(name).is_none() {
            return Err(invalid(format!("cannot pack {name:?}: not a safe name")));
        }
        if !seen.insert(name.replace('\\', "/").to_lowercase()) {
            return Err(io::Error::new(
                io::ErrorKind::AlreadyExists,
                format!("{name:?} is already in {}", src.display()),
            ));
        }
        let size = fs::metadata(path)?.len();
        items.push(Item {
            name: name.replace('\\', "/"),
            source: Some((path.to_path_buf(), size)),
        });
    }

    let files = items.iter().filter(|item| item.source.is_some()).count() as u64;
    let total: u64 = items
        .iter()
        .filter_map(|item| item.source.as_ref().map(|s| s.1))
        .sum();

    let mut writer = ArchiveWriter::new(BufWriter::with_capacity(IO_BUFFER, File::create(out)?))
        .map_err(to_io)?;
    let threads = std::thread::available_parallelism().map_or(1, |n| n.get()) as u32;
    writer.set_content_methods(vec![
        Lzma2Options::from_level_mt(LEVEL, threads, CHUNK).into(),
    ]);

    // Folders and empty files have no data: they go first, each on its own.
    // Then every file with data in solid blocks.
    for item in &items {
        match &item.source {
            None => {
                writer
                    .push_archive_entry(ArchiveEntry::new_directory(&item.name), None::<&[u8]>)
                    .map_err(to_io)?;
            }
            Some((_, 0)) => {
                writer
                    .push_archive_entry(ArchiveEntry::new_file(&item.name), None::<&[u8]>)
                    .map_err(to_io)?;
            }
            Some(_) => {}
        }
    }
    let counter = RefCell::new(Counter {
        done: 0,
        total,
        reported: 0,
        progress,
    });
    let mut block: Vec<&Item> = Vec::new();
    let mut block_size = 0u64;
    for item in items
        .iter()
        .filter(|item| matches!(item.source, Some((_, size)) if size > 0))
    {
        let size = item.source.as_ref().map_or(0, |s| s.1);
        if !block.is_empty() && block_size + size > BLOCK_LIMIT {
            push_block(&mut writer, &block, &counter)?;
            block.clear();
            block_size = 0;
        }
        block.push(item);
        block_size += size;
    }
    if !block.is_empty() {
        push_block(&mut writer, &block, &counter)?;
    }
    let counter = counter.into_inner();
    (counter.progress)(counter.done, counter.done);
    let bytes = counter.done;

    let mut out_file = writer.finish()?;
    out_file.flush()?;
    let packed = out_file.get_ref().metadata()?.len();
    Ok(ArchiveStats {
        files,
        bytes,
        packed,
    })
}

/// LZMA2 preset: 16 MiB dictionary.
const LEVEL: u32 = 7;
/// Each thread compresses chunks this large on its own; unpacking runs them in parallel too.
const CHUNK: u64 = 32 << 20;
/// The most data one solid block holds.
const BLOCK_LIMIT: u64 = 2 << 30;
const IO_BUFFER: usize = 1 << 20;

/// A file or folder to pack: its name in the archive ('/') and, for a file, its path and size.
struct Item {
    name: String,
    source: Option<(PathBuf, u64)>,
}

/// Lists `dir`'s contents below `root`, sorted, folders before what they hold.
fn collect(root: &Path, dir: &Path, items: &mut Vec<Item>) -> io::Result<()> {
    let mut entries = fs::read_dir(dir)?.collect::<io::Result<Vec<_>>>()?;
    entries.sort_by_key(|e| e.file_name());
    for entry in entries {
        let path = entry.path();
        let rel = path
            .strip_prefix(root)
            .map_err(|_| invalid(format!("{} is outside", path.display())))?;
        let name = rel
            .to_str()
            .ok_or_else(|| invalid(format!("{} is not Unicode", path.display())))?
            .replace('\\', "/");
        if safe_relative(&name).is_none() {
            return Err(invalid(format!(
                "cannot pack {name:?}: it could not be unpacked"
            )));
        }
        let meta = fs::symlink_metadata(&path)?;
        if meta.file_type().is_symlink() || is_reparse_point(&meta) {
            return Err(invalid(format!("cannot pack the link {}", path.display())));
        }
        if meta.is_dir() {
            items.push(Item { name, source: None });
            collect(root, &path, items)?;
        } else {
            items.push(Item {
                name,
                source: Some((path, meta.len())),
            });
        }
    }
    Ok(())
}

#[cfg(windows)]
fn is_reparse_point(meta: &fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;
    meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

#[cfg(not(windows))]
fn is_reparse_point(_: &fs::Metadata) -> bool {
    false
}

fn push_block<W: Write + Seek>(
    writer: &mut ArchiveWriter<W>,
    block: &[&Item],
    counter: &RefCell<Counter<'_>>,
) -> io::Result<()> {
    let entries = block
        .iter()
        .map(|item| ArchiveEntry::new_file(&item.name))
        .collect();
    let readers = block
        .iter()
        .map(|item| {
            let path = item
                .source
                .as_ref()
                .map(|s| s.0.clone())
                .unwrap_or_default();
            SourceReader::new(CountingFile {
                path,
                file: None,
                counter,
            })
        })
        .collect();
    writer
        .push_archive_entries(entries, readers)
        .map_err(to_io)?;
    Ok(())
}

/// The bytes read so far, and whom to tell.
struct Counter<'p> {
    done: u64,
    total: u64,
    reported: u64,
    progress: &'p mut dyn FnMut(u64, u64),
}

/// Opens its file on the first read, so a block of thousands holds one handle at a time.
struct CountingFile<'a, 'p> {
    path: PathBuf,
    file: Option<File>,
    counter: &'a RefCell<Counter<'p>>,
}

impl Read for CountingFile<'_, '_> {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        if self.file.is_none() {
            self.file = Some(File::open(&self.path)?);
        }
        let n = self.file.as_mut().map_or(Ok(0), |f| f.read(buf))?;
        if n == 0 {
            self.file = None;
        }
        let mut c = self.counter.borrow_mut();
        c.done += n as u64;
        if c.done - c.reported >= REPORT_EVERY {
            c.reported = c.done;
            let (done, total) = (c.done, c.total.max(c.done));
            (c.progress)(done, total);
        }
        Ok(n)
    }
}

/// How many bytes pass between two progress calls.
const REPORT_EVERY: u64 = 1 << 20;

fn invalid(message: String) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidInput, message)
}

fn to_io(e: sevenz_rust2::Error) -> io::Error {
    match e {
        sevenz_rust2::Error::Io(e, _) => e,
        other => io::Error::other(other.to_string()),
    }
}

/// Unpacks the archive `reader` into `dest`. `total` is the unpacked size the
/// progress counts up to. Returns the unpacked files' relative paths, with
/// '\\', in the archive's order.
pub fn extract(
    reader: impl Read + Seek,
    dest: &Path,
    total: u64,
    progress: &mut dyn FnMut(u64, u64) -> Control,
) -> Result<Vec<String>, ExtractError> {
    fs::create_dir_all(dest)?;
    let mut archive = ArchiveReader::new(reader, Password::empty())
        .map_err(|e| ExtractError::Archive(e.to_string()))?;
    let mut files = Vec::new();
    let mut done = 0u64;
    let mut stop = false;
    let mut failure: Option<ExtractError> = None;
    let mut buf = vec![0u8; COPY_BUFFER];

    let result = archive.for_each_entries_with_decision(|entry, data| {
        match unpack_entry(
            entry, data, dest, &mut buf, &mut done, total, &mut stop, progress,
        ) {
            Ok(Some(rel)) => files.push(rel),
            Ok(None) => {}
            Err(e) => {
                failure = Some(e);
                return Err(sevenz_rust2::Error::Other("unpacking ended".into()));
            }
        }
        // Between two entries: the place to stop.
        if stop || progress(done, total.max(done)) == Control::Stop {
            stop = true;
            return Ok(EntryDecision::Stop);
        }
        Ok(EntryDecision::Continue)
    });
    if let Some(e) = failure {
        return Err(e);
    }
    result.map_err(|e| match e {
        sevenz_rust2::Error::Io(e, _) => ExtractError::Io(e),
        other => ExtractError::Archive(other.to_string()),
    })?;
    if stop {
        return Err(ExtractError::Stopped);
    }
    Ok(files)
}

const COPY_BUFFER: usize = 256 << 10;

/// Writes one entry below `dest`. Returns a file's relative path ('\\'), None for a folder.
#[allow(clippy::too_many_arguments)]
fn unpack_entry(
    entry: &ArchiveEntry,
    data: &mut dyn Read,
    dest: &Path,
    buf: &mut [u8],
    done: &mut u64,
    total: u64,
    stop: &mut bool,
    progress: &mut dyn FnMut(u64, u64) -> Control,
) -> Result<Option<String>, ExtractError> {
    let name = entry.name();
    let rel = safe_relative(name).ok_or_else(|| ExtractError::UnsafeName(name.to_string()))?;
    // safe_relative's parts are plain names; checked again on the joined path.
    let target = dest.join(&rel);
    if !rel.components().all(|c| matches!(c, Component::Normal(_))) || !target.starts_with(dest) {
        return Err(ExtractError::UnsafeName(name.to_string()));
    }
    if entry.is_directory() {
        fs::create_dir_all(&target)?;
        return Ok(None);
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)?;
    }
    // create_new: an entry listed twice cannot overwrite the first.
    let mut out = BufWriter::with_capacity(IO_BUFFER, File::create_new(&target)?);
    loop {
        let n = data.read(buf)?;
        if n == 0 {
            break;
        }
        out.write_all(&buf[..n])?;
        *done += n as u64;
        // A stop asked for here takes effect once this file is whole.
        if progress(*done, total.max(*done)) == Control::Stop {
            *stop = true;
        }
    }
    out.flush()?;
    let parts: Vec<&str> = rel.iter().filter_map(|p| p.to_str()).collect();
    Ok(Some(parts.join("\\")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeMap;
    use std::fs::{self, File};

    /// Every file and folder below `root`: relative path → Some(bytes) or None for a folder.
    fn tree(root: &Path) -> BTreeMap<String, Option<Vec<u8>>> {
        fn walk(root: &Path, dir: &Path, out: &mut BTreeMap<String, Option<Vec<u8>>>) {
            for entry in fs::read_dir(dir).unwrap() {
                let path = entry.unwrap().path();
                let rel = path
                    .strip_prefix(root)
                    .unwrap()
                    .to_str()
                    .unwrap()
                    .to_string();
                if path.is_dir() {
                    out.insert(rel, None);
                    walk(root, &path, out);
                } else {
                    out.insert(rel, Some(fs::read(&path).unwrap()));
                }
            }
        }
        let mut out = BTreeMap::new();
        walk(root, root, &mut out);
        out
    }

    /// Bytes that do not compress to nothing.
    fn noise(len: usize, seed: u32) -> Vec<u8> {
        let mut x = seed.wrapping_mul(2_654_435_761).max(1);
        (0..len)
            .map(|_| {
                x ^= x << 13;
                x ^= x >> 17;
                x ^= x << 5;
                (x >> 24) as u8
            })
            .collect()
    }

    fn sample_tree(root: &Path) {
        fs::create_dir_all(root.join("boş klasör")).unwrap();
        fs::create_dir_all(root.join("a").join("b").join("c")).unwrap();
        fs::write(root.join("ödev ı.txt"), "Türkçe: çğıöşü İĞÜŞÖÇ").unwrap();
        fs::write(root.join("empty.bin"), b"").unwrap();
        fs::write(
            root.join("a").join("b").join("c").join("deep.bin"),
            noise(300_000, 1),
        )
        .unwrap();
        fs::write(root.join("a").join("text.txt"), "hello ".repeat(10_000)).unwrap();
    }

    #[test]
    fn packs_and_extracts_a_tree_byte_for_byte() {
        let tmp = tempfile::tempdir().unwrap();
        let src = tmp.path().join("src");
        sample_tree(&src);
        let archive = tmp.path().join("app.7z");
        let stats = pack_dir(&src, &archive, &mut |_, _| {}).unwrap();
        assert_eq!(stats.files, 4);
        assert_eq!(
            stats.bytes,
            fs::read(src.join("ödev ı.txt")).unwrap().len() as u64 + 300_000 + 60_000
        );
        assert_eq!(stats.packed, fs::metadata(&archive).unwrap().len());

        let dest = tmp.path().join("dest");
        let files = extract(
            File::open(&archive).unwrap(),
            &dest,
            stats.bytes,
            &mut |_, _| Control::Go,
        )
        .unwrap();
        assert_eq!(tree(&dest), tree(&src));
        let mut listed = files.clone();
        listed.sort();
        assert_eq!(
            listed,
            vec![
                "a\\b\\c\\deep.bin",
                "a\\text.txt",
                "empty.bin",
                "ödev ı.txt"
            ]
        );
    }

    #[test]
    fn packs_extra_files_at_the_root_and_refuses_a_clash() {
        let tmp = tempfile::tempdir().unwrap();
        let src = tmp.path().join("src");
        sample_tree(&src);
        let extra = tmp.path().join("u.exe");
        fs::write(&extra, b"MZ uninstaller").unwrap();
        let archive = tmp.path().join("app.7z");
        let stats = pack_tree(
            &src,
            &[("Uninstall Ö.exe", &extra)],
            &archive,
            &mut |_, _| {},
        )
        .unwrap();
        assert_eq!(stats.files, 5);
        let dest = tmp.path().join("dest");
        extract(
            File::open(&archive).unwrap(),
            &dest,
            stats.bytes,
            &mut |_, _| Control::Go,
        )
        .unwrap();
        assert_eq!(
            fs::read(dest.join("Uninstall Ö.exe")).unwrap(),
            b"MZ uninstaller"
        );

        let clash = pack_tree(
            &src,
            &[("EMPTY.BIN", &extra)],
            &tmp.path().join("x.7z"),
            &mut |_, _| {},
        );
        assert_eq!(clash.unwrap_err().kind(), io::ErrorKind::AlreadyExists);
    }

    #[test]
    fn refuses_unsafe_entry_names() {
        for name in [
            "..\\x",
            "../x",
            "a\\..\\..\\x",
            "C:\\x",
            "C:x",
            "\\\\s\\x",
            "\\x",
            "/x",
            "a:b",
            "x.txt:stream",
            "CON",
            "con",
            "con.txt",
            "a\\NUL\\b",
            "COM1",
            "lpt9.log",
            "x.",
            "x ",
            "a\\x.\\b",
            "",
            "a\\\\b",
            "a\\",
            ".",
            "a\\.\\b",
            "a*b",
            "a?b",
            "a\"b",
            "a<b",
            "a>b",
            "a|b",
            "a\u{1}b",
        ] {
            assert_eq!(safe_relative(name), None, "{name:?}");
        }
        assert_eq!(
            safe_relative("a/b\\c.txt"),
            Some(PathBuf::from("a").join("b").join("c.txt"))
        );
        assert_eq!(
            safe_relative("ödev ı.txt"),
            Some(PathBuf::from("ödev ı.txt"))
        );
        assert_eq!(
            safe_relative("CONSOLE.txt"),
            Some(PathBuf::from("CONSOLE.txt"))
        );
        assert_eq!(
            safe_relative(".gitignore"),
            Some(PathBuf::from(".gitignore"))
        );
        assert_eq!(safe_relative("COM10"), Some(PathBuf::from("COM10")));
    }

    #[test]
    fn extract_refuses_an_archive_with_an_unsafe_name() {
        let tmp = tempfile::tempdir().unwrap();
        let archive = tmp.path().join("evil.7z");
        {
            use sevenz_rust2::{ArchiveEntry, ArchiveWriter};
            let mut w = ArchiveWriter::create(&archive).unwrap();
            w.push_archive_entry(ArchiveEntry::new_file("ok.txt"), Some(&b"fine"[..]))
                .unwrap();
            w.push_archive_entry(ArchiveEntry::new_file("../evil.txt"), Some(&b"evil"[..]))
                .unwrap();
            w.finish().unwrap();
        }
        let dest = tmp.path().join("dest");
        let result = extract(File::open(&archive).unwrap(), &dest, 8, &mut |_, _| {
            Control::Go
        });
        assert!(
            matches!(result, Err(ExtractError::UnsafeName(ref n)) if n == "../evil.txt"),
            "{result:?}"
        );
        assert!(!tmp.path().join("evil.txt").exists());
    }

    #[test]
    fn progress_reaches_the_total() {
        let tmp = tempfile::tempdir().unwrap();
        let src = tmp.path().join("src");
        sample_tree(&src);
        let archive = tmp.path().join("app.7z");
        let mut calls = Vec::new();
        let stats = pack_dir(&src, &archive, &mut |done, total| calls.push((done, total))).unwrap();
        assert_eq!(calls.last(), Some(&(stats.bytes, stats.bytes)));
        assert!(
            calls.windows(2).all(|w| w[0].0 <= w[1].0),
            "packing progress only grows"
        );

        let mut calls = Vec::new();
        extract(
            File::open(&archive).unwrap(),
            &tmp.path().join("dest"),
            stats.bytes,
            &mut |done, total| {
                calls.push((done, total));
                Control::Go
            },
        )
        .unwrap();
        assert_eq!(calls.last(), Some(&(stats.bytes, stats.bytes)));
        assert!(
            calls.windows(2).all(|w| w[0].0 <= w[1].0),
            "unpacking progress only grows"
        );
    }

    #[test]
    fn stop_ends_between_files() {
        let tmp = tempfile::tempdir().unwrap();
        let src = tmp.path().join("src");
        fs::create_dir_all(&src).unwrap();
        // The first file takes several progress calls: a stop asked for in
        // its middle ends after it, not inside it.
        fs::write(src.join("1.bin"), noise(3_000_000, 1)).unwrap();
        fs::write(src.join("2.bin"), noise(1000, 2)).unwrap();
        fs::write(src.join("3.bin"), noise(1000, 3)).unwrap();
        let archive = tmp.path().join("app.7z");
        let stats = pack_dir(&src, &archive, &mut |_, _| {}).unwrap();

        let dest = tmp.path().join("dest");
        let mut calls = 0;
        let result = extract(
            File::open(&archive).unwrap(),
            &dest,
            stats.bytes,
            &mut |_, _| {
                calls += 1;
                Control::Stop
            },
        );
        assert!(matches!(result, Err(ExtractError::Stopped)), "{result:?}");
        assert!(calls >= 1);
        let got = tree(&dest);
        assert_eq!(got.len(), 1, "{:?}", got.keys().collect::<Vec<_>>());
        assert_eq!(got.get("1.bin"), Some(&Some(noise(3_000_000, 1))));
    }
}
