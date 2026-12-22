# Kadran PDF

**Kadran PDF**, Windows için ücretsiz bir PDF programıdır: açar, okur, not ekler, imzalar, form doldurur, sayfaları düzenler, dönüştürür ve yazdırır. Reklam göstermez, hesap istemez, ağa bağlanmaz ve telemetri toplamaz. 21 dilde çalışır.

*English below.*

## İndirme

- **Kurulum dosyası:** [Sürümler (Releases)](https://github.com/keremtrgl/KADRAN-PDF/releases) sayfasındaki `KadranPDF-Setup-<sürüm>-x64.exe`. Her sürümün SHA-256 değeri sürüm notlarında yazar.
- **Web sitesi:** <https://kadranapp.com.tr>
- [Microsoft Store’dan ücretsiz indir](https://apps.microsoft.com/detail/9PK5WCFDRQ8B)

<a href="https://apps.microsoft.com/detail/9PK5WCFDRQ8B?referrer=appbadge&cid=github"><img src="https://get.microsoft.com/images/tr%20dark.svg" width="180" alt="Microsoft Store’dan indir"></a>

Kurulum dosyası şimdilik kod imzalı değildir. Windows ilk çalıştırmada "Windows kişisel bilgisayarınızı korudu" diyebilir: **Ek bilgi** → **Yine de çalıştır**. Store sürümünü Microsoft imzalar, bu uyarı orada çıkmaz.

## Kaynak kodu ve lisans

Bu depo, yayımlanan her Kadran PDF sürümünün kaynak kodudur (AGPL-3.0'ın istediği "karşılık gelen kaynak"). Program [AGPL-3.0-or-later](LICENSE) lisanslıdır. PDF motoru olarak Artifex'in [MuPDF](https://mupdf.com)'unu (AGPL) kullanır. Diğer bileşenlerin lisansları programda Ayarlar > Hakkında'da ve kurulum penceresinin lisans adımında listelenir.

Her sürüm bir Git etiketiyle (`v1.0.0` gibi) işaretlenir; o sürümün kaynağı o etikettedir.

## Kaynaktan derleme

Gerekenler: Windows 10/11 x64, Node.js 24 (npm 11), Python 3.13 (yalnızca PDF → Word yardımcısı için), Rust MSVC araç zinciri ve `cargo install tauri-cli --version ^2` (yalnızca kurulum programı için), Windows SDK (yalnızca Store paketi için).

```sh
npm ci
npm run dev               # geliştirme modunda çalıştırır
npm run build:converter   # PDF -> Word yardımcısı (isteğe bağlı)
npm run build:dir         # paketlenmiş program: dist/win-unpacked/
npm run build:installer   # kurulum dosyası: dist/installer/KadranPDF-Setup-<sürüm>-x64.exe
npm run build:appx        # Microsoft Store paketi (.appx)
```

- `installer/`: kurulum programı (Rust kütüphanesi `core`, paketleyici `pack`, Tauri 2 uygulaması `src-tauri`, React arayüzü `ui`). Crate'ler `--locked` derlenir; ilk seferde `cargo fetch --manifest-path installer/Cargo.toml`.
- İmzalama `scripts/sign.mjs` ile yapılır; sertifika yoksa hiçbir şey imzalanmaz.

## Gizlilik

Program internete bağlanmaz ve hiçbir şey göndermez. Dosyalarınız bilgisayarınızda kalır. Ayrıntı: <https://kadranapp.com.tr/en/privacy/>

---

# Kadran PDF (English)

**Kadran PDF** is a free PDF app for Windows: open, read, annotate, sign, fill forms, edit pages, convert and print. No ads, no account, no network access, no telemetry. Available in 21 languages.

## Download

- **Installer:** `KadranPDF-Setup-<version>-x64.exe` on the [Releases](https://github.com/keremtrgl/KADRAN-PDF/releases) page. Each release lists the SHA-256.
- **Website:** <https://kadranapp.com.tr>
- [Download for free from the Microsoft Store](https://apps.microsoft.com/detail/9PK5WCFDRQ8B)

<a href="https://apps.microsoft.com/detail/9PK5WCFDRQ8B?referrer=appbadge&cid=github"><img src="https://get.microsoft.com/images/en-us%20dark.svg" width="180" alt="Get it from Microsoft"></a>

The installer is not code-signed yet, so Windows SmartScreen may warn on first run: **More info** → **Run anyway**. The Store package is signed by Microsoft.

## Source code and license

This repository is the corresponding source of every released version of Kadran PDF, licensed under [AGPL-3.0-or-later](LICENSE). The PDF engine is Artifex's [MuPDF](https://mupdf.com) (AGPL). Other components and their licenses are listed in the app under Settings > About and in the installer's license step. Each release is tagged (for example `v1.0.0`).

## Building

Requirements: Windows 10/11 x64, Node.js 24 (npm 11), Python 3.13 (PDF → Word helper only), the Rust MSVC toolchain and `cargo install tauri-cli --version ^2` (installer only), the Windows SDK (Store package only).

```sh
npm ci
npm run dev               # run in development mode
npm run build:converter   # PDF -> Word helper (optional)
npm run build:dir         # packaged app in dist/win-unpacked/
npm run build:installer   # dist/installer/KadranPDF-Setup-<version>-x64.exe
npm run build:appx        # Microsoft Store package (.appx)
```

## Privacy

The app never connects to the internet and sends nothing. Your files stay on your computer.
