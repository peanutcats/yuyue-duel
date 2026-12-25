"""Build the five-frame expression strip for Dingding's Forge portrait.

Frame 0 glance (transparent: the painted eyes already look toward the net),
frame 1 half blink, frame 2 closed, frame 3 smile, frame 4 wink + smile.
Coordinates are in the 548x820 painting.
"""
import json
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/characters/painted'
RX, RY, RW, RH = 285, 78, 76, 64
# centre x, centre y, radius x, radius y, skin sample box (x0,y0,x1,y1)
EYES = [
    (306, 96, 15, 11, (296, 111, 316, 115)),
    (342, 101, 12, 10, (334, 114, 350, 117)),
]
INK = (52, 33, 20)
SS = 4  # supersampling for the eyelid strokes


def eye_skin(arr, box):
    x0, y0, x1, y1 = box
    patch = arr[y0 - RY:y1 - RY, x0 - RX:x1 - RX, :3]
    return np.median(patch.reshape(-1, 3), axis=0)


def stroke(canvas, draw_fn):
    """Draw an anti-aliased ink stroke onto an RGBA frame array."""
    big = Image.new('RGBA', (RW * SS, RH * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(big)
    draw_fn(d, SS)
    small = big.resize((RW, RH), Image.Resampling.LANCZOS)
    canvas.alpha_composite(small)


def frame(face, mode):
    arr = np.array(face).copy()
    yy, xx = np.ogrid[:RH, :RW]
    out = Image.fromarray(arr, 'RGBA')
    for i, (cx, cy, rx, ry, sample) in enumerate(EYES):
        if mode == 'glance':
            continue
        lx, ly = cx - RX, cy - RY
        skin = eye_skin(arr, sample)
        mask = ((xx - lx) / rx) ** 2 + ((yy - ly) / ry) ** 2 <= 1
        wink = mode == 'wink' and i == 1
        if mode in ('closed',) or wink:
            arr[mask] = np.concatenate([skin, [255]])
        elif mode == 'half':
            arr[mask & (yy < ly + 1)] = np.concatenate([skin, [255]])
        elif mode in ('smile',):
            arr[mask] = np.concatenate([skin, [255]])
    out = Image.fromarray(arr, 'RGBA')
    if mode == 'glance':
        return Image.new('RGBA', (RW, RH), (0, 0, 0, 0))
    for i, (cx, cy, rx, ry, sample) in enumerate(EYES):
        lx, ly = cx - RX, cy - RY
        wink = mode == 'wink' and i == 1
        if mode == 'half':
            def draw(d, s, lx=lx, ly=ly, rx=rx, ry=ry):
                d.arc([(lx - rx + 1) * s, (ly - 4) * s, (lx + rx - 1) * s, (ly + 4) * s], 8, 172, fill=INK + (255,), width=int(2.2 * s))
            stroke(out, draw)
        elif mode == 'closed' or wink:
            def draw(d, s, lx=lx, ly=ly, rx=rx, ry=ry):
                d.arc([(lx - rx + 1) * s, (ly - 5) * s, (lx + rx - 1) * s, (ly + 5) * s], 12, 168, fill=INK + (255,), width=int(2.4 * s))
            stroke(out, draw)
        elif mode == 'smile':
            def draw(d, s, lx=lx, ly=ly, rx=rx, ry=ry):
                d.arc([(lx - rx + 1) * s, (ly - 2) * s, (lx + rx - 1) * s, (ly + 9) * s], 192, 348, fill=INK + (255,), width=int(2.4 * s))
            stroke(out, draw)
    return out


def main():
    portrait = Image.open(ART / 'forge/portrait.png').convert('RGBA')
    face = portrait.crop((RX, RY, RX + RW, RY + RH))
    frames = [frame(face, m) for m in ('glance', 'half', 'closed', 'smile', 'wink')]
    sheet = Image.new('RGBA', (RW * 5, RH), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.paste(f, (i * RW, 0))
    sheet.save(ART / 'forge/expression.png', optimize=True)
    manifest = ART / 'manifest.json'
    data = json.loads(manifest.read_text())
    data.setdefault('forge', {})['expression'] = [RX, RY, RW, RH]
    manifest.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print('expression sheet', sheet.size, 'rect', [RX, RY, RW, RH])
    # Preview on a dark card.
    bg = Image.new('RGBA', (RW * 5, RH), (30, 50, 70, 255))
    bg.alpha_composite(sheet)
    bg.resize((RW * 5 * 3, RH * 3), Image.Resampling.LANCZOS).save('/tmp/forge-expr-preview.png')


if __name__ == '__main__':
    main()
