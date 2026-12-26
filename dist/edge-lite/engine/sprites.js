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
   * Renders an articulated flying raven silhouette sprite at one wing-beat phase
   * (-1 = deep downstroke, +1 = high upstroke). Includes head/beak, primary wing
   * feather serrations, flared tail, and subtle cool moonlight rim highlight.
   */
  function createRavenSprite(flapPhase) {
    const size = 128;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const cx = size * 0.5;
    const cy = size * 0.52;

    const wingTipY = cy - flapPhase * 34;
    const wingMidY = cy - flapPhase * 18;
    const trailY = wingTipY + 12;

    const drawSilhouette = () => {
      ctx.beginPath();
      // Head & curved beak pointing slightly up-right/forward
      ctx.moveTo(cx - 5, cy - 10);
      ctx.quadraticCurveTo(cx + 2, cy - 18, cx + 10, cy - 11);
      ctx.lineTo(cx + 16, cy - 8);
      ctx.lineTo(cx + 10, cy - 4);
      // Right leading wing edge
      ctx.quadraticCurveTo(cx + 24, wingMidY - 8, cx + 56, wingTipY - 4);
      // Right primary feathers (serrated silhouette)
      ctx.lineTo(cx + 49, wingTipY + 4);
      ctx.lineTo(cx + 53, wingTipY + 9);
      ctx.lineTo(cx + 43, wingTipY + 12);
      ctx.lineTo(cx + 45, trailY + 5);
      // Right trailing wing curve into body
      ctx.quadraticCurveTo(cx + 26, wingMidY + 13, cx + 10, cy + 8);
      // Flared wedge tail
      ctx.lineTo(cx + 7, cy + 28);
      ctx.lineTo(cx + 1, cy + 32);
      ctx.lineTo(cx - 4, cy + 29);
      ctx.lineTo(cx - 9, cy + 26);
      // Left trailing edge
      ctx.lineTo(cx - 10, cy + 8);
      ctx.quadraticCurveTo(cx - 28, wingMidY + 14, cx - 47, trailY + 5);
      // Left primary feathers
      ctx.lineTo(cx - 44, wingTipY + 11);
      ctx.lineTo(cx - 54, wingTipY + 8);
      ctx.lineTo(cx - 50, wingTipY + 2);
      ctx.lineTo(cx - 57, wingTipY - 5);
      // Left leading wing edge back to neck
      ctx.quadraticCurveTo(cx - 26, wingMidY - 9, cx - 5, cy - 10);
      ctx.closePath();
    };

    // Subtle cool rim glow for separation against dark rooms
    ctx.save();
    drawSilhouette();
    ctx.shadowColor = "rgba(186, 214, 255, 0.72)";
    ctx.shadowBlur = 9;
    ctx.fillStyle = "#080b12";
    ctx.fill();
    ctx.restore();

    // Rich charcoal-obsidian fill with gentle sheen
    const grad = ctx.createLinearGradient(cx, cy - 28, cx, cy + 30);
    grad.addColorStop(0, "#263046");
    grad.addColorStop(0.45, "#0d1018");
    grad.addColorStop(1, "#050609");
    drawSilhouette();
    ctx.fillStyle = grad;
    ctx.fill();

    // Fine rim stroke on top edge
    ctx.save();
    ctx.strokeStyle = "rgba(216, 232, 255, 0.42)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 54, wingTipY - 4);
    ctx.quadraticCurveTo(cx - 24, wingMidY - 9, cx, cy - 14);
    ctx.quadraticCurveTo(cx + 24, wingMidY - 8, cx + 53, wingTipY - 4);
    ctx.stroke();
    ctx.restore();

    return c;
  }

  /**
   * Renders a soft feathered ink/smoke puff texture stamped for volumetric smoke.
   */
  function createSmokePuff(tint = [16, 20, 28]) {
    const size = 160;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const [r, g, b] = tint;
    const blobs = [
      [0.5, 0.5, 0.44, 0.55],
      [0.36, 0.44, 0.30, 0.35],
      [0.64, 0.48, 0.32, 0.34],
      [0.48, 0.62, 0.28, 0.28],
      [0.54, 0.34, 0.25, 0.25]
    ];
    for (const [bx, by, br, ba] of blobs) {
      const gx = bx * size;
      const gy = by * size;
      const rad = br * size;
      const grad = ctx.createRadialGradient(gx, gy, rad * 0.05, gx, gy, rad);
      grad.addColorStop(0, `rgba(${r},${g},${b},${ba})`);
      grad.addColorStop(0.55, `rgba(${r},${g},${b},${ba * 0.42})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    return c;
  }

  /**
   * Renders an asymmetric tumbling crow feather sprite.
   */
  function createFeatherSprite() {
    const c = makeCanvas(64, 24);
    const ctx = c.getContext("2d");
    ctx.translate(32, 12);

    const grad = ctx.createLinearGradient(-26, 0, 26, 0);
    grad.addColorStop(0, "#1d2432");
    grad.addColorStop(0.55, "#090b10");
    grad.addColorStop(1, "#030406");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.bezierCurveTo(-16, -9, 10, -8, 26, -1);
    ctx.bezierCurveTo(10, 6, -14, 7, -26, 0);
    ctx.closePath();
    ctx.fill();

    // Subtle sheen barb edge
    ctx.strokeStyle = "rgba(190, 210, 238, 0.28)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.quadraticCurveTo(0, -1.5, 24, -0.5);
    ctx.stroke();

    return c;
  }

  /**
   * Soft additive spark/ember glow sprite.
   */
  function createGlowSprite(inner, mid) {
    const size = 64;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.35, mid);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return c;
  }

  /**
   * Pre-built tileable monochrome film grain pattern.
   */
  function createGrainCanvas() {
    const size = 160;
    const c = makeCanvas(size, size);
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 28;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  let cache = null;

  ns.sprites = {
    getBank() {
      if (cache) return cache;
      // 6 phases across a full wing flap cycle
      const ravenFrames = [1.0, 0.55, 0.0, -0.6, -1.0, -0.25].map(createRavenSprite);
      cache = {
        ravenFrames,
        darkSmoke: createSmokePuff([10, 13, 20]),
        lightSmoke: createSmokePuff([178, 188, 205]),
        warmSmoke: createSmokePuff([78, 44, 24]),
        feather: createFeatherSprite(),
        emberGlow: createGlowSprite("rgba(255,244,200,0.95)", "rgba(249,115,22,0.55)"),
        sparkGlow: createGlowSprite("rgba(255,250,224,1)", "rgba(251,146,60,0.72)"),
        cyanGlow: createGlowSprite("rgba(224,250,255,0.95)", "rgba(34,211,238,0.52)"),
        grain: createGrainCanvas()
      };
      return cache;
    }
  };
})();
