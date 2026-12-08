//! The installer's payload, appended to the stub exe (an overlay):
//!
//! ```text
//! stub | 0..7 zero bytes | sections | table | n: u32 | format: u32 | sha256 | MAGIC
//! table: n × { kind: u32, 0: u32, offset: u64, len: u64 }   (little endian)
//! ```
//!
//! The sections follow one another; the table names them with absolute file
//! offsets. The SHA-256 covers the sections, the table, `n` and `format`. The
//! padding makes the whole file a multiple of 8 bytes, so signing appends the
//! certificate table without padding it. A signed file has the certificate
//! table at its end: there the payload ends where the PE security directory
//! says the table starts.

use std::fmt;
use std::fs::{self, File};
use std::io::{self, BufReader, BufWriter, Read, Seek, SeekFrom, Write};
use std::os::windows::io::{AsRawHandle, FromRawHandle};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use sha2::{Digest, Sha256};
use windows::Win32::Foundation::HANDLE;
use windows::Win32::Storage::FileSystem::{
    FILE_FLAGS_AND_ATTRIBUTES, FILE_GENERIC_READ, FILE_SHARE_READ, ReOpenFile,
};

use crate::config::{ConfigError, ProductConfig};

/// The payload's last 8 bytes.
pub const MAGIC: [u8; 8] = *b"KDRNPAY1";

/// The payload format this code writes and reads.
pub const FORMAT: u32 = 1;

/// The marker a stub built with the `test-hooks` feature carries (kadran-setup
/// keeps the whole string, see its main.rs), with a `|` inside: a program that
/// only looks for it (kadran-pack, or a test binary) never contains the whole
/// marker itself. (Two separate halves are not enough: the linker placed them
/// side by side.)
const TEST_BUILD_MARKER_SPLIT: &str = "KADRAN-SETUP-TEST-HOOKS-|BUILD-DO-NOT-SHIP";

/// The marker a test-hooks stub carries.
pub fn test_build_marker() -> Vec<u8> {
    // Opaque to the optimiser, so the joined marker is never a constant.
    std::hint::black_box(TEST_BUILD_MARKER_SPLIT)
        .replace('|', "")
        .into_bytes()
}

/// Whether `exe` carries the test-hooks marker: such a stub is never packed
/// into an installer that ships.
pub fn is_test_build(exe: &[u8]) -> bool {
    let marker = test_build_marker();
    exe.windows(marker.len()).any(|w| w == marker.as_slice())
}

/// What a section holds. 3 is reserved (it was a WebView2 bootstrapper, which
/// is not shipped); an unknown kind is skipped when reading.
#[repr(u32)]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum SectionKind {
    /// The product config (JSON) with the version and installed size filled in.
    Config = 1,
    /// The program's files, a 7z archive.
    Archive = 2,
}

/// A section's place in the installer file.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Section {
    pub kind: SectionKind,
    /// From the start of the file.
    pub offset: u64,
    pub len: u64,
}

/// Why a payload could not be read or trusted.
#[derive(Debug)]
pub enum PayloadError {
    Io(io::Error),
    /// The payload's frame is damaged: a truncated or altered file.
    Malformed(&'static str),
    /// The SHA-256 differs: a damaged download.
    Mismatch,
    /// The payload holds no section of this kind.
    MissingSection(SectionKind),
    /// The config section is not a valid product config.
    Config(ConfigError),
}

impl fmt::Display for PayloadError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PayloadError::Io(e) => write!(f, "payload: {e}"),
            PayloadError::Malformed(why) => write!(f, "payload: damaged: {why}"),
            PayloadError::Mismatch => write!(f, "payload: SHA-256 mismatch"),
            PayloadError::MissingSection(kind) => write!(f, "payload: no {kind:?} section"),
            PayloadError::Config(e) => write!(f, "payload: {e}"),
        }
    }
}

impl std::error::Error for PayloadError {}

