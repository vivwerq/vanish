# Third-Party Notices

This extension includes unmodified, locally vendored components from Google MediaPipe:

- **Package:** `@mediapipe/tasks-vision` v0.10.18
- **License:** Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- **Files included under `vendor/mediapipe/`:**
  - `vision_bundle.mjs` — from `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs`
  - `wasm/vision_wasm_internal.js` — from `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm/vision_wasm_internal.js`
  - `wasm/vision_wasm_internal.wasm` — from `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm/vision_wasm_internal.wasm`
  - `models/hand_landmarker.task` — from `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
  - `models/selfie_segmenter.tflite` — from `https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite`

Exact byte lengths and SHA-256 checksums are recorded in `src/vendor/mediapipe/checksums.json` and reproduced by `node scripts/vendor-mediapipe.mjs`.
All authored extension files under `src/` (outside `src/vendor/`) are readable, unobfuscated JavaScript licensed under the MIT License (`LICENSE`).
