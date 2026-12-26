(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.vfxEngine) return;

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp01(t), 3);
  const easeInCubic = (t) => Math.pow(clamp01(t), 3);
  const easeInOutCubic = (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  };
  const smoothstep = (edge0, edge1, x) => {
    const t = clamp01((x - edge0) / (edge1 - edge0));
    return t * t * (3 - 2 * t);
  };
  const rand = (min, max) => Math.random() * (max - min) + min;

  function drawCover(ctx, source, dw, dh) {
    const sw = source.videoWidth || source.width || 0;
    const sh = source.videoHeight || source.height || 0;
    if (!sw || !sh) {
      ctx.fillStyle = "#0e1118";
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
    let subjectLayer = makeLayer(width, height);
    let bgLayer = makeLayer(width, height);
    let maskScaled = makeLayer(width, height);
    let fxLayer = makeLayer(width, height);

    let session = null;

    function ensureSize(w, h) {
      if (w === width && h === height) return;
      width = w;
      height = h;
      subjectLayer = makeLayer(w, h);
      bgLayer = makeLayer(w, h);
      maskScaled = makeLayer(w, h);
      fxLayer = makeLayer(w, h);
    }

    function buildParticles(presetId, points, w, h) {
      const cx = w * 0.5;
      const cy = h * 0.54;
      const scale = Math.min(w, h) / 720;

      if (presetId === "raven") {
        const ravens = [];
        for (let i = 0; i < 68; i++) {
          const p = points[i % points.length];
          const sx = p.nx * w;
          const sy = p.ny * h;
          const angle = Math.atan2(sy - cy, sx - cx) + rand(-0.7, 0.7);
          const isHero = i % 6 === 0;
          const speed = (isHero ? rand(260, 480) : rand(95, 320)) * scale;
          ravens.push({
            x: sx,
            y: sy,
            vx: Math.cos(angle) * speed + rand(-55, 65) * scale,
            vy: Math.sin(angle) * speed - rand(45, 165) * scale,
            startSize: (isHero ? rand(58, 92) : rand(30, 58)) * scale,
            depthRate: isHero ? rand(1.4, 2.3) : rand(0.6, 1.35),
            delay: rand(0.02, 0.44),
            flapSpeed: rand(10, 17),
            flapOffset: rand(0, 6),
            isHero,
            turn: rand(-0.35, 0.35)
          });
        }
        const feathers = [];
        for (let i = 0; i < 78; i++) {
          const p = points[i % points.length];
          feathers.push({
            x: p.nx * w,
            y: p.ny * h,
            vx: rand(-140, 210) * scale,
            vy: rand(-180, 60) * scale,
            size: rand(11, 28) * scale,
            rot: rand(0, Math.PI * 2),
            rotSpd: rand(-4.5, 4.5),
            swayAmp: rand(18, 56) * scale,
            swayFreq: rand(2.0, 4.5),
            phase: rand(0, Math.PI * 2),
            delay: rand(0.10, 0.42),
            alpha: rand(0.55, 0.95)
          });
        }
        const smokes = [];
        for (let i = 0; i < 20; i++) {
          const p = points[i % points.length];
          smokes.push({
            x: p.nx * w,
            y: p.ny * h,
            vx: rand(-85, 85) * scale,
            vy: rand(-75, 30) * scale,
            startSize: rand(120, 200) * scale,
            grow: rand(190, 320) * scale,
            rot: rand(0, Math.PI * 2),
            rotSpd: rand(-0.45, 0.45),
            delay: rand(0.06, 0.34),
            maxAlpha: rand(0.20, 0.38)
          });
        }
        return { ravens, feathers, smokes };
      }

      if (presetId === "ash") {
        const particles = [];
        for (let i = 0; i < 240; i++) {
          const p = points[i % points.length];
          const hot = i % 3 === 0;
          particles.push({
            x: p.nx * w,
            y: p.ny * h,
            nx: p.nx,
            vx: rand(120, 420) * scale,
            vy: rand(-220, -35) * scale,
            size: (hot ? rand(2.5, 6.5) : rand(3, 10)) * scale,
            curlPhase: rand(0, Math.PI * 2),
            curlAmp: rand(22, 85) * scale,
            hot,
            shade: Math.floor(rand(32, 95)),
            delay: clamp01((p.nx - 0.16) * 0.68 + rand(0.0, 0.18))
          });
        }
        return { particles };
      }

      if (presetId === "portal") {
        const sparks = [];
        for (let i = 0; i < 180; i++) {
          sparks.push({
            angle: rand(0, Math.PI * 2),
            speed: rand(2.8, 6.2) * (Math.random() < 0.15 ? -1 : 1),
            radialOffset: rand(-14, 18) * scale,
            len: rand(12, 42) * scale,
            outSpeed: rand(55, 240) * scale,
            phase: rand(0, 1),
            hot: Math.random() > 0.35
          });
        }
        return { sparks };
      }

      if (presetId === "smoke") {
        const puffs = [];
        for (let i = 0; i < 38; i++) {
          const ang = rand(0, Math.PI * 2);
          const dist = rand(0, 180) * scale;
          puffs.push({
            x: cx + Math.cos(ang) * dist,
            y: cy + Math.sin(ang) * dist * 0.72,
            vx: Math.cos(ang) * rand(40, 210) * scale,
            vy: Math.sin(ang) * rand(25, 130) * scale - rand(25, 85) * scale,
            startSize: rand(160, 280) * scale,
            endSize: rand(440, 760) * scale,
            rot: rand(0, Math.PI * 2),
            rotSpd: rand(-0.6, 0.6),
            delay: rand(0.0, 0.16),
            peakAlpha: rand(0.68, 0.96)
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

      // Capture frozen snapshot of current frame for backdrop/clean fallback
      bgLayer.ctx.clearRect(0, 0, w, h);
      drawCover(bgLayer.ctx, source, w, h);

      const maskResult = segmenter.computeMask(source, true);
      const sampleCount = presetId === "ash" ? 240 : 100;
      const points = segmenter.samplePoints(maskResult, sampleCount);
      const particles = buildParticles(preset.id, points, w, h);

      session = {
        presetId: preset.id,
        startedAt: performance.now(),
        durationMs: dur,
        maskMode: maskResult.mode,
        hasCleanPlate: segmenter.hasCleanPlate(),
        particles,
        endedEmitted: false,
        lastProgress: 0
      };
      return {
        presetId: preset.id,
        durationMs: dur,
        maskMode: maskResult.mode
      };
    }

    function reset() {
      session = null;
    }

    function isActive() {
      return Boolean(session);
    }

    function getState() {
      if (!session) return { active: false, progress: 0 };
      return {
        active: true,
        presetId: session.presetId,
        progress: session.lastProgress,
        maskMode: session.maskMode
      };
    }

    function drawBackdrop(ctx, w, h, darkness, blurPx = 0) {
      ctx.save();
      if (segmenter.hasCleanPlate()) {
        drawCover(ctx, segmenter.getCleanPlateCanvas(), w, h);
        if (darkness > 0) {
          ctx.fillStyle = `rgba(6,8,13,${clamp01(darkness * 0.55)})`;
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        if ("filter" in ctx && blurPx > 0) {
          ctx.filter = `blur(${blurPx.toFixed(1)}px) saturate(${Math.max(0.15, 1 - darkness * 0.7).toFixed(2)}) brightness(${Math.max(0.08, 1 - darkness * 0.85).toFixed(2)})`;
        }
        ctx.drawImage(bgLayer.c, -blurPx * 2, -blurPx * 2, w + blurPx * 4, h + blurPx * 4);
        ctx.filter = "none";
        ctx.fillStyle = `rgba(5,7,11,${clamp01(darkness * 0.88)})`;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }

    function drawGrainAndVignette(ctx, w, h, grainAlpha, vigAlpha, tint = "0,0,0") {
      if (grainAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = clamp01(grainAlpha);
        const pat = ctx.createPattern(sprites.grain, "repeat");
        if (pat) {
          ctx.translate(Math.floor(Math.random() * 120), Math.floor(Math.random() * 120));
          ctx.fillStyle = pat;
          ctx.fillRect(-120, -120, w + 240, h + 240);
        }
        ctx.restore();
      }
      if (vigAlpha > 0.01) {
        ctx.save();
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.22, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(1, `rgba(${tint},${clamp01(vigAlpha)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    function buildSubjectCutout(source, w, h, alphaFactor, erodeWipeX = null) {
      const maskRes = segmenter.computeMask(source, true);
      maskScaled.ctx.clearRect(0, 0, w, h);
      maskScaled.ctx.drawImage(maskRes.mask, 0, 0, w, h);

      const sctx = subjectLayer.ctx;
      sctx.save();
      sctx.globalCompositeOperation = "source-over";
      sctx.clearRect(0, 0, w, h);
      drawCover(sctx, source, w, h);

      // Apply optional directional erosion wipe (used by Ash Drift)
      if (erodeWipeX !== null) {
        const g = sctx.createLinearGradient(erodeWipeX - w * 0.14, 0, erodeWipeX + w * 0.08, 0);
        g.addColorStop(0, "rgba(0,0,0,0)");
        g.addColorStop(1, "rgba(0,0,0,1)");
        sctx.globalCompositeOperation = "destination-in";
        sctx.fillStyle = g;
        sctx.fillRect(0, 0, w, h);
      }

      // Multiply by silhouette alpha mask
      sctx.globalCompositeOperation = "destination-in";
      sctx.drawImage(maskScaled.c, 0, 0, w, h);
      sctx.restore();

      return { canvas: subjectLayer.c, alpha: clamp01(alphaFactor), mode: maskRes.mode };
    }

    function renderRaven(ctx, source, w, h, p, elapsedSec) {
      const anticipation = smoothstep(0.0, 0.18, p);
      const dissolve = easeInOutCubic(smoothstep(0.14, 0.62, p));
      const zoom = 1 + easeOutCubic(smoothstep(0.0, 0.42, p)) * 0.055;
      const shakeDecay = p > 0.15 && p < 0.48 ? (1 - smoothstep(0.15, 0.48, p)) : 0;
      const sx = (Math.random() - 0.5) * 14 * shakeDecay;
      const sy = (Math.random() - 0.5) * 10 * shakeDecay;

      ctx.save();
      ctx.translate(w * 0.5 + sx, h * 0.5 + sy);
      ctx.scale(zoom, zoom);
      ctx.translate(-w * 0.5, -h * 0.5);

      // Backdrop (clean plate empty room OR moody dark frozen room)
      const bgDark = segmenter.hasCleanPlate()
        ? smoothstep(0.12, 0.72, p) * 0.38
        : smoothstep(0.08, 0.85, p) * 0.92;
      const bgBlur = segmenter.hasCleanPlate() ? 0 : smoothstep(0.1, 0.7, p) * 14;
      drawBackdrop(ctx, w, h, bgDark, bgBlur);

      // Subject dissolving out into smoke & crows
      const subjectAlpha = 1 - dissolve;
      if (subjectAlpha > 0.02) {
        const sub = buildSubjectCutout(source, w, h, subjectAlpha);
        ctx.save();
        ctx.globalAlpha = subjectAlpha;
        if ("filter" in ctx) {
          const sat = 1 - anticipation * 0.55;
          const bri = 1 - dissolve * 0.5;
          ctx.filter = `saturate(${sat.toFixed(2)}) brightness(${bri.toFixed(2)}) contrast(${(1 + anticipation * 0.2).toFixed(2)})`;
        }
        ctx.drawImage(sub.canvas, 0, 0, w, h);
        ctx.restore();
      }

      // Cool slate color wash during build-up
      if (anticipation > 0) {
        ctx.fillStyle = `rgba(14, 24, 40, ${lerp(0, 0.26, anticipation) * (1 - p * 0.35)})`;
        ctx.fillRect(0, 0, w, h);
      }

      // Cool moonlight backlight bloom so obsidian ravens pop in high contrast
      const bloomAlpha = Math.sin(smoothstep(0.08, 0.88, p) * Math.PI) * 0.46;
      if (bloomAlpha > 0.01) {
        const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.04, w * 0.5, h * 0.5, Math.min(w, h) * 0.58);
        bg.addColorStop(0, `rgba(186, 214, 255, ${bloomAlpha.toFixed(3)})`);
        bg.addColorStop(0.55, `rgba(88, 118, 168, ${(bloomAlpha * 0.38).toFixed(3)})`);
        bg.addColorStop(1, "rgba(10, 16, 28, 0)");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      }

      // Volumetric ink smoke erupting from subject
      const { smokes, ravens, feathers } = session.particles;
      for (const sm of smokes) {
        const t = clamp01((p - sm.delay) / 0.72);
        if (t <= 0 || t >= 1) continue;
        const size = lerp(sm.startSize, sm.startSize + sm.grow, easeOutCubic(t));
        const alpha = Math.sin(t * Math.PI) * sm.maxAlpha;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(sm.x + sm.vx * t * 1.4, sm.y + sm.vy * t * 1.4);
        ctx.rotate(sm.rot + sm.rotSpd * t);
        ctx.drawImage(sprites.darkSmoke, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      // Articulated flying raven swarm with 3D perspective depth
      const frames = sprites.ravenFrames;
      for (const r of ravens) {
        const localT = clamp01((p - r.delay) / (1.0 - r.delay));
        if (localT <= 0) continue;
        const dt = localT * (session.durationMs / 1000);
        const x = r.x + r.vx * dt + Math.sin(dt * 3 + r.flapOffset) * 28;
        const y = r.y + r.vy * dt + Math.cos(dt * 2.5 + r.flapOffset) * 18;
        const size = r.startSize * (1 + easeInCubic(localT) * r.depthRate * (r.isHero ? 3.1 : 1.5));
        const fadeIn = smoothstep(0.0, 0.08, localT);
        const fadeOut = 1 - smoothstep(0.76, 1.0, localT);
        const alpha = fadeIn * fadeOut * (r.isHero ? 0.96 : 0.88);
        if (alpha <= 0.01) continue;

        const fi = Math.floor((elapsedSec * r.flapSpeed + r.flapOffset) % frames.length);
        const angle = Math.atan2(r.vy, r.vx) + Math.PI * 0.5 + Math.sin(dt * 2) * r.turn;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(angle);
        // Subtle foreground depth blur for hero lens flybys
        if (r.isHero && localT > 0.35 && "filter" in ctx) {
          ctx.filter = `blur(${((localT - 0.35) * 6).toFixed(1)}px)`;
        }
        ctx.drawImage(frames[fi], -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      // Tumbling feathers
      for (const f of feathers) {
        const t = clamp01((p - f.delay) / 0.86);
        if (t <= 0) continue;
        const dt = t * 2.4;
        const x = f.x + f.vx * dt + Math.sin(dt * f.swayFreq + f.phase) * f.swayAmp;
        const y = f.y + f.vy * dt + dt * dt * 115;
        const alpha = smoothstep(0.0, 0.1, t) * (1 - smoothstep(0.72, 1.0, t)) * f.alpha;
        if (alpha <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x, y);
        ctx.rotate(f.rot + f.rotSpd * dt);
        ctx.drawImage(sprites.feather, -f.size * 0.5, -f.size * 0.2, f.size, f.size * 0.4);
        ctx.restore();
      }

      // Keep 2 slow lingering feathers in final hold frame
      if (p > 0.8) {
        const tailAlpha = smoothstep(0.8, 0.95, p) * 0.55;
        for (let i = 0; i < 3; i++) {
          const fx = w * (0.28 + i * 0.22) + Math.sin(elapsedSec * 1.4 + i) * 32;
          const fy = ((elapsedSec * 42 + i * 180) % (h + 80)) - 40;
          ctx.save();
          ctx.globalAlpha = tailAlpha;
          ctx.translate(fx, fy);
          ctx.rotate(Math.sin(elapsedSec * 1.8 + i) * 0.6);
          ctx.drawImage(sprites.feather, -16, -6, 32, 12);
          ctx.restore();
        }
      }

      // Quick dark-flash impact beat at ignition
      if (p > 0.14 && p < 0.28) {
        const flash = Math.sin(((p - 0.14) / 0.14) * Math.PI) * 0.24;
        ctx.fillStyle = `rgba(180,208,248,${flash})`;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
      drawGrainAndVignette(ctx, w, h, 0.28 + p * 0.2, 0.22 + anticipation * 0.52, "4,7,14");
    }

    function renderAsh(ctx, source, w, h, p) {
      const wipeProg = easeInOutCubic(smoothstep(0.10, 0.78, p));
      const wipeX = lerp(w * 0.14, w * 0.98, wipeProg);

      drawBackdrop(
        ctx, w, h,
        segmenter.hasCleanPlate() ? p * 0.28 : smoothstep(0.05, 0.92, p) * 0.86,
        segmenter.hasCleanPlate() ? 0 : p * 10
      );

      // Subject eroding left-to-right
      if (wipeProg < 0.99) {
        const sub = buildSubjectCutout(source, w, h, 1 - smoothstep(0.76, 0.95, p), wipeX);
        ctx.save();
        if ("filter" in ctx) {
          ctx.filter = `sepia(${(p * 0.45).toFixed(2)}) contrast(${(1 + p * 0.18).toFixed(2)}) brightness(${(1 - p * 0.15).toFixed(2)})`;
        }
        ctx.drawImage(sub.canvas, 0, 0, w, h);
        ctx.restore();

        // Glowing ember edge line tightly feathered around subject silhouette
        if (wipeProg > 0.04 && wipeProg < 0.96) {
          const sctx = fxLayer.ctx;
          sctx.save();
          sctx.clearRect(0, 0, w, h);
          const eg = sctx.createLinearGradient(wipeX - 34, 0, wipeX + 26, 0);
          eg.addColorStop(0, "rgba(249,115,22,0)");
          eg.addColorStop(0.52, `rgba(255,176,82,${0.72 * (1 - p * 0.3)})`);
          eg.addColorStop(1, "rgba(249,115,22,0)");
          sctx.fillStyle = eg;
          sctx.fillRect(wipeX - 34, 0, 60, h);
          sctx.globalCompositeOperation = "destination-in";
          sctx.drawImage(maskScaled.c, 0, 0, w, h);
          sctx.restore();

          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          ctx.drawImage(fxLayer.c, 0, 0, w, h);
          ctx.restore();
        }
      }

      // Curling ash & glowing ember particles
      const { particles } = session.particles;
      for (const pt of particles) {
        const t = clamp01((p - pt.delay) / 0.56);
        if (t <= 0) continue;
        const dt = t * 1.9;
        const x = pt.x + pt.vx * dt;
        const y = pt.y + pt.vy * dt + Math.sin(dt * 3.8 + pt.curlPhase) * pt.curlAmp;
        const alpha = smoothstep(0.0, 0.12, t) * (1 - smoothstep(0.62, 1.0, t));
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        if (pt.hot && t < 0.58) {
          ctx.globalCompositeOperation = "lighter";
          const gs = pt.size * 4.2;
          ctx.drawImage(sprites.emberGlow, x - gs * 0.5, y - gs * 0.5, gs, gs);
        } else {
          ctx.fillStyle = `rgb(${pt.shade},${pt.shade - 4},${pt.shade - 8})`;
          ctx.translate(x, y);
          ctx.rotate(dt * 2.5 + pt.curlPhase);
          ctx.fillRect(-pt.size * 0.5, -pt.size * 0.35, pt.size, pt.size * 0.7);
        }
        ctx.restore();
      }

      drawGrainAndVignette(ctx, w, h, 0.24, 0.28 + p * 0.36, "20,10,5");
    }

    function renderPortal(ctx, source, w, h, p, elapsedSec) {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxR = Math.min(w, h) * 0.38;

      const openT = easeOutCubic(smoothstep(0.0, 0.28, p));
      const closeT = easeInCubic(smoothstep(0.72, 0.96, p));
      const radius = maxR * openT * (1 - closeT);

      // Background room stays dark & moody (or empty clean plate!)
      drawBackdrop(
        ctx, w, h,
        segmenter.hasCleanPlate() ? smoothstep(0.0, 0.4, p) * 0.32 : smoothstep(0.0, 0.5, p) * 0.72,
        segmenter.hasCleanPlate() ? 0 : smoothstep(0.0, 0.5, p) * 6
      );

      // Portal interior starry indigo void
      if (radius > 2) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        const vg = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
        vg.addColorStop(0, "#05040b");
        vg.addColorStop(0.75, "#150e1c");
        vg.addColorStop(1, "#3b1d0c");
        ctx.fillStyle = vg;
        ctx.fill();
        ctx.clip();

        // Pull user swirling inward into portal
        const shrink = 1 - easeInCubic(smoothstep(0.24, 0.76, p));
        if (shrink > 0.02) {
          ctx.translate(cx, cy);
          ctx.rotate(easeInCubic(smoothstep(0.22, 0.78, p)) * 1.45);
          ctx.scale(shrink, shrink);
          ctx.translate(-cx, -cy);
          ctx.globalAlpha = clamp01(shrink * 1.3);
          drawCover(ctx, source, w, h);
        }
        ctx.restore();

        // Glowing molten rim
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = "rgba(255, 190, 92, 0.95)";
        ctx.lineWidth = Math.max(2, 6 * (1 - closeT * 0.5));
        ctx.shadowColor = "#f97316";
        ctx.shadowBlur = 26;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        // Tangential sparks orbiting the sling-ring
        const { sparks } = session.particles;
        for (const sp of sparks) {
          const ang = sp.angle + elapsedSec * sp.speed;
          const rr = radius + sp.radialOffset;
          const x = cx + Math.cos(ang) * rr;
          const y = cy + Math.sin(ang) * rr;
          const tang = ang + Math.PI * 0.5 * (sp.speed > 0 ? 1 : -1);
          const lx = Math.cos(tang) * sp.len * (0.6 + 0.5 * Math.sin(elapsedSec * 9 + sp.phase * 10));
          const ly = Math.sin(tang) * sp.len * (0.6 + 0.5 * Math.sin(elapsedSec * 9 + sp.phase * 10));
          ctx.strokeStyle = sp.hot ? "rgba(255,232,165,0.92)" : "rgba(249,115,22,0.85)";
          ctx.lineWidth = sp.hot ? 2.1 : 1.4;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - lx, y - ly);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Snap-shut flash ring
      if (p > 0.9 && p < 1.0) {
        const ft = (p - 0.9) / 0.1;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const fg = ctx.createRadialGradient(cx, cy, 0, cx, cy, lerp(8, 120, easeOutCubic(ft)));
        fg.addColorStop(0, `rgba(255,244,200,${(1 - ft) * 0.9})`);
        fg.addColorStop(1, "rgba(249,115,22,0)");
        ctx.fillStyle = fg;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      drawGrainAndVignette(ctx, w, h, 0.18, 0.35, "18,8,4");
    }

    function renderSmoke(ctx, source, w, h, p) {
      const smokeBlanket = smoothstep(0.06, 0.24, p);
      const disappear = p > 0.26;
      const shake = p < 0.22 ? (1 - p / 0.22) * 16 : 0;

      ctx.save();
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake * 0.7);

      if (!disappear) {
        drawCover(ctx, source, w, h);
      } else {
        drawBackdrop(
          ctx, w, h,
          segmenter.hasCleanPlate() ? 0.08 : 0.78,
          segmenter.hasCleanPlate() ? 0 : 8
        );
      }

      // Quick warm-white ninja bomb flash
      if (p < 0.16) {
        const flash = (1 - p / 0.16) * 0.78;
        ctx.fillStyle = `rgba(235, 240, 248, ${flash})`;
        ctx.fillRect(0, 0, w, h);
      }

      // Billowing smoke clouds
      const { puffs } = session.particles;
      for (const pf of puffs) {
        const t = clamp01((p - pf.delay) / 0.86);
        if (t <= 0) continue;
        const size = lerp(pf.startSize, pf.endSize, easeOutCubic(t));
        const inA = smoothstep(0.0, 0.18, t);
        const outA = 1 - smoothstep(0.36, 0.96, t);
        const alpha = inA * outA * pf.peakAlpha;
        if (alpha <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(pf.x + pf.vx * t * 1.15, pf.y + pf.vy * t * 1.15);
        ctx.rotate(pf.rot + pf.rotSpd * t);
        ctx.drawImage(sprites.lightSmoke, -size * 0.5, -size * 0.5, size, size);
        ctx.restore();
      }

      // Subtle atmospheric center haze before clearing
      if (smokeBlanket > 0 && p < 0.45) {
        const haze = smoothstep(0.08, 0.22, p) * (1 - smoothstep(0.28, 0.45, p)) * 0.55;
        ctx.fillStyle = `rgba(195,204,218,${haze})`;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
      drawGrainAndVignette(ctx, w, h, 0.18, 0.26, "10,12,16");
    }

    function renderCRT(ctx, source, w, h, p) {
      ctx.fillStyle = "#040608";
      ctx.fillRect(0, 0, w, h);

      if (p < 0.52) {
        // Glitch + chromatic split + displaced slices
        const intensity = smoothstep(0.0, 0.45, p);
        drawCover(fxLayer.ctx, source, w, h);

        ctx.save();
        ctx.drawImage(fxLayer.c, 0, 0);
        // Horizontal slice jumps
        const slices = 12;
        for (let i = 0; i < slices; i++) {
          if (Math.random() > 0.35 + intensity * 0.55) continue;
          const sy = Math.floor(Math.random() * h);
          const sh = Math.floor(rand(6, 36));
          const ox = (Math.random() - 0.5) * 80 * intensity;
          ctx.drawImage(fxLayer.c, 0, sy, w, sh, ox, sy, w, sh);
        }
        // Cyan/magenta tint wash
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = `rgba(34, 211, 238, ${0.14 * intensity})`;
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = "source-over";
        // Scanlines
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        for (let y = 0; y < h; y += 4) {
          ctx.fillRect(0, y, w, 2);
        }
        ctx.restore();
      } else if (p < 0.84) {
        // Classic vertical squash to glowing horizontal phosphor beam
        const t = (p - 0.52) / 0.32;
        const scaleY = Math.max(0.012, 1 - easeInCubic(t * 1.18));
        const scaleX = t < 0.62 ? 1 : 1 - easeInCubic((t - 0.62) / 0.38) * 0.94;
        const bw = w * scaleX;
        const bh = h * scaleY;
        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        ctx.drawImage(bgLayer.c, -bw * 0.5, -bh * 0.5, bw, bh);

        // Scanline tint over compressed frame
        ctx.fillStyle = `rgba(34, 211, 238, ${smoothstep(0.05, 0.7, t) * 0.28})`;
        ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);

        // Crisp thin horizontal white-cyan phosphor beam intensifying as frame collapses
        const lineAlpha = smoothstep(0.32, 0.82, t);
        if (lineAlpha > 0.02) {
          const lineH = Math.max(3, Math.min(12, bh * 0.32));
          ctx.globalCompositeOperation = "lighter";
          ctx.fillStyle = `rgba(220, 250, 255, ${lineAlpha.toFixed(3)})`;
          ctx.shadowColor = "#22d3ee";
          ctx.shadowBlur = 28;
          ctx.fillRect(-bw * 0.5, -lineH * 0.5, bw, lineH);
        }
        ctx.restore();
      } else {
        // Afterglow dot fading out
        const t = (p - 0.84) / 0.16;
        const dotR = lerp(38, 4, easeOutCubic(t));
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 1 - t;
        ctx.drawImage(sprites.cyanGlow, w * 0.5 - dotR * 2, h * 0.5 - dotR * 2, dotR * 4, dotR * 4);
        ctx.restore();
      }

      drawGrainAndVignette(ctx, w, h, p < 0.6 ? 0.38 : 0.15, 0.42, "2,10,14");
    }

    function renderNoir(ctx, source, w, h, p) {
      ctx.fillStyle = "#040405";
      ctx.fillRect(0, 0, w, h);

      const irisT = easeInOutCubic(smoothstep(0.14, 0.82, p));
      const maxR = Math.hypot(w, h) * 0.58;
      const r = maxR * (1 - irisT);

      if (r > 3) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.46, r, 0, Math.PI * 2);
        ctx.clip();
        if ("filter" in ctx) {
          ctx.filter = "grayscale(1) contrast(1.32) brightness(0.92)";
        }
        drawCover(ctx, source, w, h);
        ctx.restore();

        // Subtle silver projector scratches
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 1;
        for (let i = 0; i < 3; i++) {
          if (Math.random() > 0.5) continue;
          const sx = Math.random() * w;
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx + (Math.random() - 0.5) * 6, h);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Elegant minimal end card
      if (p > 0.72) {
        const ta = smoothstep(0.72, 0.88, p);
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.fillStyle = "#f4f4f5";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const fontSize = Math.max(24, Math.round(Math.min(w, h) * 0.085));
        ctx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`;
        ctx.fillText("FIN.", w * 0.5, h * 0.5);
        ctx.restore();
      }

      drawGrainAndVignette(ctx, w, h, 0.34, 0.45, "0,0,0");
    }

    /**
     * Renders one frame onto ctx. Returns { active, progress, endedNow }.
     */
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

      switch (session.presetId) {
        case "raven": renderRaven(ctx, source, w, h, p, elapsedSec); break;
        case "ash": renderAsh(ctx, source, w, h, p); break;
        case "portal": renderPortal(ctx, source, w, h, p, elapsedSec); break;
        case "smoke": renderSmoke(ctx, source, w, h, p); break;
        case "crt": renderCRT(ctx, source, w, h, p); break;
        case "noir": renderNoir(ctx, source, w, h, p); break;
        default: renderRaven(ctx, source, w, h, p, elapsedSec); break;
      }

      let endedNow = false;
      if (p >= 1 && !session.endedEmitted) {
        session.endedEmitted = true;
        endedNow = true;
      }
      return { active: true, progress: p, endedNow, presetId: session.presetId };
    }

    return {
      segmenter,
      start,
      reset,
      render,
      isActive,
      getState
    };
  }

  ns.vfxEngine = { createEngine };
})();
