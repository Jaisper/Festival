#!/usr/bin/env python3
"""Generate home-screen icons per festival (monogram in the festival's own colours) and the app icon.

Writes app/icons/<id>-{180,192,512}.png and <id>-maskable-512.png for each festivals/<id>/config.json,
plus the same set for 'app' (stripes in every festival's brand colour).
Requires Pillow. Run after changing a festival's colours or monogram.
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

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


def app_icon(size: int, festivals: list, safe: float) -> Image.Image:
    """App icon: dark tile with one vertical stripe per festival in its brand colour."""
    img = Image.new("RGB", (size, size), (17, 17, 17))
    d = ImageDraw.Draw(img)
    box = size * safe
    n = len(festivals)
    gap = box * 0.05
    stripe_w = (box * 0.7 - gap * (n - 1)) / n
    x0 = (size - box * 0.7) / 2
    y0, y1 = (size - box * 0.62) / 2, (size + box * 0.62) / 2
    for i, f in enumerate(festivals):
        x = x0 + i * (stripe_w + gap)
        colour = f["theme"]["accent"] if f["theme"]["brand"].lower() in ("#0a0a0a", "#000000", "#111111") else f["theme"]["brand"]
        d.rounded_rectangle([x, y0, x + stripe_w, y1], radius=stripe_w * 0.25, fill=hex_rgb(colour))
    return img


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
    save_set("app", lambda s, safe: app_icon(s, configs, safe))
    print("ikoner: app")


if __name__ == "__main__":
    main()
