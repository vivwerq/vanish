(() => {
  "use strict";

  const shared = globalThis.__VANISH_SHARED__;
  const platformsMod = globalThis.__VANISH_MODULES__.platforms;
  const presetsMod = globalThis.__VANISH_MODULES__.presets;
  const miniPreviewMod = globalThis.__VANISH_MODULES__.miniPreview;
  const api = shared.api;

  const camBadge = document.getElementById("camBadge");
  const miniCanvas = document.getElementById("miniCanvas");
  const previewName = document.getElementById("previewName");
  const presetDuration = document.getElementById("presetDuration");
  const presetGrid = document.getElementById("presetGrid");
  const outcomeLine = document.getElementById("outcomeLine");
  const vanishBtn = document.getElementById("vanishBtn");
  const expandBtn = document.getElementById("expandBtn");
  const expandChev = document.getElementById("expandChev");
  const controlsDrawer = document.getElementById("controlsDrawer");
  const plateBtn = document.getElementById("plateBtn");
  const studioBtn = document.getElementById("studioBtn");
  const statusEl = document.getElementById("status");
  const gestureToggle = document.getElementById("gestureToggle");
  const gestureSub = document.getElementById("gestureSub");
  const autoLeaveToggle = document.getElementById("autoLeaveToggle");
  const sfxToggle = document.getElementById("sfxToggle");

  const preview = miniPreviewMod.createMiniPreview(miniCanvas);
  let settings = { ...shared.DEFAULT_SETTINGS };
  let activeTab = null;
  let hasCleanPlate = false;

  function setStatus(text, kind = "") {
    statusEl.textContent = text;
    statusEl.className = `status-inline ${kind}`.trim();
  }

  function updateSummary() {
    const p = presetsMod.get(settings.preset);
    const plat = platformsMod.detect(activeTab?.url);
    const secs = ((settings.durationMs || p.durationMs) / 1000).toFixed(1);
    previewName.textContent = p.name;
    presetDuration.textContent = `${secs}s`;
    const roomText = hasCleanPlate ? "reveals empty room" : "dissolves locally";
    const endText = settings.autoLeave ? `then ${plat?.leaveVerb || "leaves call"}` : "stays in call";
    outcomeLine.textContent = `${p.tagline} · ${roomText}, ${endText}.`;
  }

  function renderSelectedPreset(presetId) {
    for (const btn of presetGrid.querySelectorAll(".preset-chip")) {
      const active = btn.dataset.preset === presetId;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", String(active));
    }
    updateSummary();
  }

  function renderPresets() {
    presetGrid.textContent = "";
    for (const p of presetsMod.list) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "radio";
      btn.className = "preset-chip";
      btn.dataset.preset = p.id;
      btn.appendChild(presetsMod.createIcon(p.id, 12));
      const label = document.createElement("span");
      label.textContent = p.shortName;
      btn.appendChild(label);
      btn.addEventListener("click", async () => {
        settings = await shared.saveSettings({ preset: p.id, durationMs: p.durationMs });
        renderSelectedPreset(p.id);
        preview.setPreset(p.id);
        notifyTabSettings();
      });
      presetGrid.appendChild(btn);
    }
    renderSelectedPreset(settings.preset);
  }

  function syncToggles() {
    gestureToggle.checked = Boolean(settings.gestureEnabled);
    autoLeaveToggle.checked = Boolean(settings.autoLeave);
    sfxToggle.checked = Boolean(settings.localSfx);
    const label = settings.gestureType === "peace" ? "peace sign" : "open palm";
    gestureSub.textContent = `Hold ${label} for ${(settings.gestureHoldMs / 1000).toFixed(1)}s`;
    updateSummary();
  }

  function setExpanded(open) {
    controlsDrawer.hidden = !open;
    expandBtn.setAttribute("aria-expanded", String(open));
    expandChev.textContent = open ? "⌃" : "⌄";
  }

  expandBtn.addEventListener("click", () => {
    setExpanded(controlsDrawer.hidden);
  });

  async function notifyTabSettings() {
    if (!activeTab?.id || !platformsMod.isSupportedUrl(activeTab.url)) return;
    try {
      await shared.sendTabMessage(activeTab.id, { type: "VANISH_SETTINGS_UPDATED", settings });
    } catch (_) { }
  }

  async function queryMeetTab() {
    try {
      const tabs = await api.tabs.query({ active: true, currentWindow: true });
      activeTab = tabs?.[0] || null;
    } catch (_) {
      activeTab = null;
    }

    const plat = platformsMod.detect(activeTab?.url);
    if (!plat) {
      camBadge.textContent = "No call tab";
      camBadge.className = "status-tag";
      plateBtn.disabled = true;
      setStatus("Preview mode");
      return;
    }

    try {
      const res = await shared.sendTabMessage(activeTab.id, { type: "VANISH_STATUS" });
      if (res?.camera?.active) {
        hasCleanPlate = Boolean(res.camera.hasCleanPlate);
        if (res.camera.rtcReady) {
          camBadge.textContent = "Call live";
          camBadge.className = "status-tag ready";
          setStatus(`${plat.shortName} · WebRTC ×${res.camera.senderCount}`, "ok");
        } else {
          camBadge.textContent = "Local only";
          camBadge.className = "status-tag warn";
          setStatus("Reload before call", "warn");
        }
        plateBtn.disabled = false;
        plateBtn.textContent = hasCleanPlate ? "Room captured" : "Capture room";
        plateBtn.classList.toggle("saved", hasCleanPlate);
        updateSummary();
      } else {
        camBadge.textContent = plat.shortName;
        camBadge.className = "status-tag warn";
        plateBtn.disabled = true;
        setStatus(plat.id === "whatsapp" ? "Start a video call" : "Camera off", "warn");
      }
    } catch (_) {
      camBadge.textContent = "Reload tab";
      camBadge.className = "status-tag warn";
      plateBtn.disabled = true;
      setStatus(`Reload ${plat.shortName}`, "warn");
    }
  }

  vanishBtn.addEventListener("click", async () => {
    const plat = platformsMod.detect(activeTab?.url);
    if (!plat) {
      preview.setPreset(settings.preset);
      setStatus("Open Meet / WhatsApp", "warn");
      return;
    }
    vanishBtn.disabled = true;
    setStatus("Running…");
    try {
      const res = await shared.sendTabMessage(activeTab.id, {
        type: "VANISH_TRIGGER",
        presetId: settings.preset
      });
      if (res?.ok) {
        setTimeout(() => window.close(), 180);
      } else {
        setStatus(res?.error || "Unable to start", "warn");
        vanishBtn.disabled = false;
      }
    } catch (_) {
      setStatus(`Reload ${plat.shortName}`, "warn");
      vanishBtn.disabled = false;
    }
  });

  plateBtn.addEventListener("click", async () => {
    if (!activeTab?.id) return;
    try {
      await shared.sendTabMessage(activeTab.id, { type: "VANISH_CAPTURE_CLEAN_PLATE" });
      hasCleanPlate = true;
      plateBtn.textContent = "Room captured";
      plateBtn.classList.add("saved");
      updateSummary();
    } catch (_) {
      setStatus("Capture failed", "warn");
    }
  });

  studioBtn.addEventListener("click", () => {
    if (api.runtime?.openOptionsPage) api.runtime.openOptionsPage();
    else window.open(api.runtime.getURL("options/options.html"), "_blank");
  });

  gestureToggle.addEventListener("change", async () => {
    settings = await shared.saveSettings({ gestureEnabled: gestureToggle.checked });
    await notifyTabSettings();
  });
  autoLeaveToggle.addEventListener("change", async () => {
    settings = await shared.saveSettings({ autoLeave: autoLeaveToggle.checked });
    syncToggles();
    await notifyTabSettings();
  });
  sfxToggle.addEventListener("change", async () => {
    settings = await shared.saveSettings({ localSfx: sfxToggle.checked });
    await notifyTabSettings();
  });

  async function init() {
    settings = await shared.getSettings();
    const params = new URLSearchParams(location.search);
    const reqPreset = params.get("preset");
    if (reqPreset && presetsMod.byId[reqPreset]) {
      settings.preset = reqPreset;
      settings.durationMs = presetsMod.byId[reqPreset].durationMs;
    }
    if (params.get("expand") === "1") setExpanded(true);
    const atParam = params.get("at");
    const forcedAt = atParam !== null && !Number.isNaN(Number(atParam)) ? Number(atParam) : null;

    renderPresets();
    syncToggles();
    preview.start(settings.preset, forcedAt);
    await queryMeetTab();
  }

  window.addEventListener("unload", () => preview.stop());
  init();
})();