impl From<io::Error> for PayloadError {
    fn from(e: io::Error) -> Self {
        PayloadError::Io(e)
    }
}

/// Writes `stub` followed by `sections` (in that order) to `out`.
/// The file is written beside `out` and renamed into place, so `out` is
/// either the whole installer or untouched. A signed stub is refused: the
/// finished installer is what gets signed.
pub fn write_installer(
    stub: &Path,
    sections: &[(SectionKind, &Path)],
    out: &Path,
) -> io::Result<()> {
    if sections.len() > MAX_SECTIONS {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "too many sections",
        ));
    }
    let stub_len = fs::metadata(stub)?.len();
    {
        let mut file = File::open(stub)?;
        if certificate_table(&mut file, stub_len)?.is_some() {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "the stub is signed: sign the finished installer instead",
            ));
        }
    }
    let lens = sections
        .iter()
        .map(|(_, path)| fs::metadata(path).map(|m| m.len()))
        .collect::<io::Result<Vec<_>>>()?;
    let body: u64 = lens.iter().sum();
    let trailer = trailer_len(sections.len() as u64);
    let padding = (8 - (stub_len + body + trailer) % 8) % 8;

    let name = out
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let partial = out.with_file_name(format!(".{name}.{}.partial", std::process::id()));
    let result = (|| -> io::Result<()> {
        let mut w = BufWriter::with_capacity(BUFFER, File::create(&partial)?);
        io::copy(&mut File::open(stub)?, &mut w)?;
        w.write_all(&vec![0u8; padding as usize])?;
        let mut hasher = Sha256::new();
        let mut offset = stub_len + padding;
        let mut table = Vec::with_capacity(sections.len() * ENTRY);
        let mut buf = vec![0u8; BUFFER];
        for ((kind, path), len) in sections.iter().zip(&lens) {
            let mut file = File::open(path)?;
            let mut left = *len;
            while left > 0 {
                let n = file.read(&mut buf[..BUFFER.min(left as usize)])?;
                if n == 0 {
                    return Err(io::Error::new(
                        io::ErrorKind::UnexpectedEof,
                        "a section shrank while packing",
                    ));
                }
                hasher.update(&buf[..n]);
                w.write_all(&buf[..n])?;
                left -= n as u64;
            }
            table.extend_from_slice(&(*kind as u32).to_le_bytes());
            table.extend_from_slice(&0u32.to_le_bytes());
            table.extend_from_slice(&offset.to_le_bytes());
            table.extend_from_slice(&len.to_le_bytes());
            offset += len;
        }
        table.extend_from_slice(&(sections.len() as u32).to_le_bytes());
        table.extend_from_slice(&FORMAT.to_le_bytes());
        hasher.update(&table);
        w.write_all(&table)?;
        w.write_all(&hasher.finalize())?;
        w.write_all(&MAGIC)?;
        let file = w.into_inner().map_err(|e| e.into_error())?;
        file.sync_all()?;
        drop(file);
        fs::rename(&partial, out)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&partial);
    }
    result
}

/// At most this many sections: a damaged count cannot make the reader allocate much.
const MAX_SECTIONS: usize = 64;
/// One table entry: kind, 0, offset, len.
const ENTRY: usize = 24;
const BUFFER: usize = 1 << 20;

/// The table, `n`, `format`, the SHA-256 and MAGIC.
fn trailer_len(n: u64) -> u64 {
    n * ENTRY as u64 + 4 + 4 + 32 + 8
}

