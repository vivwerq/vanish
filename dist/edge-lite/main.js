(() => {
  "use strict";

  // Runs in the page's MAIN world to intercept Meet's getUserMedia stream locally.
  if (window.__VANISH_MAIN_INSTALLED__) return;
  window.__VANISH_MAIN_INSTALLED__ = true;

  const ns = globalThis.__VANISH_MODULES__;
  if (!ns?.vfxEngine || !ns?.presets || !ns?.segmentation || !ns?.audio) {
    console.warn("[VANISH] Engine modules missing; camera interception disabled.");
    return;
  }

  const originalGetUserMedia = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
  if (!originalGetUserMedia) return;

  const MAX_WIDTH = 1280;
  const MAX_HEIGHT = 720;

  const state = {
    settings: {
      preset: "raven",
      durationMs: 3200,
      holdFinalMs: 520,
      gestureEnabled: false,
      gestureType: "open_palm",
      gestureHoldMs: 1400,
      useSegmentation: true,
      autoMuteMic: true,
      localSfx: true,
      outgoingSfx: false,
      sfxVolume: 0.72
    },
    entries: new Set(),
    visionTimer: 0,
    visionBusy: false,
    visionReady: false,
    vanishActive: false
  };

  function postToExtension(type, payload = {}, transfer = []) {
    window.postMessage({ source: "VANISH_MAIN", type, ...payload }, "*", transfer);
  }

  function getActiveEntry() {
    let latest = null;
    for (const entry of state.entries) {
      if (entry.active && entry.originalTrack.readyState === "live") {
        latest = entry;
      }
    }
    return latest;
  }

  function emitCameraState() {
    const entry = getActiveEntry();
    postToExtension("VANISH_CAMERA_STATE", {
      active: Boolean(entry),
      width: entry ? entry.canvas.width : 0,
      height: entry ? entry.canvas.height : 0,
      hasCleanPlate: entry ? entry.engine.segmenter.hasCleanPlate() : false,
      vanishActive: state.vanishActive
    });
  }

  function computeCanvasDims(vw, vh) {
    if (!vw || !vh) return { w: 1280, h: 720 };
    const scale = Math.min(1, MAX_WIDTH / vw, MAX_HEIGHT / vh);
    const w = Math.max(320, Math.round((vw * scale) / 2) * 2);
    const h = Math.max(240, Math.round((vh * scale) / 2) * 2);
    return { w, h };
  }

  function createAudioMixer(originalAudioTrack) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx || !originalAudioTrack) return null;
    try {
      const ctx = new AudioCtx();
      const dest = ctx.createMediaStreamDestination();
      const micSource = ctx.createMediaStreamSource(new MediaStream([originalAudioTrack]));
      const micGain = ctx.createGain();
      micGain.gain.value = 1.0;
      micSource.connect(micGain);
      micGain.connect(dest);

      const mixedTrack = dest.stream.getAudioTracks()[0];
      if (!mixedTrack) {
        ctx.close().catch(() => {});
        return null;
      }

      // Forward stop & enabled semantics cleanly
      const nativeStop = mixedTrack.stop.bind(mixedTrack);
      mixedTrack.stop = () => {
        try { originalAudioTrack.stop(); } catch (_) {}
        try { ctx.close().catch(() => {}); } catch (_) {}
        nativeStop();
      };

      return {
        ctx,
        dest,
        micGain,
        mixedTrack,
        playExitAudio(presetId, volume, playLocal, playOutgoing, muteMic) {
          if (ctx.state === "suspended") ctx.resume().catch(() => {});
          if (muteMic) {
            const now = ctx.currentTime;
            micGain.gain.cancelScheduledValues(now);
            micGain.gain.setValueAtTime(micGain.gain.value, now);
            micGain.gain.linearRampToValueAtTime(0.0, now + 0.08);
          }
          const targets = [];
          if (playOutgoing) targets.push(dest);
          if (playLocal) targets.push(ctx.destination);
          if (targets.length) {
            ns.audio.playIntoContext(ctx, targets, presetId, volume);
          }
        },
        restoreMic() {
          try {
            const now = ctx.currentTime;
            micGain.gain.cancelScheduledValues(now);
            micGain.gain.setValueAtTime(micGain.gain.value, now);
            micGain.gain.linearRampToValueAtTime(1.0, now + 0.15);
          } catch (_) {}
        },
        cleanup() {
          try { ctx.close().catch(() => {}); } catch (_) {}
        }
      };
    } catch (_) {
      return null;
    }
  }

  function makeProcessedStream(originalStream) {
    const originalTrack = originalStream.getVideoTracks()[0];
    if (!originalTrack || !("captureStream" in HTMLCanvasElement.prototype)) {
      return null;
    }

    const initialSettings = originalTrack.getSettings ? originalTrack.getSettings() : {};
    const initialDims = computeCanvasDims(initialSettings.width || 1280, initialSettings.height || 720);

    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([originalTrack]);
    video.play().catch(() => {});

    const canvas = document.createElement("canvas");
    canvas.width = initialDims.w;
    canvas.height = initialDims.h;
    const ctx = canvas.getContext("2d", { alpha: false });

    const engine = ns.vfxEngine.createEngine({ width: canvas.width, height: canvas.height });

    let running = true;
    let pausedByEnabled = false;
    let rafId = 0;
    let bgTimer = 0;
    let lastDraw = 0;
    let dimsLocked = false;

    const framePump = (now) => {
      if (!running) return;
      if (now - lastDraw >= 30 && !pausedByEnabled) {
        lastDraw = now;
        if (!dimsLocked && video.videoWidth > 0 && video.videoHeight > 0 && !engine.isActive()) {
          const d = computeCanvasDims(video.videoWidth, video.videoHeight);
          if (d.w !== canvas.width || d.h !== canvas.height) {
            canvas.width = d.w;
            canvas.height = d.h;
          }
          dimsLocked = true;
        }
        const status = engine.render(ctx, video, canvas.width, canvas.height, now);
        if (status.active) {
          if (status.endedNow) {
            postToExtension("VANISH_ANIMATION_ENDED", {
              presetId: status.presetId,
              holdFinalMs: state.settings.holdFinalMs
            });
          }
        }
      }
      if (document.hidden) {
        rafId = 0;
        bgTimer = setTimeout(() => framePump(performance.now()), 33);
      } else {
        bgTimer = 0;
        rafId = requestAnimationFrame(framePump);
      }
    };

    const onVisibility = () => {
      if (!running) return;
      if (!document.hidden && bgTimer) {
        clearTimeout(bgTimer);
        bgTimer = 0;
        rafId = requestAnimationFrame(framePump);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    rafId = requestAnimationFrame(framePump);

    const processedStream = canvas.captureStream(30);
    const processedTrack = processedStream.getVideoTracks()[0];
    if (!processedTrack) {
      running = false;
      cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibility);
      engine.segmenter.dispose();
      return null;
    }

    // Optional audio mixer so outgoing SFX / mic mute works cleanly when enabled
    const originalAudio = originalStream.getAudioTracks()[0] || null;
    const audioMixer = (state.settings.outgoingSfx && originalAudio)
      ? createAudioMixer(originalAudio)
      : null;

    const entry = {
      active: true,
      originalStream,
      originalTrack,
      processedTrack,
      audioMixer,
      video,
      canvas,
      engine,
      startVanish(presetId, durationMs) {
        dimsLocked = true;
        return engine.start(presetId, video, canvas.width, canvas.height, durationMs);
      },
      resetVanish() {
        dimsLocked = false;
        engine.reset();
        audioMixer?.restoreMic();
      },
      captureCleanPlate() {
        if (video.readyState < 2 || !video.videoWidth) return false;
        engine.segmenter.captureCleanPlateFull(video, canvas.width, canvas.height);
        return true;
      },
      cleanup(stopOriginal = false) {
        if (!entry.active) return;
        entry.active = false;
        running = false;
        if (rafId) cancelAnimationFrame(rafId);
        if (bgTimer) clearTimeout(bgTimer);
        document.removeEventListener("visibilitychange", onVisibility);
        try { video.pause(); video.srcObject = null; } catch (_) {}
        if (stopOriginal) {
          try { originalTrack.stop(); } catch (_) {}
        }
        audioMixer?.cleanup();
        engine.segmenter.dispose();
        state.entries.delete(entry);
        emitCameraState();
      }
    };

    // Proxy track lifecycle & metadata so turning off the camera in Meet turns off the LED!
    const nativeStop = processedTrack.stop.bind(processedTrack);
    processedTrack.stop = () => {
      entry.cleanup(true);
      try { nativeStop(); } catch (_) {}
    };

    const nativeEnabledDesc =
      Object.getOwnPropertyDescriptor(MediaStreamTrack.prototype, "enabled");
    if (nativeEnabledDesc) {
      Object.defineProperty(processedTrack, "enabled", {
        configurable: true,
        enumerable: true,
        get() {
          return nativeEnabledDesc.get.call(processedTrack);
        },
        set(val) {
          const next = Boolean(val);
          nativeEnabledDesc.set.call(processedTrack, next);
          originalTrack.enabled = next;
          pausedByEnabled = !next;
        }
      });
    }

    if (originalTrack.getSettings) {
      const nativeGetSettings = processedTrack.getSettings.bind(processedTrack);
      processedTrack.getSettings = () => ({
        ...originalTrack.getSettings(),
        ...nativeGetSettings(),
        width: canvas.width,
        height: canvas.height
      });
    }

    if (originalTrack.getCapabilities) {
      processedTrack.getCapabilities = () => originalTrack.getCapabilities();
    }

    if (originalTrack.applyConstraints) {
      processedTrack.applyConstraints = async (constraints) => {
        await originalTrack.applyConstraints(constraints);
        dimsLocked = false;
      };
    }

    if (originalTrack.label) {
      try {
        Object.defineProperty(processedTrack, "label", {
          configurable: true,
          get: () => originalTrack.label
        });
      } catch (_) {}
    }

    originalTrack.addEventListener("ended", () => entry.cleanup(false), { once: true });

    const outTracks = originalStream.getTracks().map((track) => {
      if (track === originalTrack) return processedTrack;
      if (audioMixer && track === originalAudio) return audioMixer.mixedTrack;
      return track;
    });
    entry.outputStream = new MediaStream(outTracks);

    state.entries.add(entry);
    emitCameraState();
    return entry;
  }

  navigator.mediaDevices.getUserMedia = async function patchedGetUserMedia(constraints) {
    const stream = await originalGetUserMedia(constraints);
    if (!constraints?.video) return stream;
    try {
      const entry = makeProcessedStream(stream);
      return entry ? entry.outputStream : stream;
    } catch (err) {
      console.warn("[VANISH] Falling back to original camera stream.", err);
      return stream;
    }
  };

  function triggerVanish(overridePreset) {
    const entry = getActiveEntry();
    if (!entry) {
      postToExtension("VANISH_NO_CAMERA", {
        reason: "No active Google Meet camera stream was captured. Turn your camera on or reload the Meet tab."
      });
      return;
    }
    if (state.vanishActive) return;

    const preset = ns.presets.get(overridePreset || state.settings.preset);
    const info = entry.startVanish(preset.id, state.settings.durationMs || preset.durationMs);
    state.vanishActive = true;

    // Trigger SFX (mixed outgoing if configured, or local preview SFX)
    if (entry.audioMixer && (state.settings.outgoingSfx || state.settings.autoMuteMic)) {
      entry.audioMixer.playExitAudio(
        preset.id,
        state.settings.sfxVolume,
        state.settings.localSfx,
        state.settings.outgoingSfx,
        state.settings.autoMuteMic
      );
    } else if (state.settings.localSfx) {
      ns.audio.playLocal(preset.id, state.settings.sfxVolume);
    }

    postToExtension("VANISH_ANIMATION_STARTED", {
      presetId: info.presetId,
      presetName: preset.name,
      durationMs: info.durationMs,
      holdFinalMs: state.settings.holdFinalMs,
      maskMode: info.maskMode,
      autoLeave: state.settings.autoLeave
    });
  }

  function resetVanish() {
    state.vanishActive = false;
    for (const entry of state.entries) {
      entry.resetVanish();
    }
    emitCameraState();
  }

  // Send compact self-camera frames to isolated world -> vision.html iframe for local MediaPipe
  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = 256;
  frameCanvas.height = 144;
  const frameCtx = frameCanvas.getContext("2d");

  function scheduleVisionPump() {
    if (state.visionTimer) return;
    const needVision = state.visionReady && !state.vanishActive &&
      (state.settings.gestureEnabled || state.settings.useSegmentation);
    if (!needVision) return;

    state.visionTimer = setTimeout(async () => {
      state.visionTimer = 0;
      const entry = getActiveEntry();
      if (entry && entry.video.readyState >= 2 && entry.video.videoWidth > 0 && !state.visionBusy) {
        state.visionBusy = true;
        try {
          frameCtx.drawImage(entry.video, 0, 0, frameCanvas.width, frameCanvas.height);
          const bitmap = await createImageBitmap(frameCanvas);
          postToExtension(
            "VANISH_VISION_FRAME",
            {
              width: frameCanvas.width,
              height: frameCanvas.height,
              wantGesture: Boolean(state.settings.gestureEnabled),
              wantMask: Boolean(state.settings.useSegmentation) && !entry.engine.segmenter.hasCleanPlate(),
              bitmap
            },
            [bitmap]
          );
          // Safety reset in case vision iframe stops replying
          setTimeout(() => { state.visionBusy = false; }, 1200);
        } catch (_) {
          state.visionBusy = false;
        }
      }
      scheduleVisionPump();
    }, 180);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.source !== "VANISH_EXTENSION") return;
    const msg = event.data;

    switch (msg.type) {
      case "SYNC_SETTINGS":
        state.settings = { ...state.settings, ...(msg.settings || {}) };
        if (state.settings.gestureEnabled || state.settings.useSegmentation) {
          scheduleVisionPump();
        }
        emitCameraState();
        break;
      case "TRIGGER_VANISH":
        triggerVanish(msg.presetId);
        break;
      case "RESET_VANISH":
        resetVanish();
        break;
      case "REQUEST_STATE":
        emitCameraState();
        break;
      case "CAPTURE_CLEAN_PLATE": {
        const entry = getActiveEntry();
        const ok = entry ? entry.captureCleanPlate() : false;
        postToExtension("VANISH_CLEAN_PLATE_RESULT", { ok });
        emitCameraState();
        break;
      }
      case "CLEAR_CLEAN_PLATE": {
        for (const entry of state.entries) entry.engine.segmenter.clearCleanPlate();
        emitCameraState();
        break;
      }
      case "VISION_READY":
        state.visionReady = Boolean(msg.ready);
        scheduleVisionPump();
        break;
      case "VISION_RESULT": {
        state.visionBusy = false;
        const entry = getActiveEntry();
        if (msg.maskBitmap && entry) {
          entry.engine.segmenter.setMLMask(msg.maskBitmap);
        }
        break;
      }
      default:
        break;
    }
  });
})();
