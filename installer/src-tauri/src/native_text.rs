//! The few texts the setup shows before (or without) its window, in a
//! Windows message box: the `installer.native` group of the app's locale
//! files, built in. Nothing else of those files is read.

use std::collections::HashMap;
use std::sync::OnceLock;

use windows::Win32::Globalization::{GetUserPreferredUILanguages, MUI_LANGUAGE_NAME};
use windows::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MB_SETFOREGROUND, MessageBoxW};
use windows::core::{HSTRING, PWSTR};

use crate::cli::LANGS;

const LOCALES: [(&str, &str); 21] = [
    (
        "tr",
        include_str!("../../../src/shared/i18n/locales/tr.json"),
    ),
    (
        "en",
        include_str!("../../../src/shared/i18n/locales/en.json"),
    ),
    (
        "de",
        include_str!("../../../src/shared/i18n/locales/de.json"),
    ),
    (
        "it",
        include_str!("../../../src/shared/i18n/locales/it.json"),
    ),
    (
        "fr",
        include_str!("../../../src/shared/i18n/locales/fr.json"),
    ),
    (
        "es",
        include_str!("../../../src/shared/i18n/locales/es.json"),
    ),
    (
        "pt",
        include_str!("../../../src/shared/i18n/locales/pt.json"),
    ),
    (
        "ru",
        include_str!("../../../src/shared/i18n/locales/ru.json"),
    ),
    (
        "uk",
        include_str!("../../../src/shared/i18n/locales/uk.json"),
    ),
    (
        "zh",
        include_str!("../../../src/shared/i18n/locales/zh.json"),
    ),
    (
        "ja",
        include_str!("../../../src/shared/i18n/locales/ja.json"),
    ),
    (
        "ko",
        include_str!("../../../src/shared/i18n/locales/ko.json"),
    ),
    (
        "pl",
        include_str!("../../../src/shared/i18n/locales/pl.json"),
    ),
    (
        "cs",
        include_str!("../../../src/shared/i18n/locales/cs.json"),
    ),
    (
        "ro",
        include_str!("../../../src/shared/i18n/locales/ro.json"),
    ),
    (
        "nl",
        include_str!("../../../src/shared/i18n/locales/nl.json"),
    ),
    (
        "sv",
        include_str!("../../../src/shared/i18n/locales/sv.json"),
    ),
    (
        "el",
        include_str!("../../../src/shared/i18n/locales/el.json"),
    ),
    (
        "az",
        include_str!("../../../src/shared/i18n/locales/az.json"),
    ),
    (
        "id",
        include_str!("../../../src/shared/i18n/locales/id.json"),
    ),
    (
        "vi",
        include_str!("../../../src/shared/i18n/locales/vi.json"),
    ),
];

/// Every key of `installer.native`.
#[cfg(test)]
pub const NATIVE_KEYS: [&str; 12] = [
    "webview2Missing",
    "alreadyRunning",
    "noPayload",
    "payloadCorrupt",
    "nothingInstalled",
    "registeredElsewhere",
    "relaunchFailed",
    "registryFailed",
    "windowFailed",
    "badArguments",
    "runWithoutAdmin",
    "failed",
];

/// language → key → text
fn texts() -> &'static HashMap<&'static str, HashMap<String, String>> {
    static TEXTS: OnceLock<HashMap<&'static str, HashMap<String, String>>> = OnceLock::new();
    TEXTS.get_or_init(|| {
        LOCALES
            .iter()
            .map(|(lang, json)| {
                let native =
                    serde_json::from_str::<serde_json::Value>(json.trim_start_matches('\u{feff}'))
                        .ok()
                        .and_then(|v| v.get("installer")?.get("native")?.as_object().cloned())
                        .unwrap_or_default()
                        .into_iter()
                        .filter_map(|(k, v)| Some((k, v.as_str()?.to_string())))
                        .collect();
                (*lang, native)
            })
            .collect()
    })
}

