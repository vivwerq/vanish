(() => {
  "use strict";

  const shared = globalThis.__VANISH_SHARED__;
  const presetsMod = globalThis.__VANISH_MODULES__.presets;
  const api = shared.api;

  const camBadge = document.getElementById("camBadge");
  const heroCard = document.getElementById("heroCard");
  const heroSymbol = document.getElementById("heroSymbol");
  const heroTitle = document.getElementById("heroTitle");
  const heroSub = document.getElementById("heroSub");
  const presetGrid = document.getElementById("presetGrid");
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
    statusEl.className = `status ${kind}`.trim();
  }

  function renderHero(presetId) {
    const p = presetsMod.get(presetId);
    heroCard.style.background = p.bg;
    heroSymbol.textContent = p.symbol;
    heroSymbol.style.color = p.accent;
    heroTitle.textContent = p.name.toUpperCase();
    heroSub.textContent = p.tagline;
    for (const btn of presetGrid.querySelectorAll(".preset-chip")) {
      btn.classList.toggle("active", btn.dataset.preset === p.id);
    }
  }

  function renderPresets() {
    presetGrid.textContent = "";
    for (const p of presetsMod.list) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-chip";
      btn.dataset.preset = p.id;
      btn.textContent = `${p.symbol} ${p.shortName}`;
      btn.addEventListener("click", async () => {
        settings = await shared.saveSettings({
          preset: p.id,
          durationMs: p.durationMs
        });
        renderHero(p.id);
        notifyTabSettings();
      });
      presetGrid.appendChild(btn);
    }
    renderHero(settings.preset);
  }

  function syncToggles() {
    gestureToggle.checked = Boolean(settings.gestureEnabled);
    autoLeaveToggle.checked = Boolean(settings.autoLeave);
    sfxToggle.checked = Boolean(settings.localSfx);
    const label = settings.gestureType === "peace" ? "peace sign" : "open palm";
    gestureSub.textContent = `Hold ${label} ${(settings.gestureHoldMs / 1000).toFixed(1)}s • Esc cancels`;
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
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    activeTab = tabs?.[0] || null;
    if (!activeTab?.url?.startsWith("https://meet.google.com/")) {
      camBadge.textContent = "NO MEET TAB";
      camBadge.className = "badge";
      plateBtn.disabled = true;
      setStatus("Open a Google Meet tab (or launch Studio Preview to test effects).");
      return;
    }

    try {
      const res = await shared.sendTabMessage(activeTab.id, { type: "VANISH_STATUS" });
      if (res?.camera?.active) {
        camBadge.textContent = "READY";
        camBadge.className = "badge ready";
        plateBtn.disabled = false;
        if (res.camera.hasCleanPlate) {
          plateBtn.textContent = "✓ Room captured";
          plateBtn.classList.add("saved");
        } else {
          plateBtn.textContent = "Capture empty room";
          plateBtn.classList.remove("saved");
        }
        const vNote = res.visionState === "ready" ? " • AI vision ready" : "";
        setStatus(`Camera hooked (${res.camera.width}×${res.camera.height})${vNote}.`, "ok");
      } else {
        camBadge.textContent = "NO CAMERA";
        camBadge.className = "badge warn";
        plateBtn.disabled = true;
        setStatus("Turn your camera on inside Meet (or reload the Meet tab).", "warn");
      }
    } catch (_) {
      camBadge.textContent = "RELOAD MEET";
      camBadge.className = "badge warn";
      plateBtn.disabled = true;
      setStatus("Reload the Google Meet tab once to activate VANISH.", "warn");
    }
  }

  vanishBtn.addEventListener("click", async () => {
    if (!activeTab?.url?.startsWith("https://meet.google.com/")) {
      setStatus("Open a Google Meet tab first — or click Studio & preview to try it live.", "warn");
      return;
    }
    vanishBtn.disabled = true;
    setStatus("Triggering exit…");
    try {
      const res = await shared.sendTabMessage(activeTab.id, {
        type: "VANISH_TRIGGER",
        presetId: settings.preset
      });
      if (res?.ok) {
        setStatus("Playing exit effect now!", "ok");
        setTimeout(() => window.close(), 280);
      } else {
        setStatus(res?.error || "Could not start effect.", "warn");
        vanishBtn.disabled = false;
      }
    } catch (_) {
      setStatus("Could not reach Meet. Reload the meeting tab and try again.", "warn");
      vanishBtn.disabled = false;
    }
  });

  plateBtn.addEventListener("click", async () => {
    if (!activeTab?.id) return;
    try {
      await shared.sendTabMessage(activeTab.id, { type: "VANISH_CAPTURE_CLEAN_PLATE" });
      plateBtn.textContent = "✓ Room captured";
      plateBtn.classList.add("saved");
      setStatus("Empty room saved! Stay in frame to dissolve into it.", "ok");
    } catch (_) {
      setStatus("Could not capture empty room.", "warn");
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