/// Where a PE file's certificate table starts and how long it is, as its
/// security directory says. None for a file that is not a PE or not signed.
fn certificate_table(file: &mut File, len: u64) -> io::Result<Option<(u64, u64)>> {
    let mut head = vec![0u8; HEADER.min(len) as usize];
    file.seek(SeekFrom::Start(0))?;
    file.read_exact(&mut head)?;
    let u16_at = |at: usize| {
        head.get(at..at + 2)
            .map(|b| u16::from_le_bytes([b[0], b[1]]))
    };
    let u32_at = |at: usize| {
        head.get(at..at + 4)
            .map(|b| u32::from_le_bytes([b[0], b[1], b[2], b[3]]))
    };
    if head.get(0..2) != Some(b"MZ") {
        return Ok(None);
    }
    let Some(pe) = u32_at(0x3c).map(|v| v as usize) else {
        return Ok(None);
    };
    if head.get(pe..pe + 4) != Some(b"PE\0\0") {
        return Ok(None);
    }
    let optional = pe + 24;
    let (count_at, dirs_at) = match u16_at(optional) {
        Some(0x10b) => (optional + 92, optional + 96),
        Some(0x20b) => (optional + 108, optional + 112),
        _ => return Ok(None),
    };
    const SECURITY: usize = 4;
    match u32_at(count_at) {
        Some(count) if count as usize > SECURITY => {}
        _ => return Ok(None),
    }
    let entry = dirs_at + SECURITY * 8;
    let (Some(offset), Some(size)) = (u32_at(entry), u32_at(entry + 4)) else {
        return Ok(None);
    };
    if offset == 0 || size == 0 {
        return Ok(None);
    }
    Ok(Some((offset as u64, size as u64)))
}

/// The PE headers the reader looks at lie in the file's first 4 KiB.
const HEADER: u64 = 4096;

/// A payload found in an installer file.
#[derive(Debug)]
pub struct Payload {
    exe: PathBuf,
    /// Set by [`open_payload_held`]: every read goes through a new handle to
    /// this open file, never through `exe`'s path.
    held: Option<Arc<File>>,
    sections: Vec<Section>,
    /// The bytes the SHA-256 covers: [start, end).
    hashed: (u64, u64),
    sha256: [u8; 32],
}

/// The payload of `exe`. None: a stub without one (the uninstaller).
pub fn open_payload(exe: &Path) -> Result<Option<Payload>, PayloadError> {
    read_frame(File::open(exe)?, exe, None)
}

/// The payload of the open file `held` (whose path is `exe`): the frame, the
/// hash and the sections are all read through new handles to that same file
/// ([`reopen`]), so they stay its bytes whatever `exe`'s path names later.
pub fn open_payload_held(held: Arc<File>, exe: &Path) -> Result<Option<Payload>, PayloadError> {
    read_frame(reopen(&held)?, exe, Some(held))
}

/// A new handle, with its own file position, to the file `file` has open
/// (ReOpenFile: the same file object on disk, never looked up by name).
pub fn reopen(file: &File) -> io::Result<File> {
    // SAFETY: `file`'s handle is live for the call; the new handle is owned below.
    unsafe {
        let handle = ReOpenFile(
            HANDLE(file.as_raw_handle()),
            FILE_GENERIC_READ.0,
            FILE_SHARE_READ,
            FILE_FLAGS_AND_ATTRIBUTES(0),
        )
        .map_err(io::Error::from)?;
        Ok(File::from_raw_handle(handle.0))
    }
}

