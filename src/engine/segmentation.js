(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.segmentation) return;

  const MASK_W = 160;
  const MASK_H = 90;

  function makeOffscreen(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  /**
   * Provides zero-dependency foreground/subject mask estimation with three tiers:
   *  1. Optional local MediaPipe ImageSegmenter mask (ImageBitmap/canvas pushed in)
   *  2. User-captured Clean-Plate chroma/luma difference keying (leaves empty room!)
   *  3. Soft center-weighted oval fallback enhanced with live frame motion energy
   */
  function createSegmenter() {
    const work = makeOffscreen(MASK_W, MASK_H);
    const wctx = work.getContext("2d", { willReadFrequently: true });

    const maskCanvas = makeOffscreen(MASK_W, MASK_H);
    const mctx = maskCanvas.getContext("2d");

    const blurCanvas = makeOffscreen(MASK_W, MASK_H);
    const bctx = blurCanvas.getContext("2d");

    let cleanPlateCanvas = null;
    let cleanPlatePixels = null;
    let prevPixels = null;
    let mlMaskBitmap = null;
    let mlMaskUpdatedAt = 0;

    function captureCleanPlate(source) {
      const c = makeOffscreen(MASK_W, MASK_H);
      const ctx = c.getContext("2d", { willReadFrequently: true });
      drawCover(ctx, source, MASK_W, MASK_H);
      cleanPlateCanvas = c;
      cleanPlatePixels = ctx.getImageData(0, 0, MASK_W, MASK_H).data;
      return true;
    }

    function captureCleanPlateFull(source, w, h) {
      const c = makeOffscreen(w, h);
      const ctx = c.getContext("2d");
      drawCover(ctx, source, w, h);
      cleanPlateCanvas = c;
      // Compute small diff map from the full-res clean plate
      const small = makeOffscreen(MASK_W, MASK_H);
      const sctx = small.getContext("2d", { willReadFrequently: true });
      sctx.drawImage(c, 0, 0, MASK_W, MASK_H);
      cleanPlatePixels = sctx.getImageData(0, 0, MASK_W, MASK_H).data;
      return c;
    }

    function clearCleanPlate() {
      cleanPlateCanvas = null;
      cleanPlatePixels = null;
    }

    function hasCleanPlate() {
      return Boolean(cleanPlateCanvas && cleanPlatePixels);
    }

    function setMLMask(bitmap) {
      if (mlMaskBitmap && typeof mlMaskBitmap.close === "function") {
        try { mlMaskBitmap.close(); } catch (_) {}
      }
      mlMaskBitmap = bitmap;
      mlMaskUpdatedAt = performance.now();
    }

    function hasFreshMLMask(maxAgeMs = 1800) {
      return Boolean(mlMaskBitmap && performance.now() - mlMaskUpdatedAt < maxAgeMs);
    }

    function drawCover(ctx, source, dw, dh) {
      const sw = source.videoWidth || source.displayWidth || source.codedWidth || source.width || 0;
      const sh = source.videoHeight || source.displayHeight || source.codedHeight || source.height || 0;
      if (!sw || !sh) return;
      const scale = Math.max(dw / sw, dh / sh);
      const cw = dw / scale;
      const ch = dh / scale;
      const sx = (sw - cw) * 0.5;
      const sy = (sh - ch) * 0.5;
      ctx.drawImage(source, sx, sy, cw, ch, 0, 0, dw, dh);
    }

    /**
     * Computes a soft alpha mask canvas (white = person/subject) and returns
     * normalized sample points within the subject silhouette for particle spawns.
     */
    function computeMask(source, preferML = true) {
      drawCover(wctx, source, MASK_W, MASK_H);
      let frame = null;
      try {
        frame = wctx.getImageData(0, 0, MASK_W, MASK_H).data;
      } catch (_) {
        // Strict browser privacy/canvas protection (e.g. Brave Shields) — use soft oval prior
        frame = null;
      }
      const out = mctx.createImageData(MASK_W, MASK_H);
      const od = out.data;

      let mode = "procedural";

      if (preferML && hasFreshMLMask(2500)) {
        mode = "ml";
        bctx.clearRect(0, 0, MASK_W, MASK_H);
        bctx.drawImage(mlMaskBitmap, 0, 0, MASK_W, MASK_H);
        try {
          const mlData = bctx.getImageData(0, 0, MASK_W, MASK_H).data;
          for (let i = 0; i < mlData.length; i += 4) {
            const a = mlData[i];
            od[i] = 255;
            od[i + 1] = 255;
            od[i + 2] = 255;
            od[i + 3] = a;
          }
        } catch (_) {
          mode = "procedural";
        }
      } else if (cleanPlatePixels && frame) {
        mode = "clean-plate";
        for (let i = 0; i < frame.length; i += 4) {
          const dr = frame[i] - cleanPlatePixels[i];
          const dg = frame[i + 1] - cleanPlatePixels[i + 1];
          const db = frame[i + 2] - cleanPlatePixels[i + 2];
          // Perceptual weighted Euclidean difference
          const dist = Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db);
          // Smooth ramp: ignore sensor noise (<18), solid foreground (>52)
          const t = Math.max(0, Math.min(1, (dist - 18) / 34));
          const alpha = Math.round(t * t * (3 - 2 * t) * 255);
          od[i] = 255;
          od[i + 1] = 255;
          od[i + 2] = 255;
          od[i + 3] = alpha;
        }
      } else {
        // Motion-boosted center head/shoulders silhouette prior
        for (let y = 0; y < MASK_H; y++) {
          const ny = y / MASK_H;
          for (let x = 0; x < MASK_W; x++) {
            const nx = x / MASK_W;
            const i = (y * MASK_W + x) * 4;
            const headD = Math.hypot((nx - 0.5) / 0.17, (ny - 0.34) / 0.23);
            const torsoD = Math.hypot((nx - 0.5) / 0.33, (ny - 0.84) / 0.44);
            const basePrior = Math.max(
              Math.max(0, 1 - headD * headD),
              Math.max(0, 1 - torsoD * torsoD)
            );
            let motion = 0;
            if (prevPixels && frame) {
              motion = (
                Math.abs(frame[i] - prevPixels[i]) +
                Math.abs(frame[i + 1] - prevPixels[i + 1]) +
                Math.abs(frame[i + 2] - prevPixels[i + 2])
              ) / 140;
            }
            const combined = Math.max(0, Math.min(1, basePrior * 1.15 + Math.min(0.45, motion)));
            od[i] = 255;
            od[i + 1] = 255;
            od[i + 2] = 255;
            od[i + 3] = Math.round(combined * 255);
          }
        }
      }

      if (frame) prevPixels = new Uint8ClampedArray(frame);
      mctx.putImageData(out, 0, 0);

      // Feather edges smoothly
      bctx.clearRect(0, 0, MASK_W, MASK_H);
      bctx.save();
      if ("filter" in bctx) bctx.filter = "blur(2px)";
      bctx.drawImage(maskCanvas, 0, 0);
      bctx.restore();

      return { mask: blurCanvas, mode, data: od, width: MASK_W, height: MASK_H };
    }

    function samplePoints(maskResult, count) {
      const { data, width, height } = maskResult;
      const pts = [];
      // Reservoir sample solid pixels across the silhouette
      const stride = 2;
      for (let y = 0; y < height; y += stride) {
        for (let x = 0; x < width; x += stride) {
          const a = data[(y * width + x) * 4 + 3];
          if (a > 95) {
            pts.push({ nx: x / width, ny: y / height, a: a / 255 });
          }
        }
      }
      if (!pts.length) {
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random());
          pts.push({
            nx: 0.5 + Math.cos(angle) * r * 0.24,
            ny: 0.56 + Math.sin(angle) * r * 0.34,
            a: 1
          });
        }
        return pts;
      }
      const picked = [];
      for (let i = 0; i < count; i++) {
        picked.push(pts[Math.floor(Math.random() * pts.length)]);
      }
      return picked;
    }

    function dispose() {
      if (mlMaskBitmap && typeof mlMaskBitmap.close === "function") {
        try { mlMaskBitmap.close(); } catch (_) {}
      }
      mlMaskBitmap = null;
      cleanPlateCanvas = null;
      cleanPlatePixels = null;
      prevPixels = null;
    }

    return {
      maskWidth: MASK_W,
      maskHeight: MASK_H,
      captureCleanPlate,
      captureCleanPlateFull,
      clearCleanPlate,
      hasCleanPlate,
      getCleanPlateCanvas: () => cleanPlateCanvas,
      setMLMask,
      hasFreshMLMask,
      computeMask,
      samplePoints,
      dispose
    };
  }

  ns.segmentation = {
    createSegmenter,
    MASK_W,
    MASK_H
  };
})();
