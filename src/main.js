(() => {
  "use strict";

  // Runs in the page's MAIN world at document_start on Google Meet & WhatsApp Web.
  //
  // Dual-layer outgoing video architecture (covers EVERY WebRTC / WebCodecs / WASM VoIP app):
  //   Layer A — Zero-copy getUserMedia VideoFrame pipe (MediaStreamTrackProcessor -> Generator):
  //     Idle: passes native GPU VideoFrames straight through (0 canvas draws, full quality).
  //     Active: renders each VideoFrame through VANISH's VFX canvas before the app's encoder
  //     ever sees it (works even if WhatsApp Web uses WebCodecs/WASM or never exposes RTCRtpSender).
  //   Layer B — Direct RTCPeerConnection / RTCRtpSender.replaceTrack() hook:
  //     Catches any outgoing video sender whose track wasn't already wrapped by Layer A
  //     (e.g. Meet effects pipeline, pre-cached tracks, addTransceiver).
  //   Layer C — Guaranteed local self-view overlay / bottom-left LIVE OUTGOING monitor.
  if (window.__VANISH_MAIN_INSTALLED__) return;
  window.__VANISH_MAIN_INSTALLED__ = true;

  const ns = globalThis.__VANISH_MODULES__;
  if (!ns?.vfxEngine || !ns?.presets || !ns?.segmentation || !ns?.audio) {
    console.warn("[VANISH] Engine modules missing.", Object.keys(ns || {}));
    return;
  }

  const MAX_WIDTH = 1280;
  const MAX_HEIGHT = 720;
  const SUPPORTS_INSERTABLE =
    typeof window.MediaStreamTrackProcessor === "function" &&
    typeof window.MediaStreamTrackGenerator === "function" &&
    typeof window.VideoFrame === "function";
  console.log(
    `[VANISH] Ready on ${location.origin} (frame=${window === window.top ? "top" : "sub"}, insertable=${SUPPORTS_INSERTABLE})`
  );

  const state = {
    settings: {
      preset: "raven",
      durationMs: 3200,
      holdFinalMs: 1000,
      gestureEnabled: false,
      gestureType: "open_palm",
      gestureHoldMs: 1400,
      useSegmentation: true,
      autoMuteMic: true,
      localSfx: true,
      outgoingSfx: false,
      sfxVolume: 0.72
    },
    peerConnections: new Set(),
    senders: new Set(),
    gumPipes: new Set(),        // Layer A video pipes
    rawVideoTracks: new Set(),
    rawAudioTracks: new Set(),
    activeSession: null,
    cleanPlateCanvas: null,
    mlMaskBitmap: null,
    visionTimer: 0,
    visionBusy: false,
    visionReady: false,
    probeVideo: null,
    probeTrackId: null
  };

  function postToExtension(type, payload = {}, transfer = []) {
    window.postMessage({ source: "VANISH_MAIN", type, ...payload }, "*", transfer);
  }

  const NativePC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
  const origAddTrack = NativePC?.prototype?.addTrack;
  const origAddTransceiver = NativePC?.prototype?.addTransceiver;
  const origClose = NativePC?.prototype?.close;
  const origReplaceTrack = window.RTCRtpSender?.prototype?.replaceTrack;
  const origGetUserMedia = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);

  // ---- Layer B: Observe RTCPeerConnection & RTCRtpSender ----
  function trackSender(sender) {
    if (sender) state.senders.add(sender);
  }

  if (NativePC) {
    const WrappedPC = function (...args) {
      const pc = new NativePC(...args);
      state.peerConnections.add(pc);
      pc.addEventListener?.("connectionstatechange", () => emitCameraState());
      pc.addEventListener?.("iceconnectionstatechange", () => emitCameraState());
      pc.addEventListener?.("track", () => emitCameraState());
      setTimeout(emitCameraState, 400);
      return pc;
    };
    WrappedPC.prototype = NativePC.prototype;
    Object.setPrototypeOf(WrappedPC, NativePC);
    window.RTCPeerConnection = WrappedPC;
    if ("webkitRTCPeerConnection" in window) {
      window.webkitRTCPeerConnection = WrappedPC;
    }

    if (origAddTrack) {
      NativePC.prototype.addTrack = function (track, ...streams) {
        state.peerConnections.add(this);
        const sender = origAddTrack.call(this, track, ...streams);
        trackSender(sender);
        emitCameraState();
        return sender;
      };
    }

    if (origAddTransceiver) {
      NativePC.prototype.addTransceiver = function (...args) {
        state.peerConnections.add(this);
        const transceiver = origAddTransceiver.apply(this, args);
        if (transceiver?.sender) trackSender(transceiver.sender);
        emitCameraState();
        return transceiver;
      };
    }

    if (origClose) {
      NativePC.prototype.close = function () {
        state.peerConnections.delete(this);
        emitCameraState();
        return origClose.call(this);
      };
    }
  }

  if (origReplaceTrack) {
    window.RTCRtpSender.prototype.replaceTrack = function (newTrack) {
      trackSender(this);
      if (state.activeSession && state.activeSession.senderMap.has(this)) {
        if (
          newTrack &&
          newTrack !== state.activeSession.vanishVideoTrack &&
          newTrack !== state.activeSession.mixedAudioTrack
        ) {
          state.activeSession.senderMap.set(this, newTrack);
          return Promise.resolve();
        }
      }
      const p = origReplaceTrack.call(this, newTrack);
      p.then(() => emitCameraState(), () => {});
      return p;
    };
  }

  function computeCanvasDims(vw, vh) {
    if (!vw || !vh) return { w: 1280, h: 720 };
    const scale = Math.min(1, MAX_WIDTH / vw, MAX_HEIGHT / vh);
    return {
      w: Math.max(320, Math.round((vw * scale) / 2) * 2),
      h: Math.max(240, Math.round((vh * scale) / 2) * 2)
    };
  }

  // ---- Layer A: Zero-copy VideoFrame transform pipe for getUserMedia ----
  function createGumVideoPipe(originalTrack) {
    if (!SUPPORTS_INSERTABLE || !originalTrack) return null;

    const processor = new window.MediaStreamTrackProcessor({ track: originalTrack });
    const generator = new window.MediaStreamTrackGenerator({ kind: "video" });
    generator.__vanishPipe = true;

    let pipeCanvas = null;
    let pipeCtx = null;
    let pipeEngine = null;
    let activePreset = null;
    let pipeEnded = false;
    let closed = false;
    let lastWidth = 0;
    let lastHeight = 0;

    const pipe = {
      originalTrack,
      outputTrack: generator,
      vanishing: false,
      endedEmitted: false,
      lastFrameAt: 0,
      get dims() {
        return { w: lastWidth || 1280, h: lastHeight || 720 };
      },
      startVanish(presetId, durationMs, cleanPlate, mlMask, onEnded) {
        const d = computeCanvasDims(lastWidth || 1280, lastHeight || 720);
        if (!pipeCanvas) {
          pipeCanvas = document.createElement("canvas");
          pipeCanvas.width = d.w;
          pipeCanvas.height = d.h;
          pipeCtx = pipeCanvas.getContext("2d", { alpha: false });
        } else if (pipeCanvas.width !== d.w || pipeCanvas.height !== d.h) {
          pipeCanvas.width = d.w;
          pipeCanvas.height = d.h;
        }
        pipeEngine = ns.vfxEngine.createEngine({ width: d.w, height: d.h });
        if (cleanPlate) {
          pipeEngine.segmenter.captureCleanPlateFull(cleanPlate, d.w, d.h);
        }
        if (mlMask) {
          createImageBitmap(mlMask).then((b) => pipeEngine?.segmenter.setMLMask(b)).catch(() => {});
        }
        activePreset = { id: presetId, durationMs, onEnded, started: false };
        pipeEnded = false;
        pipe.endedEmitted = false;
        pipe.vanishing = true;
        return { canvas: pipeCanvas, dims: d };
      },
      stopVanish() {
        pipe.vanishing = false;
        activePreset = null;
        pipeEngine?.segmenter.dispose();
        pipeEngine = null;
      },
      cleanup(stopOriginal = false) {
        if (closed) return;
        closed = true;
        pipe.vanishing = false;
        pipeEngine?.segmenter.dispose();
        pipeEngine = null;
        state.gumPipes.delete(pipe);
        state.rawVideoTracks.delete(originalTrack);
        if (stopOriginal) {
          try { originalTrack.stop(); } catch (_) {}
        }
        emitCameraState();
      }
    };

    const transformer = new TransformStream({
      transform(frame, controller) {
        try {
          lastWidth = frame.displayWidth || frame.codedWidth || lastWidth;
          lastHeight = frame.displayHeight || frame.codedHeight || lastHeight;
          pipe.lastFrameAt = performance.now();

          if (!pipe.vanishing || !pipeEngine || !pipeCanvas || !pipeCtx || !activePreset) {
            // Idle fast path: pass native GPU VideoFrame untouched (zero copy, zero CPU!)
            controller.enqueue(frame);
            return;
          }

          if (!activePreset.started) {
            activePreset.started = true;
            pipeEngine.start(activePreset.id, frame, pipeCanvas.width, pipeCanvas.height, activePreset.durationMs);
          }

          const res = pipeEngine.render(pipeCtx, frame, pipeCanvas.width, pipeCanvas.height, performance.now());
          const outFrame = new window.VideoFrame(pipeCanvas, {
            timestamp: frame.timestamp,
            alpha: "discard"
          });
          frame.close();
          controller.enqueue(outFrame);

          if (res.endedNow && !pipeEnded) {
            pipeEnded = true;
            pipe.endedEmitted = true;
            activePreset.onEnded?.();
          }
        } catch (err) {
          try { controller.enqueue(frame); } catch (_) { try { frame.close(); } catch (_) {} }
        }
      },
      flush() {
        pipe.cleanup(false);
      }
    });

    processor.readable
      .pipeThrough(transformer)
      .pipeTo(generator.writable)
      .catch(() => pipe.cleanup(false));

    // Proxy track metadata & lifecycle cleanly (never kill originalTrack if a clone is stopped
    // prematurely — only stop originalTrack when the generated output itself is explicitly stopped)
    const nativeStop = generator.stop.bind(generator);
    generator.stop = () => {
      pipe.cleanup(true);
      try { nativeStop(); } catch (_) {}
    };

    const nativeEnabledDesc = Object.getOwnPropertyDescriptor(MediaStreamTrack.prototype, "enabled");
    if (nativeEnabledDesc) {
      Object.defineProperty(generator, "enabled", {
        configurable: true,
        enumerable: true,
        get: () => nativeEnabledDesc.get.call(generator),
        set: (val) => {
          const next = Boolean(val);
          nativeEnabledDesc.set.call(generator, next);
          originalTrack.enabled = next;
        }
      });
    }

    if (originalTrack.getSettings) {
      generator.getSettings = () => originalTrack.getSettings();
    }
    if (originalTrack.getCapabilities) {
      generator.getCapabilities = () => originalTrack.getCapabilities();
    }
    if (originalTrack.applyConstraints) {
      generator.applyConstraints = (c) => originalTrack.applyConstraints(c);
    }
    if (originalTrack.label) {
      try {
        Object.defineProperty(generator, "label", {
          configurable: true,
          get: () => originalTrack.label
        });
      } catch (_) {}
    }

    originalTrack.addEventListener("ended", () => pipe.cleanup(false), { once: true });
    state.gumPipes.add(pipe);
    return pipe;
  }

  if (origGetUserMedia) {
    navigator.mediaDevices.getUserMedia = async function patchedGetUserMedia(constraints) {
      const stream = await origGetUserMedia(constraints);
      try {
        const videoTracks = stream.getVideoTracks();
        const audioTracks = stream.getAudioTracks();
        for (const t of audioTracks) {
          if (t.readyState === "live") {
            state.rawAudioTracks.add(t);
            t.addEventListener("ended", () => state.rawAudioTracks.delete(t), { once: true });
          }
        }
        if (videoTracks.length) {
          const rawVideo = videoTracks[0];
          state.rawVideoTracks.add(rawVideo);
          rawVideo.addEventListener("ended", () => {
            state.rawVideoTracks.delete(rawVideo);
            emitCameraState();
          }, { once: true });

          const pipe = createGumVideoPipe(rawVideo);
          if (pipe) {
            console.log(`[VANISH] Hooked getUserMedia video pipe on ${location.hostname}`);
            const outTracks = stream.getTracks().map((t) => (t === rawVideo ? pipe.outputTrack : t));
            emitCameraState();
            return new MediaStream(outTracks);
          }
        }
        emitCameraState();
      } catch (err) {
        console.warn("[VANISH] getUserMedia pipe fallback:", err);
      }
      return stream;
    };
  }

  function getLivePipes() {
    const out = [];
    for (const p of state.gumPipes) {
      if (p.originalTrack.readyState === "live" && p.outputTrack.readyState === "live") {
        out.push(p);
      }
    }
    return out;
  }

  function collectSenders(kind) {
    const out = new Set();
    for (const pc of state.peerConnections) {
      if (pc.connectionState === "closed") {
        state.peerConnections.delete(pc);
        continue;
      }
      try {
        for (const s of pc.getSenders()) {
          if (s.track && s.track.kind === kind && s.track.readyState === "live") {
            out.add(s);
          }
        }
      } catch (_) {}
    }
    for (const s of state.senders) {
      try {
        if (s.track && s.track.kind === kind && s.track.readyState === "live") {
          out.add(s);
        }
      } catch (_) {}
    }
    return Array.from(out);
  }

  function getLatestLiveVideoTrack() {
    const videoSenders = collectSenders("video");
    if (videoSenders.length) return videoSenders[videoSenders.length - 1].track;
    const pipes = getLivePipes();
    if (pipes.length) return pipes[pipes.length - 1].originalTrack;
    let latest = null;
    for (const t of state.rawVideoTracks) {
      if (t.readyState === "live") latest = t;
    }
    return latest;
  }

  function emitCameraState() {
    const videoSenders = collectSenders("video");
    const pipes = getLivePipes();
    const track = getLatestLiveVideoTrack();
    const s = track?.getSettings?.() || {};
    const dims = computeCanvasDims(s.width || 1280, s.height || 720);
    const hookedCount = Math.max(videoSenders.length, pipes.length);
    postToExtension("VANISH_CAMERA_STATE", {
      active: Boolean(track),
      rtcReady: hookedCount > 0,
      senderCount: videoSenders.length,
      streamCount: pipes.length,
      hookCount: hookedCount,
      width: track ? dims.w : 0,
      height: track ? dims.h : 0,
      hasCleanPlate: Boolean(state.cleanPlateCanvas),
      vanishActive: Boolean(state.activeSession)
    });
  }

  function ensureProbeVideo(track) {
    if (!track) return null;
    if (!state.probeVideo) {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.autoplay = true;
      state.probeVideo = v;
    }
    if (state.probeTrackId !== track.id) {
      state.probeTrackId = track.id;
      state.probeVideo.srcObject = new MediaStream([track]);
      state.probeVideo.play().catch(() => {});
    }
    return state.probeVideo;
  }

  function captureCleanPlate() {
    const track = getLatestLiveVideoTrack();
    if (!track) return false;
    const v = ensureProbeVideo(track);
    let source = v && v.readyState >= 2 && v.videoWidth > 0 ? v : null;
    if (!source) {
      source = [...document.querySelectorAll("video")].find(
        (el) => el.readyState >= 2 && el.videoWidth > 0 && el.srcObject?.getVideoTracks?.()?.[0]?.id === track.id
      ) || null;
    }
    if (!source) return false;
    const d = computeCanvasDims(source.videoWidth, source.videoHeight);
    const c = document.createElement("canvas");
    c.width = d.w;
    c.height = d.h;
    c.getContext("2d").drawImage(source, 0, 0, d.w, d.h);
    state.cleanPlateCanvas = c;
    return true;
  }

  function createSelfViewOverlay(trackIds, canvas) {
    const idSet = new Set(trackIds.filter(Boolean));
    const videos = [...document.querySelectorAll("video")];
    const match = videos.find((v) => {
      const vt = v.srcObject?.getVideoTracks?.()?.[0];
      return vt && idSet.has(vt.id) && v.getBoundingClientRect().width >= 60;
    });

    const overlay = document.createElement("canvas");
    overlay.width = canvas.width;
    overlay.height = canvas.height;
    const octx = overlay.getContext("2d");

    if (match && match.parentElement) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "position:fixed;pointer-events:none;z-index:2147483635;overflow:hidden;border-radius:8px;";
      overlay.style.cssText = [
        "width:100%",
        "height:100%",
        "display:block",
        "object-fit:cover",
        getComputedStyle(match).transform.includes("-1") ? "transform:scaleX(-1)" : ""
      ].filter(Boolean).join(";");
      wrap.appendChild(overlay);
      document.body.appendChild(wrap);

      const syncRect = () => {
        const r = match.getBoundingClientRect();
        if (r.width >= 40 && r.height >= 30) {
          wrap.style.left = `${r.left}px`;
          wrap.style.top = `${r.top}px`;
          wrap.style.width = `${r.width}px`;
          wrap.style.height = `${r.height}px`;
        }
      };
      syncRect();
      return {
        update(srcCanvas) {
          syncRect();
          octx.clearRect(0, 0, overlay.width, overlay.height);
          octx.drawImage(srcCanvas || canvas, 0, 0, overlay.width, overlay.height);
        },
        destroy() { wrap.remove(); }
      };
    }

    const monitor = document.createElement("div");
    monitor.style.cssText = [
      "position:fixed",
      "left:20px",
      "bottom:84px",
      "width:320px",
      "aspect-ratio:16/9",
      "border-radius:8px",
      "overflow:hidden",
      "border:1px solid #333",
      "background:#000",
      "box-shadow:0 18px 48px rgba(0,0,0,0.65)",
      "pointer-events:none",
      "z-index:2147483635"
    ].join(";");
    overlay.style.cssText = "width:100%;height:100%;display:block;object-fit:cover;";
    const tag = document.createElement("div");
    tag.textContent = "LIVE OUTGOING";
    tag.style.cssText = [
      "position:absolute",
      "left:8px",
      "top:8px",
      "padding:2px 6px",
      "border-radius:4px",
      "background:rgba(0,0,0,0.72)",
      "border:1px solid rgba(255,255,255,0.16)",
      "color:#fafafa",
      "font:600 9px ui-monospace,Menlo,monospace",
      "letter-spacing:0.08em"
    ].join(";");
    monitor.appendChild(overlay);
    monitor.appendChild(tag);
    document.body.appendChild(monitor);

    return {
      update(srcCanvas) {
        octx.clearRect(0, 0, overlay.width, overlay.height);
        octx.drawImage(srcCanvas || canvas, 0, 0, overlay.width, overlay.height);
      },
      destroy() { monitor.remove(); }
    };
  }

  async function waitForVideoReady(video, timeoutMs = 450) {
    if (video.readyState >= 2 && video.videoWidth > 0) return true;
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        clearTimeout(t);
        video.removeEventListener("loadeddata", onData);
        resolve(ok);
      };
      const onData = () => finish(video.videoWidth > 0);
      video.addEventListener("loadeddata", onData, { once: true });
      const t = setTimeout(() => finish(video.readyState >= 2 && video.videoWidth > 0), timeoutMs);
    });
  }

  function setupOutgoingAudio(audioSenders, presetId, settings) {
    if (!settings.outgoingSfx && !settings.autoMuteMic) return null;
    if (!audioSenders.length) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const dest = ctx.createMediaStreamDestination();
      const micSource = ctx.createMediaStreamSource(new MediaStream([audioSenders[0].track]));
      const micGain = ctx.createGain();
      micGain.gain.value = settings.autoMuteMic ? 0.0 : 1.0;
      micSource.connect(micGain);
      micGain.connect(dest);
      const mixedTrack = dest.stream.getAudioTracks()[0];
      if (!mixedTrack) { ctx.close().catch(() => {}); return null; }
      const targets = [];
      if (settings.outgoingSfx) targets.push(dest);
      if (settings.localSfx) targets.push(ctx.destination);
      if (targets.length) ns.audio.playIntoContext(ctx, targets, presetId, settings.sfxVolume);
      return { ctx, mixedTrack };
    } catch (_) {
      return null;
    }
  }

  async function triggerVanish(overridePreset) {
    if (state.activeSession) return;

    const allVideoSenders = collectSenders("video");
    const livePipes = getLivePipes();
    const audioSenders = collectSenders("audio");
    const fallbackTrack = getLatestLiveVideoTrack();

    if (!allVideoSenders.length && !livePipes.length && !fallbackTrack) {
      postToExtension("VANISH_NO_CAMERA", {
        reason: "No active camera found. Turn your camera on and reload before starting the call."
      });
      return;
    }

    const preset = ns.presets.get(overridePreset || state.settings.preset);
    const durationMs = state.settings.durationMs || preset.durationMs;
    const holdFinalMs = Math.max(850, state.settings.holdFinalMs || 1000);

    let endedEmitted = false;
    const emitEnded = (senderCount, streamCount) => {
      if (endedEmitted) return;
      endedEmitted = true;
      postToExtension("VANISH_ANIMATION_ENDED", {
        presetId: preset.id,
        holdFinalMs,
        senderCount,
        streamCount
      });
    };

    const senderMap = new Map();
    const replacedVideoSenders = [];
    const activePipes = [];
    let primaryPipeCanvas = null;

    // 1) Start Layer A (zero-copy getUserMedia VideoFrame transform pipes) on ALL live streams!
    for (const p of livePipes) {
      const info = p.startVanish(
        preset.id,
        durationMs,
        state.cleanPlateCanvas,
        state.mlMaskBitmap,
        () => emitEnded(replacedVideoSenders.length, activePipes.length)
      );
      if (!primaryPipeCanvas) primaryPipeCanvas = info.canvas;
      activePipes.push(p);
    }

    // 2) Start Layer B (direct RTCRtpSender.replaceTrack) ONLY on senders NOT already owned by Layer A!
    const unwrappedSenders = allVideoSenders.filter((s) => !s.track?.__vanishPipe);

    let vanishVideoTrack = null;
    let srcVideo = null;
    let rtcCanvas = null;
    let rtcEngine = null;
    let timer = 0;

    if (unwrappedSenders.length || !activePipes.length) {
      const sourceTrack = unwrappedSenders.length ? unwrappedSenders[0].track : fallbackTrack;
      srcVideo = document.createElement("video");
      srcVideo.muted = true;
      srcVideo.playsInline = true;
      srcVideo.autoplay = true;
      srcVideo.srcObject = new MediaStream([sourceTrack]);
      srcVideo.play().catch(() => {});
      await waitForVideoReady(srcVideo, 500);

      const tSettings = sourceTrack.getSettings?.() || {};
      const dims = computeCanvasDims(
        srcVideo.videoWidth || tSettings.width || 1280,
        srcVideo.videoHeight || tSettings.height || 720
      );

      rtcCanvas = document.createElement("canvas");
      rtcCanvas.width = dims.w;
      rtcCanvas.height = dims.h;
      const rctx = rtcCanvas.getContext("2d", { alpha: false });
      rtcEngine = ns.vfxEngine.createEngine({ width: dims.w, height: dims.h });
      if (state.cleanPlateCanvas) {
        rtcEngine.segmenter.captureCleanPlateFull(state.cleanPlateCanvas, dims.w, dims.h);
      }
      if (state.mlMaskBitmap) {
        try {
          rtcEngine.segmenter.setMLMask(await createImageBitmap(state.mlMaskBitmap));
        } catch (_) {}
      }
      rtcEngine.start(preset.id, srcVideo, dims.w, dims.h, durationMs);
      rtcEngine.render(rctx, srcVideo, dims.w, dims.h, performance.now(), 0);

      if (unwrappedSenders.length && "captureStream" in HTMLCanvasElement.prototype) {
        const vs = rtcCanvas.captureStream(30);
        vanishVideoTrack = vs.getVideoTracks()[0];
        if (vanishVideoTrack && "contentHint" in vanishVideoTrack) {
          try { vanishVideoTrack.contentHint = "motion"; } catch (_) {}
        }
        if (vanishVideoTrack) {
          for (const sender of unwrappedSenders) {
            senderMap.set(sender, sender.track);
            try {
              await origReplaceTrack.call(sender, vanishVideoTrack);
              replacedVideoSenders.push(sender);
            } catch (err) {
              console.warn("[VANISH] sender.replaceTrack failed:", err);
              senderMap.delete(sender);
            }
          }
        }
      }
    }

    const displayCanvas = primaryPipeCanvas || rtcCanvas;
    const allTrackIds = [
      ...activePipes.map((p) => p.originalTrack.id),
      ...activePipes.map((p) => p.outputTrack.id),
      ...allVideoSenders.map((s) => s.track?.id),
      ...[...state.rawVideoTracks].map((t) => t.id)
    ];

    const session = {
      senderMap,
      vanishVideoTrack,
      mixedAudioTrack: null,
      audioCtx: null,
      activePipes,
      overlay: displayCanvas ? createSelfViewOverlay(allTrackIds, displayCanvas) : null,
      cleanup(restoreOriginal = true) {
        if (timer) clearInterval(timer);
        timer = 0;
        session.overlay?.destroy();
        for (const p of activePipes) p.stopVanish();
        if (restoreOriginal) {
          for (const [sender, origTrack] of senderMap.entries()) {
            try {
              if (origTrack && origTrack.readyState === "live" && origReplaceTrack) {
                origReplaceTrack.call(sender, origTrack).catch(() => {});
              }
            } catch (_) {}
          }
        }
        try { vanishVideoTrack?.stop(); } catch (_) {}
        try { session.mixedAudioTrack?.stop(); } catch (_) {}
        try { session.audioCtx?.close().catch(() => {}); } catch (_) {}
        try { srcVideo?.pause(); if (srcVideo) srcVideo.srcObject = null; } catch (_) {}
        rtcEngine?.segmenter.dispose();
        if (state.activeSession === session) state.activeSession = null;
        emitCameraState();
      }
    };
    state.activeSession = session;

    // Optional audio SFX / mute
    const audioOut = setupOutgoingAudio(audioSenders, preset.id, state.settings);
    if (audioOut) {
      session.audioCtx = audioOut.ctx;
      session.mixedAudioTrack = audioOut.mixedTrack;
      for (const aSender of audioSenders) {
        senderMap.set(aSender, aSender.track);
        try { await origReplaceTrack.call(aSender, audioOut.mixedTrack); } catch (_) {}
      }
    } else if (state.settings.localSfx) {
      ns.audio.playLocal(preset.id, state.settings.sfxVolume);
    }

    const totalOutgoing = replacedVideoSenders.length + activePipes.length;
    console.log(
      `[VANISH] Triggered "${preset.id}" — rtcSenders=${replacedVideoSenders.length}, gumPipes=${activePipes.length}, insertable=${SUPPORTS_INSERTABLE}, host=${location.hostname}`
    );

    const tick = () => {
      if (rtcEngine && rtcCanvas && srcVideo) {
        const rctx = rtcCanvas.getContext("2d", { alpha: false });
        const st = rtcEngine.render(rctx, srcVideo, rtcCanvas.width, rtcCanvas.height, performance.now());
        if (typeof vanishVideoTrack?.requestFrame === "function") {
          try { vanishVideoTrack.requestFrame(); } catch (_) {}
        }
        if (st.endedNow) {
          emitEnded(replacedVideoSenders.length, activePipes.length);
        }
      }
      session.overlay?.update(primaryPipeCanvas || rtcCanvas);
    };
    tick();
    timer = setInterval(tick, 33);

    postToExtension("VANISH_ANIMATION_STARTED", {
      presetId: preset.id,
      presetName: preset.name,
      durationMs,
      holdFinalMs,
      senderCount: replacedVideoSenders.length,
      streamCount: activePipes.length,
      rtcReady: totalOutgoing > 0,
      autoLeave: state.settings.autoLeave
    });
    emitCameraState();
  }

  function resetVanish() {
    if (state.activeSession) state.activeSession.cleanup(true);
    else emitCameraState();
  }

  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = 256;
  frameCanvas.height = 144;
  const frameCtx = frameCanvas.getContext("2d");

  function scheduleVisionPump() {
    if (state.visionTimer) return;
    const needVision = state.visionReady && !state.activeSession &&
      (state.settings.gestureEnabled || state.settings.useSegmentation);
    if (!needVision) return;

    state.visionTimer = setTimeout(async () => {
      state.visionTimer = 0;
      const track = getLatestLiveVideoTrack();
      const v = track ? ensureProbeVideo(track) : null;
      if (v && v.readyState >= 2 && v.videoWidth > 0 && !state.visionBusy) {
        state.visionBusy = true;
        try {
          frameCtx.drawImage(v, 0, 0, frameCanvas.width, frameCanvas.height);
          const bitmap = await createImageBitmap(frameCanvas);
          postToExtension(
            "VANISH_VISION_FRAME",
            {
              width: frameCanvas.width,
              height: frameCanvas.height,
              wantGesture: Boolean(state.settings.gestureEnabled),
              wantMask: Boolean(state.settings.useSegmentation) && !state.cleanPlateCanvas,
              bitmap
            },
            [bitmap]
          );
          setTimeout(() => { state.visionBusy = false; }, 1200);
        } catch (_) {
          state.visionBusy = false;
        }
      }
      scheduleVisionPump();
    }, 200);
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.data?.source !== "VANISH_EXTENSION") return;
    const msg = event.data;

    switch (msg.type) {
      case "SYNC_SETTINGS":
        state.settings = { ...state.settings, ...(msg.settings || {}) };
        if (state.settings.gestureEnabled || state.settings.useSegmentation) scheduleVisionPump();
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
        const ok = captureCleanPlate();
        postToExtension("VANISH_CLEAN_PLATE_RESULT", { ok });
        emitCameraState();
        break;
      }
      case "CLEAR_CLEAN_PLATE":
        state.cleanPlateCanvas = null;
        emitCameraState();
        break;
      case "VISION_READY":
        state.visionReady = Boolean(msg.ready);
        scheduleVisionPump();
        break;
      case "VISION_RESULT":
        state.visionBusy = false;
        if (msg.maskBitmap) {
          if (state.mlMaskBitmap?.close) {
            try { state.mlMaskBitmap.close(); } catch (_) {}
          }
          state.mlMaskBitmap = msg.maskBitmap;
        }
        break;
      default:
        break;
    }
  });
})();
