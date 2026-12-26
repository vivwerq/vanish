(() => {
  "use strict";

  const shared = globalThis.__VANISH_SHARED__;
  const presetsMod = globalThis.__VANISH_MODULES__.presets;
  const api = shared.api;

  const camBadge = document.getElementById("camBadge");
  const presetDuration = document.getElementById("presetDuration");
  const presetGrid = document.getElementById("presetGrid");
  const presetDesc = document.getElementById("presetDesc");
  const vanishBtn = document.getElementById("vanishBtn");
  const plateBtn = document.getElementById("plateBtn");
  const studioBtn = document.getElementById("studioBtn");
  const statusEl = document.getElementById("status");
  const gestureToggle = document.getElementById("gestureToggle");
  const gestureSub = document.getElementById("gestureSub");
  const autoLeaveToggle = document.getElementById("autoLeaveToggle");
  const sfxToggle = document.getElementById("sfxToggle");

  let settings = { ...shared.DEFAULT_SETTINGS };
  let activeTab = null;

  function setStatus(text, kind = "") {
    statusEl.textContent = text;
    statusEl.className = `status-line ${kind}`.trim();
  }

  function renderSelectedPreset(presetId) {
    const p = presetsMod.get(presetId);
    presetDuration.textContent = `${((settings.durationMs || p.durationMs) / 1000).toFixed(1)}s`;
    presetDesc.textContent = p.tagline;
    for (const btn of presetGrid.querySelectorAll(".preset-chip")) {
      const active = btn.dataset.preset === p.id;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-checked", String(active));
    }
  }

  function renderPresets() {
    presetGrid.textContent = "";
    for (const p of presetsMod.list) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "radio";
      btn.className = "preset-chip";
      btn.dataset.preset = p.id;
      btn.appendChild(presetsMod.createIcon(p.id, 13));
      const label = document.createElement("span");
      label.textContent = p.shortName;
      btn.appendChild(label);
      btn.addEventListener("click", async () => {
        settings = await shared.saveSettings({
          preset: p.id,
          durationMs: p.durationMs
        });
        renderSelectedPreset(p.id);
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
  }

  async function notifyTabSettings() {
    if (!activeTab?.id || !activeTab.url?.startsWith("https://meet.google.com/")) return;
    try {
      await shared.sendTabMessage(activeTab.id, {
        type: "VANISH_SETTINGS_UPDATED",
        settings
      });
    } catch (_) {}
  }

  async function queryMeetTab() {
    try {
      const tabs = await api.tabs.query({ active: true, currentWindow: true });
      activeTab = tabs?.[0] || null;
    } catch (_) {
      activeTab = null;
    }

    if (!activeTab?.url?.startsWith("https://meet.google.com/")) {
      camBadge.textContent = "Meet closed";
      camBadge.className = "status-tag";
      plateBtn.disabled = true;
      setStatus("Open Google Meet or launch Studio to preview effects.");
      return;
    }

    try {
      const res = await shared.sendTabMessage(activeTab.id, { type: "VANISH_STATUS" });
      if (res?.camera?.active) {
        camBadge.textContent = "Ready";
        camBadge.className = "status-tag ready";
        plateBtn.disabled = false;
        if (res.camera.hasCleanPlate) {
          plateBtn.textContent = "Room captured";
          plateBtn.classList.add("saved");
        } else {
          plateBtn.textContent = "Capture room";
          plateBtn.classList.remove("saved");
        }
        const tracking = res.visionState === "ready" ? " · Local tracking ready" : "";
        setStatus(`Camera active (${res.camera.width}×${res.camera.height})${tracking}`, "ok");
      } else {
        camBadge.textContent = "No camera";
        camBadge.className = "status-tag warn";
        plateBtn.disabled = true;
        setStatus("Enable your camera in Meet, or reload the tab.", "warn");
      }
    } catch (_) {
      camBadge.textContent = "Reload tab";
      camBadge.className = "status-tag warn";
      plateBtn.disabled = true;
      setStatus("Reload Google Meet once to attach the extension.", "warn");
    }
  }

  vanishBtn.addEventListener("click", async () => {
    if (!activeTab?.url?.startsWith("https://meet.google.com/")) {
      setStatus("Open a Google Meet tab first, or open Studio.", "warn");
      return;
    }
    vanishBtn.disabled = true;
    setStatus("Starting exit sequence…");
    try {
      const res = await shared.sendTabMessage(activeTab.id, {
        type: "VANISH_TRIGGER",
        presetId: settings.preset
      });
      if (res?.ok) {
        setStatus("Sequence started.", "ok");
        setTimeout(() => window.close(), 220);
      } else {
        setStatus(res?.error || "Unable to start sequence.", "warn");
        vanishBtn.disabled = false;
      }
    } catch (_) {
      setStatus("Reload the Meet tab and try again.", "warn");
      vanishBtn.disabled = false;
    }
  });

  plateBtn.addEventListener("click", async () => {
    if (!activeTab?.id) return;
    try {
      await shared.sendTabMessage(activeTab.id, { type: "VANISH_CAPTURE_CLEAN_PLATE" });
      plateBtn.textContent = "Room captured";
      plateBtn.classList.add("saved");
      setStatus("Empty background plate saved.", "ok");
    } catch (_) {
      setStatus("Could not capture background.", "warn");
    }
  });

  studioBtn.addEventListener("click", () => {
    if (api.runtime?.openOptionsPage) {
      api.runtime.openOptionsPage();
    } else {
      window.open(api.runtime.getURL("options/options.html"), "_blank");
    }
  });

  gestureToggle.addEventListener("change", async () => {
    settings = await shared.saveSettings({ gestureEnabled: gestureToggle.checked });
    await notifyTabSettings();
  });

  autoLeaveToggle.addEventListener("change", async () => {
    settings = await shared.saveSettings({ autoLeave: autoLeaveToggle.checked });
    await notifyTabSettings();
  });

  sfxToggle.addEventListener("change", async () => {
    settings = await shared.saveSettings({ localSfx: sfxToggle.checked });
    await notifyTabSettings();
  });

  async function init() {
    settings = await shared.getSettings();
    renderPresets();
    syncToggles();
    await queryMeetTab();
  }

  init();
})();
