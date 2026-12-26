(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.sprites) return;

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  /**
   * Renders a sleek, anatomically proportioned flying crow/raven silhouette using
   * curved Bezier arcs (no harsh white sticker outline).
   * phase in [-1, 1]: +1 high arched upstroke, 0 soaring glide, -1 deep downstroke.
   */
  function createRavenSprite(phase) {
    const size = 160;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.52;

    const tipY = cy - phase * 42;
    const elbowY = cy - phase * 24 - 6;
    const sweepBack = Math.abs(phase) * 8;

    ctx.beginPath();
    // Sleek streamlined head & slightly curved beak
    ctx.moveTo(cx - 5, cy - 11);
    ctx.bezierCurveTo(cx - 4, cy - 22, cx + 6, cy - 22, cx + 8, cy - 14);
    ctx.quadraticCurveTo(cx + 14, cy - 12, cx + 17, cy - 7); // beak tip
    ctx.quadraticCurveTo(cx + 11, cy - 5, cx + 6, cy - 4);

    // Right arching wing (swept crescent shape)
    ctx.bezierCurveTo(cx + 22, elbowY - 12, cx + 48, tipY - 14, cx + 70, tipY + sweepBack * 0.4);
    // Curved primary finger feathers
    ctx.quadraticCurveTo(cx + 62, tipY + 6 + sweepBack * 0.4, cx + 64, tipY + 12 + sweepBack * 0.4);
    ctx.quadraticCurveTo(cx + 55, tipY + 12 + sweepBack * 0.3, cx + 53, tipY + 17 + sweepBack * 0.3);
    ctx.quadraticCurveTo(cx + 42, tipY + 15 + sweepBack * 0.2, cx + 36, elbowY + 15);
    ctx.bezierCurveTo(cx + 22, elbowY + 12, cx + 12, cy + 8, cx + 8, cy + 12);

    // Fanned wedge crow tail
    ctx.quadraticCurveTo(cx + 9, cy + 28, cx + 11, cy + 38);
    ctx.quadraticCurveTo(cx, cy + 44, cx - 11, cy + 38);
    ctx.quadraticCurveTo(cx - 9, cy + 28, cx - 8, cy + 12);

    // Left arching wing
    ctx.bezierCurveTo(cx - 12, elbowY + 8, cx - 22, elbowY + 12, cx - 36, elbowY + 15);
    ctx.quadraticCurveTo(cx - 42, tipY + 15 + sweepBack * 0.2, cx - 53, tipY + 17 + sweepBack * 0.3);
    ctx.quadraticCurveTo(cx - 55, tipY + 12 + sweepBack * 0.3, cx - 64, tipY + 12 + sweepBack * 0.4);
    ctx.quadraticCurveTo(cx - 62, tipY + 6 + sweepBack * 0.4, cx - 70, tipY + sweepBack * 0.4);
    ctx.bezierCurveTo(cx - 48, tipY - 14, cx - 22, elbowY - 12, cx - 5, cy - 11);
    ctx.closePath();

    // Rich velvety obsidian body gradient (zero chalky stroke outline!)
    const grad = ctx.createLinearGradient(cx, cy - 36, cx, cy + 40);
    grad.addColorStop(0, "#191c22");
    grad.addColorStop(0.35, "#07080b");
    grad.addColorStop(1, "#020203");
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle soft atmospheric edge sheen ONLY on inner leading edge (subtle depth)
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    const sheen = ctx.createRadialGradient(cx + 6, cy - 22, 4, cx, cy, 68);
    sheen.addColorStop(0, "rgba(155, 175, 205, 0.22)");
    sheen.addColorStop(0.55, "rgba(40, 50, 68, 0.06)");
    sheen.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, size, size);
    ctx.restore();

    return c;
  }

  /**
   * High-detail curved raven feather with fine tapered barb silhouette.
   */
  function createFeatherSprite() {
    const c = makeCanvas(80, 28);
    const ctx = c.getContext("2d");
    ctx.translate(40, 14);

    // Tapered feather vane
    const grad = ctx.createLinearGradient(-34, 0, 34, 0);
    grad.addColorStop(0, "#050608");
    grad.addColorStop(0.45, "#0e1116");
    grad.addColorStop(0.85, "#1a1f28");
    grad.addColorStop(1, "#06070a");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-34, 1);
    ctx.bezierCurveTo(-20, -10, 12, -10, 32, -1);
    ctx.bezierCurveTo(16, 4, 8, 6, -4, 6);
    ctx.lineTo(-8, 2);
    ctx.lineTo(-11, 7);
    ctx.bezierCurveTo(-21, 7, -29, 4, -34, 1);
    ctx.closePath();
    ctx.fill();

    // Quill stem
    ctx.strokeStyle = "rgba(130, 142, 162, 0.24)";
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-36, 1.5);
    ctx.quadraticCurveTo(0, -1.5, 32, -1);
    ctx.stroke();

    return c;
  }

  /**
   * Soft multi-lobed organic cloud puff (used for practical volumetric smoke & soot).
   */
  function createSmokePuff(rgb = [14, 15, 19], alphaBoost = 1.0) {
    const size = 200;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const [r, g, b] = rgb;
    const lobes = [
      [0.50, 0.50, 0.42, 0.48],
      [0.34, 0.44, 0.28, 0.36],
      [0.66, 0.48, 0.30, 0.34],
      [0.44, 0.62, 0.28, 0.30],
      [0.56, 0.34, 0.25, 0.28],
      [0.30, 0.56, 0.20, 0.20],
      [0.70, 0.60, 0.22, 0.20]
    ];
    for (const [bx, by, br, ba] of lobes) {
      const gx = bx * size;
      const gy = by * size;
      const rad = br * size;
      const grad = ctx.createRadialGradient(gx, gy, rad * 0.06, gx, gy, rad);
      const a = Math.min(0.95, ba * alphaBoost);
      grad.addColorStop(0, `rgba(${r},${g},${b},${a})`);
      grad.addColorStop(0.45, `rgba(${r},${g},${b},${a * 0.52})`);
      grad.addColorStop(0.8, `rgba(${r},${g},${b},${a * 0.12})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    return c;
  }

  function createGlowSprite(inner, mid, outer = "rgba(0,0,0,0)") {
    const size = 96;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const grad = ctx.createRadialGradient(48, 48, 1, 48, 48, 46);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.28, mid);
    grad.addColorStop(1, outer);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  function createGrainCanvas() {
    const size = 180;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 24;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  let cache = null;

  ns.sprites = {
    getBank() {
      if (cache) return cache;
      // 8 smooth wing phases across one complete fluid beat cycle
      const ravenFrames = [0.95, 0.65, 0.22, -0.25, -0.78, -0.95, -0.45, 0.18].map(createRavenSprite);
      cache = {
        ravenFrames,
        feather: createFeatherSprite(),
        darkSmoke: createSmokePuff([10, 11, 14], 0.92),
        midSmoke: createSmokePuff([76, 80, 88], 0.92),
        lightSmoke: createSmokePuff([188, 194, 204], 0.96),
        emberGlow: createGlowSprite("rgba(255,248,215,1)", "rgba(251,146,60,0.68)"),
        sparkGlow: createGlowSprite("rgba(255,252,232,1)", "rgba(245,158,11,0.72)"),
        cyanGlow: createGlowSprite("rgba(224,250,255,1)", "rgba(34,211,238,0.62)"),
        grain: createGrainCanvas()
      };
      return cache;
    }
  };
})();
