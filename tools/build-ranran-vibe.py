"""Build Ranran's limited skin 'vibe' (酷甜电波) artwork.

The key art is generated from Ranran's base portrait with qwen-image-2.1-pro
(reference-guided) and stored at output/vibe-skin/ranran-vibe-raw.png
(768x1152; the model's title band above y=124 is cropped by cutout()).

This script produces:
- assets/characters/painted/vibe/portrait.png   (548x820 transparent key art)
- assets/characters/painted/vibe/avatar.png     (144x144 cropped avatar)
- assets/characters/painted/vibe/rig.png        (768x1024 redesigned court atlas)
- assets/characters/painted/vibe/hair.png       (320x400 back-hair layer with headphones/bow)
- manifest.json entry + js/character-sprite-data.js regeneration

Run: python3 tools/build-ranran-vibe.py
"""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/characters/painted'
DST = ART / 'vibe'
SRC = ROOT / 'output/vibe-skin/ranran-vibe-raw.png'
DST.mkdir(exist_ok=True)

W, H = 548, 820
SRC_CROP_TOP = 124
AVATAR_BOX = (126, 0, 330, 204)

MAGENTA = (255, 79, 216)
CYAN = (94, 242, 255)
ICE = (233, 252, 255)
DEEP = (21, 15, 38)
DEEP2 = (34, 24, 60)
PURPLE = (73, 49, 116)
BOW_DARK, BOW_LIGHT = (38, 112, 148), (178, 250, 255)
TRIM_DARK, TRIM_LIGHT = (22, 120, 148), (180, 250, 255)
SKIRT_DARK, SKIRT_LIGHT = (17, 13, 32), (68, 54, 100)
SOCK_DARK, SOCK_LIGHT = (17, 14, 30), (48, 39, 74)


def rgba(color, alpha=255):
    return tuple(color) + (alpha,)


def cutout(src: Path, crop_top: int = 0) -> Image.Image:
    """Remove the flat white background and decontaminate the white matte at edges."""
    im = Image.open(src).convert('RGBA')
    if crop_top:
        im = im.crop((0, crop_top, im.width, im.height))
    arr = np.asarray(im).astype(np.float32)
    rgb = arr[..., :3]
    mn, mx = rgb.min(axis=2), rgb.max(axis=2)
    near = (mn >= 242) & ((mx - mn) <= 16)
    lab, _ = ndimage.label(near)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    bg = np.isin(lab, list(border)) & (lab > 0)
    fg = ~bg
    alpha = ndimage.gaussian_filter(fg.astype(np.float32), 0.75) * fg
    a = alpha[..., None]
    # The generated image is anti-aliased against pure white. Unmix that matte so
    # the cutout does not carry a bright halo over the game's dark UI.
    decont = np.clip((rgb - (1 - a) * 255.0) / np.maximum(a, 0.08), 0, 255)
    out_rgb = np.where(a > 0.995, rgb, decont)
    alpha_u = np.clip(alpha * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([out_rgb.astype(np.uint8), alpha_u]), 'RGBA')


