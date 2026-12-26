# VANISH — Installation Guide

VANISH is an **extension-first, zero-cost, open-source** product distributed through **GitHub Releases**.
The browser extension works completely on its own — you do **not** need an account, subscription, or the optional native companion.

> **Important browser-policy note:** Our native installer **never** claims to silently install an ordinary Chrome or Edge extension. Browser vendors control extension installation permissions, and VANISH works strictly within their documented rules.

## Support Matrix (Zero-Cost GitHub Route)

| Browser | OS | Supported Zero-Cost Route |
| --- | --- | --- |
| **Chrome** | Windows / macOS | Manual Developer Mode (`Load unpacked`) |
| **Chrome** | Linux | Manual Developer Mode or self-hosted `.crx` |
| **Brave** | Windows / macOS / Linux | Manual Developer Mode (`brave://extensions`) |
| **Edge** | Windows / macOS / Linux | Store listing (normal users) or Developer Mode (`edge://extensions`) |
| **Firefox** | Windows / macOS / Linux | Mozilla-signed self-distributed `.xpi` (unlisted signing is free) |

---

## Release Files

| File | Description |
| --- | --- |
| `VANISH-Extension-Chromium.zip` | Core extension for Chrome, Brave, Edge, Opera (MV3, zero remote code) |
| `VANISH-Extension-Firefox.xpi` | Mozilla-signed self-distributed Firefox add-on (when CI AMO secrets are set) |
| `VANISH-Extension-Firefox.zip` | Unsigned Firefox package for `about:debugging` testing |
| `VANISH-Companion-Windows-x64.exe` | Optional lightweight Go Native Messaging host |
| `vanish_<version>_amd64.deb` | Optional Debian/Ubuntu package for the companion |
| `VANISH-Companion-Linux-x64` | Optional portable Linux binary |
| `VANISH-Companion-Linux.AppImage` | Optional AppImage (built in CI) |
| `VANISH-Companion-macOS.dmg` | Optional macOS universal DMG (built in CI) |
| `SHA256SUMS` | SHA-256 checksums for all artifacts |

---

## Verify Checksums First

```bash
# Linux
sha256sum -c SHA256SUMS --ignore-missing

# macOS
shasum -a 256 -c SHA256SUMS --ignore-missing
```

```powershell
# Windows (PowerShell)
Get-FileHash .\VANISH-Extension-Chromium.zip -Algorithm SHA256
```

---

## Browser Setup

### Chrome / Brave / Edge (Developer Mode)
1. Download and extract **`VANISH-Extension-Chromium.zip`** to a permanent folder.
2. Open `chrome://extensions`, `brave://extensions`, or `edge://extensions`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
5. Open or reload `https://meet.google.com/` and turn your camera on.

### Firefox (Self-Distributed Signed `.xpi`)
1. Download **`VANISH-Extension-Firefox.xpi`** from GitHub Releases.
2. Drag the `.xpi` file into Firefox (or open it with Firefox) and confirm installation.
3. For unsigned testing builds (`VANISH-Extension-Firefox.zip`), extract it and load `manifest.json` from `about:debugging#/runtime/this-firefox`.

---

## For Normal Users: Just Extract & Load (No Publishing Needed)

1. Download **`VANISH-Extension-Chromium.zip`** (Chrome, Brave, Edge, Vivaldi, Opera) — every zip includes a short `HOW_TO_USE.txt` right next to `manifest.json`.
2. Extract it into a permanent folder.
3. Open `chrome://extensions`, `brave://extensions`, or `edge://extensions`, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
4. For **Firefox**, install **`VANISH-Extension-Firefox.xpi`** (when signed in CI), or load **`VANISH-Extension-Firefox.zip`** via `about:debugging`.

## Self-Sign Your Own Private Copy (Optional, Free on Firefox)

If you want a permanent, private, unlisted `.xpi` signed under your own Mozilla account (without public store listing):

```bash
AMO_JWT_ISSUER="..." AMO_JWT_SECRET="..." npm run sign:firefox -- "vanish-you@example.com" "VANISH Personal"
```

Or build a personalized copy for any browser with custom name/ID in one command:

```bash
node scripts/build.mjs --gecko-id "vanish-you@example.com" --name "VANISH Personal"
```

---

## Optional Go Native Companion (`com.vanish.companion`)

You do **not** need the companion for VANISH core features. It exists only for optional future capabilities that genuinely require OS-level access. It runs **on demand** through browser Native Messaging — there is no permanent background daemon.

### Register on Linux / macOS
```bash
./VANISH-Companion-Linux-x64 --register --browser chrome --extension-id <your-extension-id>
# Supported browsers: chrome | brave | edge | firefox
```

### Verify from Studio
1. Open the extension popup → **Open studio**.
2. Go to the **Companion** tab.
3. Click **Check connection** (requests the optional `nativeMessaging` permission only when clicked).
