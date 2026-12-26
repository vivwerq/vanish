(() => {
  "use strict";

  // Optional local VP9-alpha (.webm) VFX overlay slot loader.
  // When a pre-rendered Blender/After Effects overlay exists in assets/overlays/<preset>.webm
  // (listed in globalThis.__VANISH_AVAILABLE_OVERLAYS__), VANISH composites it cleanly on top
  // of the WebGL2 shader stage with zero remote URLs and zero 404 requests.
  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.overlays) return;

  const videos = new Map();

  function getAvailableSet() {
    const arr = globalThis.__VANISH_AVAILABLE_OVERLAYS__;
    return new Set(Array.isArray(arr) ? arr : []);
  }

  function resolveOverlayUrl(presetId) {
    const api = globalThis.browser ?? globalThis.chrome;
    const rel = `assets/overlays/${presetId}.webm`;
    if (api?.runtime?.getURL) return api.runtime.getURL(rel);
    return null;
  }

  function getOverlayVideo(presetId) {
    if (!getAvailableSet().has(presetId)) return null;
    if (videos.has(presetId)) return videos.get(presetId);
    const url = resolveOverlayUrl(presetId);
    if (!url) return null;
    const v = document.createElement("video");
    v.src = url;
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    videos.set(presetId, v);
    return v;
  }

  ns.overlays = {
    has(presetId) {
      return getAvailableSet().has(presetId) && Boolean(resolveOverlayUrl(presetId));
    },
    drawAt(ctx, presetId, progress, w, h) {
      const v = getOverlayVideo(presetId);
      if (!v || v.readyState < 2 || !v.duration || !Number.isFinite(v.duration)) return false;
      const target = Math.max(0, Math.min(v.duration - 0.02, progress * v.duration));
      if (Math.abs(v.currentTime - target) > 0.05) {
        try { v.currentTime = target; } catch (_) {}
      }
      try {
        ctx.drawImage(v, 0, 0, w, h);
        return true;
      } catch (_) {
        return false;
      }
    }
  };
})();
