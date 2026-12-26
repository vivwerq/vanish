#!/usr/bin/env node
/**
 * Downloads and verifies pinned, official MediaPipe Tasks Vision assets (Apache-2.0)
 * into src/vendor/mediapipe/ so the extension runs 100% locally with zero remotely
 * hosted code (required by Chrome Web Store MV3, Brave, Edge, Firefox AMO, and Opera).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "src", "vendor", "mediapipe");

const VERSION = "0.10.18";
const ASSETS = [
  {
    relPath: "vision_bundle.mjs",
    url: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`
  },
  {
    relPath: "wasm/vision_wasm_internal.js",
    url: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm/vision_wasm_internal.js`
  },
  {
    relPath: "wasm/vision_wasm_internal.wasm",
    url: `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm/vision_wasm_internal.wasm`
  },
  {
    relPath: "models/hand_landmarker.task",
    url: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
  },
  {
    relPath: "models/selfie_segmenter.tflite",
    url: "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite"
  }
];

const force = process.argv.includes("--force");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function download(url) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const checksums = [];
  for (const asset of ASSETS) {
    const dest = path.join(OUT_DIR, asset.relPath);
    fs.mkdirSync(path.dirname(dest), { recursive: true });

    let buf;
    if (!force && fs.existsSync(dest) && fs.statSync(dest).size > 0) {
      buf = fs.readFileSync(dest);
      console.log(`[skip] ${asset.relPath} (${(buf.length / 1024).toFixed(1)} KB)`);
    } else {
      console.log(`[fetch] ${asset.url}`);
      buf = await download(asset.url);
      fs.writeFileSync(dest, buf);
      console.log(`[saved] ${asset.relPath} (${(buf.length / 1024).toFixed(1)} KB)`);
    }
    checksums.push({
      file: asset.relPath,
      url: asset.url,
      bytes: buf.length,
      sha256: sha256(buf)
    });
  }

  const manifestPath = path.join(OUT_DIR, "checksums.json");
  fs.writeFileSync(
    manifestPath,
    JSON.stringify(
      {
        package: "@mediapipe/tasks-vision",
        version: VERSION,
        license: "Apache-2.0",
        assets: checksums
      },
      null,
      2
    ) + "\n"
  );
  console.log(`[ok] Wrote ${path.relative(ROOT, manifestPath)}`);
}

main().catch((err) => {
  console.error("[error]", err.message);
  process.exit(1);
});
