#!/usr/bin/env python3
"""Generate PWA icons for Boys' Day."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1] / "public" / "icons"
ROOT.mkdir(parents=True, exist_ok=True)

BG = (47, 74, 60, 255)
CREAM = (244, 239, 230, 255)
CLAY = (196, 112, 74, 255)
INK = (36, 48, 42, 255)


def rounded_rect(draw, box, radius, fill):
    draw.rounded_rectangle(box, radius=radius, fill=fill)


def make_icon(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    pad = int(size * 0.04)
    rounded_rect(draw, (pad, pad, size - pad, size - pad), int(size * 0.22), BG)

    # Two simple child silhouettes
    def kid(cx, cy, scale, fill):
        r = int(size * 0.09 * scale)
        draw.ellipse((cx - r, cy - r - int(size * 0.08 * scale), cx + r, cy + r - int(size * 0.08 * scale)), fill=fill)
        body_w = int(size * 0.16 * scale)
        body_h = int(size * 0.20 * scale)
        top = cy + int(size * 0.02 * scale)
        draw.rounded_rectangle(
            (cx - body_w // 2, top, cx + body_w // 2, top + body_h),
            radius=int(size * 0.06 * scale),
            fill=fill,
        )

    kid(int(size * 0.38), int(size * 0.46), 1.15, CREAM)
    kid(int(size * 0.64), int(size * 0.52), 0.82, CLAY)

    # Small sun mark
    sun_r = int(size * 0.055)
    sx, sy = int(size * 0.74), int(size * 0.26)
    draw.ellipse((sx - sun_r, sy - sun_r, sx + sun_r, sy + sun_r), fill=CREAM)
    return img


def make_maskable(size: int) -> Image.Image:
    img = Image.new("RGBA", (size, size), BG)
    inner = make_icon(int(size * 0.72))
    offset = (size - inner.size[0]) // 2
    img.paste(inner, (offset, offset), inner)
    return img


for size, name in [(180, "apple-touch-icon.png"), (192, "icon-192.png"), (512, "icon-512.png")]:
    make_icon(size).save(ROOT / name, "PNG")

make_maskable(512).save(ROOT / "icon-512-maskable.png", "PNG")

# Favicon
make_icon(32).save(ROOT / "favicon-32.png", "PNG")
print("wrote icons to", ROOT)
