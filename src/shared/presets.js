(() => {
  "use strict";

  const ns = (globalThis.__VANISH_MODULES__ = globalThis.__VANISH_MODULES__ || {});
  if (ns.presets) return;

  const PRESETS = [
    {
      id: "raven",
      name: "Raven Swarm",
      shortName: "Ravens",
      tagline: "Silhouette dissolves into birds, feathers, and dark haze",
      durationMs: 3200
    },
    {
      id: "ash",
      name: "Ash Drift",
      shortName: "Ash",
      tagline: "Directional erosion into drifting charcoal and ember flecks",
      durationMs: 3400
    },
    {
      id: "portal",
      name: "Aperture",
      shortName: "Portal",
      tagline: "Rotating spark ring closes around the frame center",
      durationMs: 3100
    },
    {
      id: "smoke",
      name: "Smoke Screen",
      shortName: "Smoke",
      tagline: "Expanding haze clears to reveal the empty room",
      durationMs: 2900
    },
    {
      id: "crt",
      name: "CRT Off",
      shortName: "CRT",
      tagline: "Scanline distortion collapsing to a horizontal beam",
      durationMs: 2700
    },
    {
      id: "noir",
      name: "Iris Out",
      shortName: "Noir",
      tagline: "Monochrome aperture close with end card",
      durationMs: 3100
    }
  ];

  const PRESET_MAP = Object.fromEntries(PRESETS.map((p) => [p.id, p]));

  // Minimal 1.5px stroke monochrome SVG icon paths (24x24 viewBox)
  const ICON_PATHS = {
    raven: [
      "M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z",
      "M16 8 2 22",
      "M17.5 15H9"
    ],
    ash: [
      "M12 3v1",
      "M17 6l-1 1",
      "M6 10l2 1",
      "M15 11l3-1",
      "M9 16l-2 2",
      "M16 17l2 2",
      "M12 13l1-1",
      "M4 20h1",
      "M19 4h1"
    ],
    portal: [
      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
      "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z"
    ],
    smoke: [
      "M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"
    ],
    crt: [
      "M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Z",
      "M2 12h20"
    ],
    noir: [
      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
      "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
    ],
    play: ["M6 4l14 8-14 8V4z"],
    reset: ["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5"],
    camera: ["M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z", "M12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
    frame: ["M3 3h6v6H3z", "M15 3h6v6h-6z", "M3 15h6v6H3z", "M15 15h6v6h-6z"],
    audio: ["M11 5 6 9H2v6h4l5 4V5z", "M15.54 8.46a5 5 0 0 1 0 7.07", "M19.07 4.93a10 10 0 0 1 0 14.14"],
    arrowUpRight: ["M7 17 17 7", "M7 7h10v10"],
    sliders: ["M4 21v-7", "M4 10V3", "M12 21v-9", "M12 8V3", "M20 21v-5", "M20 12V3", "M2 14h4", "M10 8h4", "M18 16h4"]
  };

  function createIcon(id, size = 14) {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.6");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const paths = ICON_PATHS[id] || ICON_PATHS.portal;
    for (const d of paths) {
      const p = document.createElementNS(svgNS, "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    }
    return svg;
  }

  ns.presets = Object.freeze({
    list: PRESETS,
    byId: PRESET_MAP,
    get(id) {
      return PRESET_MAP[id] || PRESET_MAP.raven;
    },
    createIcon
  });
})();
