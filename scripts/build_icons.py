#!/usr/bin/env python3
"""Generate home-screen icons per festival (monogram in the festival's own colours) and the app icon.

Writes app/icons/<id>-{180,192,512}.png and <id>-maskable-512.png for each festivals/<id>/config.json,
plus the same set for 'app' from the owner's artwork in assets/app-icon.png (square, full-bleed; the phone rounds it).
Requires Pillow. Run after changing a festival's colours or monogram, or the artwork.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "app" / "icons"
FONT_CANDIDATES = [
    "/usr/share/fonts/opentype/inter/Inter-Black.otf",
    "/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf",
    "/usr/share/fonts/opentype/inter/Inter-Bold.otf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/Library/Fonts/Arial Bold.ttf",
]


def font(size: int) -> ImageFont.FreeTypeFont:
    for path in FONT_CANDIDATES:
        if Path(path).exists():
            return ImageFont.truetype(path, size)
    sys.exit("Ingen fed skrifttype fundet – tilføj en sti i FONT_CANDIDATES")


def hex_rgb(h: str) -> tuple:
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def monogram(size: int, bg: str, fg: str, accent: str, text: str, safe: float) -> Image.Image:
    """Square icon: brand background, monogram centred, accent bar under it.

    safe = share of the canvas the content may use (1.0 normal, 0.62 for maskable icons).
    """
    img = Image.new("RGB", (size, size), hex_rgb(bg))
    d = ImageDraw.Draw(img)
    box = size * safe
    f = font(int(box * (0.42 if len(text) > 1 else 0.6)))
    l, t, r, b = d.textbbox((0, 0), text, font=f)
    w, h = r - l, b - t
    x = (size - w) / 2 - l
    y = (size - h) / 2 - t - box * 0.04
    d.text((x, y), text, font=f, fill=hex_rgb(fg))
    bar_w, bar_h = box * 0.34, max(2, box * 0.045)
    by = (size + h) / 2 + box * 0.06
    d.rectangle([(size - bar_w) / 2, by, (size + bar_w) / 2, by + bar_h], fill=hex_rgb(accent))
    return img


APP_ART = ROOT / "assets" / "app-icon.png"


def app_icon(size: int, safe: float) -> Image.Image:
    """App icon from the artwork. Maskable: the artwork shrunk into the 80 % safe zone, framed by its own edge colours."""
    art = Image.open(APP_ART).convert("RGB")
    if safe >= 1.0:
        return art.resize((size, size), Image.LANCZOS)
    inner = round(size * 0.8)
    pad = (size - inner) // 2
    small = art.resize((inner, inner), Image.LANCZOS)
    # frame: repeat the outermost pixels outwards, then soften, so the background continues without a seam
    px = small.load()
    frame = Image.new("RGB", (size, size))
    fp = frame.load()
    for y in range(size):
        sy = min(max(y - pad, 0), inner - 1)
        for x in range(size):
            fp[x, y] = px[min(max(x - pad, 0), inner - 1), sy]
    frame = frame.filter(ImageFilter.GaussianBlur(size * 0.02))
    frame.paste(small, (pad, pad))
    return frame


def save_set(name: str, make) -> None:
    for size in (180, 192, 512):
        make(size, 1.0).save(OUT / f"{name}-{size}.png")
    make(512, 0.62).save(OUT / f"{name}-maskable-512.png")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    configs = sorted(
        (json.loads(p.read_text(encoding="utf-8")) for p in (ROOT / "festivals").glob("*/config.json")),
        key=lambda f: f["edition"]["start"],
    )
    for f in configs:
        t = f["theme"]
        save_set(f["id"], lambda s, safe, t=t, m=f["monogram"]: monogram(s, t["brand"], t["onBrand"], t["accent"] if t["accent"] != t["brand"] else t["highlight"], m, safe))
        print(f"ikoner: {f['id']}")
    save_set("app", app_icon)
    print("ikoner: app")


if __name__ == "__main__":
    main()