fn read_frame(
    mut file: File,
    exe: &Path,
    held: Option<Arc<File>>,
) -> Result<Option<Payload>, PayloadError> {
    let len = file.metadata()?.len();
    let end = match certificate_table(&mut file, len)? {
        // Signing appends the table at the end; one said to run past it is a cut-off file.
        Some((offset, size)) => match offset.checked_add(size) {
            Some(table_end) if table_end <= len => offset,
            _ => {
                return Err(PayloadError::Malformed(
                    "the certificate table runs past the end",
                ));
            }
        },
        None => len,
    };
    if end < MAGIC.len() as u64 {
        return Ok(None);
    }
    let mut magic = [0u8; 8];
    file.seek(SeekFrom::Start(end - 8))?;
    file.read_exact(&mut magic)?;
    if magic != MAGIC {
        return Ok(None);
    }
    if end < trailer_len(0) {
        return Err(PayloadError::Malformed("too short for a payload"));
    }
    let mut tail = [0u8; 48];
    file.seek(SeekFrom::Start(end - 48))?;
    file.read_exact(&mut tail)?;
    let n = u32::from_le_bytes(tail[0..4].try_into().unwrap()) as usize;
    let format = u32::from_le_bytes(tail[4..8].try_into().unwrap());
    let sha256: [u8; 32] = tail[8..40].try_into().unwrap();
    if format != FORMAT {
        return Err(PayloadError::Malformed("an unknown payload format"));
    }
    if n > MAX_SECTIONS || end < trailer_len(n as u64) {
        return Err(PayloadError::Malformed("a bad section count"));
    }
    let table_start = end - trailer_len(n as u64);
    let mut table = vec![0u8; n * ENTRY];
    file.seek(SeekFrom::Start(table_start))?;
    file.read_exact(&mut table)?;

    let entries: Vec<(u32, u32, u64, u64)> = table
        .as_chunks::<ENTRY>()
        .0
        .iter()
        .map(|e| {
            (
                u32::from_le_bytes(e[0..4].try_into().unwrap()),
                u32::from_le_bytes(e[4..8].try_into().unwrap()),
                u64::from_le_bytes(e[8..16].try_into().unwrap()),
                u64::from_le_bytes(e[16..24].try_into().unwrap()),
            )
        })
        .collect();
    // The sections follow one another and end where the table starts.
    let body = entries.iter().try_fold(0u64, |sum, e| sum.checked_add(e.3));
    let start = match body {
        Some(body) if body <= table_start => table_start - body,
        _ => return Err(PayloadError::Malformed("sections longer than the file")),
    };
    let mut at = start;
    let mut sections = Vec::with_capacity(n);
    for (kind, zero, offset, len) in entries {
        if zero != 0 || offset != at {
            return Err(PayloadError::Malformed("a section out of place"));
        }
        at += len;
        let kind = match kind {
            1 => SectionKind::Config,
            2 => SectionKind::Archive,
            _ => continue,
        };
        if sections.iter().any(|s: &Section| s.kind == kind) {
            return Err(PayloadError::Malformed("a section listed twice"));
        }
        sections.push(Section { kind, offset, len });
    }
    Ok(Some(Payload {
        exe: exe.to_path_buf(),
        held,
        sections,
        hashed: (start, end - 40),
        sha256,
    }))
}

impl Payload {
    /// The installer file.
    pub fn exe(&self) -> &Path {
        &self.exe
    }

    /// Read only through a held file ([`open_payload_held`]), never by its path.
    pub fn is_held(&self) -> bool {
        self.held.is_some()
    }

    /// A new handle to the installer file: through the held file when there
    /// is one, else by its path.
    fn open_file(&self) -> io::Result<File> {
        match &self.held {
            Some(held) => reopen(held),
            None => File::open(&self.exe),
        }
    }

    /// The sections, in file order.
    pub fn sections(&self) -> &[Section] {
        &self.sections
    }

    /// Checks the SHA-256. `progress(done, total)` counts the bytes read.
    pub fn verify(&self, progress: &mut dyn FnMut(u64, u64)) -> Result<(), PayloadError> {
        let (start, end) = self.hashed;
        let total = end - start;
        let mut file = self.open_file()?;
        file.seek(SeekFrom::Start(start))?;
        let mut hasher = Sha256::new();
        let mut buf = vec![0u8; BUFFER];
        let mut done = 0u64;
        while done < total {
            let want = BUFFER.min((total - done) as usize);
            file.read_exact(&mut buf[..want])?;
            hasher.update(&buf[..want]);
            done += want as u64;
            progress(done, total);
        }
        if total == 0 {
            progress(0, 0);
        }
        if hasher.finalize().as_slice() == self.sha256 {
            Ok(())
        } else {
            Err(PayloadError::Mismatch)
        }
    }

