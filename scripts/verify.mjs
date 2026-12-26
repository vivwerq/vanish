#!/usr/bin/env node
/**
 * Automated verification for VANISH v0.2:
 *  - JS syntax check across all authored files
 *  - Zero Remotely Hosted Code / CDN imports check
 *  - MediaPipe SHA-256 checksum verification
 *  - Manifest integrity & file-existence check for all 4 browser targets
 *  - Zip integrity check via unzip -t
 */
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const DIST = path.join(ROOT, "dist");
const RELEASE = path.join(ROOT, "release");

let passed = 0;
let failed = 0;

function ok(msg) {
  passed++;
  console.log(`  PASS  ${msg}`);
}
function fail(msg) {
  failed++;
  console.error(`  FAIL  ${msg}`);
}

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

console.log("1) JS syntax checks");
for (const file of walkFiles(SRC)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  if (rel.includes("/vendor/")) continue;
  if (!file.endsWith(".js") && !file.endsWith(".mjs")) continue;
  try {
    execFileSync("node", ["--check", file], { stdio: "pipe" });
    ok(`syntax: ${rel}`);
  } catch (err) {
    fail(`syntax: ${rel} -> ${err.stderr?.toString() || err.message}`);
  }
}

console.log("\n2) Zero remotely hosted code / CDN check");
const banned = [
  /cdn\.jsdelivr\.net/i,
  /unpkg\.com/i,
  /cdnjs\.cloudflare\.com/i,
  /storage\.googleapis\.com/i,
  /esm\.sh/i,
  /import\s*\(\s*["'`]https?:/i,
  /<script[^>]+src=["']https?:/i
];
let clean = true;
for (const file of walkFiles(SRC)) {
  const rel = path.relative(ROOT, file).replace(/\\/g, "/");
  if (rel.includes("/vendor/")) continue;
  if (!/\.(js|mjs|html|css|json)$/.test(file)) continue;
  const txt = fs.readFileSync(file, "utf8");
  for (const re of banned) {
    if (re.test(txt)) {
      fail(`remote reference ${re} found in ${rel}`);
      clean = false;
    }
  }
}
if (clean) ok("no remote JS/WASM/model references in authored source");

console.log("\n3) Vendored MediaPipe SHA-256 verification");
const checksumsPath = path.join(SRC, "vendor", "mediapipe", "checksums.json");
if (fs.existsSync(checksumsPath)) {
  const meta = JSON.parse(fs.readFileSync(checksumsPath, "utf8"));
  for (const asset of meta.assets) {
    const p = path.join(SRC, "vendor", "mediapipe", asset.file);
    if (!fs.existsSync(p)) {
      fail(`missing vendored asset: ${asset.file}`);
      continue;
    }
    const buf = fs.readFileSync(p);
    const actual = crypto.createHash("sha256").update(buf).digest("hex");
    if (actual === asset.sha256 && buf.length === asset.bytes) {
      ok(`sha256 verified: ${asset.file} (${(buf.length / 1024).toFixed(1)} KB)`);
    } else {
      fail(`sha256 mismatch: ${asset.file}`);
    }
  }
} else {
  fail("checksums.json missing in src/vendor/mediapipe/");
}

console.log("\n4) Cross-browser dist manifest & referenced file checks");
for (const target of ["chrome-brave", "edge", "opera", "firefox"]) {
  const dir = path.join(DIST, target);
  const mPath = path.join(dir, "manifest.json");
  if (!fs.existsSync(mPath)) {
    fail(`missing manifest: dist/${target}/manifest.json`);
    continue;
  }
  const m = JSON.parse(fs.readFileSync(mPath, "utf8"));
  if (m.manifest_version !== 3) fail(`${target}: manifest_version !== 3`);
  else ok(`${target}: MV3 valid (v${m.version})`);

  const hosts = m.host_permissions || [];
  if (hosts.includes("https://meet.google.com/*") && hosts.includes("https://web.whatsapp.com/*")) {
    ok(`${target}: supports meet.google.com and web.whatsapp.com`);
  } else {
    fail(`${target}: missing expected host_permissions (${hosts.join(", ")})`);
  }

  const refs = new Set([
    m.action?.default_popup,
    m.options_ui?.page,
    m.background?.service_worker,
    ...(m.background?.scripts || []),
    ...Object.values(m.icons || {}),
    ...Object.values(m.action?.default_icon || {})
  ].filter(Boolean));
  for (const cs of m.content_scripts || []) {
    for (const js of cs.js || []) refs.add(js);
  }
  let missingRef = false;
  for (const r of refs) {
    if (!fs.existsSync(path.join(dir, r))) {
      fail(`${target}: missing referenced file ${r}`);
      missingRef = true;
    }
  }
  if (!missingRef) ok(`${target}: all ${refs.size} manifest file references exist`);

  if (target === "firefox") {
    const g = m.browser_specific_settings?.gecko;
    if (
      g?.id &&
      g?.strict_min_version === "128.0" &&
      Array.isArray(g?.data_collection_permissions?.required) &&
      g.data_collection_permissions.required.includes("none") &&
      Array.isArray(m.background?.scripts)
    ) {
      ok("firefox: gecko.id, min_version 128.0, data_collection_permissions, background.scripts valid");
    } else {
      fail("firefox: missing required gecko manifest fields");
    }
  } else {
    if (m.background?.service_worker) ok(`${target}: background.service_worker set`);
    else fail(`${target}: missing background.service_worker`);
  }
}

console.log("\n5) Optional release/ checks");
if (fs.existsSync(RELEASE)) {
  const zips = fs.readdirSync(RELEASE).filter((f) => f.endsWith(".zip")).sort();
  for (const z of zips) {
    try {
      execFileSync("unzip", ["-tq", path.join(RELEASE, z)], { stdio: "pipe" });
      ok(`zip ok: release/${z}`);
    } catch (_) {
      fail(`zip corrupt: release/${z}`);
    }
  }
  const sumsPath = path.join(RELEASE, "SHA256SUMS");
  if (fs.existsSync(sumsPath)) {
    const lines = fs.readFileSync(sumsPath, "utf8").trim().split("\n").filter(Boolean);
    let badSum = 0;
    for (const line of lines) {
      const [expected, name] = line.split(/\s+/);
      const full = path.join(RELEASE, name);
      if (!fs.existsSync(full)) { badSum++; continue; }
      const actual = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
      if (actual !== expected) badSum++;
    }
    if (badSum === 0) ok(`SHA256SUMS verified (${lines.length} files)`);
    else fail(`SHA256SUMS had ${badSum} mismatches`);
  }
} else {
  ok("release/ not present (unpacked dist-only mode)");
}

console.log("\n6) Installation portal & workflows checks");
for (const p of [
  "site/index.html",
  "site/styles.css",
  "site/app.js",
  "INSTALLATION.md",
  ".github/workflows/pages.yml",
  "companion/main.go"
]) {
  if (fs.existsSync(path.join(ROOT, p))) ok(`exists: ${p}`);
  else fail(`missing: ${p}`);
}

try {
  execFileSync("node", ["--check", path.join(ROOT, "site", "app.js")], { stdio: "pipe" });
  ok("syntax: site/app.js");
} catch (err) {
  fail(`syntax: site/app.js -> ${err.message}`);
}

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
process.exit(failed > 0 ? 1 : 0);
