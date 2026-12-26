(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.vfxEngine) return;

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const easeOutQuart = (t) => 1 - Math.pow(1 - clamp01(t), 4);
  const easeInCubic = (t) => Math.pow(clamp01(t), 3);
  const easeInOutCubic = (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const smoothstep = (e0, e1, x) => {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const rand = (min, max) => Math.random() * (max - min) + min;

  // Deterministic smooth-ish spatial noise for organic disintegration edges
  function hashNoise(x, y) {
    return (
      Math.sin(x * 12.9898 + y * 78.233) * 0.35 +
      Math.sin(x * 3.17 - y * 4.91) * 0.35 +
      Math.cos(x * 8.43 + y * 2.13) * 0.30
    ) * 0.5 + 0.5;
  }

  function drawCover(ctx, source, dw, dh) {
    const sw = source.videoWidth || source.displayWidth || source.codedWidth || source.width || 0;
    const sh = source.videoHeight || source.displayHeight || source.codedHeight || source.height || 0;
    if (!sw || !sh) {
      ctx.fillStyle = "#08090c";
      ctx.fillRect(0, 0, dw, dh);
      return;
    }
    const scale = Math.max(dw / sw, dh / sh);
    const cw = dw / scale;
    const ch = dh / scale;
    const sx = (sw - cw) * 0.5;
    const sy = (sh - ch) * 0.5;
    ctx.drawImage(source, sx, sy, cw, ch, 0, 0, dw, dh);
  }

  function createEngine(options = {}) {
    const sprites = ns.sprites.getBank();
    const segmenter = options.segmenter || ns.segmentation.createSegmenter();

    const makeLayer = (w, h) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return { c, ctx: c.getContext("2d") };
    };

    let width = options.width || 1280;
    let height = options.height || 720;
    let bgLayer = makeLayer(width, height);
    let subjectLayer = makeLayer(width, height);
    let maskScaled = makeLayer(width, height);
    let fxLayer = makeLayer(width, height);
    let ambientRGB = [0.22, 0.24, 0.28];

    // Prefer hardware-accelerated WebGL2 GLSL shader + GPU particle pass when available.
    const glFx = (!options.disableWebGL && ns.webglFx?.createWebGLRenderer)
      ? ns.webglFx.createWebGLRenderer(width, height)
      : null;

    let session = null;

    function sampleAmbient(srcCanvas) {
      const tiny = makeLayer(16, 9);
      tiny.ctx.drawImage(srcCanvas, 0, 0, 16, 9);
      try {
        const d = tiny.ctx.getImageData(0, 0, 16, 9).data;
        let r = 0, g = 0, b = 0, n = d.length / 4;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        return [r / (n * 255), g / (n * 255), b / (n * 255)];
      } catch (_) {
        return [0.22, 0.24, 0.28];
      }
    }

    function ensureSize(w, h) {
      if (w === width && h === height) return;
      width = w;
      height = h;
      bgLayer = makeLayer(w, h);
      subjectLayer = makeLayer(w, h);
      maskScaled = makeLayer(w, h);
      fxLayer = makeLayer(w, h);
    }

    /**
     * Samples real RGB pixels directly from frame 0 (safe try/catch for strict Brave Shields).
     * Creates authentic pixel-colored disintegration shards matching the user's real face/clothes!
     */
    function samplePixelShards(snapCanvas, w, h, maxCount, bias = "all") {
      const sw = 128;
      const sh = 72;
      const tmp = makeLayer(sw, sh);
      tmp.ctx.drawImage(snapCanvas, 0, 0, sw, sh);
      let pixels = null;
      try {
        pixels = tmp.ctx.getImageData(0, 0, sw, sh).data;
      } catch (_) {
        pixels = null;
      }

      const shards = [];
      const cx = w * 0.5;
      const cy = h * 0.52;
      const scale = Math.min(w, h) / 720;

      for (let i = 0; i < maxCount; i++) {
        // Weighted toward center silhouette when bias === "subject"
        let nx, ny;
        if (bias === "subject") {
          const ang = rand(0, Math.PI * 2);
          const rad = Math.pow(Math.random(), 0.72);
          nx = Math.max(0.08, Math.min(0.92, 0.5 + Math.cos(ang) * rad * 0.30));
          ny = Math.max(0.08, Math.min(0.98, 0.56 + Math.sin(ang) * rad * 0.42));
        } else {
          nx = rand(0.02, 0.98);
          ny = rand(0.02, 0.98);
        }

        const sx = Math.min(sw - 1, Math.floor(nx * sw));
        const sy = Math.min(sh - 1, Math.floor(ny * sh));
        let r = 140, g = 140, b = 145;
        if (pixels) {
          const idx = (sy * sw + sx) * 4;
          r = pixels[idx];
          g = pixels[idx + 1];
          b = pixels[idx + 2];
        } else {
          const tone = Math.floor(rand(45, 165));
          r = g = b = tone;
        }

        const x = nx * w;
        const y = ny * h;
        const outAng = Math.atan2(y - cy, x - cx) + rand(-0.45, 0.45);
        const speed = rand(110, 480) * scale;
        const nVal = hashNoise(nx * 5.2, ny * 5.2);

        shards.push({
          x, y, nx, ny, r, g, b,
          vx: bias === "ash" ? rand(180, 560) * scale : Math.cos(outAng) * speed,
          vy: bias === "ash" ? rand(-260, -25) * scale : Math.sin(outAng) * speed - rand(35, 180) * scale,
          size: rand(2.6, 8.2) * scale,
          rot: rand(0, Math.PI * 2),
          rotSpd: rand(-6, 6),
          curlPhase: rand(0, Math.PI * 2),
          curlAmp: rand(16, 72) * scale,
          ember: Math.random() < 0.24,
          delay: bias === "ash"
            ? clamp01((nx * 0.72 + nVal * 0.28) * 0.78)
            : clamp01(0.06 + nVal * 0.28 + Math.hypot(nx - 0.5, ny - 0.52) * 0.14)
        });
      }
      return shards;
    }

    function buildParticles(presetId, snapCanvas, w, h) {
      const cx = w * 0.5;
      const cy = h * 0.52;
      const scale = Math.min(w, h) / 720;

      if (presetId === "raven") {
        // Real camera pixels shattering into dark soot/ash behind the crows
        const shards = samplePixelShards(snapCanvas, w, h, 820, "subject");

        // Sweeping flock of 58 curved obsidian crows with parallax depth + hero flybys
        const ravens = [];
        for (let i = 0; i < 58; i++) {
          const isHero = i % 7 === 0;
          const isMid = !isHero && i % 3 === 0;
          // Burst diagonally upward-right across the lens with counter-swirl birds for chaos
          const lane = i % 5 === 0 ? -1 : 1;
          const baseAng = lane > 0 ? rand(-0.85, -0.10) : rand(-2.85, -2.15);
          const speed = (isHero ? rand(580, 960) : isMid ? rand(320, 620) : rand(190, 380)) * scale;
          const startX = cx + rand(-220, 220) * scale;
          const startY = cy + rand(-140, 220) * scale;
          ravens.push({
            x: startX,
            y: startY,
            vx: Math.cos(baseAng) * speed + rand(-110, 110) * scale,
            vy: Math.sin(baseAng) * speed + rand(-90, 90) * scale,
            startSize: (isHero ? rand(95, 165) : isMid ? rand(48, 86) : rand(24, 44)) * scale,
            depthGrow: isHero ? rand(2.2, 3.4) : isMid ? rand(1.1, 1.8) : rand(0.5, 0.95),
            delay: isHero ? rand(0.16, 0.42) : rand(0.05, 0.46),
            flapSpeed: rand(11, 19),
            flapOffset: rand(0, 8),
            isHero,
            bank: rand(-0.28, 0.28)
          });
        }
        // Sort back-to-front so hero lens flybys naturally eclipse smaller birds
        ravens.sort((a, b) => a.startSize - b.startSize);

        const feathers = [];
        for (let i = 0; i < 64; i++) {
          feathers.push({
            x: cx + rand(-280, 280) * scale,
            y: cy + rand(-180, 240) * scale,
            vx: rand(-180, 310) * scale,
            vy: rand(-220, 40) * scale,
            size: rand(14, 38) * scale,
            rot: rand(0, Math.PI * 2),
            rotSpd: rand(-4.2, 4.2),
            swayAmp: rand(22, 68) * scale,
            swayFreq: rand(1.8, 3.9),
            phase: rand(0, Math.PI * 2),
            delay: rand(0.08, 0.48),
            alpha: rand(0.55, 0.96)
          });
        }

        const smokes = [];
        for (let i = 0; i < 20; i++) {
          const ang = rand(0, Math.PI * 2);
          smokes.push({
            x: cx + Math.cos(ang) * rand(0, 170) * scale,
            y: cy + Math.sin(ang) * rand(0, 150) * scale,
            vx: Math.cos(ang) * rand(70, 200) * scale,
            vy: Math.sin(ang) * rand(40, 140) * scale - rand(30, 80) * scale,
            startSize: rand(160, 280) * scale,
            endSize: rand(440, 680) * scale,
            rot: rand(0, Math.PI * 2),
            rotSpd: rand(-0.45, 0.45),
            delay: rand(0.04, 0.28),
            peak: rand(0.28, 0.48)
          });
        }
        return { shards, ravens, feathers, smokes };
      }

      if (presetId === "ash") {
        // Real full-frame pixel disintegration!
        const shards = samplePixelShards(snapCanvas, w, h, 1400, "ash");
        return { shards };
      }

      if (presetId === "portal") {
        const sparks = [];
        for (let i = 0; i < 260; i++) {
          const layer = i % 3;
          sparks.push({
            layer,
            angle: rand(0, Math.PI * 2),
            speed: rand(3.2, 7.6) * (layer === 1 ? -1 : 1),
            radialJitter: rand(-18, 24) * scale,
            len: rand(14, 54) * scale,
            flyOut: rand(15, 115) * scale,
            phase: rand(0, 10),
            hot: Math.random() > 0.3
          });
        }
        return { sparks };
      }

      if (presetId === "smoke") {
        const puffs = [];
        for (let i = 0; i < 52; i++) {
          const ang = rand(0, Math.PI * 2);
          const dist = rand(0, 240) * scale;
          const tone = i % 5 === 0 ? "dark" : (i % 2 === 0 ? "mid" : "light");
          puffs.push({
            x: cx + Math.cos(ang) * dist,
            y: cy + Math.sin(ang) * dist * 0.72,
            vx: Math.cos(ang) * rand(55, 250) * scale,
            vy: Math.sin(ang) * rand(30, 150) * scale - rand(25, 110) * scale,
            startSize: rand(130, 260) * scale,
            endSize: rand(420, 820) * scale,
            rot: rand(0, Math.PI * 2),
            rotSpd: rand(-0.65, 0.65),
            delay: rand(0.0, 0.14),
            tone,
            peak: tone === "dark" ? rand(0.55, 0.80) : rand(0.70, 0.96)
          });
        }
        return { puffs };
      }

      return {};
    }

    function start(presetId, source, w, h, durationMs) {
      ensureSize(w, h);
      const preset = ns.presets.get(presetId);
      const dur = durationMs || preset.durationMs || 3200;

      bgLayer.ctx.clearRect(0, 0, w, h);
      drawCover(bgLayer.ctx, source, w, h);
      ambientRGB = sampleAmbient(bgLayer.c);

      const particles = buildParticles(preset.id, bgLayer.c, w, h);

      session = {
        presetId: preset.id,
        startedAt: performance.now(),
        durationMs: dur,
        renderer: glFx ? "webgl2" : "canvas2d",
        maskMode: segmenter.hasCleanPlate() ? "clean-plate" : (segmenter.hasFreshMLMask() ? "ml" : "pixel-dissolve"),
        particles,
        endedEmitted: false,
        lastProgress: 0
      };
      return {
        presetId: preset.id,
        durationMs: dur,
        renderer: session.renderer,
        maskMode: session.maskMode
      };
    }

    function reset() { session = null; }
    function isActive() { return Boolean(session); }
    function getState() {
      return session
        ? { active: true, presetId: session.presetId, progress: session.lastProgress, maskMode: session.maskMode, renderer: session.renderer }
        : { active: false, progress: 0, renderer: glFx ? "webgl2" : "canvas2d" };
    }

    function renderRavenForeground(ctx, w, h, p, elapsedSec) {
      const { smokes, ravens, feathers } = session.particles;
      for (const sm of smokes) {
        const t = clamp01((p - sm.delay) / 0.78);
        if (t <= 0 || t >= 1) continue;
        const size = lerp(sm.startSize, sm.endSize, easeOutCubic(t));
        const alpha = Math.sin(t * Math.PI) * sm.peak * 0.75;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(sm.x + sm.vx * t * 1.3, sm.y + sm.vy * t * 1.3);
        ctx.rotate(sm.rot + sm.rotSpd * t);
        ctx.drawImage(sprites.darkSmoke, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }
      const frames = sprites.ravenFrames;
      for (const r of ravens) {
        const localT = clamp01((p - r.delay) / (1.0 - r.delay));
        if (localT <= 0) continue;
        const dt = localT * (session.durationMs / 1000) * 0.85;
        const x = r.x + r.vx * dt + Math.sin(dt * 3.1 + r.flapOffset) * 26;
        const y = r.y + r.vy * dt + Math.cos(dt * 2.4 + r.flapOffset) * 16;
        const size = r.startSize * (1 + easeInCubic(localT) * r.depthGrow);
        const alpha = smoothstep(0.0, 0.08, localT) * (1 - smoothstep(0.76, 1.0, localT));
        if (alpha <= 0.02) continue;
        const fi = Math.floor((elapsedSec * r.flapSpeed + r.flapOffset) % frames.length);
        const angle = Math.atan2(r.vy, r.vx) + Math.PI * 0.5 + Math.sin(dt * 2) * r.bank;
        if (r.isHero && localT > 0.12) {
          for (let g = 2; g >= 1; g--) {
            ctx.save();
            ctx.globalAlpha = alpha * (g === 1 ? 0.28 : 0.14);
            ctx.translate(x - r.vx * g * 0.032, y - r.vy * g * 0.032);
            ctx.rotate(angle);
            ctx.drawImage(frames[fi], -size * 0.5, -size * 0.5, size, size);
            ctx.restore();
          }
        }
        ctx.save();
        ctx.globalAlpha = alpha * (r.isHero ? 0.98 : 0.90);
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(frames[fi], -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }
      for (const f of feathers) {
        const t = clamp01((p - f.delay) / 0.88);
        if (t <= 0) continue;
        const dt = t * 2.2;
        const x = f.x + f.vx * dt + Math.sin(dt * f.swayFreq + f.phase) * f.swayAmp;
        const y = f.y + f.vy * dt + dt * dt * 110;
        const alpha = smoothstep(0.0, 0.08, t) * (1 - smoothstep(0.74, 1.0, t)) * f.alpha;
        if (alpha <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(f.rot + f.rotSpd * dt);
        ctx.drawImage(sprites.feather, -f.size * 0.5, -f.size * 0.18, f.size, f.size * 0.36);
        ctx.restore();
      }
    }

    function drawEndingPlate(ctx, w, h, darkness) {
      if (segmenter.hasCleanPlate()) {
        drawCover(ctx, segmenter.getCleanPlateCanvas(), w, h);
        if (darkness > 0.01) {
          ctx.fillStyle = `rgba(4,5,8,${clamp01(darkness * 0.42)})`;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        // Intentional moody dark cinema backdrop — NO ugly blurry person smudge!
        const g = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.08, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
        g.addColorStop(0, "#14161b");
        g.addColorStop(0.55, "#07080b");
        g.addColorStop(1, "#020203");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
    }

    function drawGrainAndVignette(ctx, w, h, grainAlpha, vigAlpha, tint = "0,0,0") {
      if (grainAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = clamp01(grainAlpha);
        const pat = ctx.createPattern(sprites.grain, "repeat");
        if (pat) {
          ctx.translate(Math.floor(Math.random() * 140), Math.floor(Math.random() * 140));
          ctx.fillStyle = pat;
          ctx.fillRect(-140, -140, w + 280, h + 280);
        }
        ctx.restore();
      }
      if (vigAlpha > 0.01) {
        ctx.save();
        const grad = ctx.createRadialGradient(
          w * 0.5, h * 0.5, Math.min(w, h) * 0.24,
          w * 0.5, h * 0.5, Math.max(w, h) * 0.76
        );
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, `rgba(${tint},${clamp01(vigAlpha)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    function renderRaven(ctx, source, w, h, p, elapsedSec) {
      const punch = easeOutQuart(smoothstep(0.0, 0.26, p));
      const zoom = 1 + punch * 0.085;
      const shakeAmt = p > 0.12 && p < 0.44 ? (1 - smoothstep(0.12, 0.44, p)) * 18 : 0;
      const sx = (Math.random() - 0.5) * shakeAmt;
      const sy = (Math.random() - 0.5) * shakeAmt * 0.72;

      ctx.save();
      ctx.translate(w * 0.5 + sx, h * 0.5 + sy);
      ctx.scale(zoom, zoom);
      ctx.translate(-w * 0.5, -h * 0.5);

      // Clean ending plate underneath (empty room if captured, or deep obsidian stage)
      drawEndingPlate(ctx, w, h, smoothstep(0.10, 0.85, p) * 0.55);

      // Subtle cold backlit light haze behind flock so pure obsidian crows read sharply
      const hazeA = Math.sin(smoothstep(0.06, 0.92, p) * Math.PI) * (segmenter.hasCleanPlate() ? 0.34 : 0.72);
      if (hazeA > 0.01) {
        const hg = ctx.createRadialGradient(w * 0.52, h * 0.46, Math.min(w, h) * 0.02, w * 0.5, h * 0.5, Math.max(w, h) * 0.62);
        hg.addColorStop(0, `rgba(176, 192, 214, ${hazeA.toFixed(3)})`);
        hg.addColorStop(0.42, `rgba(68, 78, 96, ${(hazeA * 0.48).toFixed(3)})`);
        hg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = hg;
        ctx.fillRect(0, 0, w, h);
      }

      // Live camera shattering away (smoothly desaturated -> eroded -> gone)
      const camFade = 1 - easeInOutCubic(smoothstep(0.12, 0.48, p));
      if (camFade > 0.01) {
        ctx.save();
        if (segmenter.hasCleanPlate() || segmenter.hasFreshMLMask()) {
          const mr = segmenter.computeMask(source, true);
          maskScaled.ctx.clearRect(0, 0, w, h);
          maskScaled.ctx.drawImage(mr.mask, 0, 0, w, h);
          const sctx = subjectLayer.ctx;
          sctx.save();
          sctx.globalCompositeOperation = "source-over";
          sctx.clearRect(0, 0, w, h);
          drawCover(sctx, source, w, h);
          sctx.globalCompositeOperation = "destination-in";
          sctx.drawImage(maskScaled.c, 0, 0, w, h);
          sctx.restore();
          ctx.globalAlpha = camFade;
          if ("filter" in ctx) {
            ctx.filter = `saturate(${(1 - punch * 0.75).toFixed(2)}) contrast(${(1 + punch * 0.35).toFixed(2)}) brightness(${(1 - (1 - camFade) * 0.55).toFixed(2)})`;
          }
          ctx.drawImage(subjectLayer.c, 0, 0, w, h);
        } else {
          // Dramatic full-frame shutter punch out into darkness + real-pixel shatter
          ctx.globalAlpha = camFade;
          if ("filter" in ctx) {
            ctx.filter = `saturate(${(1 - punch * 0.8).toFixed(2)}) contrast(${(1 + punch * 0.4).toFixed(2)}) brightness(${(1 - (1 - camFade) * 0.5).toFixed(2)})`;
          }
          drawCover(ctx, source, w, h);
        }
        ctx.restore();
      }

      // Real camera pixels shattering into dark soot/dust flecks
      const { shards, smokes, ravens, feathers } = session.particles;
      for (const sh of shards) {
        const t = clamp01((p - sh.delay) / 0.58);
        if (t <= 0 || t >= 1) continue;
        const dt = t * 1.4;
        const x = sh.x + sh.vx * dt + Math.sin(dt * 4 + sh.curlPhase) * sh.curlAmp * 0.45;
        const y = sh.y + sh.vy * dt + Math.cos(dt * 3 + sh.curlPhase) * sh.curlAmp * 0.3;
        const darken = lerp(1, 0.08, easeOutCubic(t));
        const alpha = smoothstep(0.0, 0.08, t) * (1 - smoothstep(0.55, 1.0, t)) * 0.92;
        if (alpha <= 0.02) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(sh.rot + sh.rotSpd * dt);
        ctx.fillStyle = `rgb(${Math.round(sh.r * darken)},${Math.round(sh.g * darken)},${Math.round(sh.b * darken)})`;
        ctx.fillRect(-sh.size * 0.5, -sh.size * 0.5, sh.size, sh.size * 0.72);
        ctx.restore();
      }

      // Dark billowing smoke wisps behind & through the flock
      for (const sm of smokes) {
        const t = clamp01((p - sm.delay) / 0.78);
        if (t <= 0 || t >= 1) continue;
        const size = lerp(sm.startSize, sm.endSize, easeOutCubic(t));
        const alpha = Math.sin(t * Math.PI) * sm.peak;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(sm.x + sm.vx * t * 1.3, sm.y + sm.vy * t * 1.3);
        ctx.rotate(sm.rot + sm.rotSpd * t);
        ctx.drawImage(sprites.darkSmoke, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      // Sleek sweeping obsidian ravens with shutter motion-blur ghost trails
      const frames = sprites.ravenFrames;
      for (const r of ravens) {
        const localT = clamp01((p - r.delay) / (1.0 - r.delay));
        if (localT <= 0) continue;
        const dt = localT * (session.durationMs / 1000) * 0.85;
        const x = r.x + r.vx * dt + Math.sin(dt * 3.1 + r.flapOffset) * 26;
        const y = r.y + r.vy * dt + Math.cos(dt * 2.4 + r.flapOffset) * 16;
        const size = r.startSize * (1 + easeInCubic(localT) * r.depthGrow);
        const alpha = smoothstep(0.0, 0.08, localT) * (1 - smoothstep(0.76, 1.0, localT));
        if (alpha <= 0.02) continue;

        const fi = Math.floor((elapsedSec * r.flapSpeed + r.flapOffset) % frames.length);
        const angle = Math.atan2(r.vy, r.vx) + Math.PI * 0.5 + Math.sin(dt * 2) * r.bank;

        // Motion-blur trails behind fast hero birds
        if (r.isHero && localT > 0.12) {
          for (let g = 2; g >= 1; g--) {
            ctx.save();
            ctx.globalAlpha = alpha * (g === 1 ? 0.28 : 0.14);
            ctx.translate(x - r.vx * g * 0.032, y - r.vy * g * 0.032);
            ctx.rotate(angle);
            ctx.drawImage(frames[fi], -size * 0.5, -size * 0.5, size, size);
            ctx.restore();
          }
        }

        ctx.save();
        ctx.globalAlpha = alpha * (r.isHero ? 0.98 : 0.90);
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.drawImage(frames[fi], -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      // Tumbling feathers drifting into final frame
      for (const f of feathers) {
        const t = clamp01((p - f.delay) / 0.88);
        if (t <= 0) continue;
        const dt = t * 2.2;
        const x = f.x + f.vx * dt + Math.sin(dt * f.swayFreq + f.phase) * f.swayAmp;
        const y = f.y + f.vy * dt + dt * dt * 110;
        const alpha = smoothstep(0.0, 0.08, t) * (1 - smoothstep(0.74, 1.0, t)) * f.alpha;
        if (alpha <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(f.rot + f.rotSpd * dt);
        ctx.drawImage(sprites.feather, -f.size * 0.5, -f.size * 0.18, f.size, f.size * 0.36);
        ctx.restore();
      }

      // Brief crisp anamorphic flash right on burst ignition
      if (p > 0.13 && p < 0.25) {
        const ft = Math.sin(((p - 0.13) / 0.12) * Math.PI);
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = `rgba(210, 224, 245, ${(ft * 0.26).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        const streak = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.58);
        streak.addColorStop(0, "rgba(255,255,255,0)");
        streak.addColorStop(0.5, `rgba(226, 236, 250, ${(ft * 0.32).toFixed(3)})`);
        streak.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = streak;
        ctx.fillRect(0, h * 0.42, w, h * 0.16);
        ctx.restore();
      }

      ctx.restore();
      drawGrainAndVignette(ctx, w, h, 0.28, 0.25 + punch * 0.52, "0,0,0");
    }

    function renderAsh(ctx, source, w, h, p) {
      drawEndingPlate(ctx, w, h, segmenter.hasCleanPlate() ? p * 0.24 : 0.65);

      const front = lerp(w * 0.08, w * 1.12, easeInOutCubic(smoothstep(0.06, 0.80, p)));

      // Draw camera frame eroded with organic wavy jagged alpha mask
      if (p < 0.88) {
        const fctx = fxLayer.ctx;
        fctx.save();
        fctx.globalCompositeOperation = "source-over";
        fctx.clearRect(0, 0, w, h);
        drawCover(fctx, source, w, h);
        fctx.globalCompositeOperation = "destination-in";
        // Build vertical noisy wipe strips (fast, zero pixel readback!)
        const stripH = 18;
        for (let y = 0; y < h; y += stripH) {
          const offset = (hashNoise(y * 0.04, 1.7) - 0.5) * w * 0.20;
          const xEdge = front + offset;
          const g = fctx.createLinearGradient(xEdge - 48, 0, xEdge + 40, 0);
          g.addColorStop(0, "rgba(0,0,0,0)");
          g.addColorStop(1, "rgba(0,0,0,1)");
          fctx.fillStyle = g;
          fctx.fillRect(0, y, w, stripH + 1);
        }
        fctx.restore();
        ctx.drawImage(fxLayer.c, 0, 0, w, h);
      }

      // 1,400 REAL camera-pixel flakes igniting with amber rim and blowing upward-right
      const { shards } = session.particles;
      for (const sh of shards) {
        const t = clamp01((p - sh.delay) / 0.54);
        if (t <= 0 || t >= 1) continue;
        const dt = t * 1.75;
        const x = sh.x + sh.vx * dt;
        const y = sh.y + sh.vy * dt + Math.sin(dt * 3.4 + sh.curlPhase) * sh.curlAmp;
        const alpha = smoothstep(0.0, 0.08, t) * (1 - smoothstep(0.60, 1.0, t));
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        if (sh.ember && t < 0.42) {
          ctx.globalCompositeOperation = "lighter";
          const gs = sh.size * 4.0;
          ctx.drawImage(sprites.emberGlow, x - gs * 0.5, y - gs * 0.5, gs, gs);
        } else {
          const cool = lerp(1, 0.22, easeOutCubic(t));
          ctx.translate(x, y);
          ctx.rotate(sh.rot + sh.rotSpd * dt);
          ctx.fillStyle = `rgb(${Math.round(sh.r * cool + (t < 0.16 ? 120 : 0))},${Math.round(sh.g * cool + (t < 0.12 ? 40 : 0))},${Math.round(sh.b * cool)})`;
          ctx.fillRect(-sh.size * 0.5, -sh.size * 0.4, sh.size, sh.size * 0.8);
        }
        ctx.restore();
      }

      drawGrainAndVignette(ctx, w, h, 0.22, 0.28 + p * 0.34, "16,8,3");
    }

    function renderPortal(ctx, source, w, h, p, elapsedSec) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.min(w, h) * 0.41;
      const openT = easeOutQuart(smoothstep(0.0, 0.26, p));
      const closeT = easeInCubic(smoothstep(0.74, 0.96, p));
      const radius = maxR * openT * (1 - closeT);

      drawEndingPlate(ctx, w, h, segmenter.hasCleanPlate() ? smoothstep(0.0, 0.35, p) * 0.26 : 0.72);

      // Warm ambient spill onto room around the ring
      if (radius > 8) {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const spill = ctx.createRadialGradient(cx, cy, radius * 0.65, cx, cy, radius * 2.1);
        spill.addColorStop(0, "rgba(249, 115, 22, 0.36)");
        spill.addColorStop(1, "rgba(249, 115, 22, 0)");
        ctx.fillStyle = spill;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();

        // Swirling interior portal pulling the live frame inward
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        const voidGrad = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
        voidGrad.addColorStop(0, "#030308");
        voidGrad.addColorStop(0.78, "#120a14");
        voidGrad.addColorStop(1, "#451b06");
        ctx.fillStyle = voidGrad;
        ctx.fill();
        ctx.clip();

        const pull = 1 - easeInCubic(smoothstep(0.20, 0.76, p));
        if (pull > 0.02) {
          ctx.translate(cx, cy);
          ctx.rotate(easeInCubic(smoothstep(0.18, 0.76, p)) * 1.9);
          ctx.scale(pull, pull);
          ctx.translate(-cx, -cy);
          ctx.globalAlpha = clamp01(pull * 1.25);
          drawCover(ctx, source, w, h);
        }
        ctx.restore();

        // 3 counter-rotating glowing energy rings + 260 high-speed tangential sparks
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let ring = 0; ring < 3; ring++) {
          ctx.strokeStyle = ring === 0
            ? "rgba(255, 226, 150, 0.96)"
            : ring === 1 ? "rgba(251, 146, 60, 0.72)" : "rgba(234, 88, 12, 0.45)";
          ctx.lineWidth = ring === 0 ? 5.5 : ring === 1 ? 3 : 2;
          ctx.shadowColor = "#f97316";
          ctx.shadowBlur = ring === 0 ? 28 : 16;
          ctx.beginPath();
          ctx.arc(cx, cy, radius + (ring - 1) * 5, 0, Math.PI * 2);
          ctx.stroke();
        }

        const { sparks } = session.particles;
        for (const sp of sparks) {
          const ang = sp.angle + elapsedSec * sp.speed;
          const rr = radius + sp.radialJitter + (Math.sin(elapsedSec * 5 + sp.phase) * 0.5 + 0.5) * sp.flyOut * 0.35;
          const x = cx + Math.cos(ang) * rr;
          const y = cy + Math.sin(ang) * rr;
          const tang = ang + Math.PI * 0.5 * (sp.speed > 0 ? 1 : -1) + (sp.layer === 2 ? 0.3 : 0.14);
          const len = sp.len * (0.55 + 0.5 * Math.sin(elapsedSec * 12 + sp.phase));
          ctx.strokeStyle = sp.hot ? "rgba(255,244,198,0.96)" : "rgba(249,115,22,0.88)";
          ctx.lineWidth = sp.hot ? 2.2 : 1.3;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - Math.cos(tang) * len, y - Math.sin(tang) * len);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Snap-shut shockwave flash
      if (p > 0.90 && p < 1.0) {
        const ft = (p - 0.90) / 0.10;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const r = lerp(12, Math.max(w, h) * 0.28, easeOutCubic(ft));
        const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        fg.addColorStop(0, `rgba(255,246,214,${(1 - ft) * 0.95})`);
        fg.addColorStop(1, "rgba(249,115,22,0)");
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      drawGrainAndVignette(ctx, w, h, 0.20, 0.32, "14,6,2");
    }

    function renderSmoke(ctx, source, w, h, p) {
      const shake = p < 0.22 ? (1 - p / 0.22) * 20 : 0;
      ctx.save();
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.72);

      if (p < 0.24) {
        drawCover(ctx, source, w, h);
      } else {
        drawEndingPlate(ctx, w, h, segmenter.hasCleanPlate() ? 0.08 : 0.45);
      }

      // Practical warm-white ignition flash
      if (p < 0.15) {
        const flash = Math.pow(1 - p / 0.15, 2) * 0.85;
        ctx.fillStyle = `rgba(245, 246, 250, ${flash.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }

      // Depth-sorted dark/mid/light billowing smoke puffs
      const { puffs } = session.particles;
      for (const pf of puffs) {
        const t = clamp01((p - pf.delay) / 0.88);
        if (t <= 0 || t >= 1) continue;
        const size = lerp(pf.startSize, pf.endSize, easeOutQuart(t));
        const alpha = smoothstep(0.0, 0.16, t) * (1 - smoothstep(0.42, 0.98, t)) * pf.peak;
        if (alpha <= 0.01) continue;
        const sprite = pf.tone === "dark" ? sprites.darkSmoke : pf.tone === "mid" ? sprites.midSmoke : sprites.lightSmoke;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pf.x + pf.vx * t * 1.15, pf.y + pf.vy * t * 1.15);
        ctx.rotate(pf.rot + pf.rotSpd * t);
        ctx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      ctx.restore();
      drawGrainAndVignette(ctx, w, h, 0.22, 0.26, "8,10,14");
    }

    function renderCRT(ctx, source, w, h, p) {
      ctx.fillStyle = "#030406";
      ctx.fillRect(0, 0, w, h);

      if (p < 0.50) {
        const intensity = smoothstep(0.0, 0.45, p);
        drawCover(fxLayer.ctx, source, w, h);
        ctx.drawImage(fxLayer.c, 0, 0);

        // RGB horizontal chromatic split
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = 0.22 * intensity;
        ctx.drawImage(fxLayer.c, Math.sin(p * 85) * 26 * intensity, 0);
        ctx.restore();

        // Analog tear slices
        for (let i = 0; i < 16; i++) {
          if (Math.random() > 0.42 + intensity * 0.45) continue;
          const sy = Math.floor(Math.random() * h);
          const sh = Math.floor(rand(5, 34));
          const ox = (Math.random() - 0.5) * 95 * intensity;
          ctx.drawImage(fxLayer.c, 0, sy, w, sh, ox, sy, w, sh);
        }

        // Dense scanlines
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        for (let y = 0; y < h; y += 3) {
          ctx.fillRect(0, y, w, 1.5);
        }
      } else if (p < 0.84) {
        const t = (p - 0.50) / 0.34;
        const scaleY = Math.max(0.012, 1 - easeInCubic(t * 1.15));
        const scaleX = t < 0.62 ? 1 : 1 - easeInCubic((t - 0.62) / 0.38) * 0.94;
        const bw = w * scaleX;
        const bh = h * scaleY;
        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        ctx.drawImage(bgLayer.c, -bw * 0.5, -bh * 0.5, bw, bh);
        const lineA = smoothstep(0.28, 0.80, t);
        if (lineA > 0.02) {
          const lineH = Math.max(3, Math.min(12, bh * 0.32));
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = `rgba(220,250,255,${lineA.toFixed(3)})`;
          ctx.shadowColor = "#22d3ee";
          ctx.shadowBlur = 32;
          ctx.fillRect(-bw * 0.5, -lineH * 0.5, bw, lineH);
        }
        ctx.restore();
      } else {
        const t = (p - 0.84) / 0.16;
        const dotR = lerp(42, 3, easeOutCubic(t));
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 1 - t;
        ctx.drawImage(sprites.cyanGlow, w * 0.5 - dotR * 2, h * 0.5 - dotR * 2, dotR * 4, dotR * 4);
        ctx.restore();
      }

      drawGrainAndVignette(ctx, w, h, p < 0.55 ? 0.42 : 0.16, 0.42, "2,8,12");
    }

    function renderNoir(ctx, source, w, h, p) {
      ctx.fillStyle = "#030304";
      ctx.fillRect(0, 0, w, h);

      const irisT = easeInOutCubic(smoothstep(0.12, 0.80, p));
      const maxR = Math.hypot(w, h) * 0.58;
      const r = maxR * (1 - irisT);
      const weaveX = (Math.random() - 0.5) * 3;
      const weaveY = (Math.random() - 0.5) * 2;

      if (r > 3) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(w * 0.5 + weaveX, h * 0.46 + weaveY, r, 0, Math.PI * 2);
        ctx.clip();
        if ("filter" in ctx) {
          ctx.filter = "grayscale(1) contrast(1.38) brightness(0.92)";
        }
        drawCover(ctx, source, w, h);
        ctx.restore();

        // Fine vertical celluloid scratches
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.09)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
          if (Math.random() > 0.55) continue;
          const sx = Math.random() * w;
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx + (Math.random() - 0.5) * 4, h);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (p > 0.72) {
        const ta = smoothstep(0.72, 0.86, p);
        const flicker = 0.94 + Math.random() * 0.06;
        ctx.save();
        ctx.globalAlpha = ta * flicker;
        ctx.fillStyle = "#fafafa";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const fontSize = Math.max(26, Math.round(Math.min(w, h) * 0.088));
        ctx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`;
        ctx.fillText("FIN.", w * 0.5, h * 0.5);
        ctx.restore();
      }

      drawGrainAndVignette(ctx, w, h, 0.36, 0.46, "0,0,0");
    }

    function render(ctx, source, w, h, now = performance.now(), forcedProgress = null) {
      ensureSize(w, h);
      if (!session) {
        drawCover(ctx, source, w, h);
        return { active: false, progress: 0, endedNow: false };
      }

      const elapsedMs = forcedProgress !== null
        ? Math.max(0, forcedProgress) * session.durationMs
        : Math.max(0, now - session.startedAt);
      const elapsedSec = elapsedMs / 1000;
      const p = clamp01(elapsedMs / session.durationMs);
      session.lastProgress = p;

      if (glFx) {
        fxLayer.ctx.clearRect(0, 0, w, h);
        drawCover(fxLayer.ctx, source, w, h);
        let maskCanvas = null;
        if (segmenter.hasCleanPlate() || segmenter.hasFreshMLMask()) {
          maskCanvas = segmenter.computeMask(source, true).mask;
        }
        const glOut = glFx.renderFrame({
          presetId: session.presetId,
          progress: p,
          elapsedSec,
          w,
          h,
          liveCanvas: fxLayer.c,
          plateCanvas: segmenter.hasCleanPlate() ? segmenter.getCleanPlateCanvas() : null,
          maskCanvas,
          ambientRGB
        });
        ctx.drawImage(glOut, 0, 0, w, h);

        // Optional bundled VP9-alpha .webm overlay (drops right in when present)
        const drewOverlay = ns.overlays?.drawAt?.(ctx, session.presetId, p, w, h) || false;
        if (!drewOverlay && session.presetId === "raven") {
          renderRavenForeground(ctx, w, h, p, elapsedSec);
        }
        if (session.presetId === "noir" && p > 0.72) {
          const ta = smoothstep(0.72, 0.86, p);
          const flicker = 0.94 + Math.random() * 0.06;
          ctx.save();
          ctx.globalAlpha = ta * flicker;
          ctx.fillStyle = "#fafafa";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.font = `600 ${Math.max(26, Math.round(Math.min(w, h) * 0.088))}px Georgia, "Times New Roman", serif`;
          ctx.fillText("FIN.", w * 0.5, h * 0.5);
          ctx.restore();
        }
      } else {
        switch (session.presetId) {
          case "raven": renderRaven(ctx, source, w, h, p, elapsedSec); break;
          case "ash": renderAsh(ctx, source, w, h, p); break;
          case "portal": renderPortal(ctx, source, w, h, p, elapsedSec); break;
          case "smoke": renderSmoke(ctx, source, w, h, p); break;
          case "crt": renderCRT(ctx, source, w, h, p); break;
          case "noir": renderNoir(ctx, source, w, h, p); break;
          default: renderRaven(ctx, source, w, h, p, elapsedSec); break;
        }
        ns.overlays?.drawAt?.(ctx, session.presetId, p, w, h);
      }

      let endedNow = false;
      if (p >= 1 && !session.endedEmitted) {
        session.endedEmitted = true;
        endedNow = true;
      }
      return { active: true, progress: p, endedNow, presetId: session.presetId, renderer: session.renderer };
    }

    return { segmenter, start, reset, render, isActive, getState, hasWebGL: Boolean(glFx) };
  }

  ns.vfxEngine = { createEngine };
})();