    /// The product config in the payload.
    pub fn config(&self) -> Result<ProductConfig, PayloadError> {
        let mut reader = self
            .section(SectionKind::Config)?
            .ok_or(PayloadError::MissingSection(SectionKind::Config))?;
        if reader.len() > MAX_CONFIG {
            return Err(PayloadError::Malformed("the config is too long"));
        }
        let mut json = String::new();
        reader
            .read_to_string(&mut json)
            .map_err(|e| PayloadError::Config(ConfigError::Json(e.to_string())))?;
        ProductConfig::parse(&json).map_err(PayloadError::Config)
    }

    /// A reader of the section of `kind`, or None if there is none.
    pub fn section(&self, kind: SectionKind) -> Result<Option<SectionReader>, PayloadError> {
        let Some(section) = self.sections.iter().find(|s| s.kind == kind) else {
            return Ok(None);
        };
        let mut file = self.open_file()?;
        file.seek(SeekFrom::Start(section.offset))?;
        Ok(Some(SectionReader {
            inner: BufReader::with_capacity(BUFFER, file),
            start: section.offset,
            len: section.len,
            pos: 0,
        }))
    }
}

/// A config longer than this is not one.
const MAX_CONFIG: u64 = 1 << 20;

/// Reads one section of the installer file, as if it were a file of its own.
#[derive(Debug)]
pub struct SectionReader {
    inner: BufReader<File>,
    start: u64,
    len: u64,
    pos: u64,
}

impl SectionReader {
    /// The section's length.
    pub fn len(&self) -> u64 {
        self.len
    }

    pub fn is_empty(&self) -> bool {
        self.len == 0
    }
}

impl Read for SectionReader {
    fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
        let left = self.len.saturating_sub(self.pos);
        let want = (buf.len() as u64).min(left) as usize;
        if want == 0 {
            return Ok(0);
        }
        let n = self.inner.read(&mut buf[..want])?;
        self.pos += n as u64;
        Ok(n)
    }
}

