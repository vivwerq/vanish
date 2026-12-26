#!/usr/bin/env node
/**
 * Builds unpacked browser-specific extensions in dist/<target>/, optional Go
 * native companion binaries (when `go` is available), Debian package (when
 * `dpkg-deb` is available), canonical GitHub release assets, and SHA256SUMS.
 *
 * Usage:
 *   node scripts/build.mjs                              # Standard builds (includes local MediaPipe)
 *   node scripts/build.mjs --lite                       # Also builds ultra-small lite zips (no ML assets)
 *   node scripts/build.mjs --gecko-id me@example.com    # Custom Firefox ID for personal self-signing
 *   node scripts/build.mjs --name "VANISH Personal"     # Custom extension display name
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
const COMPANION = path.join(ROOT, "companion");

function getFlagValue(flag) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) return process.argv[idx + 1];
  return null;
}

const includeLite = process.argv.includes("--lite");
const includeRelease = process.argv.includes("--release");
const customGeckoId = getFlagValue("--gecko-id") || "vanish-meet-exit@vanish-extension.dev";
const customName = getFlagValue("--name");

const BASE_MANIFEST = JSON.parse(
  fs.readFileSync(path.join(SRC, "manifest.base.json"), "utf8")
);
const VERSION = BASE_MANIFEST.version;

const TARGETS = [
  { id: "chrome-brave", family: "chromium" },
  { id: "edge", family: "chromium" },
  { id: "opera", family: "chromium" },
  { id: "firefox", family: "firefox" }
];

function hasCmd(cmd) {
  try {
    execFileSync("which", [cmd], { stdio: "ignore" });
    return true;
  } catch (_) {
    return false;
  }
}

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
  if (customName) m.name = customName;
  if (lite) {
    m.web_accessible_resources = [
      {
        resources: ["vision/vision.html", "vision/vision.js"],
        matches: [
          "https://meet.google.com/*",
          "https://web.whatsapp.com/*"
        ]
      }
    ];
  }

  if (target.family === "firefox") {
    m.background = { scripts: ["background.js"] };
    m.browser_specific_settings = {
      gecko: {
        id: customGeckoId,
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

function formatSize(filePath) {
  const bytes = fs.statSync(filePath).size;
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`;
}

function detectAvailableOverlays() {
  const dir = path.join(SRC, "assets", "overlays");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(".webm"))
    .map((f) => path.basename(f, ".webm"))
    .sort();
}

function bundleClassicScripts(srcDir, relFiles, destPath, banner, overlays = []) {
  const parts = [
    `/* ${banner} — concatenated readable classic scripts (atomic load) */`,
    "(() => {",
    `globalThis.__VANISH_AVAILABLE_OVERLAYS__ = ${JSON.stringify(overlays)};`
  ];
  for (const rel of relFiles) {
    const code = fs.readFileSync(path.join(srcDir, rel), "utf8");
    parts.push(`\n/* --- ${rel} --- */\n${code}\n`);
  }
  parts.push("})();\n");
  fs.writeFileSync(destPath, parts.join(""));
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
  const overlays = detectAvailableOverlays();
  // Bundle MAIN-world and isolated-world content scripts into single atomic files
  // so document_start injection never suffers missing-module races on strict sites (e.g. WhatsApp Web).
  if (Array.isArray(manifest.content_scripts)) {
    if (manifest.content_scripts[0]?.js?.length > 1) {
      bundleClassicScripts(
        SRC,
        manifest.content_scripts[0].js,
        path.join(outDir, "main.bundle.js"),
        "VANISH MAIN world bundle",
        overlays
      );
      manifest.content_scripts[0].js = ["main.bundle.js"];
    }
    if (manifest.content_scripts[1]?.js?.length > 1) {
      bundleClassicScripts(
        SRC,
        manifest.content_scripts[1].js,
        path.join(outDir, "content.bundle.js"),
        "VANISH isolated content bundle",
        overlays
      );
      manifest.content_scripts[1].js = ["content.bundle.js"];
    }
  }

  fs.writeFileSync(
    path.join(outDir, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n"
  );

  for (const doc of ["LICENSE", "THIRD_PARTY_NOTICES.md", "HOW_TO_USE.txt"]) {
    const docPath = path.join(ROOT, doc);
    if (fs.existsSync(docPath)) {
      fs.copyFileSync(docPath, path.join(outDir, doc));
    }
  }

  if (includeRelease) {
    makeZip(outDir, zipPath);
    console.log(`[ok] ${target.id}${suffix} -> ${path.relative(ROOT, zipPath)} (${formatSize(zipPath)})`);
    if (!lite && target.id === "chrome-brave") {
      fs.copyFileSync(zipPath, path.join(RELEASE, "VANISH-Extension-Chromium.zip"));
    }
    if (!lite && target.id === "firefox") {
      fs.copyFileSync(zipPath, path.join(RELEASE, "VANISH-Extension-Firefox.zip"));
    }
  } else {
    console.log(`[ok] ${target.id}${suffix} -> ${path.relative(ROOT, outDir)}/`);
  }
}

function buildCompanion() {
  if (!fs.existsSync(path.join(COMPANION, "main.go")) || !hasCmd("go")) {
    console.log("[skip] Go not installed or companion/ missing; skipping native companion build.");
    return;
  }

  const linuxBin = path.join(RELEASE, "VANISH-Companion-Linux-x64");
  const winBin = path.join(RELEASE, "VANISH-Companion-Windows-x64.exe");

  execFileSync("go", ["build", "-trimpath", "-ldflags=-s -w", "-o", linuxBin, "."], {
    cwd: COMPANION,
    env: { ...process.env, GOOS: "linux", GOARCH: "amd64", CGO_ENABLED: "0" }
  });
  console.log(`[ok] companion linux/amd64 -> ${path.relative(ROOT, linuxBin)} (${formatSize(linuxBin)})`);

  execFileSync("go", ["build", "-trimpath", "-ldflags=-s -w", "-o", winBin, "."], {
    cwd: COMPANION,
    env: { ...process.env, GOOS: "windows", GOARCH: "amd64", CGO_ENABLED: "0" }
  });
  console.log(`[ok] companion windows/amd64 -> ${path.relative(ROOT, winBin)} (${formatSize(winBin)})`);

  if (hasCmd("dpkg-deb")) {
    const pkgRoot = path.join(DIST, "deb-staging");
    const debName = `vanish_${VERSION}_amd64.deb`;
    const debPath = path.join(RELEASE, debName);
    fs.rmSync(pkgRoot, { recursive: true, force: true });
    fs.mkdirSync(path.join(pkgRoot, "DEBIAN"), { recursive: true });
    fs.mkdirSync(path.join(pkgRoot, "usr", "local", "bin"), { recursive: true });
    fs.mkdirSync(path.join(pkgRoot, "usr", "share", "doc", "vanish-companion"), { recursive: true });

    const control = [
      "Package: vanish-companion",
      `Version: ${VERSION}`,
      "Section: video",
      "Priority: optional",
      "Architecture: amd64",
      "Maintainer: VANISH Contributors <vanish@xcomrade.tech>",
      "Description: Optional lightweight Native Messaging host for VANISH",
      " Core VANISH functionality runs inside the browser extension without this package.",
      ""
    ].join("\n");
    fs.writeFileSync(path.join(pkgRoot, "DEBIAN", "control"), control);
    const destBin = path.join(pkgRoot, "usr", "local", "bin", "vanish-companion");
    fs.copyFileSync(linuxBin, destBin);
    fs.chmodSync(destBin, 0o755);
    if (fs.existsSync(path.join(ROOT, "INSTALLATION.md"))) {
      fs.copyFileSync(
        path.join(ROOT, "INSTALLATION.md"),
        path.join(pkgRoot, "usr", "share", "doc", "vanish-companion", "INSTALLATION.md")
      );
    }
    execFileSync("dpkg-deb", ["--build", "--root-owner-group", pkgRoot, debPath], { stdio: "pipe" });
    fs.rmSync(pkgRoot, { recursive: true, force: true });
    console.log(`[ok] debian package -> ${path.relative(ROOT, debPath)} (${formatSize(debPath)})`);
  }
}

function writeChecksums() {
  const files = fs.readdirSync(RELEASE)
    .filter((f) => f !== "SHA256SUMS" && fs.statSync(path.join(RELEASE, f)).isFile())
    .sort();
  const lines = files.map((f) => {
    const hash = crypto.createHash("sha256").update(fs.readFileSync(path.join(RELEASE, f))).digest("hex");
    return `${hash}  ${f}`;
  });
  fs.writeFileSync(path.join(RELEASE, "SHA256SUMS"), lines.join("\n") + "\n");
  console.log(`[ok] wrote release/SHA256SUMS (${lines.length} files)`);
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  if (includeRelease) {
    fs.rmSync(RELEASE, { recursive: true, force: true });
    fs.mkdirSync(RELEASE, { recursive: true });
  }

  for (const target of TARGETS) {
    buildTarget(target, false);
    if (includeLite) buildTarget(target, true);
  }

  if (includeRelease) {
    buildCompanion();
    if (fs.existsSync(path.join(ROOT, "INSTALLATION.md"))) {
      fs.copyFileSync(path.join(ROOT, "INSTALLATION.md"), path.join(RELEASE, "INSTALLATION.md"));
    }
    writeChecksums();
    console.log("[done] All packages built in dist/ and release/.");
  } else {
    console.log("[done] All unpacked browser extensions built in dist/.");
  }
}

main();
