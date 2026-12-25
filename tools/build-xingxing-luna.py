"""Build Xingxing's limited skin 'luna' (月下美少女) artwork.

The key art is generated from the base Xingxing portrait with qwen-image-2.1-pro
(reference-guided) and stored at output/moon-skin/luna_c.png. This script turns
that white-background painting into the game assets:

- assets/characters/painted/luna/portrait.png   (548x820 transparent key art)
- assets/characters/painted/luna/avatar.png     (144x144 cropped avatar)
- assets/characters/painted/luna/rig.png        (768x1024 court atlas, recolored)
- assets/characters/painted/luna/hair.png       (279x480 back hair layer)
- manifest.json entry + js/character-sprite-data.js regeneration

Run: python3 tools/build-xingxing-luna.py
"""
import hashlib
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/characters/painted'
DST = ART / 'luna'
SRC = ROOT / 'output/moon-skin/luna_c.png'
DST.mkdir(exist_ok=True)

W, H = 548, 820


def cutout(src: Path) -> Image.Image:
    """Remove the flat white background, keeping enclosed whites (dress / strings)."""
    im = Image.open(src).convert('RGBA')
    arr = np.asarray(im).astype(np.int16)
    rgb = arr[..., :3]
    mn, mx = rgb.min(axis=2), rgb.max(axis=2)
    near = (mn >= 244) & ((mx - mn) <= 14)
    lab, _ = ndimage.label(near)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    bg = np.isin(lab, list(border)) & (lab > 0)
    fg = ~bg
    alpha = ndimage.gaussian_filter(fg.astype(np.float32), 0.75) * fg
    alpha = np.clip(alpha * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([rgb.astype(np.uint8), alpha]), 'RGBA')