impl Seek for SectionReader {
    fn seek(&mut self, to: SeekFrom) -> io::Result<u64> {
        let target = match to {
            SeekFrom::Start(p) => Some(p as i128),
            SeekFrom::End(d) => Some(self.len as i128 + d as i128),
            SeekFrom::Current(d) => Some(self.pos as i128 + d as i128),
        };
        let target = match target {
            Some(t) if (0..=u64::MAX as i128).contains(&t) => t as u64,
            _ => {
                return Err(io::Error::new(
                    io::ErrorKind::InvalidInput,
                    "seek before the section's start",
                ));
            }
        };
        // Moving inside the buffer keeps it; BufReader::seek would drop it.
        let delta = target as i128 - self.pos as i128;
        if let Ok(delta) = i64::try_from(delta) {
            self.inner.seek_relative(delta)?;
        } else {
            self.inner
                .seek(SeekFrom::Start(self.start.saturating_add(target)))?;
        }
        self.pos = target;
        Ok(target)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const KADRAN_PDF: &str = include_str!("../../products/kadran-pdf.json");

    #[test]
    fn a_test_build_is_known_by_its_whole_marker() {
        let marker = test_build_marker();
        assert_eq!(marker, b"KADRAN-SETUP-TEST-HOOKS-BUILD-DO-NOT-SHIP");
        let mut exe = fake_pe(0x400);
        assert!(!is_test_build(&exe));
        // The split form, as this crate keeps it, is not the marker.
        exe.extend_from_slice(TEST_BUILD_MARKER_SPLIT.as_bytes());
        assert!(!is_test_build(&exe));
        exe.extend_from_slice(&marker);
        exe.extend_from_slice(&[0u8; 9]);
        assert!(is_test_build(&exe));
        assert!(is_test_build(&marker));
        assert!(!is_test_build(&marker[1..]));
    }

    /// Where the fake PE's security directory entry (offset u32, size u32) is.
    const SECURITY_DIR: usize = 0x98 + 112 + 4 * 8;

    /// The smallest PE32+ header the reader looks at, padded to `len` bytes.
    fn fake_pe(len: usize) -> Vec<u8> {
        let mut b = vec![0u8; len.max(0x200)];
        b[0..2].copy_from_slice(b"MZ");
        b[0x3c..0x40].copy_from_slice(&0x80u32.to_le_bytes());
        b[0x80..0x84].copy_from_slice(b"PE\0\0");
        b[0x84..0x86].copy_from_slice(&0x8664u16.to_le_bytes());
        b[0x84 + 16..0x84 + 18].copy_from_slice(&240u16.to_le_bytes());
        b[0x98..0x9a].copy_from_slice(&0x20bu16.to_le_bytes());
        b[0x98 + 108..0x98 + 112].copy_from_slice(&16u32.to_le_bytes());
        for (i, x) in b.iter_mut().enumerate().skip(0x200) {
            *x = (i % 251) as u8;
        }
        b
    }

    struct Fixture {
        dir: tempfile::TempDir,
        stub: PathBuf,
        config: PathBuf,
        archive: PathBuf,
        out: PathBuf,
    }

    fn fixture(stub_len: usize, archive_len: usize) -> Fixture {
        let dir = tempfile::tempdir().unwrap();
        let stub = dir.path().join("stub ö.exe");
        fs::write(&stub, fake_pe(stub_len)).unwrap();
        let config = dir.path().join("config.json");
        fs::write(&config, KADRAN_PDF).unwrap();
        let archive = dir.path().join("app.7z");
        fs::write(
            &archive,
            (0..archive_len)
                .map(|i| (i * 7 % 256) as u8)
                .collect::<Vec<_>>(),
        )
        .unwrap();
        let out = dir.path().join("setup ı.exe");
        Fixture {
            dir,
            stub,
            config,
            archive,
            out,
        }
    }

    fn write(f: &Fixture) {
        write_installer(
            &f.stub,
            &[
                (SectionKind::Config, &f.config),
                (SectionKind::Archive, &f.archive),
            ],
            &f.out,
        )
        .unwrap();
    }

    fn read_all(mut r: impl Read) -> Vec<u8> {
        let mut v = Vec::new();
        r.read_to_end(&mut v).unwrap();
        v
    }

    #[test]
    fn a_held_payload_is_read_through_its_handle_never_its_path() {
        use std::os::windows::fs::OpenOptionsExt;
        let f = fixture(0x400, 50_000);
        write(&f);
        let original = fs::read(&f.out).unwrap();
        // Held as the elevated setup holds its exe, plus delete sharing so
        // this test can move the file away from under it.
        let held = fs::OpenOptions::new()
            .read(true)
            .share_mode(FILE_SHARE_READ.0 | 0x4)
            .open(&f.out)
            .unwrap();
        let p = open_payload_held(Arc::new(held), &f.out)
            .unwrap()
            .expect("a payload");
        assert!(p.is_held());
        assert!(!open_payload(&f.out).unwrap().unwrap().is_held());

        // Another, self-consistent installer now has the path.
        fs::rename(&f.out, f.dir.path().join("moved away.exe")).unwrap();
        fs::write(&f.archive, vec![0xAB; 50_000]).unwrap();
        write(&f);
        assert_ne!(fs::read(&f.out).unwrap(), original);
        assert!(
            open_payload(&f.out)
                .unwrap()
                .unwrap()
                .verify(&mut |_, _| {})
                .is_ok()
        );

        // The held payload still verifies and reads the original's bytes.
        p.verify(&mut |_, _| {}).unwrap();
        let archive = read_all(p.section(SectionKind::Archive).unwrap().unwrap());
        assert_eq!(
            archive,
            (0..50_000).map(|i| (i * 7 % 256) as u8).collect::<Vec<_>>()
        );
        assert_eq!(p.config().unwrap().id, "com.kadran.pdf");
    }

    #[test]
    fn round_trips_sections_through_a_stub() {
        let f = fixture(0x400, 100_000);
        write(&f);
        let p = open_payload(&f.out).unwrap().expect("a payload");
        assert_eq!(p.exe(), f.out.as_path());
        let kinds: Vec<_> = p.sections().iter().map(|s| (s.kind, s.len)).collect();
        assert_eq!(
            kinds,
            vec![
                (SectionKind::Config, KADRAN_PDF.len() as u64),
                (SectionKind::Archive, 100_000)
            ]
        );
        assert!(p.sections()[0].offset >= 0x400);

        let mut calls = Vec::new();
        p.verify(&mut |done, total| calls.push((done, total)))
            .unwrap();
        let (done, total) = *calls.last().unwrap();
        assert_eq!(done, total);
        assert!(total > 100_000);

        assert_eq!(
            p.config().unwrap(),
            ProductConfig::parse(KADRAN_PDF).unwrap()
        );
        let archive = fs::read(&f.archive).unwrap();
        let mut r = p.section(SectionKind::Archive).unwrap().unwrap();
        assert_eq!(r.len(), 100_000);
        assert_eq!(read_all(&mut r), archive);
        assert_eq!(r.seek(SeekFrom::Start(10)).unwrap(), 10);
        let mut two = [0u8; 2];
        r.read_exact(&mut two).unwrap();
        assert_eq!(two, archive[10..12]);
        assert_eq!(r.seek(SeekFrom::End(-3)).unwrap(), 99_997);
        assert_eq!(read_all(&mut r), archive[99_997..]);
        assert_eq!(r.seek(SeekFrom::Current(-5)).unwrap(), 99_995);
        assert!(r.seek(SeekFrom::Current(-100_000)).is_err());
        // The stub is untouched in front of the payload.
        assert_eq!(fs::read(&f.out).unwrap()[..0x400], fake_pe(0x400)[..]);
    }

    #[test]
    fn a_missing_section_is_none() {
        let f = fixture(0x200, 10);
        write_installer(&f.stub, &[(SectionKind::Archive, &f.archive)], &f.out).unwrap();
        let p = open_payload(&f.out).unwrap().unwrap();
        assert!(p.section(SectionKind::Config).unwrap().is_none());
        assert!(matches!(
            p.config(),
            Err(PayloadError::MissingSection(SectionKind::Config))
        ));
        p.verify(&mut |_, _| {}).unwrap();
    }

    #[test]
    fn a_plain_stub_has_no_payload() {
        let f = fixture(0x400, 10);
        assert!(open_payload(&f.stub).unwrap().is_none());
        let other = f.dir.path().join("text.txt");
        fs::write(&other, "not an exe at all").unwrap();
        assert!(open_payload(&other).unwrap().is_none());
        let empty = f.dir.path().join("empty");
        fs::write(&empty, b"").unwrap();
        assert!(open_payload(&empty).unwrap().is_none());
        assert!(matches!(
            open_payload(&f.dir.path().join("missing")),
            Err(PayloadError::Io(_))
        ));
    }

    #[test]
    fn finds_the_payload_before_a_certificate_table() {
        let f = fixture(0x400, 5000);
        write(&f);
        // What signing does: append a certificate table and point the PE
        // security directory at it.
        let mut bytes = fs::read(&f.out).unwrap();
        let table_at = bytes.len() as u32;
        let cert = [
            0x10u8, 0, 0, 0, 0, 2, 2, 0, 0xde, 0xad, 0xbe, 0xef, 0, 0, 0, 0,
        ];
        bytes.extend_from_slice(&cert);
        bytes[SECURITY_DIR..SECURITY_DIR + 4].copy_from_slice(&table_at.to_le_bytes());
        bytes[SECURITY_DIR + 4..SECURITY_DIR + 8]
            .copy_from_slice(&(cert.len() as u32).to_le_bytes());
        let signed = f.dir.path().join("signed.exe");
        fs::write(&signed, &bytes).unwrap();

        let p = open_payload(&signed)
            .unwrap()
            .expect("the payload before the certificate table");
        p.verify(&mut |_, _| {}).unwrap();
        assert_eq!(p.config().unwrap().id, "com.kadran.pdf");
        assert_eq!(
            read_all(p.section(SectionKind::Archive).unwrap().unwrap()),
            fs::read(&f.archive).unwrap()
        );

        // A signed stub without a payload (the uninstaller) has none.
        let mut stub = fake_pe(0x400);
        stub[SECURITY_DIR..SECURITY_DIR + 4].copy_from_slice(&0x400u32.to_le_bytes());
        stub[SECURITY_DIR + 4..SECURITY_DIR + 8]
            .copy_from_slice(&(cert.len() as u32).to_le_bytes());
        stub.extend_from_slice(&cert);
        let signed_stub = f.dir.path().join("signed-stub.exe");
        fs::write(&signed_stub, &stub).unwrap();
        assert!(open_payload(&signed_stub).unwrap().is_none());
        // Signing comes after packing: a signed stub is refused.
        let refused = write_installer(
            &signed_stub,
            &[(SectionKind::Config, &f.config)],
            &f.dir.path().join("x.exe"),
        );
        assert_eq!(refused.unwrap_err().kind(), io::ErrorKind::InvalidInput);

        // A certificate table said to run past the end: a truncated file.
        bytes.truncate(bytes.len() - 4);
        fs::write(&signed, &bytes).unwrap();
        assert!(matches!(
            open_payload(&signed),
            Err(PayloadError::Malformed(_))
        ));
    }

    #[test]
    fn a_flipped_byte_fails_verification() {
        let f = fixture(0x400, 5000);
        write(&f);
        let original = fs::read(&f.out).unwrap();
        let p = open_payload(&f.out).unwrap().unwrap();
        let archive_at = p.sections()[1].offset as usize;
        let config_at = p.sections()[0].offset as usize;
        drop(p);
        for at in [archive_at + 2500, config_at, original.len() - 20] {
            let mut bytes = original.clone();
            bytes[at] ^= 0x01;
            fs::write(&f.out, &bytes).unwrap();
            match open_payload(&f.out) {
                Ok(Some(p)) => assert!(
                    matches!(p.verify(&mut |_, _| {}), Err(PayloadError::Mismatch)),
                    "at {at}"
                ),
                Err(PayloadError::Malformed(_)) => {}
                other => panic!("at {at}: {other:?}"),
            }
        }
        // A flip inside the table moves a section: refused before hashing.
        let mut bytes = original.clone();
        let table_at = original.len() - 8 - 32 - 8 - 2 * 24;
        bytes[table_at + 8] ^= 0x01;
        fs::write(&f.out, &bytes).unwrap();
        assert!(matches!(
            open_payload(&f.out),
            Err(PayloadError::Malformed(_))
        ));
        // A file cut short loses its MAGIC: no payload.
        fs::write(&f.out, &original[..original.len() - 100]).unwrap();
        assert!(open_payload(&f.out).unwrap().is_none());
    }

    #[test]
    fn final_length_is_a_multiple_of_eight() {
        for stub_len in 0x200..0x208 {
            for archive_len in [0, 1, 7, 8, 13] {
                let f = fixture(stub_len, archive_len);
                write(&f);
                let len = fs::metadata(&f.out).unwrap().len();
                assert_eq!(len % 8, 0, "stub {stub_len}, archive {archive_len}");
                let p = open_payload(&f.out).unwrap().unwrap();
                p.verify(&mut |_, _| {}).unwrap();
                assert_eq!(
                    read_all(p.section(SectionKind::Archive).unwrap().unwrap()).len(),
                    archive_len
                );
            }
        }
    }
}
