(() => {
  "use strict";
  if (window.__VANISH_CONTENT_INSTALLED__) return;
  window.__VANISH_CONTENT_INSTALLED__ = true;

  const shared = globalThis.__VANISH_SHARED__;
  const presetsMod = globalThis.__VANISH_MODULES__?.presets;
  const platformsMod = globalThis.__VANISH_MODULES__?.platforms;
  const miniPreviewMod = globalThis.__VANISH_MODULES__?.miniPreview;
  const api = shared.api;

  const currentPlatform = () => platformsMod?.detect(location.href) || platformsMod?.list?.[0] || null;

  let settings = { ...shared.DEFAULT_SETTINGS };
  let cameraState = { active: false, rtcReady: false, senderCount: 0, width: 0, height: 0, hasCleanPlate: false, vanishActive: false };
  let visionState = "idle"; // idle | loading | ready | unavailable
  let leaveTimer = 0;
  let vanishInProgress = false;
  let lastUrl = location.href;
  let panelOpen = false;
  let controlsExpanded = false;

  // Gesture hold confirmation state
  let gestureHoldStart = 0;
  let gestureCooldownUntil = 0;
  let gestureHoldActive = false;

  // Shadow DOM UI elements
  let hudRoot = null;
  let shadowRef = null;
  let pillBtn = null;
  let cardEl = null;
  let previewCanvas = null;
  let previewController = null;
  let previewMetaEl = null;
  let cardGridEl = null;
  let cardSummaryEl = null;
  let cardVanishBtn = null;
  let cardPlateBtn = null;
  let cardMoreBtn = null;
  let cardExtraEl = null;
  let cardGestureSw = null;
  let cardLeaveSw = null;
  let cardSoundSw = null;
  let toastEl = null;
  let toastTimer = 0;
  let ringWrap = null;
  let ringCircle = null;
  let ringLabel = null;
  let visionIframe = null;

  function postToMain(type, payload = {}, transfer = []) {
    window.postMessage({ source: "VANISH_EXTENSION", type, ...payload }, "*", transfer);
  }

  function isInCallUrl() {
    const plat = currentPlatform();
    return plat ? plat.isInCall(location.href, cameraState) : false;
  }

  function describeOutcome() {
    const p = presetsMod?.get(settings.preset);
    const plat = currentPlatform();
    const secs = ((settings.durationMs || p?.durationMs || 3200) / 1000).toFixed(1);
    const plate = cameraState.hasCleanPlate ? "reveals empty room" : "dissolves locally";
    const end = settings.autoLeave ? `then ${plat?.leaveVerb || "leaves call"}` : "stays in call";
    return `${p?.name || "Raven Swarm"} · ${secs}s · ${plate}, ${end}.`;
  }

  function makeToggleRow(title, sub, onChange) {
    const label = document.createElement("label");
    label.className = "row";
    const txt = document.createElement("div");
    const b = document.createElement("span");
    b.className = "row-title";
    b.textContent = title;
    const s = document.createElement("span");
    s.className = "row-sub";
    s.textContent = sub;
    txt.appendChild(b);
    txt.appendChild(s);
    const input = document.createElement("input");
    input.type = "checkbox";
    input.className = "switch";
    input.addEventListener("change", () => onChange(input.checked));
    label.appendChild(txt);
    label.appendChild(input);
    return { label, input };
  }

  function ensureHud() {
    if (hudRoot && document.body?.contains(hudRoot)) return;
    if (!document.body) return;

    hudRoot = document.createElement("div");
    hudRoot.id = "vanish-shadow-host";
    const shadow = hudRoot.attachShadow({ mode: "open" });
    shadowRef = shadow;

    const style = document.createElement("style");
    style.textContent = `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 2147483640;
        font-family: -apple-system, BlinkMacSystemFont, "Geist", "Inter", system-ui, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      * { box-sizing: border-box; }
      .mono { font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-variant-numeric: tabular-nums; }

      .dock {
        position: fixed;
        right: 20px;
        bottom: 84px;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
        pointer-events: none;
      }

      .pill {
        pointer-events: auto;
        display: flex;
        align-items: center;
        gap: 8px;
        height: 36px;
        padding: 0 13px;
        border-radius: 999px;
        background: rgba(10, 10, 10, 0.94);
        backdrop-filter: blur(12px);
        color: #fafafa;
        border: 1px solid #2e2e2e;
        font: inherit;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.11em;
        cursor: pointer;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
        transition: border-color .14s ease, background .14s ease, opacity .16s ease;
      }
      .pill:hover { background: #161616; border-color: #525252; }
      .pill[hidden] { display: none; }
      .pill .dot { width: 6px; height: 6px; border-radius: 50%; background: #525252; }
      .pill.ready .dot { background: #fafafa; }
      .pill.busy { opacity: 0.55; pointer-events: none; }
      .pill .chev { font-size: 10px; color: #8c8c8c; margin-left: 1px; }

      .card {
        pointer-events: auto;
        width: 312px;
        border-radius: 10px;
        background: rgba(10, 10, 10, 0.96);
        backdrop-filter: blur(16px);
        border: 1px solid #262626;
        color: #fafafa;
        overflow: hidden;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
        transform-origin: bottom right;
        transition: opacity .16s ease, transform .16s ease;
      }
      .card[hidden] { display: none; }

      .card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        height: 40px;
        padding: 0 12px;
        border-bottom: 1px solid #222;
      }
      .card-title { font-size: 11px; font-weight: 600; letter-spacing: 0.12em; }
      .card-close {
        appearance: none;
        border: 0;
        background: transparent;
        color: #737373;
        font-size: 16px;
        line-height: 1;
        width: 24px;
        height: 24px;
        border-radius: 4px;
        cursor: pointer;
      }
      .card-close:hover { background: #1a1a1a; color: #fafafa; }

      .preview-box {
        position: relative;
        background: #050505;
        border-bottom: 1px solid #222;
      }
      .preview-box canvas { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; }
      .preview-meta {
        position: absolute;
        left: 10px;
        bottom: 8px;
        padding: 2px 7px;
        border-radius: 4px;
        background: rgba(0, 0, 0, 0.72);
        border: 1px solid rgba(255,255,255,0.12);
        font-size: 10px;
        color: #e5e5e5;
      }

      .body { padding: 12px; display: flex; flex-direction: column; gap: 10px; }
      .label-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 11px;
        color: #a1a1a1;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 5px;
      }
      .chip {
        appearance: none;
        height: 30px;
        border: 1px solid #262626;
        background: #111;
        color: #a1a1a1;
        border-radius: 6px;
        font: inherit;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        transition: border-color .12s ease, background .12s ease, color .12s ease;
      }
      .chip:hover { border-color: #404040; color: #fafafa; }
      .chip.active { background: #fafafa; border-color: #fafafa; color: #000; }

      .summary {
        margin: 0;
        font-size: 11px;
        line-height: 1.4;
        color: #8c8c8c;
      }

      .vanish-btn {
        appearance: none;
        width: 100%;
        height: 36px;
        padding: 0 12px;
        border: 1px solid #fafafa;
        border-radius: 6px;
        background: #fafafa;
        color: #000;
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .vanish-btn:hover { background: #e5e5e5; border-color: #e5e5e5; }
      .vanish-btn:disabled { opacity: 0.42; cursor: not-allowed; }
      .vanish-btn kbd {
        font-family: ui-monospace, Menlo, monospace;
        font-size: 10px;
        font-weight: 500;
        padding: 2px 6px;
        border-radius: 4px;
        background: rgba(0, 0, 0, 0.08);
        border: 1px solid rgba(0, 0, 0, 0.14);
        color: #171717;
      }

      .sub-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px;
      }
      .btn-sec {
        appearance: none;
        height: 30px;
        padding: 0 8px;
        border: 1px solid #262626;
        border-radius: 6px;
        background: #111;
        color: #a1a1a1;
        font: inherit;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
      }
      .btn-sec:hover { border-color: #404040; color: #fafafa; background: #171717; }
      .btn-sec.saved { border-color: #525252; color: #fafafa; }

      .extra {
        border-top: 1px solid #222;
        background: #070707;
      }
      .extra[hidden] { display: none; }
      .row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 12px;
        border-bottom: 1px solid #1d1d1d;
        cursor: pointer;
      }
      .row:last-child { border-bottom: 0; }
      .row-title { display: block; font-size: 11.5px; font-weight: 500; color: #fafafa; }
      .row-sub { display: block; font-size: 10px; color: #666; }

      .switch {
        appearance: none;
        position: relative;
        width: 30px;
        height: 17px;
        border-radius: 999px;
        background: #171717;
        border: 1px solid #333;
        flex-shrink: 0;
        cursor: pointer;
      }
      .switch::after {
        content: "";
        position: absolute;
        top: 2px;
        left: 2px;
        width: 11px;
        height: 11px;
        border-radius: 50%;
        background: #737373;
        transition: transform .14s ease, background .14s ease;
      }
      .switch:checked { background: #fafafa; border-color: #fafafa; }
      .switch:checked::after { transform: translateX(13px); background: #000; }

      .toast {
        position: fixed; top: 20px; left: 50%; transform: translateX(-50%) translateY(-10px);
        opacity: 0; pointer-events: none;
        padding: 9px 14px; border-radius: 6px;
        background: rgba(10, 10, 10, 0.95); backdrop-filter: blur(10px);
        color: #fafafa; border: 1px solid #2e2e2e;
        font-size: 12px; line-height: 1.4; max-width: 420px; text-align: center;
        transition: opacity .16s ease, transform .16s ease;
      }
      .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
      .toast.warn { border-color: rgba(217,119,6,0.55); color: #fcd34d; }

      .ring-wrap {
        position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
        display: flex; flex-direction: column; align-items: center; gap: 10px;
        padding: 18px 24px; border-radius: 8px;
        background: rgba(10, 10, 10, 0.92); backdrop-filter: blur(10px);
        border: 1px solid #2e2e2e;
        color: #fafafa; pointer-events: none;
      }
      .ring-wrap[hidden] { display: none; }
      .ring-label { font-family: ui-monospace, Menlo, monospace; font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
      .ring-sub { font-size: 11px; color: #a1a1a1; }
    `;
    shadow.appendChild(style);

    const dock = document.createElement("div");
    dock.className = "dock";

    // Expandable Popover Card
    cardEl = document.createElement("div");
    cardEl.className = "card";
    cardEl.hidden = true;

    const head = document.createElement("div");
    head.className = "card-head";
    const title = document.createElement("span");
    title.className = "card-title";
    title.textContent = "VANISH";
    const closeBtn = document.createElement("button");
    closeBtn.className = "card-close";
    closeBtn.type = "button";
    closeBtn.textContent = "×";
    closeBtn.setAttribute("aria-label", "Collapse");
    closeBtn.addEventListener("click", () => setCardOpen(false));
    head.appendChild(title);
    head.appendChild(closeBtn);
    cardEl.appendChild(head);

    const previewBox = document.createElement("div");
    previewBox.className = "preview-box";
    previewCanvas = document.createElement("canvas");
    previewCanvas.width = 320;
    previewCanvas.height = 180;
    previewMetaEl = document.createElement("span");
    previewMetaEl.className = "preview-meta mono";
    previewMetaEl.textContent = "Preview";
    previewBox.appendChild(previewCanvas);
    previewBox.appendChild(previewMetaEl);
    cardEl.appendChild(previewBox);

    const body = document.createElement("div");
    body.className = "body";

    const labelRow = document.createElement("div");
    labelRow.className = "label-row";
    const lTxt = document.createElement("span");
    lTxt.textContent = "How to vanish";
    const lKey = document.createElement("span");
    lKey.className = "mono";
    lKey.id = "vanish-card-rtc";
    lKey.textContent = cameraState.rtcReady ? "Live WebRTC" : (cameraState.active ? "Local only" : "Preview");
    labelRow.appendChild(lTxt);
    labelRow.appendChild(lKey);
    body.appendChild(labelRow);

    cardGridEl = document.createElement("div");
    cardGridEl.className = "grid";
    for (const p of (presetsMod?.list || [])) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.dataset.preset = p.id;
      if (presetsMod.createIcon) chip.appendChild(presetsMod.createIcon(p.id, 12));
      const span = document.createElement("span");
      span.textContent = p.shortName;
      chip.appendChild(span);
      chip.addEventListener("click", async () => {
        settings = await shared.saveSettings({ preset: p.id, durationMs: p.durationMs });
        postToMain("SYNC_SETTINGS", { settings });
        previewController?.setPreset(p.id);
        syncCardState();
      });
      cardGridEl.appendChild(chip);
    }
    body.appendChild(cardGridEl);

    cardSummaryEl = document.createElement("p");
    cardSummaryEl.className = "summary";
    cardSummaryEl.textContent = describeOutcome();
    body.appendChild(cardSummaryEl);

    cardVanishBtn = document.createElement("button");
    cardVanishBtn.type = "button";
    cardVanishBtn.className = "vanish-btn";
    const vText = document.createElement("span");
    vText.textContent = "Vanish now";
    const vKey = document.createElement("kbd");
    vKey.textContent = "Alt+Shift+V";
    cardVanishBtn.appendChild(vText);
    cardVanishBtn.appendChild(vKey);
    cardVanishBtn.addEventListener("click", () => {
      setCardOpen(false);
      requestTrigger();
    });
    body.appendChild(cardVanishBtn);

    const subActions = document.createElement("div");
    subActions.className = "sub-actions";
    cardPlateBtn = document.createElement("button");
    cardPlateBtn.type = "button";
    cardPlateBtn.className = "btn-sec";
    cardPlateBtn.textContent = "Capture room";
    cardPlateBtn.addEventListener("click", () => postToMain("CAPTURE_CLEAN_PLATE"));

    cardMoreBtn = document.createElement("button");
    cardMoreBtn.type = "button";
    cardMoreBtn.className = "btn-sec";
    cardMoreBtn.textContent = "Controls ⌄";
    cardMoreBtn.addEventListener("click", () => {
      controlsExpanded = !controlsExpanded;
      cardExtraEl.hidden = !controlsExpanded;
      cardMoreBtn.textContent = controlsExpanded ? "Controls ⌃" : "Controls ⌄";
    });
    subActions.appendChild(cardPlateBtn);
    subActions.appendChild(cardMoreBtn);
    body.appendChild(subActions);

    cardEl.appendChild(body);

    // Collapsible controls drawer inside the floating card
    cardExtraEl = document.createElement("div");
    cardExtraEl.className = "extra";
    cardExtraEl.hidden = true;
    const gRow = makeToggleRow("Hand trigger", "Hold gesture to confirm", async (val) => {
      settings = await shared.saveSettings({ gestureEnabled: val });
      applySettings(settings);
    });
    const lRow = makeToggleRow("Auto-leave call", "Exit after final frame hold", async (val) => {
      settings = await shared.saveSettings({ autoLeave: val });
      applySettings(settings);
    });
    const sRow = makeToggleRow("Local sound", "Synthesized cue on exit", async (val) => {
      settings = await shared.saveSettings({ localSfx: val });
      applySettings(settings);
    });
    cardGestureSw = gRow.input;
    cardLeaveSw = lRow.input;
    cardSoundSw = sRow.input;
    cardExtraEl.appendChild(gRow.label);
    cardExtraEl.appendChild(lRow.label);
    cardExtraEl.appendChild(sRow.label);
    cardEl.appendChild(cardExtraEl);

    dock.appendChild(cardEl);

    // Compact Floating Pill
    pillBtn = document.createElement("button");
    pillBtn.className = "pill";
    pillBtn.type = "button";
    pillBtn.title = "Open VANISH controls (Alt+Shift+V triggers exit)";
    const dot = document.createElement("span");
    dot.className = "dot";
    const text = document.createElement("span");
    text.textContent = "VANISH";
    const chev = document.createElement("span");
    chev.className = "chev";
    chev.textContent = "⌃";
    pillBtn.appendChild(dot);
    pillBtn.appendChild(text);
    pillBtn.appendChild(chev);
    pillBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setCardOpen(!panelOpen);
    });
    dock.appendChild(pillBtn);

    shadow.appendChild(dock);

    toastEl = document.createElement("div");
    toastEl.className = "toast";
    shadow.appendChild(toastEl);

    ringWrap = document.createElement("div");
    ringWrap.className = "ring-wrap";
    ringWrap.hidden = true;
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", "76");
    svg.setAttribute("height", "76");
    svg.setAttribute("viewBox", "0 0 76 76");
    const track = document.createElementNS(svgNS, "circle");
    track.setAttribute("cx", "38");
    track.setAttribute("cy", "38");
    track.setAttribute("r", "31");
    track.setAttribute("fill", "none");
    track.setAttribute("stroke", "rgba(255,255,255,0.16)");
    track.setAttribute("stroke-width", "5");
    ringCircle = document.createElementNS(svgNS, "circle");
    ringCircle.setAttribute("cx", "38");
    ringCircle.setAttribute("cy", "38");
    ringCircle.setAttribute("r", "31");
    ringCircle.setAttribute("fill", "none");
    ringCircle.setAttribute("stroke", "#fafafa");
    ringCircle.setAttribute("stroke-width", "5");
    ringCircle.setAttribute("stroke-linecap", "round");
    ringCircle.setAttribute("transform", "rotate(-90 38 38)");
    ringCircle.setAttribute("stroke-dasharray", "194.78");
    ringCircle.setAttribute("stroke-dashoffset", "194.78");
    svg.appendChild(track);
    svg.appendChild(ringCircle);
    ringLabel = document.createElement("div");
    ringLabel.className = "ring-label";
    ringLabel.textContent = "HOLD TO EXIT";
    const ringSub = document.createElement("div");
    ringSub.className = "ring-sub";
    ringSub.textContent = "Press Esc or lower hand to cancel";
    ringWrap.appendChild(svg);
    ringWrap.appendChild(ringLabel);
    ringWrap.appendChild(ringSub);
    shadow.appendChild(ringWrap);

    document.body.appendChild(hudRoot);
    syncCardState();
    updatePill();
  }

  function setCardOpen(open) {
    panelOpen = Boolean(open);
    if (!cardEl) return;
    cardEl.hidden = !panelOpen;
    if (pillBtn) {
      const chev = pillBtn.querySelector(".chev");
      if (chev) chev.textContent = panelOpen ? "⌄" : "⌃";
    }
    if (panelOpen) {
      syncCardState();
      if (!previewController && miniPreviewMod && previewCanvas) {
        previewController = miniPreviewMod.createMiniPreview(previewCanvas);
      }
      previewController?.start(settings.preset);
    } else {
      previewController?.stop();
    }
  }

  function syncCardState() {
    if (!cardEl) return;
    const p = presetsMod?.get(settings.preset);
    if (previewMetaEl) {
      previewMetaEl.textContent = `${p?.name || "Raven Swarm"} · ${((settings.durationMs || p?.durationMs || 3200) / 1000).toFixed(1)}s`;
    }
    if (cardSummaryEl) cardSummaryEl.textContent = describeOutcome();
    if (cardGridEl) {
      for (const chip of cardGridEl.querySelectorAll(".chip")) {
        chip.classList.toggle("active", chip.dataset.preset === settings.preset);
      }
    }
    if (cardEl) {
      const rtcEl = shadowRef?.getElementById("vanish-card-rtc");
      if (rtcEl) {
        rtcEl.textContent = cameraState.rtcReady
          ? `WebRTC · ${cameraState.senderCount}`
          : (cameraState.active ? "Local only" : "Preview");
      }
    }
    if (cardPlateBtn) {
      cardPlateBtn.textContent = cameraState.hasCleanPlate ? "Room captured" : "Capture room";
      cardPlateBtn.classList.toggle("saved", cameraState.hasCleanPlate);
    }
    if (cardVanishBtn) cardVanishBtn.disabled = vanishInProgress;
    if (cardGestureSw) cardGestureSw.checked = Boolean(settings.gestureEnabled);
    if (cardLeaveSw) cardLeaveSw.checked = Boolean(settings.autoLeave);
    if (cardSoundSw) cardSoundSw.checked = Boolean(settings.localSfx);
  }

  function updatePill() {
    if (!pillBtn) return;
    const plat = currentPlatform();
    const shouldShow = Boolean(
      settings.showInMeetButton && plat?.shouldShowPill(location.href, cameraState)
    );
    pillBtn.hidden = !shouldShow;
    if (!shouldShow && panelOpen) setCardOpen(false);
    pillBtn.classList.toggle("ready", cameraState.active && !vanishInProgress);
    pillBtn.classList.toggle("busy", vanishInProgress);
    syncCardState();
  }

  function showToast(msg, kind = "info", durationMs = 3600) {
    ensureHud();
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastEl.textContent = msg;
    toastEl.className = `toast show ${kind === "warn" ? "warn" : ""}`;
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("show");
    }, durationMs);
  }

  function updateHoldRing(progress) {
    ensureHud();
    if (!ringWrap || !ringCircle) return;
    if (progress <= 0) {
      ringWrap.hidden = true;
      gestureHoldActive = false;
      return;
    }
    gestureHoldActive = true;
    ringWrap.hidden = false;
    const circumference = 194.78;
    ringCircle.setAttribute("stroke-dashoffset", String(circumference * (1 - Math.min(1, progress))));
    ringLabel.textContent = `EXIT IN ${Math.max(0.1, ((1 - progress) * settings.gestureHoldMs) / 1000).toFixed(1)}S`;
  }

  function cancelGestureHold(cooldownMs = 1800) {
    gestureHoldStart = 0;
    gestureCooldownUntil = Math.max(gestureCooldownUntil, performance.now() + cooldownMs);
    updateHoldRing(0);
  }

  function ensureVisionIframe() {
    const need = settings.gestureEnabled || settings.useSegmentation;
    if (!need || visionIframe || !document.body) return;
    try {
      const iframe = document.createElement("iframe");
      iframe.src = api.runtime.getURL("vision/vision.html");
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none;left:-9999px;top:-9999px;";
      visionState = "loading";
      visionIframe = iframe;
      document.body.appendChild(iframe);
    } catch (_) {
      visionState = "unavailable";
      postToMain("VISION_READY", { ready: false });
    }
  }

  function tearDownVisionIframe() {
    if (visionIframe) {
      visionIframe.remove();
      visionIframe = null;
    }
    visionState = "idle";
    postToMain("VISION_READY", { ready: false });
  }

  function requestTrigger(presetId) {
    if (vanishInProgress) return { ok: false, error: "Exit sequence already playing." };
    cancelGestureHold(4000);
    if (!cameraState.active) {
      showToast("No active Meet camera captured. Turn your camera on (or reload Meet) and try again.", "warn", 4200);
      return { ok: false, error: "No active camera stream captured." };
    }
    postToMain("TRIGGER_VANISH", { presetId: presetId || settings.preset });
    return { ok: true };
  }

  function resetState() {
    clearTimeout(leaveTimer);
    leaveTimer = 0;
    vanishInProgress = false;
    gestureHoldStart = 0;
    updateHoldRing(0);
    postToMain("RESET_VANISH");
    updatePill();
  }

  function findLeaveButton() {
    return platformsMod?.findLeaveButton(currentPlatform()) || null;
  }

  function leaveMeet() {
    const plat = currentPlatform();
    if (!settings.autoLeave) {
      showToast("Exit finished. Auto-leave is disabled.", "info", 3800);
      resetState();
      return;
    }
    const leaveBtn = findLeaveButton();
    if (leaveBtn) {
      leaveBtn.click();
      setTimeout(resetState, 1600);
    } else {
      showToast(`Effect finished. Click ${plat?.shortName || "the call"}'s Leave/End button to exit.`, "warn", 4600);
      resetState();
    }
  }

  function handleVisionMessage(data) {
    if (data.type === "VISION_READY") {
      visionState = data.ready ? "ready" : "unavailable";
      postToMain("VISION_READY", { ready: Boolean(data.ready) });
      return;
    }
    if (data.type !== "VISION_RESULT") return;

    postToMain(
      "VISION_RESULT",
      { maskBitmap: data.maskBitmap || null },
      data.maskBitmap ? [data.maskBitmap] : []
    );

    if (!settings.gestureEnabled || vanishInProgress) {
      if (gestureHoldActive) updateHoldRing(0);
      return;
    }

    const now = performance.now();
    if (now < gestureCooldownUntil) return;

    const matched = settings.gestureType === "peace" ? data.peace : data.openPalm;
    if (matched) {
      if (!gestureHoldStart) gestureHoldStart = now;
      const progress = Math.min(1, (now - gestureHoldStart) / settings.gestureHoldMs);
      updateHoldRing(progress);
      if (progress >= 1) {
        gestureHoldStart = 0;
        updateHoldRing(0);
        setCardOpen(false);
        requestTrigger();
      }
    } else if (gestureHoldStart) {
      gestureHoldStart = 0;
      updateHoldRing(0);
    }
  }

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;

    if (data.source === "VANISH_VISION" && visionIframe && event.source === visionIframe.contentWindow) {
      handleVisionMessage(data);
      return;
    }

    if (event.source !== window || data.source !== "VANISH_MAIN") return;

    switch (data.type) {
      case "VANISH_CAMERA_STATE":
        cameraState = {
          active: Boolean(data.active),
          rtcReady: Boolean(data.rtcReady),
          senderCount: data.senderCount || 0,
          width: data.width || 0,
          height: data.height || 0,
          hasCleanPlate: Boolean(data.hasCleanPlate),
          vanishActive: Boolean(data.vanishActive)
        };
        updatePill();
        break;
      case "VANISH_ANIMATION_STARTED":
        vanishInProgress = true;
        setCardOpen(false);
        updatePill();
        if (data.rtcReady) {
          showToast(`Streaming ${data.presetName || "exit"} to call (${data.senderCount} sender${data.senderCount === 1 ? "" : "s"})… Esc cancels.`, "info", 2600);
        } else {
          showToast("Warning: no outgoing Meet WebRTC sender found — reload Meet before joining so others see it.", "warn", 4600);
        }
        clearTimeout(leaveTimer);
        leaveTimer = setTimeout(leaveMeet, (data.durationMs || 3200) + (data.holdFinalMs || 1000) + 900);
        break;
      case "VANISH_ANIMATION_ENDED":
        clearTimeout(leaveTimer);
        leaveTimer = setTimeout(leaveMeet, data.holdFinalMs || settings.holdFinalMs || 1000);
        break;
      case "VANISH_NO_CAMERA":
        vanishInProgress = false;
        updatePill();
        showToast(data.reason || "Turn your camera on first.", "warn", 4200);
        break;
      case "VANISH_CLEAN_PLATE_RESULT":
        showToast(
          data.ok
            ? "Empty room plate saved."
            : "Turn your camera on to capture an empty room.",
          data.ok ? "info" : "warn",
          3200
        );
        break;
      case "VANISH_VISION_FRAME":
        if (visionIframe?.contentWindow && visionState === "ready") {
          visionIframe.contentWindow.postMessage(
            {
              source: "VANISH_CONTENT",
              type: "PROCESS_FRAME",
              bitmap: data.bitmap,
              wantGesture: data.wantGesture,
              wantMask: data.wantMask
            },
            "*",
            data.bitmap ? [data.bitmap] : []
          );
        } else {
          if (data.bitmap?.close) data.bitmap.close();
          postToMain("VISION_RESULT", { maskBitmap: null });
        }
        break;
      default:
        break;
    }
  });

  // Escape cancels a gesture hold, active exit, or collapses the popover
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (gestureHoldActive) {
      cancelGestureHold(2000);
      showToast("Gesture trigger canceled.", "info", 1600);
    } else if (vanishInProgress) {
      clearTimeout(leaveTimer);
      resetState();
      showToast("Exit canceled.", "info", 1600);
    } else if (panelOpen) {
      setCardOpen(false);
    }
  }, true);

  // Close popover when clicking outside the shadow host
  document.addEventListener("mousedown", (event) => {
    if (!panelOpen || !hudRoot) return;
    if (!event.composedPath().includes(hudRoot)) {
      setCardOpen(false);
    }
  });

  api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "VANISH_TRIGGER") {
      sendResponse(requestTrigger(message.presetId));
      return false;
    }
    if (message.type === "VANISH_STATUS") {
      sendResponse({ ok: true, inCall: isInCallUrl(), camera: cameraState, visionState, settings });
      return false;
    }
    if (message.type === "VANISH_CAPTURE_CLEAN_PLATE") {
      postToMain("CAPTURE_CLEAN_PLATE");
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "VANISH_CLEAR_CLEAN_PLATE") {
      postToMain("CLEAR_CLEAN_PLATE");
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "VANISH_SETTINGS_UPDATED") {
      applySettings(message.settings || {});
      sendResponse({ ok: true });
      return false;
    }
    return false;
  });

  function applySettings(next) {
    settings = { ...shared.DEFAULT_SETTINGS, ...next };
    postToMain("SYNC_SETTINGS", { settings });
    if (settings.gestureEnabled || settings.useSegmentation) {
      ensureVisionIframe();
    } else {
      tearDownVisionIframe();
    }
    previewController?.setPreset(settings.preset);
    updatePill();
  }

  if (api.storage?.onChanged) {
    api.storage.onChanged.addListener(() => {
      shared.getSettings().then(applySettings);
    });
  }

  setInterval(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      resetState();
      updatePill();
    }
    ensureHud();
  }, 1000);

  async function init() {
    settings = await shared.getSettings();
    postToMain("SYNC_SETTINGS", { settings });
    postToMain("REQUEST_STATE");
    if (document.body) {
      ensureHud();
      if (settings.gestureEnabled || settings.useSegmentation) ensureVisionIframe();
    } else {
      document.addEventListener("DOMContentLoaded", () => {
        ensureHud();
        if (settings.gestureEnabled || settings.useSegmentation) ensureVisionIframe();
      }, { once: true });
    }
  }

  init();
})();
