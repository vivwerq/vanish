/**
 * Local MediaPipe Tasks Vision worker page (extension-origin CSP).
 * Zero remotely hosted code: loads bundled @mediapipe/tasks-vision, WASM,
 * hand_landmarker.task, and selfie_segmenter.tflite from this extension package.
 */
const api = globalThis.browser ?? globalThis.chrome;
const BASE_URL = api.runtime.getURL("vendor/mediapipe");

let visionMod = null;
let fileset = null;
let handLandmarker = null;
let imageSegmenter = null;
let ready = false;
let lastTs = 0;

function reply(type, payload = {}, transfer = []) {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage({ source: "VANISH_VISION", type, ...payload }, "*", transfer);
  }
}

async function createWithFallback(createFn) {
  try {
    return await createFn("GPU");
  } catch (_) {
    return await createFn("CPU");
  }
}

async function initVision() {
  try {
    visionMod = await import(`${BASE_URL}/vision_bundle.mjs`);
    fileset = await visionMod.FilesetResolver.forVisionTasks(`${BASE_URL}/wasm`);
    ready = true;
    reply("VISION_READY", { ready: true });
  } catch (err) {
    console.warn("[VANISH Vision] Local MediaPipe unavailable:", err);
    ready = false;
    reply("VISION_READY", { ready: false, error: String(err?.message || err) });
  }
}

async function ensureHandLandmarker() {
  if (handLandmarker || !ready) return handLandmarker;
  handLandmarker = await createWithFallback((delegate) =>
    visionMod.HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: `${BASE_URL}/models/hand_landmarker.task`,
        delegate
      },
      runningMode: "VIDEO",
      numHands: 1
    })
  );
  return handLandmarker;
}

async function ensureSegmenter() {
  if (imageSegmenter || !ready) return imageSegmenter;
  imageSegmenter = await createWithFallback((delegate) =>
    visionMod.ImageSegmenter.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: `${BASE_URL}/models/selfie_segmenter.tflite`,
        delegate
      },
      runningMode: "VIDEO",
      outputConfidenceMasks: true,
      outputCategoryMask: false
    })
  );
  return imageSegmenter;
}

function classifyGestures(lm) {
  if (!lm || lm.length < 21) return { openPalm: false, peace: false };
  const wrist = lm[0];
  const isExtended = (tip, pip) => {
    const tipDist = Math.hypot(lm[tip].x - wrist.x, lm[tip].y - wrist.y);
    const pipDist = Math.hypot(lm[pip].x - wrist.x, lm[pip].y - wrist.y);
    return tipDist > pipDist * 1.12 && lm[tip].y < lm[pip].y + 0.03;
  };
  const index = isExtended(8, 6);
  const middle = isExtended(12, 10);
  const ring = isExtended(16, 14);
  const pinky = isExtended(20, 18);
  const thumbSpan = Math.hypot(lm[4].x - lm[2].x, lm[4].y - lm[2].y);
  const palmWidth = Math.hypot(lm[5].x - lm[17].x, lm[5].y - lm[17].y) || 0.1;
  const thumbOpen = thumbSpan > palmWidth * 0.45;

  const openPalm = index && middle && ring && pinky && thumbOpen;
  const peace = index && middle && !ring && !pinky;
  return { openPalm, peace };
}

async function confidenceMaskToBitmap(mask) {
  const w = mask.width;
  const h = mask.height;
  const floats = mask.getAsFloat32Array();
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let i = 0; i < floats.length; i++) {
    const v = Math.max(0, Math.min(255, Math.round(floats[i] * 255)));
    const o = i * 4;
    d[o] = v;
    d[o + 1] = v;
    d[o + 2] = v;
    d[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return createImageBitmap(canvas);
}

window.addEventListener("message", async (event) => {
  const msg = event.data;
  if (!msg || msg.source !== "VANISH_CONTENT" || msg.type !== "PROCESS_FRAME") return;
  const bitmap = msg.bitmap;
  if (!bitmap) return;

  let openPalm = false;
  let peace = false;
  let maskBitmap = null;

  try {
    if (ready) {
      lastTs = Math.max(lastTs + 1, Math.round(performance.now()));

      if (msg.wantGesture) {
        const hl = await ensureHandLandmarker();
        if (hl) {
          const res = hl.detectForVideo(bitmap, lastTs);
          const g = classifyGestures(res?.landmarks?.[0]);
          openPalm = g.openPalm;
          peace = g.peace;
        }
      }

      if (msg.wantMask) {
        const seg = await ensureSegmenter();
        if (seg) {
          const res = seg.segmentForVideo(bitmap, lastTs);
          const conf = res?.confidenceMasks?.[0];
          if (conf) {
            maskBitmap = await confidenceMaskToBitmap(conf);
            conf.close?.();
          }
        }
      }
    }
  } catch (err) {
    console.warn("[VANISH Vision] Frame error:", err);
  } finally {
    try { bitmap.close?.(); } catch (_) {}
  }

  reply(
    "VISION_RESULT",
    { openPalm, peace, maskBitmap },
    maskBitmap ? [maskBitmap] : []
  );
});

initVision();