def build_portrait() -> Image.Image:
    if not SRC.exists():
        raise FileNotFoundError('Missing generated key art: ' + str(SRC))
    cut = cutout(SRC, SRC_CROP_TOP)
    ys, xs = np.where(np.asarray(cut)[..., 3] > 40)
    cut = cut.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))
    sc = min((W - 8) / cut.width, (H - 6) / cut.height)
    res = cut.resize((round(cut.width * sc), round(cut.height * sc)), Image.Resampling.LANCZOS)
    port = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    port.alpha_composite(res, ((W - res.width) // 2, H - res.height - 2))
    return port


def build_avatar(portrait: Image.Image) -> Image.Image:
    return portrait.crop(AVATAR_BOX).resize((144, 144), Image.Resampling.LANCZOS)


def skin_mask(arr: np.ndarray) -> np.ndarray:
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    return (a > 20) & (r > 150) & (g > 105) & (r > g + 8) & (g > b + 5) & (r - g < 95)


def hair_mask(arr: np.ndarray) -> np.ndarray:
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    return (a > 30) & (~skin_mask(arr)) & (r > g) & (g >= b - 4) & (r > 35) & (r < 200) & (b < 135)


def jersey_mask(arr: np.ndarray) -> np.ndarray:
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    return (a > 30) & (~skin_mask(arr)) & (r > 130) & (r > g + 30) & (b > g + 6)


def recolor_light(arr: np.ndarray, box, dark, light, min_lum: float = 135, max_sat: float = 60):
    """Recolor bright, low-saturation cloth pixels while keeping folds, shading and alpha."""
    x0, y0, x1, y1 = box
    region = arr[y0:y1, x0:x1]
    r, g, b, a = region[..., 0], region[..., 1], region[..., 2], region[..., 3]
    mn, mx = region[..., :3].min(axis=2), region[..., :3].max(axis=2)
    mask = (a > 30) & (mn > min_lum) & ((mx - mn) < max_sat)
    if not mask.any():
        return
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    t = np.clip((lum - min_lum / 255.0) / max(0.05, 0.98 - min_lum / 255.0), 0, 1)
    for c in range(3):
        region[..., c][mask] = np.clip(dark[c] + (light[c] - dark[c]) * t[mask], 0, 255)


def vibe_palette(arr: np.ndarray) -> np.ndarray:
    """Shift Ranran's pink/brown palette to the obsidian-violet + neon palette."""
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    out = arr.copy()
    skin = skin_mask(arr)

    # Pink jersey / bow / shoe panels -> deep obsidian violet.
    jersey = jersey_mask(arr)
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    out[jersey, 0] = np.clip(22 + lum[jersey] * 32, 0, 255)
    out[jersey, 1] = np.clip(16 + lum[jersey] * 28, 0, 255)
    out[jersey, 2] = np.clip(38 + lum[jersey] * 62, 0, 255)

    # Brown hair -> inky violet with cool highlights.
    hair = hair_mask(arr)
    out[hair, 0] = np.clip(20 + lum[hair] * 44, 0, 255)
    out[hair, 1] = np.clip(14 + lum[hair] * 36, 0, 255)
    out[hair, 2] = np.clip(36 + lum[hair] * 78, 0, 255)
    return out


def apply_hair_tips(arr, mask, yy, xx, box, y0, y1, color, strength=0.72):
    """Blend a neon tip gradient into the lower twin-tail pixels."""
    x0, x1 = box
    m = mask & (xx > x0) & (xx < x1) & (yy > y0) & (yy < y1)
    if not m.any():
        return
    t = np.clip((yy[m] - y0) / max(1, y1 - y0), 0, 1) * strength
    for c in range(3):
        arr[..., c][m] = arr[..., c][m] * (1 - t) + color[c] * t


def paint_skin_band(arr, orig, box):
    """Turn the bottom band of the jersey into a crop-top midriff, keeping fold shading."""
    x0, y0, x1, y1 = box
    region, source = arr[y0:y1, x0:x1], orig[y0:y1, x0:x1]
    a = source[..., 3]
    r, g, b = source[..., 0], source[..., 1], source[..., 2]
    lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    t = np.clip((lum - 0.32) / 0.52, 0, 1)
    for c, (lo, hi) in enumerate([(222, 252), (154, 205), (122, 169)]):
        region[..., c] = np.where(a > 30, lo + (hi - lo) * t, region[..., c])


# ---------- supersampled overlay helpers ----------
S = 3


def scaled(points):
    return [(round(x * S), round(y * S)) for x, y in points]


def draw_line(d, points, color, width=2):
    d.line(scaled(points), fill=color, width=max(1, round(width * S)), joint='curve')


def draw_poly(d, points, fill=None, outline=None, width=1.5):
    if fill is not None:
        d.polygon(scaled(points), fill=fill)
    if outline is not None:
        draw_line(d, list(points) + [points[0]], outline, width)


def draw_ellipse(d, box, fill=None, outline=None, width=1.5):
    d.ellipse([round(v * S) for v in box], fill=fill, outline=outline, width=max(1, round(width * S)))


def draw_rrect(d, box, radius, fill=None, outline=None, width=1.5):
    d.rounded_rectangle([round(v * S) for v in box], radius=round(radius * S), fill=fill,
                        outline=outline, width=max(1, round(width * S)))


def draw_arc(d, box, start, end, color, width=2):
    d.arc([round(v * S) for v in box], start, end, fill=color, width=max(1, round(width * S)))


def draw_bolt(d, cx, cy, r, fill, outline=None):
    pts = [(cx + r * .14, cy - r), (cx - r * .56, cy + r * .08), (cx - r * .05, cy + r * .08),
           (cx - r * .22, cy + r), (cx + r * .58, cy - r * .08), (cx + r * .06, cy - r * .08)]
    draw_poly(d, pts, fill, outline, 1.2 if outline else 0)


def draw_bow(d, cx, cy, r, fill, center, outline=None, width=1.4):
    for side in (-1, 1):
        pts = [(cx, cy), (cx + side * r, cy - r * .62), (cx + side * r * .84, cy + r * .55)]
        draw_poly(d, pts, fill, outline, width if outline else 0)
    draw_ellipse(d, (cx - r * .25, cy - r * .25, cx + r * .25, cy + r * .25), center,
                 outline, width * .8 if outline else 0)


def row_span(alpha, y, x0, x1):
    xs = np.where(alpha[y, x0:x1] > 40)[0]
    if not len(xs):
        return x0, x1
    return x0 + int(xs.min()), x0 + int(xs.max())


def build_rig() -> Image.Image:
    rig = Image.open(ART / 'ranran/rig.png').convert('RGBA')
    orig = np.array(rig).astype(float)
    arr = orig.copy()
    r0, g0, b0, a0 = orig[..., 0], orig[..., 1], orig[..., 2], orig[..., 3]
    yy, xx = np.mgrid[0:rig.height, 0:rig.width]
    hair0 = hair_mask(orig)
    jersey0 = jersey_mask(orig)
    lum0 = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255.0

    # Crop-top midriff bands on front/back torsos (before palette so folds survive).
    paint_skin_band(arr, orig, (541, 181, 738, 244))
    paint_skin_band(arr, orig, (24, 437, 232, 500))
    arr = vibe_palette(arr)

    # Jersey piping, collar, infinity logo and 03 -> neon ice-cyan.
    recolor_light(arr, (541, 12, 738, 181), TRIM_DARK, TRIM_LIGHT, min_lum=140)
    recolor_light(arr, (24, 268, 232, 437), TRIM_DARK, TRIM_LIGHT, min_lum=140)
    recolor_light(arr, (598, 268, 681, 500), TRIM_DARK, TRIM_LIGHT, min_lum=140)

    # Holographic cyan-lilac bows on front/back heads.
    recolor_light(arr, (55, 18, 142, 82), BOW_DARK, BOW_LIGHT, min_lum=120)
    recolor_light(arr, (378, 10, 456, 82), BOW_DARK, BOW_LIGHT, min_lum=120)

    # Pleated mini-skirt -> obsidian, with cool holo shading left in the folds.
    recolor_light(arr, (268, 310, 500, 458), SKIRT_DARK, SKIRT_LIGHT, min_lum=130)

    # Socks -> over-knee black, keeping their shaded folds.
    recolor_light(arr, (88, 900, 168, 1000), SOCK_DARK, SOCK_LIGHT, min_lum=140)

    # Keep pink shoe panels / the small hair clip as electric magenta accents.
    for m in (jersey0 & (yy >= 780), jersey0 & (xx >= 188) & (xx <= 226) & (yy >= 52) & (yy <= 88)):
        t = np.clip((lum0[m] - 0.35) / 0.55, 0, 1)
        arr[..., 0][m] = 158 + (255 - 158) * t
        arr[..., 1][m] = 28 + (126 - 28) * t
        arr[..., 2][m] = 138 + (232 - 138) * t

    # Neon tips on the front/back twin tails.
    apply_hair_tips(arr, hair0, yy, xx, (0, 104), 100, 236, MAGENTA, .72)
    apply_hair_tips(arr, hair0, yy, xx, (182, 270), 100, 236, CYAN, .68)
    apply_hair_tips(arr, hair0, yy, xx, (266, 354), 100, 246, MAGENTA, .72)
    apply_hair_tips(arr, hair0, yy, xx, (414, 506), 100, 246, CYAN, .68)

    base = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGBA')
    alpha = np.array(base.getchannel('A'))

    body = Image.new('RGBA', (rig.width * S, rig.height * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(body)

    # ----- Torso front: open cropped tech jacket, crop-top hem, equalizer belt -----
    l, r = row_span(alpha, 180, 541, 739)
    draw_line(d, [(l + 2, 180), (r - 2, 180)], rgba(CYAN), 3.4)
    draw_line(d, [(l + 6, 176), (r - 6, 176)], rgba(MAGENTA), 1.6)

    # Jacket side panels.
    draw_poly(d, [(541, 46), (617, 46), (611, 70), (588, 90), (581, 124), (586, 162),
                  (597, 198), (604, 224), (596, 246), (541, 246)], rgba(DEEP2))
    draw_poly(d, [(738, 46), (662, 46), (668, 70), (691, 90), (698, 124), (693, 162),
                  (682, 198), (675, 224), (683, 246), (738, 246)], rgba(DEEP2))
    # Holo outer strips.
    draw_poly(d, [(545, 136), (565, 136), (586, 232), (556, 236)], rgba(CYAN, 55))
    draw_poly(d, [(735, 136), (715, 136), (694, 232), (724, 236)], rgba(MAGENTA, 50))
    # Glowing inner lapels.
    draw_line(d, [(617, 46), (611, 70), (588, 90), (581, 124), (586, 162), (597, 198), (604, 224), (596, 246)], rgba(MAGENTA), 2.8)
    draw_line(d, [(662, 46), (668, 70), (691, 90), (698, 124), (693, 162), (682, 198), (675, 224), (683, 246)], rgba(CYAN), 2.8)
    draw_line(d, [(611, 76), (594, 96), (588, 126), (592, 160)], rgba(CYAN, 180), 1.1)
    draw_line(d, [(668, 76), (685, 96), (691, 126), (687, 160)], rgba(MAGENTA, 180), 1.1)
    # Raised collar.
    draw_poly(d, [(613, 48), (620, 27), (638, 27), (634, 47), (621, 59)], rgba(DEEP), rgba(CYAN), 1.8)
    draw_poly(d, [(666, 48), (659, 27), (641, 27), (645, 47), (658, 59)], rgba(DEEP), rgba(MAGENTA), 1.8)
    # Chest emblems.
    draw_bolt(d, 579, 112, 10, rgba(CYAN), rgba(ICE, 180))
    draw_bow(d, 701, 112, 10, rgba(MAGENTA), rgba(CYAN), rgba(ICE, 160), 1.1)

    # Equalizer belt.
    l, r = row_span(alpha, 216, 541, 739)
    draw_rrect(d, (l + 2, 209, r - 2, 228), 6, rgba(DEEP), rgba(CYAN), 1.8)
    cx = (l + r) / 2
    draw_rrect(d, (cx - 39, 205, cx + 39, 231), 7, rgba((11, 9, 22), 235), rgba(MAGENTA), 2.2)
    bars = [6, 12, 18, 9, 21, 14, 8, 16, 7]
    for i, h in enumerate(bars):
        bx = cx - 30 + i * 7
        col = CYAN if i % 2 == 0 else (MAGENTA if i % 3 else ICE)
        draw_rrect(d, (bx, 226 - h, bx + 4, 226), 1.5, rgba(col))

    # ----- Torso back: open jacket, sound-wave emblem, belt -----
    l, r = row_span(alpha, 437, 24, 233)
    draw_line(d, [(l + 2, 437), (r - 2, 437)], rgba(CYAN), 3.4)
    draw_line(d, [(l + 6, 433), (r - 6, 433)], rgba(MAGENTA), 1.6)
    draw_poly(d, [(24, 288), (82, 280), (92, 310), (84, 360), (88, 410), (97, 446),
                  (91, 500), (24, 500)], rgba(DEEP2))
    draw_poly(d, [(232, 288), (174, 280), (164, 310), (172, 360), (168, 410), (159, 446),
                  (165, 500), (232, 500)], rgba(DEEP2))
    draw_line(d, [(82, 280), (92, 310), (84, 360), (88, 410), (97, 446), (91, 500)], rgba(MAGENTA), 2.8)
    draw_line(d, [(174, 280), (164, 310), (172, 360), (168, 410), (159, 446), (165, 500)], rgba(CYAN), 2.8)
    draw_poly(d, [(34, 350), (58, 350), (78, 470), (48, 480)], rgba(CYAN, 55))
    draw_poly(d, [(222, 350), (198, 350), (178, 470), (208, 480)], rgba(MAGENTA, 50))
    # Back sound-wave crest.
    draw_ellipse(d, (98, 352, 158, 412), None, rgba(CYAN, 160), 1.8)
    draw_bow(d, 128, 376, 17, rgba(MAGENTA), rgba(CYAN), rgba(ICE, 180), 1.3)
    back_bars = [8, 16, 26, 14, 30, 20, 11, 23, 9]
    for i, h in enumerate(back_bars):
        bx = 88 + i * 10
        col = CYAN if i % 2 == 0 else MAGENTA
        draw_rrect(d, (bx, 440 - h, bx + 5, 440), 2, rgba(col))
    draw_line(d, [(80, 300), (176, 300)], rgba(ICE, 110), 1.0)
    # Back belt.
    l, r = row_span(alpha, 472, 24, 233)
    draw_rrect(d, (l + 2, 465, r - 2, 484), 6, rgba(DEEP), rgba(MAGENTA), 1.8)
    cx = (l + r) / 2
    draw_rrect(d, (cx - 36, 461, cx + 36, 487), 7, rgba((11, 9, 22), 235), rgba(CYAN), 2.2)
    for i, h in enumerate([7, 14, 20, 10, 18, 12, 8, 16, 6]):
        bx = cx - 29 + i * 7
        col = CYAN if i % 2 == 0 else MAGENTA
        draw_rrect(d, (bx, 482 - h, bx + 4, 482), 1.5, rgba(col))

    # ----- Skirt: pleats, holo overskirt, neon hem, bolts -----
    tl, tr = row_span(alpha, 320, 268, 501)
    bl, br = row_span(alpha, 444, 268, 501)
    for i in range(7):
        t = (i + .5) / 7
        xt = tl + 10 + (tr - tl - 20) * t
        xb = bl + 6 + (br - bl - 12) * t
        draw_line(d, [(xt, 322), (xb, 443)], rgba((9, 7, 18), 165), 2.2)
    draw_poly(d, [(bl + 2, 366), (br - 2, 366), (br - 4, 444), (bl + 4, 444)], rgba(CYAN, 34))
    draw_poly(d, [(bl + 24, 374), (bl + 70, 354), (bl + 14, 444)], rgba(MAGENTA, 62))
    draw_poly(d, [(br - 82, 356), (br - 22, 376), (br - 14, 442)], rgba(CYAN, 60))
    draw_poly(d, [(tl + 96, 398), (tl + 130, 380), (tl + 112, 446)], rgba(ICE, 42))
    draw_line(d, [(bl + 26, 374), (bl + 20, 420)], rgba(ICE, 120), 1.2)
    draw_line(d, [(br - 28, 382), (br - 34, 424)], rgba(ICE, 110), 1.2)
    # Hem follows the skirt's shallow center dip.
    cx = (bl + br) / 2
    draw_line(d, [(bl + 3, 441), (cx - 30, 445), (cx + 30, 445), (br - 3, 441)], rgba(CYAN), 3.6)
    draw_line(d, [(bl + 8, 436), (cx - 30, 440), (cx + 30, 440), (br - 8, 436)], rgba(MAGENTA), 1.5)
    draw_bolt(d, 378, 398, 20, rgba(MAGENTA), rgba(ICE, 200))
    draw_bolt(d, 438, 407, 11, rgba(CYAN), rgba(ICE, 180))
    # Tiny equalizer motif near the waist.
    for i, h in enumerate([4, 8, 12, 6, 10, 5]):
        bx = 330 + i * 7
        draw_rrect(d, (bx, 328 - h, bx + 4, 328), 1.2, rgba(CYAN if i % 2 == 0 else MAGENTA, 190))

    # ----- Upper arm: holo cuff + emblem -----
    l, r = row_span(alpha, 343, 598, 681)
    draw_line(d, [(l + 2, 338), (r - 2, 338)], rgba(MAGENTA), 3.0)
    draw_line(d, [(l + 2, 350), (r - 2, 350)], rgba(CYAN), 2.2)
    draw_poly(d, [(l + 6, 300), (l + 20, 292), (l + 28, 330), (l + 14, 334)], rgba(CYAN, 65))
    draw_bolt(d, 638, 310, 12, rgba(CYAN), rgba(ICE, 180))

    # ----- Forearm: fingerless arm-warmer with neon bands -----
    tl, tr = row_span(alpha, 652, 91, 164)
    bl, br = row_span(alpha, 748, 91, 164)
    draw_poly(d, [(tl + 1, 652), (tr - 1, 652), (br - 1, 750), (bl + 1, 750)], rgba(DEEP, 236))
    draw_line(d, [(tl + 2, 654), (tr - 2, 654)], rgba(CYAN), 3.0)
    draw_line(d, [(tl + 4, 665), (tr - 4, 665)], rgba(MAGENTA), 2.2)
    draw_line(d, [(tl + 6, 735), (tr - 6, 735)], rgba(CYAN), 2.0)
    draw_bolt(d, 127, 702, 12, rgba(MAGENTA), rgba(ICE, 170))

    # ----- Thigh: asymmetric tech strap / buckle -----
    l, r = row_span(alpha, 700, 572, 708)
    draw_rrect(d, (l + 2, 691, r - 2, 713), 5, rgba(DEEP), rgba(MAGENTA), 2.0)
    draw_line(d, [(l + 4, 695), (r - 4, 695)], rgba(CYAN), 1.4)
    cx = (l + r) / 2
    draw_rrect(d, (cx - 15, 688, cx + 15, 716), 4, rgba((12, 10, 24), 245), rgba(CYAN), 2.0)
    draw_rrect(d, (cx - 8, 695, cx + 8, 709), 3, rgba(MAGENTA, 210), rgba(ICE, 180), 1.0)
    draw_line(d, [(cx - 3, 702), (cx + 3, 702)], rgba(ICE), 1.6)

    # ----- Calf: neon bands at the over-knee sock top -----
    for y, col, w in [(925, MAGENTA, 4.0), (938, CYAN, 2.6), (949, ICE, 1.5)]:
        l, r = row_span(alpha, y, 88, 168)
        draw_line(d, [(l + 2, y), (r - 2, y)], rgba(col), w)
    l, r = row_span(alpha, 900, 88, 168)
    draw_line(d, [(l + 5, 900), (r - 5, 900)], rgba(CYAN, 150), 1.2)

    # ----- Shoes: neon midsole + cyan/magenta energy accents -----
    for box_x, y_line, y_pink, bolt_xy in [((303, 780, 464, 1012), 982, 972, (384, 900)),
                                            ((524, 828, 756, 964), 951, 941, (642, 899))]:
        l, r = row_span(alpha, y_line, box_x[0], box_x[2])
        draw_line(d, [(l + 4, y_line), (r - 4, y_line)], rgba(CYAN), 4.0)
        l, r = row_span(alpha, y_pink, box_x[0], box_x[2])
        draw_line(d, [(l + 8, y_pink), (r - 8, y_pink)], rgba(MAGENTA), 2.2)
        draw_bolt(d, bolt_xy[0], bolt_xy[1], 14, rgba(CYAN), rgba(ICE, 180))

    # Clip all body overlays to the character silhouette.
    body_small = body.resize(rig.size, Image.Resampling.LANCZOS)
    body_small.putalpha(Image.composite(body_small.getchannel('A'), Image.new('L', rig.size, 0), base.getchannel('A')))
    out = Image.alpha_composite(base, body_small)

    # ----- Free head layer: headphones + bow gems (may sit slightly outside hair alpha) -----
    free = Image.new('RGBA', (rig.width * S, rig.height * S), (0, 0, 0, 0))
    f = ImageDraw.Draw(free)

    def headphones(cx, cy, left_box, right_box, band_box, band_start=192, band_end=348):
        draw_arc(f, band_box, band_start, band_end, rgba(DEEP), 10)
        draw_arc(f, band_box, band_start + 5, band_end - 5, rgba(CYAN), 3.0)
        for bx in (left_box, right_box):
            draw_ellipse(f, bx, rgba(DEEP), rgba(CYAN), 3.0)
            x0, y0, x1, y1 = bx
            inset = 7
            draw_ellipse(f, (x0 + inset, y0 + inset, x1 - inset, y1 - inset), rgba((26, 137, 170)), rgba(MAGENTA), 2.0)
            draw_ellipse(f, (x0 + inset + 4, y0 + inset + 4, x0 + inset + 13, y0 + inset + 14), rgba(ICE, 190))
            draw_ellipse(f, (x1 - inset - 12, y1 - inset - 12, x1 - inset - 4, y1 - inset - 4), rgba(CYAN, 220))

    headphones(142, 136, (66, 110, 101, 166), (183, 108, 217, 164), (72, 38, 212, 172))
    headphones(378, 136, (304, 108, 340, 164), (416, 108, 452, 164), (310, 38, 446, 172))
    for cx, cy in [(96, 43), (415, 44)]:
        draw_ellipse(f, (cx - 8, cy - 8, cx + 8, cy + 8), rgba(CYAN), rgba(MAGENTA), 2.2)
        draw_ellipse(f, (cx - 3, cy - 4, cx + 2, cy + 1), rgba(ICE, 235))

    free_small = free.resize(rig.size, Image.Resampling.LANCZOS)
    out = Image.alpha_composite(out, free_small)
    return out


def build_hair() -> Image.Image:
    hair = Image.open(ART / 'ranran/hair.png').convert('RGBA')
    orig = np.array(hair).astype(float)
    arr = orig.copy()
    r0, g0, b0, a0 = orig[..., 0], orig[..., 1], orig[..., 2], orig[..., 3]
    yy, xx = np.mgrid[0:hair.height, 0:hair.width]
    hair0 = hair_mask(orig)

    # Recolor hair to inky violet and the big bow to holo cyan-lilac.
    arr = vibe_palette(arr)
    recolor_light(arr, (76, 0, 246, 94), BOW_DARK, BOW_LIGHT, min_lum=115)
    apply_hair_tips(arr, hair0, yy, xx, (0, 108), 140, 398, MAGENTA, .72)
    apply_hair_tips(arr, hair0, yy, xx, (210, 320), 140, 398, CYAN, .68)
    base = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGBA')

    free = Image.new('RGBA', (hair.width * S, hair.height * S), (0, 0, 0, 0))
    f = ImageDraw.Draw(free)
    # Headband + ear cups on the rear-hair layer (3D back view).
    draw_arc(f, (62, 46, 258, 220), 194, 346, rgba(DEEP), 10)
    draw_arc(f, (62, 46, 258, 220), 199, 341, rgba(CYAN), 3.0)
    for bx in [(56, 128, 94, 190), (226, 128, 264, 190)]:
        draw_ellipse(f, bx, rgba(DEEP), rgba(CYAN), 3.0)
        x0, y0, x1, y1 = bx
        draw_ellipse(f, (x0 + 7, y0 + 7, x1 - 7, y1 - 7), rgba((26, 137, 170)), rgba(MAGENTA), 2.0)
        draw_ellipse(f, (x0 + 11, y0 + 11, x0 + 21, y0 + 22), rgba(ICE, 190))
    # Bow gem.
    draw_ellipse(f, (151, 33, 169, 51), rgba(CYAN), rgba(MAGENTA), 2.2)
    draw_ellipse(f, (156, 34, 162, 41), rgba(ICE, 235))
    out = Image.alpha_composite(base, free.resize(hair.size, Image.Resampling.LANCZOS))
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
    vibe = data.setdefault('vibe', {})
    vibe.update({
        'name': '冉冉·酷甜电波',
        'package': 'characters-2',
        'portrait': [W, H],
        'hair': list(hair.size),
        'hairHeight': data['characters']['ranran'].get('hairHeight', 0.71),
        'expression': None,
        'idle': None,
    })
    vibe['textureRevision'] = texture_revision()
    manifest_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    (ROOT / 'js/character-sprite-data.js').write_text(
        '/* Generated by tools/build-character-bitmaps.py. */\n'
        '(function(G){G.YY.CharacterSpriteData=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) +
        ';})(typeof GameGlobal!=="undefined"?GameGlobal:typeof window!=="undefined"?window:globalThis);\n')
    print('Built vibe assets:', portrait.size, avatar.size, rig.size, hair.size, vibe['textureRevision'])


if __name__ == '__main__':
    main()
