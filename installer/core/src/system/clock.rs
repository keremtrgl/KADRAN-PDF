//! The date and time for `InstallDate` and `installedAt`, behind a trait the
//! tests can fix (no date crate).

use windows::Win32::Foundation::SYSTEMTIME;
use windows::Win32::System::SystemInformation::{GetLocalTime, GetSystemTime};

/// A calendar date and time, to the second.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DateTime {
    pub year: u16,
    pub month: u16,
    pub day: u16,
    pub hour: u16,
    pub minute: u16,
    pub second: u16,
}

impl DateTime {
    /// `YYYYMMDD`, the form of the Uninstall key's `InstallDate`.
    pub fn yyyymmdd(&self) -> String {
        format!("{:04}{:02}{:02}", self.year, self.month, self.day)
    }

    /// `YYYY-MM-DDTHH:MM:SSZ`; meant for a UTC time.
    pub fn iso8601_utc(&self) -> String {
        format!(
            "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
            self.year, self.month, self.day, self.hour, self.minute, self.second
        )
    }
}

impl From<SYSTEMTIME> for DateTime {
    fn from(t: SYSTEMTIME) -> Self {
        Self {
            year: t.wYear,
            month: t.wMonth,
            day: t.wDay,
            hour: t.wHour,
            minute: t.wMinute,
            second: t.wSecond,
        }
    }
}

pub trait Clock {
    /// Local time (Windows writes `InstallDate` in local time).
    fn local_now(&self) -> DateTime;
    /// UTC.
    fn utc_now(&self) -> DateTime;
}

/// GetLocalTime / GetSystemTime.
#[derive(Clone, Copy, Debug, Default)]
pub struct SystemClock;

impl Clock for SystemClock {
    fn local_now(&self) -> DateTime {
        // SAFETY: no arguments.
        unsafe { GetLocalTime() }.into()
    }

    fn utc_now(&self) -> DateTime {
        // SAFETY: no arguments.
        unsafe { GetSystemTime() }.into()
    }
}

/// The same time every call, for tests.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FixedClock {
    pub local: DateTime,
    pub utc: DateTime,
}

impl Clock for FixedClock {
    fn local_now(&self) -> DateTime {
        self.local
    }

    fn utc_now(&self) -> DateTime {
        self.utc
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_install_date_and_iso_time() {
        let t = DateTime {
            year: 2026,
            month: 3,
            day: 7,
            hour: 9,
            minute: 5,
            second: 1,
        };
        assert_eq!(t.yyyymmdd(), "20260307");
        assert_eq!(t.iso8601_utc(), "2026-03-07T09:05:01Z");
    }

    #[test]
    fn the_system_clock_gives_a_plausible_date() {
        let c = SystemClock;
        for t in [c.local_now(), c.utc_now()] {
            assert!(t.year >= 2024, "{t:?}");
            assert!((1..=12).contains(&t.month));
            assert!((1..=31).contains(&t.day));
            assert!(t.hour < 24 && t.minute < 60 && t.second < 61);
        }
    }
}
