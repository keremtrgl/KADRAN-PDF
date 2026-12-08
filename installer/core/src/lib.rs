//! The product-independent core of the Kadran installer: the product config,
//! the payload appended to the stub exe, the 7z archive of the program, the
//! system layer it installs through, and the install engine on top.

pub mod archive;
pub mod associations;
pub mod config;
pub mod detect;
pub mod dirs;
pub mod engine;
pub mod hub;
pub mod install_info;
pub mod journal;
pub mod payload;
pub mod system;
pub mod uninstall_entry;

#[cfg(feature = "test-support")]
pub mod test_support;
