(() => {
  "use strict";

  const shared = globalThis.__VANISH_SHARED__;
  const presetsMod = globalThis.__VANISH_MODULES__.presets;
  const engineMod = globalThis.__VANISH_MODULES__.vfxEngine;
  const audioMod = globalThis.__VANISH_MODULES__.audio;

  const canvas = document.getElementById("stageCanvas");
  const ctx = canvas.getContext("2d");
  const stageOverlay = document.getElementById("stageOverlay");
  const progressFill = document.querySelector("#stageProgress span");
  const presetStrip = document.getElementById("presetStrip");
  const playBtn = document.getElementById("playBtn");
  const resetBtn = document.getElementById("resetBtn");
  const camToggleBtn = document.getElementById("camToggleBtn");
  const capturePlateBtn = document.getElementById("capturePlateBtn");
  const soundTestBtn = document.getElementById("soundTestBtn");
  const visionStatus = document.getElementById("visionStatus");
  const saveNote = document.getElementById("saveNote");

  const durationRange = document.getElementById("durationRange");
  const durVal = document.getElementById("durVal");
  const holdFinalRange = document.getElementById("holdFinalRange");
  const holdFinalVal = document.getElementById("holdFinalVal");
  const gestureHoldRange = document.getElementById("gestureHoldRange");
  const gestureHoldVal = document.getElementById("gestureHoldVal");
  const gestureType = document.getElementById("gestureType");
  const sfxVolume = document.getElementById("sfxVolume");
  const volVal = document.getElementById("volVal");

  const toggles = {
    autoLeave: document.getElementById("autoLeave"),
    showInMeetButton: document.getElementById("showInMeetButton"),
    useSegmentation: document.getElementById("useSegmentation"),
    gestureEnabled: document.getElementById("gestureEnabled"),
    localSfx: document.getElementById("localSfx"),
    outgoingSfx: document.getElementById("outgoingSfx"),
    autoMuteMic: document.getElementById("autoMuteMic")
  };

  let settings = { ...shared.DEFAULT_SETTINGS };
  const engine = engineMod.createEngine({ width: canvas.width, height: canvas.height });

  // Offscreen synthetic demo actor so users can preview every effect even without a webcam
  const demoCanvas = document.createElement("canvas");
  demoCanvas.width = 960;
  demoCanvas.height = 540;
  const demoCtx = demoCanvas.getContext("2d");

  const webcamVideo = document.createElement("video");
  webcamVideo.muted = true;
  webcamVideo.playsInline = true;
  let webcamStream = null;
  let useWebcam = false;

  // Optional local MediaPipe host iframe for testing AI mask / gestures in Studio
  let visionIframe = null;
  let visionReady = false;
  let visionBusy = false;
  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = 256;
  frameCanvas.height = 144;
  const frameCtx = frameCanvas.getContext("2d");

  function drawDemoScene(nowSec, emptyOnly = false) {
    const w = demoCanvas.width;
    const h = demoCanvas.height;
    const dctx = demoCtx;

    // Warm studio room wall gradient
    const wall = dctx.createLinearGradient(0, 0, w, h);
    wall.addColorStop(0, "#1d2433");
    wall.addColorStop(0.55, "#232c3d");
    wall.addColorStop(1, "#121722");
    dctx.fillStyle = wall;
    dctx.fillRect(0, 0, w, h);

    // Subtle window light shaft & shelf props
    const lamp = dctx.createRadialGradient(w * 0.22, h * 0.18, 20, w * 0.22, h * 0.18, 360);
    lamp.addColorStop(0, "rgba(255, 224, 178, 0.26)");
    lamp.addColorStop(1, "rgba(255, 224, 178, 0)");
    dctx.fillStyle = lamp;
    dctx.fillRect(0, 0, w, h);

    // Desk & background frame
    dctx.fillStyle = "#151a25";
    dctx.fillRect(w * 0.08, h * 0.16, 130, 170);
    dctx.strokeStyle = "#313b4f";
    dctx.lineWidth = 4;
    dctx.strokeRect(w * 0.08, h * 0.16, 130, 170);

    dctx.fillStyle = "#0e121a";
    dctx.fillRect(w * 0.72, h * 0.22, 180, 12);
    dctx.fillStyle = "#2b4238";
    dctx.beginPath();
    dctx.ellipse(w * 0.79, h * 0.18, 22, 34, -0.2, 0, Math.PI * 2);
    dctx.fill();

    // Empty desk chair backrest
    dctx.fillStyle = "#161b26";
    dctx.beginPath();
    dctx.roundRect(w * 0.39, h * 0.43, w * 0.22, h * 0.42, 38);
    dctx.fill();
    dctx.strokeStyle = "#2d374a";
    dctx.lineWidth = 2;
    dctx.stroke();

    if (emptyOnly) return demoCanvas;

    // Stylized breathing presenter silhouette in front of chair
    const sway = Math.sin(nowSec * 1.4) * 5;
    const breath = Math.sin(nowSec * 2.1) * 2.5;
    const cx = w * 0.5 + sway;

    dctx.save();
    // Subtle shoulder rim light
    const rim = dctx.createRadialGradient(cx, h * 0.48, 40, cx, h * 0.56, 260);
    rim.addColorStop(0, "rgba(147, 197, 253, 0.22)");
    rim.addColorStop(1, "rgba(147, 197, 253, 0)");
    dctx.fillStyle = rim;
    dctx.fillRect(0, 0, w, h);

    // Jacket / torso
    const suit = dctx.createLinearGradient(cx, h * 0.44, cx, h);
    suit.addColorStop(0, "#344156");
    suit.addColorStop(1, "#18202c");
    dctx.fillStyle = suit;
    dctx.beginPath();
    dctx.moveTo(cx - 175, h + 10);
    dctx.quadraticCurveTo(cx - 165, h * 0.56 + breath, cx - 56, h * 0.50 + breath);
    dctx.lineTo(cx + 56, h * 0.50 + breath);
    dctx.quadraticCurveTo(cx + 165, h * 0.56 + breath, cx + 175, h + 10);
    dctx.closePath();
    dctx.fill();

    // Shirt V-neck
    dctx.fillStyle = "#d9e1ee";
    dctx.beginPath();
    dctx.moveTo(cx - 28, h * 0.51 + breath);
    dctx.lineTo(cx, h * 0.65 + breath);
    dctx.lineTo(cx + 28, h * 0.51 + breath);
    dctx.closePath();
    dctx.fill();

    // Neck & head
    dctx.fillStyle = "#d6b095";
    dctx.fillRect(cx - 22, h * 0.43 + breath, 44, 62);
    dctx.beginPath();
    dctx.ellipse(cx, h * 0.34 + breath, 58, 72, 0, 0, Math.PI * 2);
    dctx.fill();

    // Hair
    dctx.fillStyle = "#171c26";
    dctx.beginPath();
    dctx.ellipse(cx, h * 0.27 + breath, 61, 40, -0.05, Math.PI, Math.PI * 2);
    dctx.fill();
    dctx.beginPath();
    dctx.ellipse(cx - 50, h * 0.31 + breath, 12, 26, 0.15, 0, Math.PI * 2);
    dctx.ellipse(cx + 50, h * 0.31 + breath, 12, 26, -0.15, 0, Math.PI * 2);
    dctx.fill();

    // Eyes subtle glasses hint
    dctx.strokeStyle = "rgba(18, 22, 32, 0.85)";
    dctx.lineWidth = 3;
    dctx.strokeRect(cx - 40, h * 0.325 + breath, 30, 18);
    dctx.strokeRect(cx + 10, h * 0.325 + breath, 30, 18);
    dctx.beginPath();
    dctx.moveTo(cx - 10, h * 0.333 + breath);
    dctx.lineTo(cx + 10, h * 0.333 + breath);
    dctx.stroke();

    dctx.restore();
    return demoCanvas;
  }

  function currentSource() {
    if (useWebcam && webcamVideo.readyState >= 2 && webcamVideo.videoWidth > 0) {
      return webcamVideo;
    }
    return drawDemoScene(performance.now() / 1000, false);
  }

  function renderPresetStrip() {
    presetStrip.textContent = "";
    for (const p of presetsMod.list) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-card";
      btn.dataset.preset = p.id;
      btn.style.background = p.bg;
      const top = document.createElement("div");
      top.className = "top";
      top.textContent = `${p.symbol} ${p.name}`;
      const desc = document.createElement("p");
      desc.textContent = p.tagline;
      btn.appendChild(top);
      btn.appendChild(desc);
      btn.addEventListener("click", async () => {
        await updateSettings({ preset: p.id, durationMs: p.durationMs });
        durationRange.value = String(p.durationMs);
        durVal.textContent = `${(p.durationMs / 1000).toFixed(1)}s`;
        highlightActivePreset();
        playExit();
      });
      presetStrip.appendChild(btn);
    }
    highlightActivePreset();
  }

  function highlightActivePreset() {
    for (const el of presetStrip.querySelectorAll(".preset-card")) {
      el.classList.toggle("active", el.dataset.preset === settings.preset);
    }
  }

  let saveFade = 0;
  async function updateSettings(patch) {
    settings = await shared.saveSettings(patch);
    saveNote.textContent = "Saved.";
    clearTimeout(saveFade);
    saveFade = setTimeout(() => { saveNote.textContent = ""; }, 1800);
  }

  function syncUI() {
    durationRange.value = String(settings.durationMs);
    durVal.textContent = `${(settings.durationMs / 1000).toFixed(1)}s`;
    holdFinalRange.value = String(settings.holdFinalMs);
    holdFinalVal.textContent = `${(settings.holdFinalMs / 1000).toFixed(1)}s`;
    gestureHoldRange.value = String(settings.gestureHoldMs);
    gestureHoldVal.textContent = `${(settings.gestureHoldMs / 1000).toFixed(1)}s`;
    gestureType.value = settings.gestureType;
    sfxVolume.value = String(settings.sfxVolume);
    volVal.textContent = `${Math.round(settings.sfxVolume * 100)}%`;
    for (const [k, el] of Object.entries(toggles)) {
      el.checked = Boolean(settings[k]);
    }
    highlightActivePreset();
  }

  function playExit(preserveFrozen = false) {
    if (!preserveFrozen && frozenAt !== null) {
      frozenAt = null;
      requestAnimationFrame(loop);
    }
    // In demo mode, auto-capture empty room so users immediately see the clean-plate illusion!
    if (!useWebcam && !engine.segmenter.hasCleanPlate()) {
      drawDemoScene(0, true);
      engine.segmenter.captureCleanPlateFull(demoCanvas, canvas.width, canvas.height);
    }
    const src = currentSource();
    engine.start(settings.preset, src, canvas.width, canvas.height, settings.durationMs);
    if (settings.localSfx && !preserveFrozen) {
      audioMod.playLocal(settings.preset, settings.sfxVolume);
    }
  }

  function ensureStudioVision() {
    if (visionIframe || !useWebcam) return;
    visionIframe = document.createElement("iframe");
    visionIframe.src = shared.api.runtime.getURL("vision/vision.html");
    visionIframe.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    visionStatus.textContent = "AI Vision: loading…";
    document.body.appendChild(visionIframe);
  }

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.source !== "VANISH_VISION") return;
    if (data.type === "VISION_READY") {
      visionReady = Boolean(data.ready);
      visionStatus.textContent = visionReady ? "AI Vision: ready (local)" : "AI Vision: unavailable";
      visionStatus.className = `status-pill ${visionReady ? "ready" : ""}`.trim();
    } else if (data.type === "VISION_RESULT") {
      visionBusy = false;
      if (data.maskBitmap) engine.segmenter.setMLMask(data.maskBitmap);
    }
  });

  setInterval(async () => {
    if (!useWebcam || !visionReady || visionBusy || webcamVideo.readyState < 2) return;
    if (!settings.useSegmentation) return;
    visionBusy = true;
    try {
      frameCtx.drawImage(webcamVideo, 0, 0, frameCanvas.width, frameCanvas.height);
      const bitmap = await createImageBitmap(frameCanvas);
      visionIframe.contentWindow.postMessage(
        { source: "VANISH_CONTENT", type: "PROCESS_FRAME", bitmap, wantGesture: false, wantMask: true },
        "*",
        [bitmap]
      );
      setTimeout(() => { visionBusy = false; }, 1200);
    } catch (_) {
      visionBusy = false;
    }
  }, 220);

  playBtn.addEventListener("click", () => playExit(false));
  resetBtn.addEventListener("click", () => {
    engine.reset();
    progressFill.style.width = "0%";
  });
  soundTestBtn.addEventListener("click", () => {
    audioMod.playLocal(settings.preset, settings.sfxVolume);
  });

  capturePlateBtn.addEventListener("click", () => {
    if (useWebcam && webcamVideo.readyState >= 2) {
      engine.segmenter.captureCleanPlateFull(webcamVideo, canvas.width, canvas.height);
    } else {
      drawDemoScene(0, true);
      engine.segmenter.captureCleanPlateFull(demoCanvas, canvas.width, canvas.height);
    }
    capturePlateBtn.textContent = "✓ Room Captured";
    capturePlateBtn.classList.add("active");
    stageOverlay.textContent = useWebcam ? "WEBCAM • CLEAN PLATE" : "DEMO • CLEAN PLATE";
  });

  camToggleBtn.addEventListener("click", async () => {
    if (useWebcam) {
      useWebcam = false;
      if (webcamStream) {
        for (const t of webcamStream.getTracks()) t.stop();
        webcamStream = null;
      }
      engine.segmenter.clearCleanPlate();
      camToggleBtn.textContent = "Enable Real Webcam";
      camToggleBtn.classList.remove("active");
      stageOverlay.textContent = "DEMO ACTOR";
      return;
    }
    try {
      webcamStream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
      webcamVideo.srcObject = webcamStream;
      await webcamVideo.play();
      useWebcam = true;
      engine.segmenter.clearCleanPlate();
      camToggleBtn.textContent = "Stop Webcam";
      camToggleBtn.classList.add("active");
      capturePlateBtn.textContent = "Capture Empty Room";
      capturePlateBtn.classList.remove("active");
      stageOverlay.textContent = "LIVE WEBCAM";
      ensureStudioVision();
    } catch (err) {
      stageOverlay.textContent = "DEMO (CAMERA BLOCKED)";
    }
  });

  durationRange.addEventListener("input", () => {
    durVal.textContent = `${(Number(durationRange.value) / 1000).toFixed(1)}s`;
  });
  durationRange.addEventListener("change", () => updateSettings({ durationMs: Number(durationRange.value) }));

  holdFinalRange.addEventListener("input", () => {
    holdFinalVal.textContent = `${(Number(holdFinalRange.value) / 1000).toFixed(1)}s`;
  });
  holdFinalRange.addEventListener("change", () => updateSettings({ holdFinalMs: Number(holdFinalRange.value) }));

  gestureHoldRange.addEventListener("input", () => {
    gestureHoldVal.textContent = `${(Number(gestureHoldRange.value) / 1000).toFixed(1)}s`;
  });
  gestureHoldRange.addEventListener("change", () => updateSettings({ gestureHoldMs: Number(gestureHoldRange.value) }));

  gestureType.addEventListener("change", () => updateSettings({ gestureType: gestureType.value }));

  sfxVolume.addEventListener("input", () => {
    volVal.textContent = `${Math.round(Number(sfxVolume.value) * 100)}%`;
  });
  sfxVolume.addEventListener("change", () => updateSettings({ sfxVolume: Number(sfxVolume.value) }));

  for (const [k, el] of Object.entries(toggles)) {
    el.addEventListener("change", () => updateSettings({ [k]: el.checked }));
  }

  let frozenAt = null;

  function loop(now) {
    const src = currentSource();
    const res = engine.render(ctx, src, canvas.width, canvas.height, now, frozenAt);
    progressFill.style.width = res.active ? `${Math.round(res.progress * 100)}%` : "0%";
    if (frozenAt === null) {
      requestAnimationFrame(loop);
    }
  }

  async function init() {
    settings = await shared.getSettings();
    renderPresetStrip();
    syncUI();
    // Pre-capture clean room for demo actor so clicking Play immediately pops!
    drawDemoScene(0, true);
    engine.segmenter.captureCleanPlateFull(demoCanvas, canvas.width, canvas.height);

    // Optional URL hook for screenshot capture (?preset=raven&play=1&at=0.45)
    const params = new URLSearchParams(location.search);
    const reqPreset = params.get("preset");
    if (reqPreset && presetsMod.byId[reqPreset]) {
      settings.preset = reqPreset;
      highlightActivePreset();
    }
    const atParam = params.get("at");
    if (atParam !== null && !Number.isNaN(Number(atParam))) {
      frozenAt = Math.max(0, Math.min(1, Number(atParam)));
    }
    if (params.get("play") === "1") {
      playExit(frozenAt !== null);
    }
    requestAnimationFrame(loop);
  }

  init();
})();
