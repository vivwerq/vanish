# Privacy Policy — VANISH

**Effective date:** December 26, 2026  
**Extension:** VANISH — Cinematic Meet Exit (v0.2.0)

## Summary

**VANISH does not collect, store, transmit, sell, or share any personal data, camera frames, microphone audio, or browsing activity.**

## How your data is handled

- **100% local processing:** Camera frames, empty-room clean plates, person-silhouette masks, hand-gesture detection, and visual/audio effects are computed exclusively inside your browser on your own device.
- **No remote code or external APIs:** All code, WebAssembly runtimes, and machine learning models (`@mediapipe/tasks-vision`, hand landmarker, and selfie segmenter) are bundled locally inside the extension package. No CDN requests or analytics pings are made.
- **Outgoing video/audio stream:** When you join a Google Meet call, the transformed canvas video (and, only if you explicitly enable outgoing sound effects, mixed SFX audio) is handed directly to Google Meet's normal WebRTC stream — exactly like a standard camera feed. VANISH has no servers of its own.
- **Extension settings:** Your preferences (selected exit preset, duration, sound toggle, gesture trigger toggle) are saved locally using the browser's built-in `storage` API (`storage.sync` / `storage.local`) and never sent to VANISH servers.
- **Host permissions (`https://meet.google.com/*`, `https://web.whatsapp.com/*`):** Used solely to hook the local outgoing WebRTC video track during an exit, display the optional in-call button/toast overlay, and click the call's Leave/End button after the effect finishes (when auto-leave is enabled).

## Contact

For privacy questions, open an issue in the extension's source repository or contact the publisher email listed on the browser store page.
