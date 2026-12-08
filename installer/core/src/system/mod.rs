//! The installer's view of Windows: registry, known folders, shortcuts,
//! processes, disk space, file renames and the clock. Each part is a trait
//! with a real implementation and a fake, so the engine can be tested
//! without touching the machine.

pub mod clock;
pub mod disk;
pub mod fsops;
pub mod paths;
pub mod processes;
pub mod registry;
pub mod security;
pub mod shortcuts;

pub use clock::{Clock, DateTime, FixedClock, SystemClock};
pub use disk::free_bytes;
pub use fsops::{FsOps, RealFs, rename_with_retry, rename_with_retry_delays};
pub use paths::{KnownPaths, expand};
pub use processes::{FakeProcess, FakeProcesses, Processes, WinProcesses};
pub use registry::{Hive, MemRegistry, RegValue, Registry, WinRegistry};
pub use security::{
    FakeFolderSecurity, FolderSecurity, HeldDir, WinFolderSecurity, delete_file_below,
    delete_file_in_folder, is_reparse_point, move_file_into_folder, no_reparse_below,
    read_file_in_folder,
};
pub use shortcuts::{ComShortcuts, MemShortcuts, Shortcut, Shortcuts, read_shortcut};