/// `installer.native.<key>` in `lang`; English when that language lacks it;
/// the key itself when English does too.
pub fn native_text(lang: &str, key: &str) -> String {
    let get = |l: &str| texts().get(l)?.get(key).filter(|t| !t.is_empty()).cloned();
    get(lang)
        .or_else(|| get("en"))
        .unwrap_or_else(|| key.to_string())
}

/// The user's Windows display languages, most preferred first ("tr-TR").
pub fn windows_languages() -> Vec<String> {
    let mut count = 0u32;
    let mut len = 0u32;
    // SAFETY: the first call asks for the length, the second fills a buffer of it.
    unsafe {
        if GetUserPreferredUILanguages(MUI_LANGUAGE_NAME, &mut count, None, &mut len).is_err()
            || len == 0
        {
            return Vec::new();
        }
        let mut buf = vec![0u16; len as usize];
        if GetUserPreferredUILanguages(
            MUI_LANGUAGE_NAME,
            &mut count,
            Some(PWSTR(buf.as_mut_ptr())),
            &mut len,
        )
        .is_err()
        {
            return Vec::new();
        }
        buf.split(|&c| c == 0)
            .filter(|s| !s.is_empty())
            .map(String::from_utf16_lossy)
            .collect()
    }
}

/// The setup's language for one Windows language tag, or None. The language
/// prefix decides ("de-AT" → "de", "pt-PT" → "pt"), except that Traditional
/// Chinese (zh-TW, zh-HK, zh-MO, zh-Hant*) is not "zh", which is Simplified
/// (zh-Hans* is, whatever region follows), and Cyrillic Azerbaijani
/// (az-Cyrl*) is not "az", which is Latin. As the window's `matchLocale` does.
fn match_locale(tag: &str) -> Option<&'static str> {
    let tag = tag.to_lowercase();
    let mut parts = tag.split(['-', '_']);
    let prefix = parts.next()?;
    let second = parts.next().unwrap_or("");
    let lang = LANGS.iter().copied().find(|l| *l == prefix)?;
    match (lang, second) {
        ("zh", "hant" | "tw" | "hk" | "mo") | ("az", "cyrl") => None,
        _ => Some(lang),
    }
}

/// The first of the user's Windows languages (most preferred first) that the
/// setup speaks, else English. As the window's `resolveLanguage` does.
pub fn resolve(preferred: &[String]) -> &'static str {
    preferred
        .iter()
        .find_map(|tag| match_locale(tag))
        .unwrap_or("en")
}

/// The setup's language: `chosen` if it is one the setup speaks, else
/// `resolve` of the system languages.
pub fn pick_language(chosen: Option<&str>, system: &[String]) -> &'static str {
    chosen
        .and_then(|l| LANGS.iter().copied().find(|x| *x == l))
        .unwrap_or_else(|| resolve(system))
}

