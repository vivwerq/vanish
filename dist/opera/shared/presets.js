(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.presets) return;

  const PRESETS = [
    {
      id: "raven",
      name: "Raven Swarm",
      shortName: "Ravens",
      tagline: "Dissolve into articulated crows, feathers & ink smoke",
      accent: "#94a3b8",
      bg: "radial-gradient(ellipse at 50% 110%, #2d384c 0%, #10141c 58%, #07090d 100%)",
      glyph: "🦅",
      symbol: "✦",
      durationMs: 3200
    },
    {
      id: "ash",
      name: "Ash Drift",
      shortName: "Ash",
      tagline: "Disintegrate sideways into glowing charcoal embers",
      accent: "#f59e0b",
      bg: "radial-gradient(ellipse at 62% 108%, #4d2c19 0%, #1a1210 58%, #080708 100%)",
      glyph: "🔥",
      symbol: "⁖",
      durationMs: 3400
    },
    {
      id: "portal",
      name: "Spark Portal",
      shortName: "Portal",
      tagline: "Golden sling-ring aperture pulls you into the void",
      accent: "#fb923c",
      bg: "radial-gradient(circle at 50% 52%, #131118 28%, #59280e 50%, #09080c 72%)",
      glyph: "◎",
      symbol: "◎",
      durationMs: 3100
    },
    {
      id: "smoke",
      name: "Smoke Bomb",
      shortName: "Smoke",
      tagline: "Billowing ninja smoke screen reveals an empty room",
      accent: "#a3b1c6",
      bg: "radial-gradient(ellipse at 50% 80%, #46515e 0%, #171c22 60%, #080a0d 100%)",
      glyph: "☁",
      symbol: "◈",
      durationMs: 2900
    },
    {
      id: "crt",
      name: "Signal Lost",
      shortName: "CRT",
      tagline: "Chromatic glitch, analog scanlines & phosphor collapse",
      accent: "#22d3ee",
      bg: "radial-gradient(ellipse at 50% 50%, #113440 0%, #0d161b 60%, #050709 100%)",
      glyph: "▤",
      symbol: "▦",
      durationMs: 2700
    },
    {
      id: "noir",
      name: "Noir Curtain",
      shortName: "Noir",
      tagline: "Classic monochrome iris-out with film grain & title card",
      accent: "#e5e7eb",
      bg: "radial-gradient(circle at 50% 48%, #474a52 0%, #181a1f 48%, #040405 78%)",
      glyph: "◉",
      symbol: "◉",
      durationMs: 3100
    }
  ];

  const PRESET_MAP = Object.fromEntries(PRESETS.map((p) => [p.id, p]));

  ns.presets = Object.freeze({
    list: PRESETS,
    byId: PRESET_MAP,
    get(id) {
      return PRESET_MAP[id] || PRESET_MAP.raven;
    }
  });
})();
