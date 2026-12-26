(() => {
  "use strict";

  const shared = globalThis.__VANISH_SHARED__;
  const presetsMod = globalThis.__VANISH_MODULES__.presets;
  const engineMod = globalThis.__VANISH_MODULES__.vfxEngine;
  const audioMod = globalThis.__VANISH_MODULES__.audio;
  const api = shared.api;

  const canvas = document.getElementById("stageCanvas");
  const ctx = canvas.getContext("2d");
  const stageOverlay = document.getElementById("stageOverlay");
  const progressFill = document.querySelector("#stageProgress span");
  const timecode = document.getElementById("timecode");
  const presetStrip = document.getElementById("presetStrip");
  const headerPlayBtn = document.getElementById("headerPlayBtn");
  const playBtn = document.getElementById("playBtn");
  const resetBtn = document.getElementById("resetBtn");
  const srcDemoBtn = document.getElementById("srcDemoBtn");
  const srcCamBtn = document.getElementById("srcCamBtn");
  const capturePlateBtn = document.getElementById("capturePlateBtn");
  const clearPlateBtn = document.getElementById("clearPlateBtn");
  const soundTestBtn = document.getElementById("soundTestBtn");
  const audioPanelTestBtn = document.getElementById("audioPanelTestBtn");
  const visionStatus = document.getElementById("visionStatus");
  const saveNote = document.getElementById("saveNote");

  const durationRange = document.getElementById("durationRange");
  const durVal = document.getElementById("durVal");
  const holdFinalRange = document.getElementById("holdFinalRange");
  const holdFinalVal = document.getElementById("holdFinalVal");
  const gestureHoldRange = document.getElementById("gestureHoldRange");
  const gestureHoldVal = document.getElementById("gestureHoldVal");
  const gestPalmBtn = document.getElementById("gestPalmBtn");
  const gestPeaceBtn = document.getElementById("gestPeaceBtn");
  const sfxVolume = document.getElementById("sfxVolume");
  const volVal = document.getElementById("volVal");
  const checkCompanionBtn = document.getElementById("checkCompanionBtn");
  const companionBadge = document.getElementById("companionBadge");
  const companionDetail = document.getElementById("companionDetail");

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

  const demoCanvas = document.createElement("canvas");
  demoCanvas.width = 960;
  demoCanvas.height = 540;
  const demoCtx = demoCanvas.getContext("2d");

  const webcamVideo = document.createElement("video");
  webcamVideo.muted = true;
  webcamVideo.playsInline = true;
  let webcamStream = null;
  let useWebcam = false;

  let visionIframe = null;
  let visionReady = false;
  let visionBusy = false;
  let frozenAt = null;

  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = 256;
  frameCanvas.height = 144;
  const frameCtx = frameCanvas.getContext("2d");

  // Inspector tabs
  for (const tab of document.querySelectorAll(".tab")) {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      for (const t of document.querySelectorAll(".tab")) {
        const active = t.dataset.tab === target;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
      }
      for (const panel of document.querySelectorAll(".tab-panel")) {
        panel.classList.toggle("active", panel.dataset.panel === target);
      }
    });
  }

  function drawDemoScene(nowSec, emptyOnly = false) {
    const w = demoCanvas.width;
    const h = demoCanvas.height;
    const dctx = demoCtx;

    // Neutral minimalist studio backdrop
    const wall = dctx.createLinearGradient(0, 0, w, h);
    wall.addColorStop(0, "#19191b");
    wall.addColorStop(0.55, "#232327");
    wall.addColorStop(1, "#101012");
    dctx.fillStyle = wall;
    dctx.fillRect(0, 0, w, h);

    // Subtle soft key light
    const light = dctx.createRadialGradient(w * 0.24, h * 0.16, 16, w * 0.24, h * 0.16, 400);
    light.addColorStop(0, "rgba(255, 255, 255, 0.10)");
    light.addColorStop(1, "rgba(255, 255, 255, 0)");
    dctx.fillStyle = light;
    dctx.fillRect(0, 0, w, h);

    // Framed print & shelf
    dctx.fillStyle = "#141416";
    dctx.fillRect(w * 0.08, h * 0.16, 126, 166);
    dctx.strokeStyle = "#303034";
    dctx.lineWidth = 2;
    dctx.strokeRect(w * 0.08, h * 0.16, 126, 166);
    dctx.fillStyle = "#0e0e10";
    dctx.fillRect(w * 0.72, h * 0.22, 176, 8);

    // Chair backrest
    dctx.fillStyle = "#141417";
    dctx.beginPath();
    dctx.roundRect(w * 0.39, h * 0.43, w * 0.22, h * 0.42, 34);
    dctx.fill();
    dctx.strokeStyle = "#2b2b30";
    dctx.lineWidth = 1.5;
    dctx.stroke();

    if (emptyOnly) return demoCanvas;

    const sway = Math.sin(nowSec * 1.4) * 4;
    const breath = Math.sin(nowSec * 2.0) * 2;
    const cx = w * 0.5 + sway;

    dctx.save();
    // Jacket
    const suit = dctx.createLinearGradient(cx, h * 0.44, cx, h);
    suit.addColorStop(0, "#323238");
    suit.addColorStop(1, "#161619");
    dctx.fillStyle = suit;
    dctx.beginPath();
    dctx.moveTo(cx - 172, h + 10);
    dctx.quadraticCurveTo(cx - 160, h * 0.56 + breath, cx - 54, h * 0.50 + breath);
    dctx.lineTo(cx + 54, h * 0.50 + breath);
    dctx.quadraticCurveTo(cx + 160, h * 0.56 + breath, cx + 172, h + 10);
    dctx.closePath();
    dctx.fill();

    // Tee
    dctx.fillStyle = "#d4d4d8";
    dctx.beginPath();
    dctx.moveTo(cx - 26, h * 0.51 + breath);
    dctx.lineTo(cx, h * 0.63 + breath);
    dctx.lineTo(cx + 26, h * 0.51 + breath);
    dctx.closePath();
    dctx.fill();

    // Head
    dctx.fillStyle = "#cbb09a";
    dctx.fillRect(cx - 21, h * 0.43 + breath, 42, 60);
    dctx.beginPath();
    dctx.ellipse(cx, h * 0.34 + breath, 56, 70, 0, 0, Math.PI * 2);
    dctx.fill();

    dctx.fillStyle = "#141416";
    dctx.beginPath();
    dctx.ellipse(cx, h * 0.27 + breath, 59, 38, -0.04, Math.PI, Math.PI * 2);
    dctx.fill();
    dctx.beginPath();
    dctx.ellipse(cx - 48, h * 0.31 + breath, 11, 24, 0.14, 0, Math.PI * 2);
    dctx.ellipse(cx + 48, h * 0.31 + breath, 11, 24, -0.14, 0, Math.PI * 2);
    dctx.fill();

    // Glasses
    dctx.strokeStyle = "#18181b";
    dctx.lineWidth = 2.6;
    dctx.strokeRect(cx - 38, h * 0.325 + breath, 29, 17);
    dctx.strokeRect(cx + 9, h * 0.325 + breath, 29, 17);
    dctx.beginPath();
    dctx.moveTo(cx - 9, h * 0.333 + breath);
    dctx.lineTo(cx + 9, h * 0.333 + breath);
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

      const top = document.createElement("div");
      top.className = "top";
      const left = document.createElement("span");
      left.className = "top-left";
      left.appendChild(presetsMod.createIcon(p.id, 13));
      const nm = document.createElement("span");
      nm.textContent = p.name;
      left.appendChild(nm);
      const dur = document.createElement("span");
      dur.className = "dur";
      dur.textContent = `${(p.durationMs / 1000).toFixed(1)}s`;
      top.appendChild(left);
      top.appendChild(dur);

      const desc = document.createElement("p");
      desc.textContent = p.tagline;

      btn.appendChild(top);
      btn.appendChild(desc);
      btn.addEventListener("click", async () => {
        await updateSettings({ preset: p.id, durationMs: p.durationMs });
        durationRange.value = String(p.durationMs);
        durVal.textContent = `${(p.durationMs / 1000).toFixed(1)}s`;
        highlightActivePreset();
        playExit(false);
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

  let saveTimer = 0;
  async function updateSettings(patch) {
    saveNote.textContent = "Saving…";
    settings = await shared.saveSettings(patch);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveNote.textContent = "Synced"; }, 420);
  }

  function syncUI() {
    durationRange.value = String(settings.durationMs);
    durVal.textContent = `${(settings.durationMs / 1000).toFixed(1)}s`;
    holdFinalRange.value = String(settings.holdFinalMs);
    holdFinalVal.textContent = `${(settings.holdFinalMs / 1000).toFixed(1)}s`;
    gestureHoldRange.value = String(settings.gestureHoldMs);
    gestureHoldVal.textContent = `${(settings.gestureHoldMs / 1000).toFixed(1)}s`;
    gestPalmBtn.classList.toggle("active", settings.gestureType !== "peace");
    gestPeaceBtn.classList.toggle("active", settings.gestureType === "peace");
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
    visionIframe.src = api.runtime.getURL("vision/vision.html");
    visionIframe.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none;";
    visionStatus.textContent = "Loading tracking…";
    document.body.appendChild(visionIframe);
  }

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.source !== "VANISH_VISION") return;
    if (data.type === "VISION_READY") {
      visionReady = Boolean(data.ready);
      visionStatus.textContent = visionReady ? "Tracking local" : "Tracking unavailable";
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

  async function switchSource(mode) {
    if (mode === "demo") {
      useWebcam = false;
      if (webcamStream) {
        for (const t of webcamStream.getTracks()) t.stop();
        webcamStream = null;
      }
      srcDemoBtn.classList.add("active");
      srcCamBtn.classList.remove("active");
      drawDemoScene(0, true);
      engine.segmenter.captureCleanPlateFull(demoCanvas, canvas.width, canvas.height);
      stageOverlay.textContent = "Demo";
      capturePlateBtn.classList.remove("active");
      capturePlateBtn.textContent = "Capture room";
      return;
    }
    try {
      webcamStream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
      webcamVideo.srcObject = webcamStream;
      await webcamVideo.play();
      useWebcam = true;
      engine.segmenter.clearCleanPlate();
      srcCamBtn.classList.add("active");
      srcDemoBtn.classList.remove("active");
      stageOverlay.textContent = "Camera";
      capturePlateBtn.classList.remove("active");
      capturePlateBtn.textContent = "Capture room";
      ensureStudioVision();
    } catch (_) {
      stageOverlay.textContent = "Camera blocked";
    }
  }

  // Optional native companion ping via Chrome/Firefox Native Messaging
  async function checkCompanion() {
    companionBadge.textContent = "Checking…";
    companionDetail.textContent = "";
    try {
      let granted = true;
      if (api.permissions?.request) {
        granted = await api.permissions.request({ permissions: ["nativeMessaging"] });
      }
      if (!granted) {
        companionBadge.textContent = "Permission denied";
        companionDetail.textContent = "Optional permission declined. Core extension remains unaffected.";
        return;
      }
      const res = await new Promise((resolve, reject) => {
        const call = api.runtime.sendNativeMessage(
          "com.vanish.companion",
          { action: "ping" },
          (resp) => {
            if (api.runtime?.lastError) reject(new Error(api.runtime.lastError.message));
            else resolve(resp);
          }
        );
        if (call && typeof call.then === "function") call.then(resolve, reject);
      });
      companionBadge.textContent = "Connected";
      companionBadge.className = "status-pill ready";
      companionDetail.textContent = `Host v${res?.version || "?"} (${res?.os || ""}/${res?.arch || ""}) responding on demand.`;
    } catch (err) {
      companionBadge.textContent = "Not installed";
      companionBadge.className = "status-pill";
      companionDetail.textContent = "Optional companion not registered. Install it only if you need native capabilities.";
    }
  }

  playBtn.addEventListener("click", () => playExit(false));
  headerPlayBtn.addEventListener("click", () => playExit(false));
  resetBtn.addEventListener("click", () => {
    frozenAt = null;
    engine.reset();
    progressFill.style.width = "0%";
    timecode.textContent = `0.0 / ${(settings.durationMs / 1000).toFixed(1)}s`;
    requestAnimationFrame(loop);
  });
  srcDemoBtn.addEventListener("click", () => switchSource("demo"));
  srcCamBtn.addEventListener("click", () => switchSource("camera"));
  soundTestBtn.addEventListener("click", () => audioMod.playLocal(settings.preset, settings.sfxVolume));
  audioPanelTestBtn.addEventListener("click", () => audioMod.playLocal(settings.preset, settings.sfxVolume));

  capturePlateBtn.addEventListener("click", () => {
    if (useWebcam && webcamVideo.readyState >= 2) {
      engine.segmenter.captureCleanPlateFull(webcamVideo, canvas.width, canvas.height);
    } else {
      drawDemoScene(0, true);
      engine.segmenter.captureCleanPlateFull(demoCanvas, canvas.width, canvas.height);
    }
    capturePlateBtn.textContent = "Room captured";
    capturePlateBtn.classList.add("active");
    stageOverlay.textContent = useWebcam ? "Camera · Clean plate" : "Demo · Clean plate";
  });

  clearPlateBtn.addEventListener("click", () => {
    engine.segmenter.clearCleanPlate();
    capturePlateBtn.textContent = "Capture room";
    capturePlateBtn.classList.remove("active");
    stageOverlay.textContent = useWebcam ? "Camera" : "Demo";
  });

  gestPalmBtn.addEventListener("click", async () => {
    gestPalmBtn.classList.add("active");
    gestPeaceBtn.classList.remove("active");
    await updateSettings({ gestureType: "open_palm" });
  });

  gestPeaceBtn.addEventListener("click", async () => {
    gestPeaceBtn.classList.add("active");
    gestPalmBtn.classList.remove("active");
    await updateSettings({ gestureType: "peace" });
  });

  checkCompanionBtn.addEventListener("click", checkCompanion);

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

  sfxVolume.addEventListener("input", () => {
    volVal.textContent = `${Math.round(Number(sfxVolume.value) * 100)}%`;
  });
  sfxVolume.addEventListener("change", () => updateSettings({ sfxVolume: Number(sfxVolume.value) }));

  for (const [k, el] of Object.entries(toggles)) {
    el.addEventListener("change", () => updateSettings({ [k]: el.checked }));
  }

  function loop(now) {
    const src = currentSource();
    const res = engine.render(ctx, src, canvas.width, canvas.height, now, frozenAt);
    const total = settings.durationMs / 1000;
    const cur = res.active ? res.progress * total : 0;
    progressFill.style.width = res.active ? `${Math.round(res.progress * 100)}%` : "0%";
    timecode.textContent = `${cur.toFixed(1)} / ${total.toFixed(1)}s`;
    if (frozenAt === null) {
      requestAnimationFrame(loop);
    }
  }

  async function init() {
    settings = await shared.getSettings();
    renderPresetStrip();
    syncUI();
    drawDemoScene(0, true);
    engine.segmenter.captureCleanPlateFull(demoCanvas, canvas.width, canvas.height);

    const params = new URLSearchParams(location.search);
    const reqPreset = params.get("preset");
    if (reqPreset && presetsMod.byId[reqPreset]) {
      settings.preset = reqPreset;
      settings.durationMs = presetsMod.byId[reqPreset].durationMs;
      syncUI();
    }
    const reqTab = params.get("tab");
    if (reqTab) {
      const btn = document.querySelector(`.tab[data-tab="${reqTab}"]`);
      if (btn) btn.click();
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
