# VANISH — Cinematic Meet Exit (v0.2.0)

Make your Google Meet exit unforgettable. VANISH intercepts your outgoing camera stream **100% locally**, dissolves *you* into movie-grade particle VFX with optional synthesized sound, holds the ending frame so WebRTC delivers it to everyone on the call, and leaves Meet cleanly.

## What's New in v0.2.0

- **6 cinematic exit presets:** *Raven Swarm* (articulated 6-phase flapping crow sprites, tumbling feathers, ink smoke, depth blur), *Ash Drift*, *Spark Portal*, *Smoke Bomb*, *Signal Lost (CRT)*, and *Noir Curtain*.
- **Real person dissolve:** Works with **3 tiers** — bundled local MediaPipe selfie segmentation, 1-click **Capture Empty Room** clean-plate difference keying (reveals your empty chair!), or motion-weighted procedural silhouette VFX.
- **Studio Preview Sandbox (`options/options.html`):** Test every preset, clean-plate mode, duration, gesture settings, and sound effects with a built-in demo actor or your real webcam before joining a call.
- **Zero Remotely Hosted Code:** `@mediapipe/tasks-vision` v0.10.18, WASM, `hand_landmarker.task`, and `selfie_segmenter.tflite` are vendored locally with verified SHA-256 checksums (`THIRD_PARTY_NOTICES.md`) and run inside an isolated extension-origin iframe (`vision/vision.html`).
- **Hands-free gesture safety:** Targets *only your own* camera stream (never other participants), requires a **configurable hold timer** (default 1.4s), renders a Shadow DOM countdown ring, and lets you press **`Esc` to cancel**.
- **In-Meet HUD & hotkeys:** Floating pill button inside calls, **`Alt+Shift+V`** keyboard shortcut, Shadow DOM toast messages (no `alert()`), SPA call-change auto-reset, and multi-language Leave button detection.
- **Camera privacy & leak fixes:** Proxies `processedTrack.stop()`, `enabled`, `getSettings()`, `getCapabilities()`, and `applyConstraints()` so turning off your camera in Meet turns off your physical webcam LED. Includes a background-tab frame pump so your video doesn't freeze when switching tabs.
- **Cross-browser build kit:** Generates ready-to-submit MV3 packages for **Chrome / Brave / Vivaldi / Arc**, **Edge**, **Opera**, and **Firefox** (`data_collection_permissions: ["none"]`, `strict_min_version: "128.0"`).

## Quick Install (Unpacked)

1. Build (or use the prebuilt `dist/` folder):
   ```bash
   npm run build
   npm run verify
   ```
2. **Chrome / Brave / Edge / Opera:** Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`), enable **Developer mode**, click **Load unpacked**, and select `dist/chrome-brave` (or `dist/edge`, `dist/opera`).
3. **Firefox:** Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → pick `dist/firefox/manifest.json`.
4. Open or reload `https://meet.google.com/`, turn your camera on, and trigger VANISH via:
   - the floating **VANISH** pill button inside the call,
   - the toolbar popup,
   - **`Alt+Shift+V`**, or
   - your configured hand gesture (toggle on in popup/Studio).

## Project Structure

- `src/manifest.base.json` — shared MV3 manifest template.
- `src/shared/` — cross-browser API wrapper, defaults, and preset metadata.
- `src/engine/` — procedural sprites, Web Audio SFX synth, clean-plate segmentation, and 6-preset VFX engine.
- `src/main.js` — `MAIN` world `getUserMedia` interceptor and track proxy.
- `src/content.js` — Shadow DOM HUD, gesture hold ring, SPA reset, multi-locale Leave detector, and `vision.html` bridge.
- `src/vision/` — isolated extension-origin MediaPipe runner (GPU → CPU fallback).
- `src/popup/` — refined control popup with live camera status and preset selector.
- `src/options/` — full-screen Studio & Preview Sandbox.
- `src/vendor/mediapipe/` — locally vendored Apache-2.0 MediaPipe assets + `checksums.json`.
- `scripts/` — `generate_assets.py`, `vendor-mediapipe.mjs`, `build.mjs`, `verify.mjs`.
- `store-assets/` — promo tile (440×280) and hero graphic (1280×800).
- `PRIVACY.md`, `PUBLISHING.md`, `THIRD_PARTY_NOTICES.md`, `LICENSE`.

## Scripts

```bash
npm run assets   # Regenerate icons & store banners
npm run vendor   # Re-download & checksum-verify local MediaPipe assets
npm run build    # Build dist/* and release/*.zip (full + lite)
npm run verify   # Run syntax, RHC, SHA-256, manifest, and zip checks
```

## Publishing

See [PUBLISHING.md](PUBLISHING.md) for step-by-step instructions covering Chrome, Brave, Edge, Firefox, Opera, Vivaldi/Arc, and Safari.

## Future App Roadmap

For native desktop apps (Zoom desktop, Teams desktop, FaceTime, Discord desktop), the VFX engine in `src/engine/` can be wrapped inside a standalone virtual-camera app (e.g., OBS plugin or Tauri/Electron + CoreMediaIO on macOS / DirectShow on Windows / `v4l2loopback` on Linux).