def build_portrait() -> Image.Image:
    cut = cutout(SRC)
    ys, xs = np.where(np.asarray(cut)[..., 3] > 40)
    cut = cut.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    sc = min((W - 8) / cut.width, (H - 6) / cut.height)
    res = cut.resize((round(cut.width * sc), round(cut.height * sc)), Image.Resampling.LANCZOS)
    port = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    port.alpha_composite(res, ((W - res.width) // 2, H - res.height - 2))
    return port


def build_avatar(portrait: Image.Image) -> Image.Image:
    return portrait.crop((215, 25, 385, 195)).resize((144, 144), Image.Resampling.LANCZOS)


def moon_palette(arr: np.ndarray) -> np.ndarray:
    """Recolor Xingxing's royal blue jersey into moonlight lavender, gold -> moon gold."""
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    a = arr[..., 3]
    out = arr.copy()
    # Royal blue fabric -> soft moonlit lavender / periwinkle
    blue = (a > 30) & (b > r + 40) & (b > g + 40) & (b > 95)
    out[blue, 0] = np.clip(r[blue] * 0.58 + 138, 0, 255)
    out[blue, 1] = np.clip(g[blue] * 0.58 + 126, 0, 255)
    out[blue, 2] = np.clip(b[blue] * 0.78 + 72, 0, 255)
    # Yellow trim & stars -> luminous moon gold
    yellow = (a > 30) & (r > 190) & (g > 150) & (b < 150) & (r - b > 120)
    out[yellow, 0] = np.clip(r[yellow] * 1.00, 0, 255)
    out[yellow, 1] = np.clip(g[yellow] * 1.02 + 6, 0, 255)
    out[yellow, 2] = np.clip(b[yellow] * 1.35 + 45, 0, 255)
    # White cloth -> faint lavender-white
    mn = arr[..., :3].min(axis=2)
    mx = arr[..., :3].max(axis=2)
    white = (a > 30) & (mn > 205) & ((mx - mn) < 30)
    out[white, 0] = np.clip(r[white] * 0.975, 0, 255)
    out[white, 1] = np.clip(g[white] * 0.965, 0, 255)
    out[white, 2] = np.clip(b[white] * 1.0, 0, 255)
    # Brown hair -> keep brown, give highlights a silvery moon sheen
    yy, xx = np.mgrid[0:arr.shape[0], 0:arr.shape[1]]
    hair_zone = ((xx < 250) & (yy < 250)) | ((xx >= 290) & (xx < 480) & (yy < 250))
    hair = hair_zone & (a > 30) & (r > g) & (g > b) & (r > 95) & (r < 190) & (b < 95)
    out[hair, 0] = np.clip(r[hair] * 0.90 + 16, 0, 255)
    out[hair, 1] = np.clip(g[hair] * 0.90 + 14, 0, 255)
    out[hair, 2] = np.clip(b[hair] * 0.85 + 30, 0, 255)
    return out


def crescent(layer: Image.Image, cx, cy, rad, fill, outline, hi, ink, width=3):
    """A crisp gilded crescent-moon emblem (punch-through keeps the base visible)."""
    tmp = Image.new('RGBA', layer.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(tmp)
    box = tuple(int(round(v)) for v in (cx - rad, cy - rad, cx + rad, cy + rad))
    d.ellipse(box, fill=fill, outline=outline, width=int(round(width)))
    # punch the bite so the moon reads as a crescent against any backdrop
    d.ellipse(tuple(int(round(v)) for v in (cx - rad * .30, cy - rad * .78, cx + rad * 1.05, cy + rad * .62)), fill=(0, 0, 0, 0))
    # re-stroke the outer arc so the crescent edge stays crisp after the punch
    d.arc(box, 55, 305, fill=outline, width=int(round(width)))
    d.arc(tuple(int(round(v)) for v in (cx - rad * .84, cy - rad * .84, cx + rad * .84, cy + rad * .84)), 75, 280, fill=hi, width=max(1, int(round(width * .55))))
    layer.alpha_composite(tmp)


def star(d: ImageDraw.ImageDraw, cx, cy, r, fill, outline, ink, width=2):
    pts = []
    for i in range(8):
        ang = i * np.pi / 4 - np.pi / 2
        rr = r if i % 2 == 0 else r * .36
        pts.append((round(cx + np.cos(ang) * rr), round(cy + np.sin(ang) * rr)))
    d.polygon(pts, fill=fill)
    d.line(pts + [pts[0]], fill=outline, width=int(round(width)))


def build_rig() -> Image.Image:
    rig = Image.open(ART / 'xingxing/rig.png').convert('RGBA')
    arr = np.array(rig).astype(float)
    arr = moon_palette(arr)
    base = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGBA')

    dl = Image.new('RGBA', rig.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(dl)
    ink = '#2a2140'
    gold = '#ffe9a8'
    gold_hi = '#fffbe8'
    lilac = '#cfc4ff'
    deep = '#6c5ca8'

    # Head: add a small crescent beside Xingxing's star hairpin.
    crescent(dl, 208, 74, 14, gold, ink, gold_hi, deep, 2.4)
    # Torso front: replace the big chest star with a moon emblem + stardust.
    crescent(dl, 679, 100, 26, gold, ink, gold_hi, deep, 3)
    star(d, 700, 140, 8, lilac, ink, deep, 1.6)
    star(d, 660, 152, 5.5, gold_hi, ink, deep, 1.4)
    # Collar & sleeve hems: thin silver-lilac line
    d.arc((560, 24, 720, 70), 195, 345, fill=gold_hi, width=3)
    # Torso back: crescent and stars.
    crescent(dl, 128, 390, 30, gold, ink, gold_hi, deep, 3)
    star(d, 158, 350, 7, lilac, ink, deep, 1.5)
    # Skirt (hips): moon embroidery on the hem + sparkles.
    crescent(dl, 384, 398, 28, gold, ink, gold_hi, deep, 3)
    star(d, 352, 430, 7, gold_hi, ink, deep, 1.5)
    star(d, 420, 426, 5, lilac, ink, deep, 1.4)
    star(d, 384, 352, 4.5, gold_hi, ink, deep, 1.2)
    # Wristband & sock trim: moon gold bands
    d.line([(99, 733), (157, 733)], fill=gold, width=5)
    d.line([(99, 743), (157, 743)], fill=lilac, width=3)
    d.line([(95, 965), (161, 965)], fill=gold, width=5)
    d.line([(95, 975), (161, 975)], fill=lilac, width=3)
    # Shoes: crescent on the toe cap.
    crescent(dl, 384, 918, 19, gold, ink, gold_hi, deep, 2.4)
    crescent(dl, 640, 900, 18, gold, ink, gold_hi, deep, 2.4)

    out = Image.alpha_composite(base, dl)
    out.putalpha(base.getchannel('A'))
    return out


def build_hair() -> Image.Image:
    hair = Image.open(ART / 'xingxing/hair.png').convert('RGBA')
    arr = np.array(hair).astype(float)
    r, g, b, a = arr.transpose(2, 0, 1)
    # Brown -> brown with cool silver-lilac moon sheen on the highlights
    hair_mask = (a > 30) & (r > g) & (g > b) & (r > 95)
    arr[hair_mask, 0] = np.clip(r[hair_mask] * 0.90 + 16, 0, 255)
    arr[hair_mask, 1] = np.clip(g[hair_mask] * 0.90 + 14, 0, 255)
    arr[hair_mask, 2] = np.clip(b[hair_mask] * 0.85 + 30, 0, 255)
    base = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGBA')
    dl = Image.new('RGBA', hair.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(dl)
    # crescent ornament near the star pin on the back hair layer
    crescent(dl, 182, 68, 12, '#ffe9a8', '#2a2140', '#fffbe8', '#6c5ca8', 2.2)
    out = Image.alpha_composite(base, dl)
    out.putalpha(base.getchannel('A'))
    return out


def texture_revision():
    h = hashlib.sha256()
    for kind in ['portrait', 'avatar', 'rig', 'hair']:
        h.update((DST / (kind + '.png')).read_bytes())
    return h.hexdigest()[:12]


def main():
    portrait = build_portrait()
    portrait.save(DST / 'portrait.png', optimize=True)
    avatar = build_avatar(portrait)
    avatar.save(DST / 'avatar.png', optimize=True)
    rig = build_rig()
    rig.save(DST / 'rig.png', optimize=True)
    hair = build_hair()
    hair.save(DST / 'hair.png', optimize=True)

    manifest_path = ART / 'manifest.json'
    data = json.loads(manifest_path.read_text())
    luna = data.setdefault('luna', {})
    luna.update({
        'name': '星星·月下美少女',
        'package': data['characters']['xingxing']['package'],
        'portrait': [W, H],
        'hair': list(hair.size),
        'hairHeight': data['characters']['xingxing'].get('hairHeight', 0.77),
        'expression': None,
        'idle': None,
    })
    luna['textureRevision'] = texture_revision()
    manifest_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    (ROOT / 'js/character-sprite-data.js').write_text(
        '/* Generated by tools/build-character-bitmaps.py. */\n'
        '(function(G){G.YY.CharacterSpriteData=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) +
        ';})(typeof GameGlobal!=="undefined"?GameGlobal:typeof window!=="undefined"?window:globalThis);\n')
    print('Built luna assets:', portrait.size, avatar.size, rig.size, hair.size, luna['textureRevision'])


if __name__ == '__main__':
    main()