/// A modal error box of its own (no owner window).
pub fn message_box(title: &str, text: &str) {
    // SAFETY: NUL-terminated strings that outlive the call.
    unsafe {
        MessageBoxW(
            None,
            &HSTRING::from(text),
            &HSTRING::from(title),
            MB_OK | MB_ICONERROR | MB_SETFOREGROUND,
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_way_the_setup_stops_has_its_text_in_every_language() {
        use crate::modes::Failure;
        for failure in Failure::ALL {
            let key = failure.native_key();
            assert!(NATIVE_KEYS.contains(&key), "{failure:?}: {key}");
            for (lang, _) in LOCALES {
                let text = texts().get(lang).unwrap().get(key);
                assert!(
                    text.is_some_and(|t| !t.trim().is_empty()),
                    "{lang} lacks installer.native.{key} ({failure:?})"
                );
            }
        }
        // Every key is some failure's.
        for key in NATIVE_KEYS {
            assert!(
                Failure::ALL.iter().any(|f| f.native_key() == key),
                "no failure says {key}"
            );
        }
    }

    #[test]
    fn the_locales_are_the_languages_of_the_setup_in_order() {
        let codes: Vec<&str> = LOCALES.iter().map(|(lang, _)| *lang).collect();
        assert_eq!(codes, LANGS.to_vec());
    }

    #[test]
    fn every_native_text_exists_in_every_language() {
        for (lang, _) in LOCALES {
            let found = texts().get(lang).unwrap();
            for key in NATIVE_KEYS {
                let text = found
                    .get(key)
                    .unwrap_or_else(|| panic!("{lang} lacks installer.native.{key}"));
                assert!(!text.trim().is_empty(), "{lang}.{key} is empty");
                assert!(!text.contains("{{"), "{lang}.{key} has a placeholder");
                assert_eq!(native_text(lang, key), *text);
            }
            // Nothing else is there to read.
            let mut keys: Vec<&str> = found.keys().map(String::as_str).collect();
            keys.sort();
            let mut expected = NATIVE_KEYS.to_vec();
            expected.sort();
            assert_eq!(keys, expected, "{lang}");
        }
        // Each language has its own words.
        assert_ne!(
            native_text("tr", "alreadyRunning"),
            native_text("en", "alreadyRunning")
        );
        assert_eq!(
            native_text("ar", "noPayload"),
            native_text("en", "noPayload")
        );
        assert_eq!(native_text("en", "noSuchKey"), "noSuchKey");
        for (lang, _) in LOCALES {
            assert!(
                native_text(lang, "webview2Missing")
                    .contains("https://developer.microsoft.com/microsoft-edge/webview2/")
            );
        }
    }

    #[test]
    fn the_language_follows_the_choice_then_windows_then_english() {
        let system = |l: &[&str]| l.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(pick_language(Some("de"), &system(&["tr-TR"])), "de");
        assert_eq!(pick_language(Some("el"), &system(&["tr-TR"])), "el");
        assert_eq!(
            pick_language(Some("ar"), &system(&["fr-CA", "tr-TR"])),
            "fr"
        );
        assert_eq!(pick_language(None, &system(&["ar-SA", "ES_es"])), "es");
        assert_eq!(pick_language(None, &system(&["ar-SA"])), "en");
        assert_eq!(pick_language(None, &[]), "en");
        // The real list is readable (whatever it holds).
        for lang in windows_languages() {
            assert!(!lang.is_empty());
        }
    }

    #[test]
    fn windows_languages_match_as_in_the_window() {
        let tags = |l: &[&str]| l.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(LANGS.len(), 21);
        for lang in LANGS {
            assert_eq!(resolve(&tags(&[lang])), lang);
        }
        // Traditional Chinese is never shown Simplified: the next language, or English.
        assert_eq!(resolve(&["zh-TW".into(), "ko-KR".into()]), "ko");
        assert_eq!(resolve(&["zh-HK".into()]), "en");
        for tag in ["zh-MO", "zh-Hant", "zh-Hant-TW", "zh-Hant-CN", "ZH_tw"] {
            assert_eq!(resolve(&tags(&[tag])), "en", "{tag}");
        }
        for tag in [
            "zh",
            "zh-CN",
            "zh-SG",
            "zh-Hans",
            "zh-Hans-CN",
            "zh-Hans-HK",
        ] {
            assert_eq!(resolve(&tags(&[tag])), "zh", "{tag}");
        }
        // Any Portuguese gets Brazilian.
        assert_eq!(resolve(&["pt-PT".into()]), "pt");
        assert_eq!(resolve(&tags(&["pt-BR"])), "pt");
        // Cyrillic Azerbaijani is never shown Latin.
        assert_eq!(resolve(&tags(&["az-Cyrl-AZ", "ru-RU"])), "ru");
        assert_eq!(resolve(&tags(&["az-Latn-AZ"])), "az");
        assert_eq!(resolve(&tags(&["az-AZ"])), "az");
        // Other languages by their prefix; none, English.
        assert_eq!(resolve(&tags(&["ar-SA", "de-AT"])), "de");
        assert_eq!(resolve(&tags(&["ar-SA", ""])), "en");
        assert_eq!(resolve(&[]), "en");
    }
}
