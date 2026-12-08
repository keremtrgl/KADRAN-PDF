//! A stand-in for the installed program in the installer's tests.
//!
//! - Every start appends one line to the file named by `KADRAN_FAKE_APP_LOG`
//!   (if set): its own exe path, then each argument, separated by tabs.
//! - `--stay`: keeps a 1×1 tool window at (-32000, -32000) that is shown
//!   without being activated, so it never takes the focus or appears on
//!   screen; exits on WM_CLOSE, or after two minutes so a failed test leaves
//!   nothing running.
//! - Otherwise it exits at once.

// A GUI exe: started from a GUI process it opens no console window.
#![windows_subsystem = "windows"]

use std::fs::OpenOptions;
use std::io::Write;

use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, MA_NOACTIVATE,
    MSG, PostQuitMessage, RegisterClassW, SW_SHOWNOACTIVATE, SetTimer, ShowWindow,
    TranslateMessage, WM_CLOSE, WM_DESTROY, WM_MOUSEACTIVATE, WM_TIMER, WNDCLASSW,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_POPUP,
};
use windows::core::w;

/// The longest a `--stay` instance lives.
const SAFETY_EXIT_MS: u32 = 120_000;

fn main() {
    log_start();
    if std::env::args_os().skip(1).any(|a| a == "--stay") {
        stay();
    }
}

fn log_start() {
    let Some(log) = std::env::var_os("KADRAN_FAKE_APP_LOG") else {
        return;
    };
    let mut line = std::env::current_exe()
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or_default();
    for arg in std::env::args_os().skip(1) {
        line.push('\t');
        line.push_str(&arg.to_string_lossy());
    }
    line.push('\n');
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(log) {
        let _ = f.write_all(line.as_bytes());
    }
}

unsafe extern "system" fn window_proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    // SAFETY: standard window procedure calls on our own window.
    unsafe {
        match msg {
            WM_CLOSE | WM_TIMER => {
                let _ = DestroyWindow(hwnd);
                LRESULT(0)
            }
            WM_DESTROY => {
                PostQuitMessage(0);
                LRESULT(0)
            }
            WM_MOUSEACTIVATE => LRESULT(MA_NOACTIVATE as isize),
            _ => DefWindowProcW(hwnd, msg, wp, lp),
        }
    }
}

fn stay() {
    // SAFETY: plain Win32 window creation and message loop on this thread.
    unsafe {
        let Ok(module) = GetModuleHandleW(None) else {
            return;
        };
        let class = w!("KadranFakeApp");
        let wc = WNDCLASSW {
            lpfnWndProc: Some(window_proc),
            hInstance: module.into(),
            lpszClassName: class,
            ..Default::default()
        };
        if RegisterClassW(&wc) == 0 {
            return;
        }
        let Ok(hwnd) = CreateWindowExW(
            WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
            class,
            w!("Kadran fake app"),
            WS_POPUP,
            -32000,
            -32000,
            1,
            1,
            None,
            None,
            Some(module.into()),
            None,
        ) else {
            return;
        };
        // Sets WS_VISIBLE (the installer only asks visible windows to close)
        // without activating the window.
        let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        SetTimer(Some(hwnd), 1, SAFETY_EXIT_MS, None);
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }
}
