"""Turn the large source images into web-sized assets for the app.

Source images (AI-generated, ~8-10 MB PNGs) live in design/source-images/
(git-ignored). Outputs go to frontend/public/images/:

  hero.webp, problem.webp, why-voice.webp, celebration.webp, community.webp
  step-1.webp … step-4.webp         (sliced from the 2x2 steps.png grid)
  owl-wave.png, owl-listen.png, owl-think.png, owl-happy.png
                                    (sliced from the 2x2 ullu-mascot.png sheet,
                                     white background made transparent)

Usage:  python3 scripts/prepare_images.py      (needs Pillow)
"""
from __future__ import annotations

from collections import deque
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "design" / "source-images"
OUT = ROOT / "frontend" / "public" / "images"

PHOTO_WIDTH = 1200
STEP_WIDTH = 800
OWL_SIZE = 384


def save_webp(im: Image.Image, name: str, width: int) -> None:
    im = im.convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    im.save(OUT / name, "WEBP", quality=78, method=6)


def transparent_background(im: Image.Image, tol: int = 18) -> Image.Image:
    """Flood-fill near-white pixels connected to the border → transparent."""
    im = im.convert("RGBA")
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        q.extend(((x, 0), (x, h - 1)))
    for y in range(h):
        q.extend(((0, y), (w - 1, y)))
    lim = 255 - tol
    while q:
        x, y = q.popleft()
        i = y * w + x
        if seen[i]:
            continue
        seen[i] = 1
        r, g, b, _ = px[x, y]
        if r < lim or g < lim or b < lim:
            continue
        px[x, y] = (255, 255, 255, 0)
        if x > 0: q.append((x - 1, y))
        if x < w - 1: q.append((x + 1, y))
        if y > 0: q.append((x, y - 1))
        if y < h - 1: q.append((x, y + 1))
    return im


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name in ["hero", "problem", "why-voice", "celebration", "community"]:
        save_webp(Image.open(SRC / f"{name}.png"), f"{name}.webp", PHOTO_WIDTH)

    # steps.png is a 2x2 grid separated by thin white gutters
    # (columns 1372-1380, rows 764-770 at 2752x1536).
    steps = Image.open(SRC / "steps.png")
    sw, sh = steps.size
    gx0, gx1 = round(sw * 1372 / 2752), round(sw * 1381 / 2752)
    gy0, gy1 = round(sh * 764 / 1536), round(sh * 771 / 1536)
    boxes = [(0, 0, gx0, gy0), (gx1, 0, sw, gy0), (0, gy1, gx0, sh), (gx1, gy1, sw, sh)]
    for i, box in enumerate(boxes, 1):
        save_webp(steps.crop(box), f"step-{i}.webp", STEP_WIDTH)

    # ullu-mascot.png: 2x2 sheet → wave, listen, think, happy
    sheet = Image.open(SRC / "ullu-mascot.png")
    mw, mh = sheet.size
    cx, cy = mw // 2, round(mh * 1040 / 2048)
    quads = {"wave": (0, 0, cx, cy), "listen": (cx, 0, mw, cy),
             "think": (0, cy, cx, mh), "happy": (cx, cy, mw, mh)}
    for mood, box in quads.items():
        owl = transparent_background(sheet.crop(box))
        bbox = owl.getchannel("A").getbbox()
        if bbox:
            owl = owl.crop(bbox)
        side = max(owl.size)
        canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        canvas.paste(owl, ((side - owl.width) // 2, side - owl.height))
        canvas = canvas.resize((OWL_SIZE, OWL_SIZE), Image.LANCZOS)
        canvas.save(OUT / f"owl-{mood}.png", optimize=True)

    for f in sorted(OUT.iterdir()):
        print(f"{f.name:22s} {f.stat().st_size // 1024:5d} KB")


if __name__ == "__main__":
    main()
