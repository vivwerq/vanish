#!/usr/bin/env python3
"""
Generates crisp, supersampled vector-style icons and store promo graphics for VANISH.
Outputs:
  - src/icons/icon.svg
  - src/icons/icon16.png, icon32.png, icon48.png, icon128.png
  - store-assets/promo-440x280.png   (Chrome Web Store small promo tile)
  - store-assets/hero-1280x800.png   (Store listing hero graphic)
"""
from __future__ import annotations

import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
ICON_DIR = ROOT / "src" / "icons"
STORE_DIR = ROOT / "store-assets"
ICON_DIR.mkdir(parents=True, exist_ok=True)
STORE_DIR.mkdir(parents=True, exist_ok=True)


def write_svg() -> None:
    svg = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" fill="none">
  <defs>
    <radialGradient id="bgGlow" cx="50%" cy="62%" r="60%">
      <stop offset="0%" stop-color="#2c3547"/>
      <stop offset="55%" stop-color="#11151e"/>
      <stop offset="100%" stop-color="#07080c"/>
    </radialGradient>
    <linearGradient id="wingMetal" x1="16" y1="24" x2="112" y2="104" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#f8fafc"/>
      <stop offset="48%" stop-color="#d8dee9"/>
      <stop offset="100%" stop-color="#8b97aa"/>
    </linearGradient>
    <linearGradient id="accentGlow" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#93c5fd" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#a78bfa" stop-opacity="0.1"/>
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#bgGlow)"/>
  <rect x="4.75" y="4.75" width="118.5" height="118.5" rx="27.25" stroke="url(#accentGlow)" stroke-width="1.5"/>
  <!-- Stylized razor-wing V mark -->
  <path d="M22 30 L42 30 L64 82 L88 28 L104 28 L94 45 L82 45 L64 98 L45 55 L34 45 Z" fill="url(#wingMetal)"/>
  <!-- Feather dissolution shards bursting upper-right -->
  <path d="M97 23 L109 18 L102 29 Z" fill="#e2e8f0" opacity="0.92"/>
  <path d="M105 34 L116 31 L109 41 Z" fill="#cbd5e1" opacity="0.72"/>
  <path d="M102 47 L110 45 L106 53 Z" fill="#94a3b8" opacity="0.55"/>
  <path d="M89 19 L95 14 L93 22 Z" fill="#e2e8f0" opacity="0.75"/>
