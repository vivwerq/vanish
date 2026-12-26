(() => {
  "use strict";
  if (window.__VANISH_CONTENT_INSTALLED__) return;
  window.__VANISH_CONTENT_INSTALLED__ = true;

  const shared = globalThis.__VANISH_SHARED__;
  const presetsMod = globalThis.__VANISH_MODULES__?.presets;
  const api = shared.api;

  let settings = { ...shared.DEFAULT_SETTINGS };
  let cameraState = { active: false, width: 0, height: 0, hasCleanPlate: false, vanishActive: false };
  let visionState = "idle"; // idle | loading | ready | unavailable
  let leaveTimer = 0;
  let vanishInProgress = false;
  let lastUrl = location.href;

  // Gesture hold confirmation state
  let gestureHoldStart = 0;
  let gestureCooldownUntil = 0;
  let gestureHoldActive = false;

  // Shadow DOM UI elements
  let hudRoot = null;
  let pillBtn = null;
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
    return /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/i.test(location.href);
  }

  function ensureHud() {
    if (hudRoot && document.body?.contains(hudRoot)) return;
    if (!document.body) return;

    hudRoot = document.createElement("div");
    hudRoot.id = "vanish-shadow-host";
    const shadow = hudRoot.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483640; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
      .pill {
        position: fixed; right: 20px; bottom: 86px; pointer-events: auto;
        display: flex; align-items: center; gap: 8px;
        padding: 8px 13px; border-radius: 999px;
        background: rgba(11, 13, 18, 0.86); backdrop-filter: blur(10px);
        color: #f4f4f5; border: 1px solid rgba(255,255,255,0.16);
        font-size: 11px; font-weight: 800; letter-spacing: 1.4px;
        cursor: pointer; box-shadow: 0 8px 28px rgba(0,0,0,0.45);
        transition: transform .15s ease, background .15s ease, opacity .2s ease;
      }
      .pill:hover { background: rgba(24, 28, 38, 0.96); transform: translateY(-1px); border-color: rgba(255,255,255,0.34); }
      .pill[hidden] { display: none; }
      .pill .dot { width: 7px; height: 7px; border-radius: 50%; background: #64748b; }
      .pill.ready .dot { background: #86efac; box-shadow: 0 0 8px rgba(134,239,172,0.75); }
      .pill.busy { opacity: 0.6; pointer-events: none; }
      .toast {
        position: fixed; top: 22px; left: 50%; transform: translateX(-50%) translateY(-12px);
        opacity: 0; pointer-events: none;
        padding: 10px 16px; border-radius: 10px;
        background: rgba(11, 13, 18, 0.92); backdrop-filter: blur(12px);
        color: #f8fafc; border: 1px solid rgba(255,255,255,0.16);
        font-size: 12px; line-height: 1.4; max-width: 420px; text-align: center;
        box-shadow: 0 12px 32px rgba(0,0,0,0.5);
        transition: opacity .2s ease, transform .2s ease;
      }
      .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }
      .toast.warn { border-color: rgba(251,146,60,0.55); color: #fed7aa; }
      .ring-wrap {
        position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
        display: flex; flex-direction: column; align-items: center; gap: 10px;
        padding: 20px 26px; border-radius: 18px;
        background: rgba(9, 11, 16, 0.78); backdrop-filter: blur(12px);
        border: 1px solid rgba(255,255,255,0.16);
        color: #f8fafc; pointer-events: none;
      }
      .ring-wrap[hidden] { display: none; }
      .ring-label { font-size: 11px; font-weight: 700; letter-spacing: 1.4px; text-transform: uppercase; }
      .ring-sub { font-size: 10px; color: #94a3b8; letter-spacing: 0.4px; }
    `;
    shadow.appendChild(style);

    pillBtn = document.createElement("button");
    pillBtn.className = "pill";
    pillBtn.type = "button";
    pillBtn.title = "Trigger VANISH exit (Alt+Shift+V)";
    const dot = document.createElement("span");
    dot.className = "dot";
    const text = document.createElement("span");
    text.textContent = "VANISH";
    pillBtn.appendChild(dot);
    pillBtn.appendChild(text);
    pillBtn.addEventListener("click", () => requestTrigger());
    shadow.appendChild(pillBtn);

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
    ringCircle.setAttribute("stroke", "#f8fafc");
    ringCircle.setAttribute("stroke-width", "5");
    ringCircle.setAttribute("stroke-linecap", "round");
    ringCircle.setAttribute("transform", "rotate(-90 38 38)");
    ringCircle.setAttribute("stroke-dasharray", "194.78");
    ringCircle.setAttribute("stroke-dashoffset", "194.78");
    svg.appendChild(track);
    svg.appendChild(ringCircle);
    ringLabel = document.createElement("div");
    ringLabel.className = "ring-label";
    ringLabel.textContent = "HOLD TO VANISH";
    const ringSub = document.createElement("div");
    ringSub.className = "ring-sub";
    ringSub.textContent = "Press Esc or lower hand to cancel";
    ringWrap.appendChild(svg);
    ringWrap.appendChild(ringLabel);
    ringWrap.appendChild(ringSub);
    shadow.appendChild(ringWrap);

    document.body.appendChild(hudRoot);
    updatePill();
  }

  function updatePill() {
    if (!pillBtn) return;
    const shouldShow = settings.showInMeetButton && isInCallUrl();
    pillBtn.hidden = !shouldShow;
    pillBtn.classList.toggle("ready", cameraState.active && !vanishInProgress);
    pillBtn.classList.toggle("busy", vanishInProgress);
    const label = presetsMod?.get(settings.preset)?.shortName || "VANISH";
    pillBtn.title = cameraState.active
      ? `Trigger ${label} exit (Alt+Shift+V)`
      : "Turn camera on in Meet to enable VANISH";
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
    ringLabel.textContent = `VANISHING IN ${Math.max(0.1, ((1 - progress) * settings.gestureHoldMs) / 1000).toFixed(1)}s`;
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
    if (vanishInProgress) return { ok: false, error: "VANISH is already playing." };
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
    // 1. Multi-language aria-label / tooltip matches
    const labelPatterns = [
      "leave call", "leave meeting", "leave",
      "salir de la llamada", "abandonar la llamada",
      "quitter l'appel", "quitter la réunion",
      "anruf verlassen", "meeting verlassen",
      "sair da chamada", "encerrar chamada",
      "abbandona chiamata", "lascia la riunione",
      "कॉल छोड़ें", "मीटिंग छोड़ें",
      "通話を終了", "退出", "통화 나가기", "покинуть встречу", "выйти"
    ];
    const buttons = document.querySelectorAll("button");
    for (const btn of buttons) {
      const label = (
        (btn.getAttribute("aria-label") || "") + " " +
        (btn.getAttribute("data-tooltip") || "")
      ).toLowerCase();
      if (label && labelPatterns.some((pat) => label.includes(pat))) {
        return btn;
      }
    }
    // 2. Structural fallback: Google Meet's call_end Material icon inside a visible red button
    for (const btn of buttons) {
      const iconText = btn.textContent?.trim();
      if (iconText === "call_end") return btn;
    }
    return null;
  }

  function leaveMeet() {
    if (!settings.autoLeave) {
      showToast("VANISH complete. Auto-leave is off — stay for the dramatic silence!", "info", 4200);
      resetState();
      return;
    }
    const leaveBtn = findLeaveButton();
    if (leaveBtn) {
      leaveBtn.click();
      // Reset after navigation settles so a second call in the same tab works cleanly
      setTimeout(resetState, 1600);
    } else {
      showToast("Effect finished! Meet's Leave button wasn't found — please click the red Leave button.", "warn", 5000);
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

    // Pass optional selfie segmentation mask to MAIN engine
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
        requestTrigger();
      }
    } else if (gestureHoldStart) {
      gestureHoldStart = 0;
      updateHoldRing(0);
    }
  }

  // Receive messages from MAIN world and vision.html iframe
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || typeof data !== "object") return;

    // Messages from vision.html iframe
    if (data.source === "VANISH_VISION" && visionIframe && event.source === visionIframe.contentWindow) {
      handleVisionMessage(data);
      return;
    }

    // Messages from MAIN world script
    if (event.source !== window || data.source !== "VANISH_MAIN") return;

    switch (data.type) {
      case "VANISH_CAMERA_STATE":
        cameraState = {
          active: Boolean(data.active),
          width: data.width || 0,
          height: data.height || 0,
          hasCleanPlate: Boolean(data.hasCleanPlate),
          vanishActive: Boolean(data.vanishActive)
        };
        updatePill();
        break;
      case "VANISH_ANIMATION_STARTED":
        vanishInProgress = true;
        updatePill();
        showToast(`Playing ${data.presetName || "VANISH"}… (Esc cancels auto-leave)`, "info", 2200);
        // Fallback safety timer in case a background tab drops the final tick
        clearTimeout(leaveTimer);
        leaveTimer = setTimeout(leaveMeet, (data.durationMs || 3200) + (data.holdFinalMs || 520) + 900);
        break;
      case "VANISH_ANIMATION_ENDED":
        clearTimeout(leaveTimer);
        leaveTimer = setTimeout(leaveMeet, data.holdFinalMs || settings.holdFinalMs || 520);
        break;
      case "VANISH_NO_CAMERA":
        vanishInProgress = false;
        updatePill();
        showToast(data.reason || "Turn your camera on first.", "warn", 4200);
        break;
      case "VANISH_CLEAN_PLATE_RESULT":
        showToast(
          data.ok
            ? "Empty room captured! Stay in frame — you'll dissolve to reveal it."
            : "Could not capture room yet. Make sure your camera is on.",
          data.ok ? "info" : "warn",
          3600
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

  // Escape cancels a gesture hold or pending auto-leave
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (gestureHoldActive) {
      cancelGestureHold(2000);
      showToast("Gesture exit canceled.", "info", 1600);
    } else if (vanishInProgress) {
      clearTimeout(leaveTimer);
      resetState();
      showToast("VANISH canceled.", "info", 1800);
    }
  }, true);

  // Messages from popup / background service worker
  api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "VANISH_TRIGGER") {
      const res = requestTrigger(message.presetId);
      sendResponse(res);
      return false;
    }
    if (message.type === "VANISH_STATUS") {
      sendResponse({
        ok: true,
        inCall: isInCallUrl(),
        camera: cameraState,
        visionState,
        settings
      });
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
    updatePill();
  }

  // Watch for storage updates across tabs/popup/options
  if (api.storage?.onChanged) {
    api.storage.onChanged.addListener(() => {
      shared.getSettings().then(applySettings);
    });
  }

  // Detect Google Meet SPA navigation between calls and reset cleanly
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
