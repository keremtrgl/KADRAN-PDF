//! File operations that may need a second try.

use std::io;
use std::path::Path;
use std::time::Duration;

pub trait FsOps {
    fn rename(&self, from: &Path, to: &Path) -> io::Result<()>;
}

/// The real file system.
#[derive(Clone, Copy, Debug, Default)]
pub struct RealFs;

impl FsOps for RealFs {
    fn rename(&self, from: &Path, to: &Path) -> io::Result<()> {
        std::fs::rename(from, to)
    }
}

/// The waits before each retry: five retries after the first attempt.
pub const RETRY_DELAYS: [Duration; 5] = [
    Duration::from_millis(200),
    Duration::from_millis(400),
    Duration::from_millis(800),
    Duration::from_millis(1600),
    Duration::from_millis(3200),
];

const ERROR_ACCESS_DENIED: i32 = 5;
const ERROR_SHARING_VIOLATION: i32 = 32;
const ERROR_LOCK_VIOLATION: i32 = 33;

/// A file held open for a moment (an antivirus scan, the search indexer, an
/// exe that is just exiting) gives one of these; anything else is final.
fn is_transient(e: &io::Error) -> bool {
    match e.raw_os_error() {
        Some(code) => matches!(
            code,
            ERROR_ACCESS_DENIED | ERROR_SHARING_VIOLATION | ERROR_LOCK_VIOLATION
        ),
        None => e.kind() == io::ErrorKind::PermissionDenied,
    }
}

/// Renames, retrying access and sharing errors after 200, 400, 800, 1600
/// and 3200 ms. Other errors return at once.
pub fn rename_with_retry(fs: &dyn FsOps, from: &Path, to: &Path) -> io::Result<()> {
    rename_with_retry_delays(fs, from, to, &RETRY_DELAYS)
}

/// [`rename_with_retry`] with the waits given (tests pass short ones).
pub fn rename_with_retry_delays(
    fs: &dyn FsOps,
    from: &Path,
    to: &Path,
    delays: &[Duration],
) -> io::Result<()> {
    let mut delays = delays.iter();
    loop {
        match fs.rename(from, to) {
            Ok(()) => return Ok(()),
            Err(e) if is_transient(&e) => match delays.next() {
                Some(d) => std::thread::sleep(*d),
                None => return Err(e),
            },
            Err(e) => return Err(e),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;
    use std::path::PathBuf;

    /// Fails with the queued errors, then succeeds.
    struct Flaky {
        errors: RefCell<Vec<io::Error>>,
        calls: RefCell<Vec<(PathBuf, PathBuf)>>,
    }

    impl Flaky {
        fn new(errors: Vec<io::Error>) -> Self {
            Self {
                errors: RefCell::new(errors.into_iter().rev().collect()),
                calls: RefCell::new(Vec::new()),
            }
        }
        fn calls(&self) -> usize {
            self.calls.borrow().len()
        }
    }

    impl FsOps for Flaky {
        fn rename(&self, from: &Path, to: &Path) -> io::Result<()> {
            self.calls
                .borrow_mut()
                .push((from.to_path_buf(), to.to_path_buf()));
            match self.errors.borrow_mut().pop() {
                Some(e) => Err(e),
                None => Ok(()),
            }
        }
    }

    fn os(code: i32) -> io::Error {
        io::Error::from_raw_os_error(code)
    }

    const SHORT: [Duration; 5] = [Duration::from_millis(1); 5];

    #[test]
    fn rename_with_retry_retries_sharing_errors_only() {
        let (a, b) = (Path::new("a"), Path::new("b"));

        // Sharing, lock and access errors are retried until it works.
        let fs = Flaky::new(vec![os(32), os(33), os(5)]);
        rename_with_retry_delays(&fs, a, b, &SHORT).unwrap();
        assert_eq!(fs.calls(), 4);
        assert!(fs.calls.borrow().iter().all(|(f, t)| f == a && t == b));

        // A missing file is final: one attempt.
        let fs = Flaky::new(vec![os(2)]);
        let err = rename_with_retry_delays(&fs, a, b, &SHORT).unwrap_err();
        assert_eq!(err.raw_os_error(), Some(2));
        assert_eq!(fs.calls(), 1);

        // A file that stays locked: the first try plus one per delay.
        let fs = Flaky::new((0..10).map(|_| os(32)).collect());
        let err = rename_with_retry_delays(&fs, a, b, &SHORT).unwrap_err();
        assert_eq!(err.raw_os_error(), Some(32));
        assert_eq!(fs.calls(), 6);

        // A non-OS permission error counts too; another kind does not.
        let fs = Flaky::new(vec![io::Error::from(io::ErrorKind::PermissionDenied)]);
        rename_with_retry_delays(&fs, a, b, &SHORT).unwrap();
        assert_eq!(fs.calls(), 2);
        let fs = Flaky::new(vec![io::Error::from(io::ErrorKind::AlreadyExists)]);
        assert!(rename_with_retry_delays(&fs, a, b, &SHORT).is_err());
        assert_eq!(fs.calls(), 1);
    }

    #[test]
    fn the_real_delays_are_the_planned_ones() {
        let ms: Vec<u128> = RETRY_DELAYS.iter().map(|d| d.as_millis()).collect();
        assert_eq!(ms, vec![200, 400, 800, 1600, 3200]);
    }

    #[test]
    fn real_fs_renames() {
        let root = tempfile::tempdir().unwrap();
        let from = root.path().join("ö.txt");
        let to = root.path().join("ı.txt");
        std::fs::write(&from, b"x").unwrap();
        rename_with_retry(&RealFs, &from, &to).unwrap();
        assert!(!from.exists());
        assert_eq!(std::fs::read(&to).unwrap(), b"x");
    }
}
