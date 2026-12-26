#!/usr/bin/env node
/**
 * Builds unpacked browser-specific extensions in dist/<target>/ and store-ready
 * .zip archives in release/ for Chrome (+ Brave/Vivaldi/Arc), Edge, Firefox, and Opera.
 *
 * Usage:
 *   node scripts/build.mjs            # Full builds (includes local MediaPipe WASM/models)
 *   node scripts/build.mjs --lite     # Also builds ultra-small lite zips (no ML assets)
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const DIST = path.join(ROOT, "dist");
const RELEASE = path.join(ROOT, "release");

const includeLite = process.argv.includes("--lite");

const BASE_MANIFEST = JSON.parse(
  fs.readFileSync(path.join(SRC, "manifest.base.json"), "utf8")
);
const VERSION = BASE_MANIFEST.version;

const TARGETS = [
  { id: "chrome-brave", family: "chromium", label: "Chrome / Brave / Vivaldi / Arc" },
  { id: "edge", family: "chromium", label: "Microsoft Edge" },
  { id: "opera", family: "chromium", label: "Opera" },
  { id: "firefox", family: "firefox", label: "Firefox / Zen / LibreWolf" }
];

function copyRecursive(src, dest, skipRel = () => false, root = src) {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of entries) {
    const fullSrc = path.join(src, entry.name);
    const rel = path.relative(root, fullSrc).replace(/\\/g, "/");
    if (skipRel(rel)) continue;
    const fullDest = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(fullSrc, fullDest, skipRel, root);
    } else {
      fs.copyFileSync(fullSrc, fullDest);
    }
  }
}

function buildManifest(target, lite) {
  const m = structuredClone(BASE_MANIFEST);

  if (lite) {
    // Lite variant strips MediaPipe binaries; clean-plate & procedural VFX still work 100% locally.
    m.web_accessible_resources = [
      {
        resources: ["vision/vision.html", "vision/vision.js"],
        matches: ["https://meet.google.com/*"]
      }
    ];
  }

  if (target.family === "firefox") {
    m.background = { scripts: ["background.js"] };
    m.browser_specific_settings = {
      gecko: {
        id: "vanish-meet-exit@vanish-extension.dev",
        strict_min_version: "128.0",
        data_collection_permissions: {
          required: ["none"]
        }
      }
    };
  } else {
    m.background = { service_worker: "background.js" };
    if (Array.isArray(m.web_accessible_resources)) {
      m.web_accessible_resources = m.web_accessible_resources.map((entry) => ({
        ...entry,
        use_dynamic_url: true
      }));
    }
  }

  return m;
}

function makeZip(dir, zipPath) {
  if (fs.existsSync(zipPath)) fs.rmSync(zipPath);
  execFileSync("zip", ["-rq", "-9", zipPath, "."], { cwd: dir });
}

function buildTarget(target, lite = false) {
  const suffix = lite ? "-lite" : "";
  const outDir = path.join(DIST, `${target.id}${suffix}`);
  const zipPath = path.join(RELEASE, `vanish-v${VERSION}-${target.id}${suffix}.zip`);

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  copyRecursive(SRC, outDir, (rel) => {
    if (rel === "manifest.base.json") return true;
    if (rel === "vendor/mediapipe/checksums.json") return true;
    if (lite && rel.startsWith("vendor/mediapipe")) return true;
    return false;
  });

  const manifest = buildManifest(target, lite);
  fs.writeFileSync(
    path.join(outDir, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n"
  );

  // Include legal notices inside every distribution package
  for (const doc of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) {
    const docPath = path.join(ROOT, doc);
    if (fs.existsSync(docPath)) {
      fs.copyFileSync(docPath, path.join(outDir, doc));
    }
  }

  makeZip(outDir, zipPath);
  const mb = (fs.statSync(zipPath).size / (1024 * 1024)).toFixed(2);
  const kb = (fs.statSync(zipPath).size / 1024).toFixed(1);
  const sizeStr = Number(mb) >= 1 ? `${mb} MB` : `${kb} KB`;
  console.log(`[ok] ${target.id}${suffix.padEnd(5)} -> ${path.relative(ROOT, zipPath)} (${sizeStr})`);
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(RELEASE, { recursive: true });

  const vendorReady = fs.existsSync(path.join(SRC, "vendor", "mediapipe", "vision_bundle.mjs"));
  if (!vendorReady) {
    console.warn("[warn] Local MediaPipe assets missing. Run `node scripts/vendor-mediapipe.mjs` for full AI vision builds.");
  }

  for (const target of TARGETS) {
    buildTarget(target, false);
    if (includeLite) buildTarget(target, true);
  }
  console.log("[done] All browser packages built in dist/ and release/.");
}

main();