</svg>
"""
    (ICON_DIR / "icon.svg").write_text(svg, encoding="utf-8")


def lerp_color(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    t = max(0.0, min(1.0, t))
    return (
        int(a[0] + (b[0] - a[0]) * t),
        int(a[1] + (b[1] - a[1]) * t),
        int(a[2] + (b[2] - a[2]) * t),
    )


def render_radial_bg(size: int, center: tuple[float, float], radius: float,
                     inner: tuple[int, int, int], mid: tuple[int, int, int],
                     outer: tuple[int, int, int]) -> Image.Image:
    w = h = size
    cx, cy = center
    img = Image.new("RGBA", (w, h), (*outer, 255))
    px = img.load()
    for y in range(h):
        dy = (y - cy) / radius
        for x in range(w):
            dx = (x - cx) / radius
            d = math.sqrt(dx * dx + dy * dy)
            if d < 0.55:
                c = lerp_color(inner, mid, d / 0.55)
            else:
                c = lerp_color(mid, outer, (d - 0.55) / 0.65)
            px[x, y] = (*c, 255)
    return img


def draw_icon_master(size: int = 1024) -> Image.Image:
    s = size / 128.0
    bg = render_radial_bg(
        size,
        center=(size * 0.5, size * 0.62),
        radius=size * 0.68,
        inner=(48, 59, 80),
        mid=(17, 21, 31),
        outer=(7, 8, 12),
    )

    # Rounded square mask
    mask = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(mask)
    pad = round(4 * s)
    md.rounded_rectangle([pad, pad, size - pad, size - pad], radius=round(28 * s), fill=255)

    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.paste(bg, (0, 0), mask)

    # Subtle ambient cyan-indigo glow behind wing
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([26 * s, 30 * s, 102 * s, 106 * s], fill=(125, 165, 235, 38))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=14 * s))
    canvas = Image.alpha_composite(canvas, glow)

    # Crisp inner border
    border = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    bd = ImageDraw.Draw(border)
    bd.rounded_rectangle(
        [pad + round(1 * s), pad + round(1 * s), size - pad - round(1 * s), size - pad - round(1 * s)],
        radius=round(27 * s),
        outline=(175, 198, 235, 65),
        width=max(2, round(1.8 * s)),
    )
    canvas = Image.alpha_composite(canvas, border)

    # Subtle dark shadow under V mark
    v_poly = [
        (22 * s, 30 * s),
        (43 * s, 30 * s),
        (64 * s, 81 * s),
        (88 * s, 28 * s),
        (105 * s, 28 * s),
        (95 * s, 43 * s),
        (83 * s, 43 * s),
        (64 * s, 98 * s),
        (44 * s, 54 * s),
        (33 * s, 44 * s),
    ]
    shards = [
        ([(96 * s, 22 * s), (110 * s, 16 * s), (102 * s, 29 * s)], 240),
        ([(104 * s, 33 * s), (116 * s, 30 * s), (108 * s, 41 * s)], 190),
        ([(101 * s, 47 * s), (110 * s, 45 * s), (106 * s, 54 * s)], 145),
        ([(88 * s, 19 * s), (95 * s, 13 * s), (93 * s, 22 * s)], 205),
    ]

    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.polygon([(x, y + 3 * s) for (x, y) in v_poly], fill=(0, 0, 0, 175))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=4 * s))
    canvas = Image.alpha_composite(canvas, shadow)

    # Metallic gradient fill for the razor-wing V
    v_mask = Image.new("L", (size, size), 0)
    vd = ImageDraw.Draw(v_mask)
    vd.polygon(v_poly, fill=255)
    for poly, alpha in shards:
        vd.polygon(poly, fill=alpha)

    grad = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gpx = grad.load()
    for y in range(size):
        ty = y / size
        for x in range(size):
            tx = x / size
            t = 0.55 * ty + 0.45 * tx
            if t < 0.48:
                c = lerp_color((250, 252, 255), (218, 226, 238), t / 0.48)
            else:
                c = lerp_color((218, 226, 238), (138, 152, 176), (t - 0.48) / 0.52)
            gpx[x, y] = (*c, 255)
    grad.putalpha(v_mask)
    canvas = Image.alpha_composite(canvas, grad)

    return canvas


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    ]
    for path in candidates:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def draw_raven_silhouette(draw: ImageDraw.ImageDraw, cx: float, cy: float, size: float,
                          flap: float, angle: float, fill: tuple[int, int, int, int]) -> None:
    """Draws an asymmetric stylized flying raven silhouette."""
    def rot(px: float, py: float) -> tuple[float, float]:
        ca, sa = math.cos(angle), math.sin(angle)
        return (cx + px * ca - py * sa, cy + px * sa + py * ca)

    wl = size * 1.45
    wy = -flap * size * 0.85
    pts = [
        rot(0, -size * 0.16),                      # head/neck
        rot(size * 0.22, -size * 0.08),            # beak tip
        rot(size * 0.18, size * 0.06),             # throat
        rot(wl * 0.55, wy * 0.7 - size * 0.04),    # right wing inner
        rot(wl, wy - size * 0.24),                 # right wing tip
        rot(wl * 0.82, wy + size * 0.14),          # right trailing tip
        rot(size * 0.25, size * 0.22),             # body right
        rot(size * 0.12, size * 0.58),             # tail right
        rot(-size * 0.12, size * 0.58),            # tail left
        rot(-size * 0.25, size * 0.22),            # body left
        rot(-wl * 0.82, wy + size * 0.14),         # left trailing tip
        rot(-wl, wy - size * 0.24),                # left wing tip
        rot(-wl * 0.55, wy * 0.7 - size * 0.04),   # left wing inner
        rot(-size * 0.18, size * 0.06),            # left shoulder
    ]
    draw.polygon(pts, fill=fill)


def render_banner(w: int, h: int, title: str, subtitle: str, out_path: Path) -> None:
    img = Image.new("RGBA", (w, h), (7, 9, 13, 255))
    # Horizontal atmospheric glow
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([w * 0.36, -h * 0.15, w * 1.08, h * 1.25], fill=(48, 63, 92, 110))
    gd.ellipse([-w * 0.1, h * 0.5, w * 0.55, h * 1.35], fill=(95, 76, 130, 52))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=min(w, h) * 0.2))
    img = Image.alpha_composite(img, glow)

    # Burst of ravens sweeping across the right half
    swarm = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sd = ImageDraw.Draw(swarm)
    rng_pts = [
        (0.62, 0.44, 0.055, 0.85, -0.35, 210),
        (0.71, 0.30, 0.042, -0.45, -0.5, 195),
        (0.77, 0.54, 0.068, 0.2, -0.25, 235),
        (0.84, 0.22, 0.032, 0.9, -0.42, 155),
        (0.88, 0.41, 0.092, -0.6, -0.18, 240),
        (0.67, 0.66, 0.036, 0.5, -0.55, 165),
        (0.93, 0.64, 0.048, 0.72, -0.3, 185),
        (0.55, 0.58, 0.024, -0.3, -0.65, 130),
        (0.75, 0.74, 0.028, 0.35, -0.4, 145),
        (0.60, 0.25, 0.022, 0.6, -0.35, 125),
        (0.95, 0.28, 0.038, -0.75, -0.22, 160),
        (0.50, 0.39, 0.018, 0.15, -0.5, 105),
    ]
    base_scale = min(w, h)
    for rx, ry, rs, flap, ang, alpha in rng_pts:
        draw_raven_silhouette(sd, rx * w, ry * h, rs * base_scale, flap, ang, (14, 18, 26, alpha))
    # Bright rim outline layer underneath for depth against dark background
    rim = swarm.filter(ImageFilter.GaussianBlur(radius=base_scale * 0.02))
    rim_tinted = Image.new("RGBA", (w, h), (165, 198, 245, 125))
    rim_mask = rim.split()[3]
    rim_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    rim_layer.paste(rim_tinted, (0, 0), rim_mask)
    img = Image.alpha_composite(img, rim_layer)
    img = Image.alpha_composite(img, swarm)

    # Diagonal tapered feather silhouettes (kept strictly to right half, clear of copy)
    feathers = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    fd = ImageDraw.Draw(feathers)
    for i in range(16):
        fx = w * (0.58 + (i * 0.043) % 0.39)
        fy = h * (0.10 + (i * 0.137) % 0.80)
        flen = base_scale * (0.022 + (i % 4) * 0.010)
        ang = -0.65 + (i % 5) * 0.22
        ca, sa = math.cos(ang), math.sin(ang)
        pts = [
            (fx - flen * ca, fy - flen * sa),
            (fx - flen * 0.18 * sa, fy + flen * 0.18 * ca),
            (fx + flen * ca, fy + flen * sa),
            (fx + flen * 0.14 * sa, fy - flen * 0.14 * ca),
        ]
        alpha = 42 + (i % 4) * 18
        fd.polygon(pts, fill=(195, 210, 232, alpha))
    feathers = feathers.filter(ImageFilter.GaussianBlur(radius=max(0.6, base_scale * 0.0025)))
    img = Image.alpha_composite(img, feathers)

    # Place mini icon + typography
    d = ImageDraw.Draw(img)
    icon_size = round(base_scale * (0.20 if w == 440 else 0.14))
    icon = draw_icon_master(512).resize((icon_size, icon_size), Image.Resampling.LANCZOS)
    mx = round(w * 0.08)
    my = round(h * (0.22 if w == 440 else 0.28))
    img.alpha_composite(icon, (mx, my))

    title_font = load_font(round(base_scale * (0.16 if w == 440 else 0.11)), bold=True)
    sub_font = load_font(round(base_scale * (0.056 if w == 440 else 0.036)), bold=False)
    tag_font = load_font(round(base_scale * (0.042 if w == 440 else 0.025)), bold=True)

    ty = my + icon_size + round(base_scale * 0.06)
    d.text((mx, ty), title, font=title_font, fill=(244, 246, 250, 255))
    d.text((mx + 2, ty + round(base_scale * (0.19 if w == 440 else 0.13))), subtitle, font=sub_font, fill=(166, 178, 198, 255))

    pill_y = h - round(base_scale * (0.16 if w == 440 else 0.18))
    pill_txt = "100% LOCAL  •  NO REMOTE CODE  •  GOOGLE MEET"
    if w == 440:
        pill_txt = "LOCAL VFX  •  6 PRESETS"
    d.text((mx + 2, pill_y), pill_txt, font=tag_font, fill=(141, 203, 155, 225))

    img.convert("RGB").save(out_path, optimize=True)


def main() -> None:
    write_svg()
    master = draw_icon_master(1024)
    for sz in (16, 32, 48, 128):
        out = ICON_DIR / f"icon{sz}.png"
        resized = master.resize((sz, sz), Image.Resampling.LANCZOS)
        resized.save(out, optimize=True)
        print(f"[saved] {out.relative_to(ROOT)}")

    render_banner(
        440, 280,
        "VANISH",
        "Make your exit memorable.",
        STORE_DIR / "promo-440x280.png",
    )
    render_banner(
        1280, 800,
        "VANISH",
        "Cinematic outgoing-camera exits for Google Meet.\n6 VFX presets, person dissolve & hands-free gesture trigger.",
        STORE_DIR / "hero-1280x800.png",
    )
    print("[ok] Store assets generated.")


if __name__ == "__main__":
    main()
