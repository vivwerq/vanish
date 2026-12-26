<div align="center">

# VANISH

### Don't just leave. Vanish.

Your calls deserve a better exit.  
A local-first browser extension for **Google Meet** and **WhatsApp Web** that turns your outgoing camera feed into a cinematic exit sequence before you leave the call.

<p><strong>RAVENS · ASH · PORTAL · SMOKE · CRT · NOIR</strong></p>

<img src="docs/assets/hero.gif" alt="VANISH — Raven Swarm exit transforming a live video call frame into an empty room before ending the call" width="640">

<p><em>No account. No subscription. No cloud processing.</em></p>

</div>

---

## The last thing they see shouldn't be your camera turning off.

- **Six visual exit effects** — each rendered locally into your outgoing video stream.
- **Dual-layer capture** — zero-copy `MediaStreamTrackProcessor → Generator` pipe plus `RTCRtpSender.replaceTrack()` fallback for reliable remote visibility.
- **One-click or hotkey** — click **Vanish now** or press **`Alt + Shift + V`** (`Esc` cancels).
- **Gesture-triggered exits** — hold an open palm or peace sign to start the countdown.
- **Background capture** — step out of frame once so you dissolve into your empty surroundings.
- **Automatic departure** — optionally click the call's Leave / End button after the final-frame hold.
- **Local processing** — camera frames, hand tracking, segmentation, and effects run inside your browser using bundled files (zero remote JS/WASM execution).

---

## The six ways to disappear

| <img src="docs/assets/preview-raven.gif" alt="Ravens preview" width="260"><br>**Ravens**<br>A swarm of obsidian crows & soot consumes the frame. | <img src="docs/assets/preview-ash.gif" alt="Ash preview" width="260"><br>**Ash**<br>Real frame pixels ignite and drift away as embers. | <img src="docs/assets/preview-portal.gif" alt="Portal preview" width="260"><br>**Portal**<br>A swirling golden aperture pulls you in and snaps shut. |
| :---: | :---: | :---: |
| <img src="docs/assets/preview-smoke.gif" alt="Smoke preview" width="260"><br>**Smoke**<br>Flash burst and layered billowing clouds reveal the room. | <img src="docs/assets/preview-crt.gif" alt="CRT preview" width="260"><br>**CRT**<br>Signal tears collapse into a glowing phosphor beam. | <img src="docs/assets/preview-noir.gif" alt="Noir preview" width="260"><br>**Noir**<br>Monochrome 35mm iris-out with classic `FIN.` card. |

*Effects are rendered locally. What other participants see depends on successful interception of the outgoing video stream.*

---

## Compatibility

| Browser | Build | Status | Notes |
| --- | --- | --- | --- |
| **Brave** (Linux) | `dist/chrome-brave` | **Tested** | Verified live on WhatsApp Web & Google Meet |
| **Chrome** | `dist/chrome-brave` | Supported (untested live) | Same Chromium MV3 bundle as Brave |
| **Edge** | `dist/edge` | Experimental | Dedicated Edge MV3 build generated |
| **Vivaldi** | `dist/chrome-brave` | Experimental | Shares Chromium MV3 bundle |
| **Opera** | `dist/opera` | Experimental | Dedicated Opera MV3 build (unobfuscated) |
| **Firefox** (128+) | `dist/firefox` | Experimental | Temporary add-on in `about:debugging`; persistent install needs Mozilla signing |

- **Supported platforms:** Desktop browsers.
- **Supported services:** **Google Meet** (`meet.google.com`) and **WhatsApp Web** (`web.whatsapp.com`).
- **Not supported:** Android's native WhatsApp application (Android does not allow normal apps to replace another app's camera feed). Use WhatsApp's Call Transfer to move to WhatsApp Web if you want to vanish.

---

## Get VANISH running

### Requirements
- Node.js (v18+) and npm
- A supported desktop browser
- Camera access
- A video call on Google Meet or WhatsApp Web

### 1. Clone the repository
```bash
git clone https://github.com/vivwerq/vanish.git
cd vanish
```
*(No external npm dependencies are required to build.)*

### 2. Build the extension
```bash
npm run build
```
This builds all unpacked browser targets into `dist/` (and `npm run verify` runs syntax, checksum, zero-remote-code, and manifest checks).

### 3. Install in your browser

**Chromium browsers — Chrome, Brave, Edge, Vivaldi, Opera**
1. Open your extensions page:
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
   - Vivaldi: `vivaldi://extensions`
   - Opera: `opera://extensions`
2. Enable **Developer mode**.
3. Click **Load unpacked** and choose the matching folder:

| Browser | Folder |
| --- | --- |
| Chrome / Brave / Vivaldi | `dist/chrome-brave` |
| Edge | `dist/edge` |
| Opera | `dist/opera` |

4. Pin **VANISH** to your toolbar.

**Firefox**
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**
3. Choose `dist/firefox/manifest.json`.

*Temporary Firefox add-ons are removed when Firefox closes. For a free persistent private copy, run `npm run sign:firefox` with your own AMO API credentials (`scripts/self-sign-firefox.sh`).*

### 4. Make your exit
1. Open **Google Meet** or **WhatsApp Web**.
2. Hard-reload the tab with **`Ctrl + Shift + R`** *before* starting or joining the video call.
3. Start the call with your camera enabled.
4. Click the **VANISH** toolbar icon (or the floating **`VANISH ⌃`** pill inside the call).
5. Confirm the status reports **`Call live`** (`Stream ×1` or `WebRTC ×1`).
6. Pick your effect and click **Vanish now** — or press **`Alt + Shift + V`**.

Press **`Esc`** during an animation or gesture countdown to cancel.

---

## Take control of your exit

Tap **Controls ⌄** in the popup or floating pill to customize:

| Control | Function |
| --- | --- |
| **Capture room** | Capture your empty background so you dissolve into your empty chair. |
| **Hand trigger** | Trigger an exit by holding an open palm or peace sign. |
| **Auto-leave call** | Click the call's Leave / End button after the final-frame hold (`1.0s`). |
| **Local sound** | Play a synthesized audio cue when triggered. |
| **Open studio** | Preview all 6 presets, test webcam cutout, tune timings & optional audio mixing. |

The optional Go Native Messaging companion (`companion/`) is **not** required for normal extension use.

---

## Releases & downloads

Prebuilt release zips are not currently published in this repo — build locally with `npm run build` or check the [Releases page](https://github.com/vivwerq/vanish/releases) once tagged builds are added.

*(Tip: `node scripts/build.mjs --release` generates shareable Chromium/Firefox zips and `SHA256SUMS` locally without committing build outputs.)*

---

## Privacy isn't an add-on

VANISH is built so processing stays on your device:
- No VANISH account or subscription.
- No cloud video processing or upload to VANISH servers.
- Zero remote JavaScript/WASM execution (`@mediapipe/tasks-vision` v0.10.18, WASM, and models are vendored locally in `src/vendor/mediapipe/` and verified by `scripts/verify.mjs`).
- Zero external analytics or telemetry.
- Your microphone is untouched unless you explicitly enable **Mix into outgoing mic** or **Mute mic during exit** in Studio → **Audio**.

Review [PRIVACY.md](PRIVACY.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for exact details. Always verify what your browser and target website send when running extensions.

---

## Troubleshooting

- **Status says `Reload tab` or `Local only`:** Hard-reload the Meet or WhatsApp Web tab (`Ctrl + Shift + R`) *before* starting the call.
- **Other participants don't see the effect:** Open DevTools (`Ctrl + Shift + I` → **Console**) and filter for **`[VANISH]`** to check `Ready on ...`, `Hooked getUserMedia video pipe`, `rtcSenders`, and `gumPipes`.
- **Brave Shields strict fingerprinting:** Strict canvas readback blocking can disable pixel sampling; VANISH automatically falls back to its procedural silhouette mask.
- **Firefox add-on disappears on restart:** Expected for temporary add-ons — use a Mozilla-signed `.xpi` for persistent installation.
- **Call doesn't end automatically:** Check that **Auto-leave call** is enabled. Site UI updates can occasionally change Leave / End-call button selectors.

---

## Project structure

```text
vanish/
├── src/                # Browser extension source (MV3, zero remote code)
├── docs/assets/        # Hero and preset preview GIFs
├── dist/               # Generated browser builds (gitignored)
├── scripts/            # Build, verify, asset, and Firefox self-sign tools
├── companion/          # Optional Go Native Messaging host
├── site/               # Optional GitHub Pages installation portal
├── PRIVACY.md
├── THIRD_PARTY_NOTICES.md
├── LICENSE
└── package.json
```

---

## Open source

- **Source code:** [github.com/vivwerq/vanish](https://github.com/vivwerq/vanish)
- **Releases:** [github.com/vivwerq/vanish/releases](https://github.com/vivwerq/vanish/releases)
- **Issues:** [github.com/vivwerq/vanish/issues](https://github.com/vivwerq/vanish/issues)

---

## Credits

Created by **XC0MRADE Technologies**.  
VANISH is an independent experimental project and is not affiliated with Google, WhatsApp, Meta, Mozilla, Microsoft, or any browser vendor listed above.

**Leave the meeting. Keep the moment.**
