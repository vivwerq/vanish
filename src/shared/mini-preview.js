(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.miniPreview) return;

  function drawSilhouetteScene(ctx, w, h, nowSec, emptyOnly = false) {
    const wall = ctx.createLinearGradient(0, 0, w, h);
    wall.addColorStop(0, "#141416");
    wall.addColorStop(0.55, "#1f1f23");
    wall.addColorStop(1, "#0d0d0f");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, w, h);

    // Subtle desk key light
    const light = ctx.createRadialGradient(w * 0.25, h * 0.16, 6, w * 0.25, h * 0.16, w * 0.45);
    light.addColorStop(0, "rgba(255,255,255,0.09)");
    light.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w, h);

    // Minimal frame & chair backrest
    ctx.fillStyle = "#101012";
    ctx.fillRect(w * 0.08, h * 0.16, w * 0.12, h * 0.30);
    ctx.strokeStyle = "#2b2b30";
    ctx.lineWidth = 1;
    ctx.strokeRect(w * 0.08, h * 0.16, w * 0.12, h * 0.30);

    ctx.fillStyle = "#111114";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(w * 0.38, h * 0.43, w * 0.24, h * 0.42, Math.max(8, w * 0.035));
    else ctx.rect(w * 0.38, h * 0.43, w * 0.24, h * 0.42);
    ctx.fill();
    ctx.strokeStyle = "#27272c";
    ctx.stroke();

    if (emptyOnly) return;

    const sway = Math.sin(nowSec * 1.4) * (w * 0.004);
    const cx = w * 0.5 + sway;

    ctx.fillStyle = "#2d2d34";
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.19, h + 4);
    ctx.quadraticCurveTo(cx - w * 0.17, h * 0.56, cx - w * 0.06, h * 0.50);
    ctx.lineTo(cx + w * 0.06, h * 0.50);
    ctx.quadraticCurveTo(cx + w * 0.17, h * 0.56, cx + w * 0.19, h + 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#c9b09c";
    ctx.fillRect(cx - w * 0.022, h * 0.43, w * 0.044, h * 0.10);
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.34, w * 0.058, h * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#121215";
    ctx.beginPath();
    ctx.ellipse(cx, h * 0.27, w * 0.061, h * 0.072, -0.04, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  function createMiniPreview(canvas) {
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    const demo = document.createElement("canvas");
    demo.width = w;
    demo.height = h;
    const dctx = demo.getContext("2d");

    const engine = ns.vfxEngine.createEngine({ width: w, height: h });
    drawSilhouetteScene(dctx, w, h, 0, true);
    engine.segmenter.captureCleanPlateFull(demo, w, h);

    let presetId = "raven";
    let timer = 0;
    let running = false;
    let startedAt = 0;
    const cycleMs = 3100;
    const pauseBeforeMs = 450;
    const pauseAfterMs = 650;
    let forcedAt = null;

    function startCycle() {
      drawSilhouetteScene(dctx, w, h, 0, false);
      engine.start(presetId, demo, w, h, cycleMs - pauseBeforeMs - pauseAfterMs);
      startedAt = performance.now();
    }

    function renderFrame() {
      if (!running) return;
      const now = performance.now();
      drawSilhouetteScene(dctx, w, h, now / 1000, false);

      if (forcedAt !== null) {
        engine.render(ctx, demo, w, h, now, forcedAt);
        return;
      }

      const elapsed = now - startedAt;
      const effectDur = cycleMs - pauseBeforeMs - pauseAfterMs;
      if (elapsed < pauseBeforeMs) {
        ctx.drawImage(demo, 0, 0, w, h);
      } else if (elapsed < pauseBeforeMs + effectDur) {
        const p = (elapsed - pauseBeforeMs) / effectDur;
        engine.render(ctx, demo, w, h, now, p);
      } else if (elapsed < cycleMs) {
        engine.render(ctx, demo, w, h, now, 1);
      } else {
        startCycle();
      }
      timer = setTimeout(renderFrame, 42); // ~24 fps keeps CPU minimal
    }

    return {
      start(nextPresetId, atProgress = null) {
        if (nextPresetId) presetId = nextPresetId;
        forcedAt = atProgress;
        if (!running) {
          running = true;
          startCycle();
          renderFrame();
        } else {
          startCycle();
          if (forcedAt !== null) renderFrame();
        }
      },
      setPreset(nextPresetId) {
        presetId = nextPresetId;
        if (running) {
          startCycle();
          if (forcedAt !== null) renderFrame();
        }
      },
      stop() {
        running = false;
        clearTimeout(timer);
        timer = 0;
        engine.reset();
      }
    };
  }

  ns.miniPreview = { createMiniPreview };
})();
