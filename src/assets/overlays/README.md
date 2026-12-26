# Optional VP9-Alpha VFX Overlays

Drop pre-rendered transparent **VP9 `.webm` (with alpha channel)** overlays in this folder to automatically layer photoreal Blender / After Effects simulations on top of VANISH's WebGL2 shader stage:

- `raven.webm`
- `ash.webm`
- `portal.webm`
- `smoke.webm`
- `crt.webm`
- `noir.webm`

Convert any transparent `.mov` (ProRes 4444 / PNG sequence) with FFmpeg:

```bash
ffmpeg -i input.mov -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 1.5M -auto-alt-ref 0 raven.webm
```

Then run `npm run build`. `scripts/build.mjs` automatically detects `.webm` files here and registers them locally (zero remote URLs).
