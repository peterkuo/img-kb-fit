# Image KB Fit

Live site: [https://peterkuo.github.io/img-kb-fit/](https://peterkuo.github.io/img-kb-fit/) (pending initial GitHub Pages deployment)

Public directory: [https://peterkuo.github.io/webApps/](https://peterkuo.github.io/webApps/)

A 100% local, zero-upload target-size image compressor built for forms, ID uploads, and government portals that enforce strict limits like **≤ 200 KB**, **≤ 500 KB**, or **≤ 1 MB**.

## Features

- **Exact KB / MB Target Fitting**: Choose quick presets (`50 KB`, `100 KB`, `200 KB`, `500 KB`, `1 MB`, `2 MB`) or enter an exact KB cap (`5`–`20480` KB). Uses binary-search quality tuning first, then adaptive aspect-preserving downscaling only when necessary so every output stays at or under the limit with the highest possible visual quality.
- **JPEG & WebP Output**: Exports universally compatible JPEG by default or WebP where supported by the browser (with automatic fallback and configurable transparency fill color for JPEG).
- **Single & Batch Processing**: Drag and drop, pick multiple files, or paste images directly (`Ctrl+V` / `⌘V`). Includes a built-in, offline-generated realistic sample image to test right away.
- **Before / After Visual Comparator**: Interactive split slider (mouse, touch, and keyboard accessible) plus a `1:1` actual-pixel toggle and crisp tabular byte/dimension/quality readouts.
- **One-Click Download & Zero-Dependency ZIP**: Save individual compressed files or bundle the whole batch into a standard PKZIP (STORE, UTF-8 filenames, CRC-32 verified) archive completely inside the browser.
- **Strict Safe KB Definition**: Defaults to `1 KB = 1000 B` (strict safe) so outputs pass both decimal (`1000 B`) and binary (`1024 B`) upload checks; toggle to `1024 B (KiB)` inside Help (`?`) if needed.

## Platform & Offline Use

- Works on modern mobile, tablet, and desktop browsers (iPhone/iPad Safari, Android Chrome, desktop Chromium/Firefox/Safari).
- **Add to Home Screen**:
  - iPhone / iPad (Safari): Share → Add to Home Screen → Add.
  - Android (Chrome): ⋮ menu → Install or Add to Home screen.
- **Offline HTML**: Download the self-contained single-file `offline.html` via Help (`?`) or press `Ctrl+S` / `⌘S`. It never phones home and stays pinned to its downloaded version.
- Browser visits check for updates automatically; installed home-screen windows update only when you click **Check for updates and install** inside Help.

## Languages

Supports 18 interface languages with primary-language auto-detection and English fallback (`en`, `zh-TW`, `zh-CN`, `ja`, `ko`, `es`, `pt`, `fr`, `de`, `it`, `ru`, `tr`, `ar` RTL, `hi`, `bn`, `id`, `vi`, `th`).

## Privacy & Limits

- All image decoding, compression, comparison, and ZIP packaging happen strictly in browser memory. Zero files are uploaded to any server.
- Only local UI preferences (language, target KB, output format, KB definition, JPEG fill color) are stored in `localStorage`.
- When hosted on the official GitHub Pages origin, GoatCounter logs one anonymous page view per online load with no query parameters or image metadata. Offline HTML and local previews never send analytics.
- Extreme targets (e.g., `5 KB` on a highly noisy photograph) may remain slightly over limit even at minimum resolution/quality; the UI labels those honestly as **Min possible**.
- HEIC/AVIF decoding depends on the browser's built-in image decoder.

## Development

```sh
node tools/prepare-preview.mjs
node tools/icons.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

Licensed under the [MIT License](LICENSE) · by TaiOne.
