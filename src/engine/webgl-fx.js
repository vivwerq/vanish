(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.webglFx) return;

  const VERT_QUAD = `#version 300 es
  in vec2 aPos;
  out vec2 vUv;
  void main() {
    vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
    gl_Position = vec4(aPos, 0.0, 1.0);
  }`;

  // Unified multi-preset cinema post-FX, volumetric noise, refraction & per-pixel dissolve shader.
  // Tuned for WebRTC codecs (clean gradients, restrained grain, bold rim contrast).
  const FRAG_SCENE = `#version 300 es
  precision highp float;

  in vec2 vUv;
  out vec4 outColor;

  uniform sampler2D uLiveTex;
  uniform sampler2D uPlateTex;
  uniform sampler2D uMaskTex;
  uniform float uHasPlate;
  uniform float uHasMask;
  uniform float uProgress;
  uniform float uTime;
  uniform vec2 uRes;
  uniform vec3 uAmbient;
  uniform int uPreset; // 0=raven, 1=ash, 2=portal, 3=smoke, 4=crt, 5=noir

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.06 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  float smoothS(float e0, float e1, float x) {
    float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
    return t * t * (3.0 - 2.0 * t);
  }

  vec3 getBackdrop(vec2 uv, float dim) {
    if (uHasPlate > 0.5) {
      vec3 plate = texture(uPlateTex, uv).rgb;
      return mix(plate, plate * (1.0 - dim * 0.45), dim);
    }
    vec2 c = uv - vec2(0.5, 0.46);
    float r = length(c * vec2(uRes.x / max(1.0, uRes.y), 1.0));
    vec3 amb = mix(vec3(0.04, 0.05, 0.07), uAmbient * 0.22, 0.35);
    return mix(amb, vec3(0.008, 0.009, 0.012), smoothS(0.05, 0.92, r));
  }

  float getGrain(vec2 uv, float strength) {
    return (hash(uv * uRes + fract(uTime * 19.3) * 100.0) - 0.5) * strength;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uRes.x / max(1.0, uRes.y);
    float p = clamp(uProgress, 0.0, 1.0);
    vec2 centered = (uv - 0.5) * vec2(aspect, 1.0);
    float dist = length(centered);
    vec3 col = vec3(0.0);

    if (uPreset == 0) {
      // === RAVEN SWARM: curl-noise ink erosion, cold rim bloom, lens punch ===
      float punch = 1.0 - pow(1.0 - smoothS(0.0, 0.24, p), 4.0);
      float zoom = 1.0 + punch * 0.075;
      float shake = (p > 0.12 && p < 0.42) ? (1.0 - smoothS(0.12, 0.42, p)) * 0.012 : 0.0;
      vec2 j = vec2(sin(uTime * 95.0), cos(uTime * 113.0)) * shake;
      vec2 zUv = clamp((uv - 0.5) / zoom + 0.5 + j, 0.0, 1.0);

      // Brief radial chromatic split on burst ignition
      float ca = (p > 0.11 && p < 0.32) ? sin((p - 0.11) / 0.21 * 3.14159) * 0.014 : 0.0;
      vec3 live;
      live.r = texture(uLiveTex, clamp(zUv + centered * ca, 0.0, 1.0)).r;
      live.g = texture(uLiveTex, zUv).g;
      live.b = texture(uLiveTex, clamp(zUv - centered * ca, 0.0, 1.0)).b;

      // Cool cinematic desaturated color grade
      float luma = dot(live, vec3(0.299, 0.587, 0.114));
      live = mix(live, vec3(luma * 0.90, luma * 0.96, luma * 1.08), punch * 0.72);
      live = mix(live, live * live * 1.18, punch * 0.35);

      // Fluid fBM erosion field radiating from center/subject
      float n = fbm(zUv * vec2(5.4, 3.6) + vec2(0.0, -p * 0.9));
      float mask = uHasMask > 0.5 ? texture(uMaskTex, zUv).r : 1.0;
      float radial = 1.0 - clamp(dist * 0.85, 0.0, 1.0);
      float erodeField = n * 0.65 + (1.0 - radial) * 0.22 + (1.0 - mask) * 0.35;
      float threshold = smoothS(0.08, 0.62, p) * 1.25;
      float keep = smoothS(threshold - 0.06, threshold + 0.06, erodeField);
      float rimEdge = smoothS(0.0, 0.06, abs(erodeField - threshold));

      vec3 bg = getBackdrop(zUv, smoothS(0.08, 0.85, p));
      // Subtle atmospheric moonlight halo behind incoming ravens so dark silhouettes pop
      float halo = sin(smoothS(0.08, 0.92, p) * 3.14159) * (uHasPlate > 0.5 ? 0.16 : 0.34);
      bg += vec3(0.45, 0.54, 0.68) * halo * exp(-dist * dist * 2.8);

      // Soft silver rim glow right along the tearing silhouette edge
      vec3 rimGlow = vec3(0.76, 0.85, 0.98) * (1.0 - rimEdge) * (1.0 - smoothS(0.55, 0.88, p)) * 0.42;
      col = mix(bg, live, keep) + rimGlow;

      // Subtle horizontal anamorphic flash at burst
      if (p > 0.13 && p < 0.26) {
        float ft = sin((p - 0.13) / 0.13 * 3.14159);
        float beam = exp(-pow((uv.y - 0.48) * 14.0, 2.0));
        col += vec3(0.80, 0.88, 1.0) * (beam * 0.26 + 0.09) * ft;
      }

      // Vignette + clean WebRTC-friendly grain
      col *= 1.0 - smoothS(0.32, 1.05, dist) * (0.28 + punch * 0.46);
      col += getGrain(uv, 0.025);

    } else if (uPreset == 1) {
      // === ASH DRIFT: per-pixel fBM burn frontier + heat haze + HDR ember rim ===
      float n = fbm(uv * vec2(8.5, 5.2) + vec2(-p * 0.45, p * 0.25));
      float wave = fbm(uv * vec2(3.2, 6.0) + vec2(2.1, 0.0));
      float field = uv.x * 0.72 + n * 0.32 + (wave - 0.5) * 0.18;
      float front = smoothS(0.04, 0.84, p) * 1.28;

      // Subtle thermal refraction right next to the burning front
      float edgeDist = field - front;
      float heatZone = exp(-edgeDist * edgeDist * 140.0) * step(0.0, edgeDist + 0.06);
      vec2 warpUv = clamp(uv + vec2(sin(uv.y * 42.0 + uTime * 16.0), cos(uv.x * 36.0 + uTime * 12.0)) * heatZone * 0.012, 0.0, 1.0);

      vec3 live = texture(uLiveTex, warpUv).rgb;
      vec3 bg = getBackdrop(uv, smoothS(0.0, 0.75, p) * 0.72);
      float keep = smoothS(-0.025, 0.035, edgeDist);

      // Charring band + incandescent ember edge
      float charBand = smoothS(0.0, 0.09, edgeDist) * (1.0 - smoothS(0.09, 0.20, edgeDist));
      live = mix(live * vec3(0.45, 0.22, 0.10), live, smoothS(0.0, 0.10, edgeDist));
      float emberMask = exp(-pow((edgeDist - 0.012) / 0.024, 2.0)) * (1.0 - smoothS(0.84, 0.96, p));
      float emberNoise = smoothS(0.32, 0.78, fbm(uv * 28.0 + uTime * 1.8));
      vec3 emberColor = mix(vec3(0.98, 0.30, 0.04), vec3(1.0, 0.90, 0.55), emberNoise);

      col = mix(bg, live, keep);
      col += emberColor * emberMask * (0.85 + emberNoise * 1.15);
      col += vec3(1.0, 0.52, 0.14) * charBand * 0.16;

      // Ambient warm ash vignette
      col *= 1.0 - smoothS(0.35, 1.08, dist) * (0.22 + p * 0.36);
      col += getGrain(uv, 0.022);

    } else if (uPreset == 2) {
      // === APERTURE (PORTAL): gravitational swirl + plasma ring + room light spill ===
      float openT = 1.0 - pow(1.0 - smoothS(0.0, 0.24, p), 4.0);
      float closeT = pow(smoothS(0.74, 0.95, p), 3.0);
      float radius = 0.42 * openT * (1.0 - closeT);

      vec2 pc = centered;
      float r = length(pc);
      float ang = atan(pc.y, pc.x);

      // Room background lit warmly by flickering orange portal spill
      float flicker = 0.88 + 0.12 * sin(uTime * 27.0) * sin(uTime * 13.0);
      vec3 bg = getBackdrop(uv, smoothS(0.0, 0.35, p) * 0.65);
      float spill = exp(-max(0.0, r - radius) * 2.8) * openT * (1.0 - closeT) * flicker;
      bg += vec3(0.98, 0.44, 0.10) * spill * 0.42;

      // Swirling interior portal pulling the real live frame into the vortex
      float inside = 1.0 - smoothS(radius - 0.015, radius + 0.010, r);
      vec3 innerCol = vec3(0.02, 0.015, 0.04);
      if (inside > 0.001 && radius > 0.01) {
        float pull = 1.0 - pow(smoothS(0.18, 0.78, p), 2.4);
        float twist = pow(smoothS(0.16, 0.78, p), 2.0) * 3.4 + (1.0 - r / max(0.01, radius)) * smoothS(0.16, 0.6, p) * 1.4;
        float sr = r / max(0.10, pull);
        float sa = ang + twist;
        vec2 sUv = vec2(cos(sa), sin(sa)) * sr / vec2(aspect, 1.0) + 0.5;
        if (sUv.x >= 0.0 && sUv.x <= 1.0 && sUv.y >= 0.0 && sUv.y <= 1.0 && pull > 0.03) {
          vec3 warped = texture(uLiveTex, sUv).rgb;
          innerCol = mix(innerCol, warped, clamp(pull * 1.35, 0.0, 1.0));
        }
        // Subtle inner deep violet-amber rim depth
        innerCol += vec3(0.32, 0.12, 0.03) * pow(r / max(0.01, radius), 4.0) * 0.85;
      }

      // Per-pixel fiery molten plasma ring with HDR bloom
      float plasma = fbm(vec2(ang * 4.5 + uTime * 3.6, r * 26.0 - uTime * 2.2));
      float plasma2 = fbm(vec2(ang * 8.0 - uTime * 5.2, r * 18.0));
      float dRing = r - radius + (plasma - 0.5) * 0.026;
      float core = exp(-dRing * dRing * 4200.0) * step(0.01, radius);
      float corona = exp(-dRing * dRing * 320.0) * (0.45 + plasma2 * 0.85) * step(0.01, radius);
      vec3 ringCol = vec3(1.0, 0.94, 0.74) * core * 1.9 + vec3(1.0, 0.45, 0.06) * corona * flicker * 1.15;

      // Snap-shut shockwave flash
      float snap = 0.0;
      if (p > 0.89 && p < 1.0) {
        float ft = (p - 0.89) / 0.11;
        snap = exp(-r * r * mix(90.0, 5.0, ft)) * (1.0 - ft);
      }

      col = mix(bg, innerCol, inside) + ringCol + vec3(1.0, 0.86, 0.55) * snap * 1.4;
      col *= 1.0 - smoothS(0.45, 1.15, dist) * 0.28;

    } else if (uPreset == 3) {
      // === SMOKE SCREEN: real volumetric advected fBM clouds + directional lighting ===
      float flash = p < 0.14 ? pow(1.0 - p / 0.14, 2.2) : 0.0;
      vec3 base = p < 0.24 ? texture(uLiveTex, uv).rgb : getBackdrop(uv, uHasPlate > 0.5 ? 0.10 : 0.55);

      // Multi-octave swirling turbulence expanding radially from center
      float expand = 1.0 - pow(1.0 - smoothS(0.03, 0.65, p), 3.0);
      vec2 flowUv = uv * vec2(3.6, 2.4) - vec2(centered.x * 0.6, centered.y * 0.4) * expand;
      float s1 = fbm(flowUv + vec2(uTime * 0.22, -uTime * 0.34));
      float s2 = fbm(flowUv * 1.9 - vec2(uTime * 0.16, uTime * 0.25) + s1 * 1.1);
      float densityEnv = smoothS(0.03, 0.20, p) * (1.0 - smoothS(0.44, 0.96, p));
      float shape = 1.0 - smoothS(0.18 + (1.0 - expand) * 0.10, 0.92 + expand * 0.55, dist);
      float cloud = clamp((s1 * 0.55 + s2 * 0.65) * densityEnv * (0.45 + shape * 1.15), 0.0, 1.0);

      // Directional top-left key lighting vs cool shadowed underbelly
      float lightVal = fbm(flowUv + vec2(-0.18, -0.22) + vec2(uTime * 0.22, -uTime * 0.34));
      float shade = clamp(0.42 + (lightVal - s1) * 2.2, 0.0, 1.0);
      vec3 smokeDark = mix(vec3(0.09, 0.10, 0.13), uAmbient * 0.35, 0.25);
      vec3 smokeLight = mix(vec3(0.76, 0.79, 0.84), uAmbient * 1.05 + vec3(0.28), 0.30);
      vec3 smokeCol = mix(smokeDark, smokeLight, shade);

      col = mix(base, smokeCol, smoothS(0.08, 0.78, cloud));
      col = mix(col, vec3(0.96, 0.97, 1.0), flash * 0.88);
      col *= 1.0 - smoothS(0.42, 1.12, dist) * 0.22;

    } else if (uPreset == 4) {
      // === CRT OFF: barrel curvature + RGB separation + HDR phosphor beam ===
      vec2 barrel = (uv - 0.5);
      float r2 = dot(barrel, barrel);
      vec2 bUv = barrel * (1.0 + r2 * 0.22) + 0.5;

      if (p < 0.50) {
        float inten = smoothS(0.0, 0.46, p);
        float rowId = floor(bUv.y * 44.0);
        float tearGate = step(0.84 - inten * 0.28, hash(vec2(rowId, floor(uTime * 24.0))));
        float tearX = (hash(vec2(rowId, floor(uTime * 31.0))) - 0.5) * 0.18 * inten * tearGate;
        float ca = (0.004 + inten * 0.022) * (0.6 + 0.4 * sin(uTime * 60.0));
        vec2 gUv = vec2(bUv.x + tearX, bUv.y);
        if (gUv.x < 0.0 || gUv.x > 1.0 || gUv.y < 0.0 || gUv.y > 1.0) {
          col = vec3(0.01);
        } else {
          col.r = texture(uLiveTex, clamp(gUv + vec2(ca, 0.0), 0.0, 1.0)).r;
          col.g = texture(uLiveTex, gUv).g;
          col.b = texture(uLiveTex, clamp(gUv - vec2(ca, 0.0), 0.0, 1.0)).b;
        }
        // Subtle rolling scanline interference
        float scan = 0.84 + 0.16 * sin(uv.y * uRes.y * 1.45);
        float roll = smoothS(0.0, 0.08, abs(fract(uv.y - uTime * 0.55) - 0.5));
        col *= scan * (0.86 + 0.14 * roll);
        col += vec3(0.05, 0.22, 0.26) * tearGate * inten * 0.35;
      } else if (p < 0.84) {
        float t = (p - 0.50) / 0.34;
        float sy = max(0.008, 1.0 - pow(min(1.0, t * 1.15), 3.0));
        float sx = t < 0.62 ? 1.0 : max(0.015, 1.0 - pow((t - 0.62) / 0.38, 3.0) * 0.96);
        vec2 cUv = vec2((uv.x - 0.5) / sx + 0.5, (uv.y - 0.5) / sy + 0.5);
        float inBox = step(0.0, cUv.x) * step(cUv.x, 1.0) * step(0.0, cUv.y) * step(cUv.y, 1.0);
        vec3 framed = texture(uLiveTex, clamp(cUv, 0.0, 1.0)).rgb;
        float lineGlow = exp(-abs(uv.y - 0.5) * mix(16.0, 140.0, smoothS(0.2, 0.9, t))) *
          step(abs(uv.x - 0.5), sx * 0.52);
        col = framed * inBox * (1.0 - smoothS(0.55, 0.95, t) * 0.65);
        col += mix(vec3(0.18, 0.86, 1.0), vec3(0.95, 1.0, 1.0), smoothS(0.35, 0.9, t)) * lineGlow * (0.45 + t * 1.45);
      } else {
        float t = (p - 0.84) / 0.16;
        float dotGlow = exp(-dist * dist * mix(40.0, 260.0, t)) * (1.0 - t);
        col = vec3(0.75, 0.98, 1.0) * dotGlow * 1.8;
      }

      col *= 1.0 - smoothS(0.5, 1.15, dist) * 0.38;

    } else {
      // === NOIR IRIS: 35mm silver-halide contrast + halation + optical shutter ===
      float irisT = smoothS(0.10, 0.78, p);
      float rad = mix(1.25, 0.0, irisT * irisT * (3.0 - 2.0 * irisT));
      vec2 weave = vec2(sin(uTime * 19.0), cos(uTime * 23.0)) * 0.0025;
      vec2 nUv = clamp(uv + weave, 0.0, 1.0);
      vec3 raw = texture(uLiveTex, nUv).rgb;
      float lum = dot(raw, vec3(0.299, 0.587, 0.114));
      // Filmic S-curve contrast
      float film = smoothS(0.06, 0.94, lum);
      film = pow(film, 1.08);
      vec3 silver = vec3(film * 1.01, film * 1.00, film * 0.97);
      // Soft shutter edge
      float dIris = length((uv - vec2(0.5, 0.46)) * vec2(aspect, 1.0));
      float shutter = 1.0 - smoothS(rad - 0.03, rad + 0.015, dIris);
      col = silver * shutter;
      col += getGrain(uv, 0.045) * max(0.2, shutter);
    }

    outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }`;

  // GPU Point-Sprite Particle Pass (6,000 smooth curl-noise embers/soot in ONE draw call!)
  const VERT_PARTICLES = `#version 300 es
  precision highp float;
  layout(location = 0) in vec4 aSeed; // x=startX, y=startY, z=phase, w=delay
  uniform float uProgress;
  uniform float uTime;
  uniform vec2 uRes;
  uniform int uMode; // 1=ash embers, 0=raven soot

  out float vAlpha;
  out float vHeat;

  void main() {
    float p = uProgress;
    float localT = clamp((p - aSeed.w) / 0.56, 0.0, 1.0);
    if (localT <= 0.0 || localT >= 1.0) {
      gl_Position = vec4(-2.0, -2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vHeat = 0.0;
      return;
    }

    float t = localT * 1.65;
    vec2 pos = aSeed.xy;
    if (uMode == 1) {
      // Curl-drifting ash/embers rising to the right
      pos.x += t * (0.20 + aSeed.z * 0.36);
      pos.y -= t * (0.06 + (1.0 - aSeed.z) * 0.22);
      pos.x += sin(t * 4.5 + aSeed.z * 28.0) * 0.025;
      pos.y += cos(t * 3.8 + aSeed.w * 21.0) * 0.032;
    } else {
      // Radial obsidian soot burst
      vec2 dir = normalize(pos - vec2(0.5, 0.52) + vec2(0.001));
      pos += dir * t * (0.14 + aSeed.z * 0.34);
      pos.y -= t * 0.08;
      pos.x += sin(t * 3.4 + aSeed.z * 32.0) * 0.02;
    }

    gl_Position = vec4(pos.x * 2.0 - 1.0, 1.0 - pos.y * 2.0, 0.0, 1.0);
    float scale = uRes.y / 720.0;
    gl_PointSize = (2.2 + aSeed.z * 5.8) * (1.0 - localT * 0.45) * scale;
    vAlpha = smoothstep(0.0, 0.09, localT) * (1.0 - smoothstep(0.52, 1.0, localT));
    vHeat = uMode == 1 ? (1.0 - smoothstep(0.0, 0.55, localT)) * step(0.45, fract(aSeed.z * 17.3)) : 0.0;
  }`;

  const FRAG_PARTICLES = `#version 300 es
  precision highp float;
  in float vAlpha;
  in float vHeat;
  out vec4 outColor;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d);
    if (r > 0.5) discard;
    float soft = exp(-r * r * 14.0);
    vec3 soot = vec3(0.06, 0.06, 0.08);
    vec3 ember = mix(vec3(0.98, 0.36, 0.05), vec3(1.0, 0.90, 0.55), exp(-r * r * 28.0));
    vec3 col = mix(soot, ember, vHeat);
    outColor = vec4(col, vAlpha * soft * mix(0.62, 0.95, vHeat));
  }`;

  const PRESET_INDEX = { raven: 0, ash: 1, portal: 2, smoke: 3, crt: 4, noir: 5 };
  const PARTICLE_COUNT = 5000;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const msg = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`Shader compile error: ${msg}`);
    }
    return sh;
  }

  function link(gl, vsSrc, fsSrc) {
    const prog = gl.createProgram();
    const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Program link error: ${gl.getProgramInfoLog(prog)}`);
    }
    return prog;
  }

  function makeTex(gl) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return tex;
  }

  function createWebGLRenderer(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance"
    });
    if (!gl) return null;

    let quadProg, partProg;
    try {
      quadProg = link(gl, VERT_QUAD, FRAG_SCENE);
      partProg = link(gl, VERT_PARTICLES, FRAG_PARTICLES);
    } catch (err) {
      console.warn("[VANISH] WebGL2 shader init failed; using Canvas 2D fallback:", err.message);
      return null;
    }

    // Fullscreen quad VAO
    const quadVao = gl.createVertexArray();
    gl.bindVertexArray(quadVao);
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(quadProg, "aPos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    // 5,000 GPU particle seeds (x, y, random phase, delay)
    const partData = new Float32Array(PARTICLE_COUNT * 4);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const x = Math.random();
      const y = Math.random();
      const phase = Math.random();
      const delay = Math.min(0.9, x * 0.68 + Math.random() * 0.22);
      partData[i * 4 + 0] = x;
      partData[i * 4 + 1] = y;
      partData[i * 4 + 2] = phase;
      partData[i * 4 + 3] = delay;
    }
    const partVao = gl.createVertexArray();
    gl.bindVertexArray(partVao);
    const partBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.bufferData(gl.ARRAY_BUFFER, partData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    const liveTex = makeTex(gl);
    const plateTex = makeTex(gl);
    const maskTex = makeTex(gl);

    const u = {
      liveTex: gl.getUniformLocation(quadProg, "uLiveTex"),
      plateTex: gl.getUniformLocation(quadProg, "uPlateTex"),
      maskTex: gl.getUniformLocation(quadProg, "uMaskTex"),
      hasPlate: gl.getUniformLocation(quadProg, "uHasPlate"),
      hasMask: gl.getUniformLocation(quadProg, "uHasMask"),
      progress: gl.getUniformLocation(quadProg, "uProgress"),
      time: gl.getUniformLocation(quadProg, "uTime"),
      res: gl.getUniformLocation(quadProg, "uRes"),
      ambient: gl.getUniformLocation(quadProg, "uAmbient"),
      preset: gl.getUniformLocation(quadProg, "uPreset")
    };
    const pu = {
      progress: gl.getUniformLocation(partProg, "uProgress"),
      time: gl.getUniformLocation(partProg, "uTime"),
      res: gl.getUniformLocation(partProg, "uRes"),
      mode: gl.getUniformLocation(partProg, "uMode")
    };

    function resize(w, h) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    }

    function uploadTex(tex, src) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        return true;
      } catch (_) {
        return false;
      }
    }

    return {
      canvas,
      setPlate(plateCanvas) {
        if (!plateCanvas) return false;
        return uploadTex(plateTex, plateCanvas);
      },
      renderFrame({ presetId, progress, elapsedSec, w, h, liveCanvas, plateCanvas, maskCanvas, ambientRGB }) {
        resize(w, h);
        const pIdx = PRESET_INDEX[presetId] ?? 0;

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, liveTex);
        uploadTex(liveTex, liveCanvas);

        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, plateTex);
        const hasPlate = plateCanvas ? uploadTex(plateTex, plateCanvas) : false;

        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, maskTex);
        const hasMask = maskCanvas ? uploadTex(maskTex, maskCanvas) : false;

        gl.disable(gl.BLEND);
        gl.useProgram(quadProg);
        gl.bindVertexArray(quadVao);
        gl.uniform1i(u.liveTex, 0);
        gl.uniform1i(u.plateTex, 1);
        gl.uniform1i(u.maskTex, 2);
        gl.uniform1f(u.hasPlate, hasPlate ? 1.0 : 0.0);
        gl.uniform1f(u.hasMask, hasMask ? 1.0 : 0.0);
        gl.uniform1f(u.progress, progress);
        gl.uniform1f(u.time, elapsedSec);
        gl.uniform2f(u.res, w, h);
        gl.uniform3f(u.ambient, ambientRGB[0], ambientRGB[1], ambientRGB[2]);
        gl.uniform1i(u.preset, pIdx);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        // GPU particle pass for Raven soot (0) & Ash embers (1)
        if (pIdx === 0 || pIdx === 1) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, pIdx === 1 ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(partProg);
          gl.bindVertexArray(partVao);
          gl.uniform1f(pu.progress, progress);
          gl.uniform1f(pu.time, elapsedSec);
          gl.uniform2f(pu.res, w, h);
          gl.uniform1i(pu.mode, pIdx);
          gl.drawArrays(gl.POINTS, 0, PARTICLE_COUNT);
          gl.disable(gl.BLEND);
        }

        gl.bindVertexArray(null);
        return canvas;
      },
      dispose() {
        gl.deleteTexture(liveTex);
        gl.deleteTexture(plateTex);
        gl.deleteTexture(maskTex);
        gl.deleteBuffer(quadBuf);
        gl.deleteBuffer(partBuf);
        gl.deleteVertexArray(quadVao);
        gl.deleteVertexArray(partVao);
        gl.deleteProgram(quadProg);
        gl.deleteProgram(partProg);
      }
    };
  }

  ns.webglFx = { createWebGLRenderer };
})();
