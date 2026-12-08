//! Free disk space.

use std::io;
use std::path::Path;

use windows::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;
use windows::core::HSTRING;

/// Bytes free for this user on the volume of `path`. `path` need not exist:
/// its nearest existing parent folder is asked (the install folder is
/// usually created later).
pub fn free_bytes(path: &Path) -> io::Result<u64> {
    let abs = std::path::absolute(path)?;
    let existing = abs.ancestors().find(|p| p.is_dir()).ok_or_else(|| {
        io::Error::new(
            io::ErrorKind::NotFound,
            format!("no existing folder above {}", path.display()),
        )
    })?;
    let mut free = 0u64;
    // SAFETY: the out pointer is valid for the call; the string is NUL-terminated.
    unsafe {
        GetDiskFreeSpaceExW(
            &HSTRING::from(existing.as_os_str()),
            Some(&mut free),
            None,
            None,
        )
        .map_err(io::Error::from)?;
    }
    Ok(free)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn free_bytes_of_a_missing_folder_uses_its_nearest_parent() {
        let root = tempfile::tempdir().unwrap();
        let missing = root.path().join("a").join("b ö ı").join("c");
        assert!(!missing.exists());
        let of_missing = free_bytes(&missing).unwrap();
        let of_root = free_bytes(root.path()).unwrap();
        assert!(of_missing > 0);
        // Same volume; other programs may write in between, so allow slack.
        let diff = of_missing.abs_diff(of_root);
        assert!(diff < 512 * 1024 * 1024, "{of_missing} vs {of_root}");
        assert!(!missing.exists(), "nothing was created");
        assert!(!root.path().join("a").exists());
    }

    #[test]
    fn free_bytes_of_a_drive_that_does_not_exist_is_an_error() {
        // No ancestor of a path on a missing drive exists.
        let letter = ('D'..='Z')
            .rev()
            .find(|c| !Path::new(&format!("{c}:\\")).exists());
        if let Some(c) = letter {
            assert!(free_bytes(Path::new(&format!("{c}:\\x\\y"))).is_err());
        }
    }
}
