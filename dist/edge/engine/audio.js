(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.audio) return;

  function createNoiseBuffer(ctx, durationSec) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function connectDest(node, destinations) {
    for (const dest of destinations) {
      if (dest) {
        try { node.connect(dest); } catch (_) {}
      }
    }
  }

  function playSubHit(ctx, dests, t, vol, startHz = 95, endHz = 28, dur = 1.1) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(18, endHz), t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol * 0.65, t + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    connectDest(gain, dests);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function playWhooshBurst(ctx, dests, t, vol, noiseBuf, centerStart, centerEnd, dur, q = 1.6) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.setValueAtTime(q, t);
    filter.frequency.setValueAtTime(centerStart, t);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, centerEnd), t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + dur * 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    connectDest(gain, dests);
    src.start(t);
    src.stop(t + dur + 0.05);
  }

  function playRavenCaw(ctx, dests, t, vol) {
    // Stylized synthetic harsh distant raven call using dual detuned saws + formant bandpass
    const carrier1 = ctx.createOscillator();
    const carrier2 = ctx.createOscillator();
    carrier1.type = "sawtooth";
    carrier2.type = "triangle";
    carrier1.frequency.setValueAtTime(620, t);
    carrier1.frequency.exponentialRampToValueAtTime(470, t + 0.28);
    carrier2.frequency.setValueAtTime(940, t);
    carrier2.frequency.exponentialRampToValueAtTime(680, t + 0.28);

    const formant = ctx.createBiquadFilter();
    formant.type = "bandpass";
    formant.frequency.setValueAtTime(1150, t);
    formant.Q.setValueAtTime(4.2, t);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(34, t);
    lfoGain.gain.setValueAtTime(22, t);
    lfo.connect(lfoGain);
    lfoGain.connect(carrier1.frequency);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol * 0.26, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(vol * 0.14, t + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

    carrier1.connect(formant);
    carrier2.connect(formant);
    formant.connect(gain);
    connectDest(gain, dests);

    lfo.start(t);
    carrier1.start(t);
    carrier2.start(t);
    lfo.stop(t + 0.36);
    carrier1.stop(t + 0.36);
    carrier2.stop(t + 0.36);
  }

  function playPreset(ctx, destinations, presetId, volume = 0.72) {
    if (!ctx || !destinations.length) return;
    const t = ctx.currentTime + 0.02;
    const vol = Math.max(0.05, Math.min(1, volume));
    const noiseBuf = createNoiseBuffer(ctx, 2.8);

    switch (presetId) {
      case "raven": {
        playSubHit(ctx, destinations, t + 0.18, vol * 0.75, 110, 30, 1.35);
        // Layered wing beats rushing past
        playWhooshBurst(ctx, destinations, t + 0.28, vol * 0.42, noiseBuf, 320, 1450, 0.52, 1.4);
        playWhooshBurst(ctx, destinations, t + 0.48, vol * 0.38, noiseBuf, 280, 1900, 0.46, 1.6);
        playWhooshBurst(ctx, destinations, t + 0.68, vol * 0.32, noiseBuf, 220, 1200, 0.58, 1.2);
        playWhooshBurst(ctx, destinations, t + 0.92, vol * 0.26, noiseBuf, 190, 900, 0.85, 1.0);
        playRavenCaw(ctx, destinations, t + 0.42, vol * 0.68);
        playRavenCaw(ctx, destinations, t + 0.98, vol * 0.42);
        break;
      }
      case "ash": {
        playSubHit(ctx, destinations, t + 0.12, vol * 0.55, 78, 26, 1.6);
        playWhooshBurst(ctx, destinations, t + 0.25, vol * 0.35, noiseBuf, 950, 2600, 1.9, 0.9);
        playWhooshBurst(ctx, destinations, t + 0.65, vol * 0.24, noiseBuf, 1800, 620, 1.6, 1.8);
        break;
      }
      case "portal": {
        playSubHit(ctx, destinations, t + 0.08, vol * 0.68, 62, 110, 0.8);
        playWhooshBurst(ctx, destinations, t + 0.1, vol * 0.46, noiseBuf, 1200, 4200, 1.5, 2.2);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(140, t + 0.1);
        osc.frequency.exponentialRampToValueAtTime(290, t + 1.2);
        osc.frequency.exponentialRampToValueAtTime(65, t + 2.15);
        gain.gain.setValueAtTime(0.0001, t + 0.1);
        gain.gain.linearRampToValueAtTime(vol * 0.25, t + 0.8);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.25);
        osc.connect(gain);
        connectDest(gain, destinations);
        osc.start(t + 0.08);
        osc.stop(t + 2.3);
        playSubHit(ctx, destinations, t + 1.75, vol * 0.72, 120, 28, 0.7);
        break;
      }
      case "smoke": {
        playWhooshBurst(ctx, destinations, t + 0.06, vol * 0.68, noiseBuf, 1500, 280, 0.62, 0.75);
        playSubHit(ctx, destinations, t + 0.06, vol * 0.58, 130, 38, 0.45);
        playWhooshBurst(ctx, destinations, t + 0.42, vol * 0.22, noiseBuf, 420, 220, 1.5, 0.9);
        break;
      }
      case "crt": {
        // Static zap + classic CRT pitch drop
        playWhooshBurst(ctx, destinations, t + 0.04, vol * 0.42, noiseBuf, 2800, 4500, 0.28, 2.5);
        playWhooshBurst(ctx, destinations, t + 0.36, vol * 0.32, noiseBuf, 3600, 1200, 0.34, 3.0);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(1480, t + 0.9);
        osc.frequency.exponentialRampToValueAtTime(52, t + 1.65);
        const lp = ctx.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(2200, t + 0.9);
        gain.gain.setValueAtTime(0.0001, t + 0.9);
        gain.gain.linearRampToValueAtTime(vol * 0.22, t + 0.94);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.72);
        osc.connect(lp);
        lp.connect(gain);
        connectDest(gain, destinations);
        osc.start(t + 0.88);
        osc.stop(t + 1.75);
        playSubHit(ctx, destinations, t + 1.62, vol * 0.5, 110, 32, 0.4);
        break;
      }
      case "noir":
      default: {
        // Dramatic low brass-like swell
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        o1.type = "sawtooth";
        o2.type = "triangle";
        o1.frequency.setValueAtTime(65.41, t); // C2
        o2.frequency.setValueAtTime(98.0, t);  // G2
        lp.type = "lowpass";
        lp.frequency.setValueAtTime(260, t);
        lp.frequency.exponentialRampToValueAtTime(920, t + 0.9);
        lp.frequency.exponentialRampToValueAtTime(180, t + 2.4);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(vol * 0.34, t + 0.65);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.55);
        o1.connect(lp);
        o2.connect(lp);
        lp.connect(gain);
        connectDest(gain, destinations);
        o1.start(t);
        o2.start(t);
        o1.stop(t + 2.6);
        o2.stop(t + 2.6);
        break;
      }
    }
  }

  let localCtx = null;

  ns.audio = {
    playLocal(presetId, volume = 0.72) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        if (!localCtx) localCtx = new AudioCtx();
        if (localCtx.state === "suspended") {
          localCtx.resume().catch(() => {});
        }
        playPreset(localCtx, [localCtx.destination], presetId, volume);
      } catch (_) {}
    },
    playIntoContext(ctx, extraDestinations, presetId, volume = 0.72) {
      if (!ctx) return;
      try {
        if (ctx.state === "suspended") {
          ctx.resume().catch(() => {});
        }
        playPreset(ctx, extraDestinations, presetId, volume);
      } catch (_) {}
    }
  };
})();
