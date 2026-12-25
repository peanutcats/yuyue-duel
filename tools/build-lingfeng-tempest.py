"""Build Lingfeng's championship limited skin 'tempest' (飓风之子) artwork.

Produces high-craft cel-shaded hurricane aero-tech key art & court sprites:
- assets/characters/painted/tempest/portrait.png   (548x820 cel-shaded key art)
- assets/characters/painted/tempest/avatar.png     (144x144 cropped avatar)
- assets/characters/painted/tempest/rig.png        (768x1024 12-part court animation atlas)
- assets/characters/painted/tempest/expression.png (5-frame artist-matched expression strip)
- manifest.json entry + js/character-sprite-data.js regeneration

Note: Run `python3 tools/build-portrait-idles.py tempest` afterwards to build the
6-layer articulated `idle.png` atlas (this script invokes it automatically).

Run: python3 tools/build-lingfeng-tempest.py
"""
import base64
import hashlib
import io
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/characters/painted'
DST = ART / 'tempest'
SRC = ROOT / 'output/tempest-skin/tempest_raw.png'
DST.mkdir(exist_ok=True)

W, H = 548, 820
# Exact linear placement of base lingfeng/portrait.png (491x864) inside 548x820 canvas
BX, BY, BW, BH = 54, 40, 436, 768
SX, SY = BW / 491.0, BH / 864.0


def img_to_data_uri(im: Image.Image) -> str:
    buf = io.BytesIO()
    im.save(buf, format='PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')


def cutout(src: Path) -> Image.Image:
    """Remove flat white background while preserving enclosed whites."""
    im = Image.open(src).convert('RGBA')
    arr = np.asarray(im).astype(np.int16)
    rgb = arr[..., :3]
    mn, mx = rgb.min(axis=2), rgb.max(axis=2)
    near = (mn >= 242) & ((mx - mn) <= 16)
    lab, _ = ndimage.label(near)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
    bg = np.isin(lab, list(border)) & (lab > 0)
    fg = ~bg
    alpha = ndimage.gaussian_filter(fg.astype(np.float32), 0.75) * fg
    alpha = np.clip(alpha * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(np.dstack([rgb.astype(np.uint8), alpha]), 'RGBA')


def skin_mask(arr: np.ndarray) -> np.ndarray:
    """Strictly detect warm peach skin tones so face, arms, and legs are never tinted."""
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    return (
        (a > 20)
        & (r > 158)
        & (g > 108)
        & (r > g + 8)
        & (g > b + 6)
        & (r - g < 92)
        & (r - b < 138)
    )


def is_saturated_red(r, g, b):
    """True strictly for Lingfeng's bright crimson/coral jersey, shoe & racket fabric."""
    return (r > 125) & (r > g * 1.72) & (r > b * 1.68) & (g < 122) & (b < 122)


def tempest_recolor_portrait() -> tuple[Image.Image, Image.Image]:
    """Recolor Lingfeng's portrait into Hurricane Obsidian + Cyan + Gold while keeping 100% of his face & eyes untouched."""
    src = Image.open(ART / 'lingfeng/portrait.png').convert('RGBA')
    w, h = src.size  # 491 x 864
    arr = np.array(src).astype(float)
    r, g, b, a = arr.transpose(2, 0, 1)
    yy, xx = np.mgrid[0:h, 0:w]
    skin = skin_mask(arr)
    mn = arr[..., :3].min(axis=2)
    mx = arr[..., :3].max(axis=2)
    out = arr.copy()

    # STRICT FACE PROTECTION: eyebrows, white sclera, brown irises, catchlights, nose, cheeks, mouth & teeth.
    # Measured from base lingfeng/portrait.png: eyes y=95..124 x=196..290, mouth y=136..154 x=210..275, headband brow ends y=81.
    face_protect = (yy >= 82) & (yy <= 166) & (xx >= 186) & (xx <= 296)

    # 1. Headband ONLY (strictly outside face_protect: brow wrap y=52..82, left knot/ribbon tail x=132..185 y=72..128)
    hb_brow = (yy >= 52) & (yy <= 82) & (xx >= 165) & (xx <= 298)
    hb_tail = (yy >= 72) & (yy <= 128) & (xx >= 132) & (xx <= 185)
    hb_zone = (hb_brow | hb_tail) & (a > 25) & (~skin) & (~face_protect)
    hb = hb_zone & (mn > 152) & ((mx - mn) < 58)
    lum_hb = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    out[hb, 0] = np.clip(12 + lum_hb[hb] * 26, 0, 255)
    out[hb, 1] = np.clip(26 + lum_hb[hb] * 50, 0, 255)
    out[hb, 2] = np.clip(44 + lum_hb[hb] * 76, 0, 255)

    # 2. Hair (strictly outside face_protect and headband):
    #    Sleek, glossy midnight storm-obsidian / deep indigo-black preserving full anime cel-shading contrast,
    #    with delicate windswept electric-cyan sheen ONLY on the highest spiky tips (never flat cyan!).
    hair_zone = (yy < 146) & (xx >= 126) & (xx <= 316) & (a > 25) & (~skin) & (~face_protect) & (~hb)
    hair = hair_zone & (r < 140) & (g < 120) & (b < 125)
    lum_h = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    out[hair, 0] = np.clip(10 + lum_h[hair] * 42, 0, 255)
    out[hair, 1] = np.clip(18 + lum_h[hair] * 68, 0, 255)
    out[hair, 2] = np.clip(34 + lum_h[hair] * 108, 0, 255)
    # Subtle luminous electric-cyan highlight gradient strictly on outermost upper spiky crown tips
    crown_tips = hair & (yy < 48)
    t_crown = np.clip((48.0 - yy[crown_tips]) / 34.0, 0.0, 1.0) ** 1.35 * 0.65
    out[crown_tips, 0] = np.clip(out[crown_tips, 0] * (1 - t_crown) + 64 * t_crown, 0, 255)
    out[crown_tips, 1] = np.clip(out[crown_tips, 1] * (1 - t_crown) + 238 * t_crown, 0, 255)
    out[crown_tips, 2] = np.clip(out[crown_tips, 2] * (1 - t_crown) + 244 * t_crown, 0, 255)
    # Faint cool cyan rim on left/right side hair tips
    side_tips = hair & (((xx < 168) & (yy < 84)) | ((xx > 282) & (yy < 76)))
    t_side = 0.28
    out[side_tips, 0] = np.clip(out[side_tips, 0] * (1 - t_side) + 56 * t_side, 0, 255)
    out[side_tips, 1] = np.clip(out[side_tips, 1] * (1 - t_side) + 225 * t_side, 0, 255)
    out[side_tips, 2] = np.clip(out[side_tips, 2] * (1 - t_side) + 236 * t_side, 0, 255)

    # 3. Cleanly erase the original red racket head & shaft ABOVE his gripping fist (base y <= 238, x >= 360)
    #    so our custom hurricane aero-blade racket mounts seamlessly into his gripping hand with zero ghosting!
    old_racket = (yy <= 238) & (xx >= 355) & (~skin)
    out[old_racket, 3] = 0
    # Also clean the small grip end below the fist if red/orange, leaving his skin fingers 100% intact
    grip_tail = (yy >= 240) & (yy <= 325) & (xx >= 350) & (xx <= 425) & (~skin) & (r < 90) & (g < 85) & (b < 95)
    out[grip_tail, 0] = 14
    out[grip_tail, 1] = 28
    out[grip_tail, 2] = 48

    # 4. Red jersey & sleeve fabric (y: 165..468) -> luxury midnight-obsidian aero compression fabric
    shirt_zone = (yy >= 165) & (yy <= 468) & (a > 20) & (~skin)
    red_shirt = shirt_zone & is_saturated_red(r, g, b)
    lum_s = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    out[red_shirt, 0] = np.clip(12 + lum_s[red_shirt] * 36, 0, 255)
    out[red_shirt, 1] = np.clip(28 + lum_s[red_shirt] * 66, 0, 255)
    out[red_shirt, 2] = np.clip(48 + lum_s[red_shirt] * 98, 0, 255)
    dark_red = shirt_zone & (r > 75) & (r > g * 1.42) & (r > b * 1.38) & (g < 105) & (~red_shirt)
    out[dark_red, 0] = np.clip(8 + lum_s[dark_red] * 24, 0, 255)
    out[dark_red, 1] = np.clip(18 + lum_s[dark_red] * 48, 0, 255)
    out[dark_red, 2] = np.clip(32 + lum_s[dark_red] * 72, 0, 255)

    # 5. Shorts (y: 440..558) -> matte carbon-obsidian with crisp cyan trim
    shorts_zone = (yy >= 440) & (yy <= 558) & (a > 20) & (~skin)
    navy_shorts = shorts_zone & (b >= r) & (r < 98) & (g < 105)
    lum_n = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    out[navy_shorts, 0] = np.clip(10 + lum_n[navy_shorts] * 30, 0, 255)
    out[navy_shorts, 1] = np.clip(20 + lum_n[navy_shorts] * 48, 0, 255)
    out[navy_shorts, 2] = np.clip(36 + lum_n[navy_shorts] * 72, 0, 255)
    shorts_red = shorts_zone & is_saturated_red(r, g, b)
    out[shorts_red, 0] = 56
    out[shorts_red, 1] = 243
    out[shorts_red, 2] = 234

    # 6. Socks & Shoes (y >= 740) -> storm-silver uppers + electric-cyan & gold accents
    shoe_zone = (yy >= 740) & (a > 20) & (~skin)
    shoe_red = shoe_zone & is_saturated_red(r, g, b)
    out[shoe_red, 0] = np.clip(28 + r[shoe_red] * 0.16, 0, 255)
    out[shoe_red, 1] = np.clip(186 + g[shoe_red] * 0.32, 0, 255)
    out[shoe_red, 2] = np.clip(220 + b[shoe_red] * 0.14, 0, 255)
    shoe_orange = shoe_zone & (r > 180) & (g > 110) & (b < 95) & ((r - b) > 100)
    out[shoe_orange, 0] = 255
    out[shoe_orange, 1] = 217
    out[shoe_orange, 2] = 102
    shoe_w = shoe_zone & (mn > 195) & ((mx - mn) < 34)
    out[shoe_w, 0] = np.clip(r[shoe_w] * 0.94, 0, 255)
    out[shoe_w, 1] = np.clip(g[shoe_w] * 0.98, 0, 255)
    out[shoe_w, 2] = np.clip(b[shoe_w] * 1.00, 0, 255)

    # Clean soft ground shadow at bottom
    soft_shadow = (yy >= 842) & (a < 230)
    out[soft_shadow, 3] = 0

    # Extract clean head layer above collar line (y < 168, x: 120..318)
    head_mask = (yy < 168) & (xx >= 120) & (xx <= 318) & (a > 10)
    head_arr = out.copy()
    head_arr[~head_mask, 3] = 0

    body_img = Image.fromarray(np.clip(out, 0, 255).astype('uint8'), 'RGBA')
    head_img = Image.fromarray(np.clip(head_arr, 0, 255).astype('uint8'), 'RGBA')
    return body_img, head_img


def build_portrait_svg(body_uri: str, head_uri: str) -> str:
    """Compose a 548x820 high-craft cel-shaded hurricane couture SVG around Lingfeng.

    Designed for crisp silhouette against any UI backdrop (no giant baked-in circle halo),
    millimeter-aligned anatomy (headband, collar, wrists, knee, racket shaft into fist),
    and clean right-arm separation for 6-layer idle animation.
    """
    return f'''<!doctype html>
<html>
<head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;background:transparent;overflow:hidden;}}
</style></head>
<body>
<svg id="art" xmlns="http://www.w3.org/2000/svg" width="548" height="820" viewBox="0 0 548 820">
  <defs>
    <linearGradient id="stormObsidian" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#224168"/>
      <stop offset="46%" stop-color="#11243d"/>
      <stop offset="100%" stop-color="#071121"/>
    </linearGradient>
    <linearGradient id="obsidianDeep" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#193152"/>
      <stop offset="55%" stop-color="#0c192d"/>
      <stop offset="100%" stop-color="#050b16"/>
    </linearGradient>
    <linearGradient id="jacketShade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#1e3c62"/>
      <stop offset="52%" stop-color="#102138"/>
      <stop offset="100%" stop-color="#081322"/>
    </linearGradient>
    <linearGradient id="capeLining" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#60faf4"/>
      <stop offset="42%" stop-color="#19b8cc"/>
      <stop offset="100%" stop-color="#094a6c"/>
    </linearGradient>
    <linearGradient id="aeroSilver" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="55%" stop-color="#d8f0ff"/>
      <stop offset="100%" stop-color="#8eb8d4"/>
    </linearGradient>
    <linearGradient id="tempestGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff9db"/>
      <stop offset="28%" stop-color="#ffd966"/>
      <stop offset="58%" stop-color="#d49326"/>
      <stop offset="84%" stop-color="#ffec9e"/>
      <stop offset="100%" stop-color="#8c5412"/>
    </linearGradient>
    <linearGradient id="hurricaneCyan" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#e4ffff"/>
      <stop offset="35%" stop-color="#4af7ee"/>
      <stop offset="72%" stop-color="#00bcd8"/>
      <stop offset="100%" stop-color="#0a6085"/>
    </linearGradient>
    <linearGradient id="windRibbonA" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="#38f3ea" stop-opacity="0"/>
      <stop offset="28%" stop-color="#58f8f2" stop-opacity="0.72"/>
      <stop offset="68%" stop-color="#e8ffff" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="#ffd966" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="windRibbonB" x1="0%" y1="100%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#ffd966" stop-opacity="0"/>
      <stop offset="38%" stop-color="#ffd966" stop-opacity="0.82"/>
      <stop offset="72%" stop-color="#54f8f0" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="racketFrame" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#193454"/>
      <stop offset="30%" stop-color="#38f3ea"/>
      <stop offset="52%" stop-color="#0d1d34"/>
      <stop offset="80%" stop-color="#ffd966"/>
      <stop offset="100%" stop-color="#162e4d"/>
    </linearGradient>
    <radialGradient id="eyeCoreGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="38%" stop-color="#52f8f2" stop-opacity="0.75"/>
      <stop offset="74%" stop-color="#ffd966" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#18b4cc" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="capeClip">
      <path d="M 192 222 C 126 250 74 328 48 438 C 36 498 28 552 26 594 C 72 580 124 562 168 542 C 188 532 194 472 198 414 Z"/>
    </clipPath>
    <clipPath id="rkClip">
      <ellipse cx="0" cy="0" rx="46" ry="59"/>
    </clipPath>
  </defs>

  <!-- ============ LAYER 1: BILLOWING DOUBLE-LAYER HURRICANE HALF-CAPE & WIND SCARF ============ -->
  <g id="back-cape">
    <!-- Far trailing wind-scarf ribbon whipping high behind left shoulder -->
    <path d="M 210 198 C 148 188 94 202 44 246 C 78 242 114 248 148 266 C 176 252 200 232 218 214 Z"
          fill="url(#capeLining)" stroke="#0a1424" stroke-width="3.0" stroke-linejoin="round"/>
    <path d="M 204 204 C 148 196 100 208 58 240" fill="none" stroke="url(#tempestGold)" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M 192 218 C 148 216 108 226 76 244" fill="none" stroke="#ffffff" stroke-opacity="0.68" stroke-width="1.4" stroke-linecap="round"/>

    <!-- Main dramatic billowing storm-obsidian half-cape (layered folds + airflow crest) -->
    <path d="M 192 222 C 126 250 74 328 48 438 C 36 498 28 552 26 594 C 72 580 124 562 168 542 C 188 532 194 472 198 414 Z"
          fill="url(#stormObsidian)" stroke="#0a1424" stroke-width="3.4" stroke-linejoin="round"/>
    <!-- Sculpted cel-shaded fold highlight -->
    <path d="M 188 238 C 140 278 96 356 72 454 C 98 436 124 416 146 392 C 166 340 182 288 188 238 Z"
          fill="#264b78" fill-opacity="0.46"/>
    <!-- Luminous hurricane-cyan inner lining fold -->
    <path d="M 184 358 C 146 436 104 510 50 582 C 92 569 138 553 174 534 C 194 480 198 418 194 362 Z"
          fill="url(#capeLining)" stroke="#0a1424" stroke-width="2.4" stroke-linejoin="round"/>
    <!-- Hurricane turbine compass & speed lines embroidered inside cape -->
    <g clip-path="url(#capeClip)" opacity="0.90">
      <circle cx="110" cy="490" r="70" fill="none" stroke="#ffd966" stroke-width="1.3" stroke-opacity="0.52"/>
      <circle cx="110" cy="490" r="48" fill="none" stroke="#52f8f2" stroke-width="1.2" stroke-dasharray="6 4" stroke-opacity="0.72"/>
      <path d="M 110 444 C 138 449 152 472 145 498 M 110 536 C 82 531 68 508 75 482 M 66 490 C 80 464 116 455 142 473"
            fill="none" stroke="#fff3c4" stroke-width="1.6" stroke-linecap="round" stroke-opacity="0.78"/>
      <path d="M 68 358 L 150 322 M 56 404 L 154 362 M 46 452 L 158 406"
            stroke="#52f8f2" stroke-width="1.3" stroke-opacity="0.32" stroke-linecap="round"/>
      <circle cx="110" cy="490" r="4.6" fill="#ffffff" stroke="#0a1424" stroke-width="1.1"/>
    </g>
    <!-- Double champagne-gold + electric-cyan glowing hem trim -->
    <path d="M 26 594 C 72 580 124 562 168 542" fill="none" stroke="url(#tempestGold)" stroke-width="5.6" stroke-linecap="round"/>
    <path d="M 33 583 C 76 570 125 553 166 534" fill="none" stroke="#54f8f0" stroke-width="2.4" stroke-linecap="round"/>

    <!-- Right-side whipping secondary aero coat-tail (starts cleanly below elbow at y=390 for crisp arm idle motion!) -->
    <path d="M 326 392 C 360 446 390 498 418 544 C 378 548 346 538 322 520 L 316 416 Z"
          fill="url(#stormObsidian)" stroke="#0a1424" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M 326 510 C 352 528 384 538 414 536" fill="none" stroke="url(#tempestGold)" stroke-width="4.6" stroke-linecap="round"/>
    <path d="M 334 501 C 358 517 386 525 408 525" fill="none" stroke="#4af7ee" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M 346 462 L 382 486 L 360 512" fill="none" stroke="#ffd966" stroke-width="1.5" stroke-opacity="0.82" stroke-linejoin="round"/>
  </g>

  <!-- ============ LAYER 2: BESPOKE HURRICANE AERO-BLADE RACKET (MOUNTED STRAIGHT INTO RIGHT FIST!) ============ -->
  <!-- Base racket center (440, 86) -> SVG (445, 116), shaft exits head at (428, 171) -> enters fist at (407, 240) -->
  <g id="tempest-racket">
    <!-- Precision tapered carbon-gold shaft plunging cleanly into gripping fist -->
    <path d="M 429 170 L 404 248" stroke="#0a1424" stroke-width="9.2" stroke-linecap="round"/>
    <path d="M 429 170 L 404 248" stroke="url(#tempestGold)" stroke-width="5.2" stroke-linecap="round"/>
    <path d="M 429 170 L 404 248" stroke="#58f8f2" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="10 6"/>
    <!-- Racket head centered accurately at (446, 115) rotate(18) -->
    <g transform="translate(446, 115) rotate(18)">
      <!-- T-joint sculpted champagne-gold stabilizer -->
      <polygon points="0,53 9,66 0,77 -9,66" fill="url(#tempestGold)" stroke="#0a1424" stroke-width="2.2" stroke-linejoin="round"/>
      <!-- Crystal-clear taut string bed + crisp golden hurricane stencil (no muddy fog!) -->
      <g clip-path="url(#rkClip)">
        <ellipse cx="0" cy="0" rx="46" ry="59" fill="#0d2542" fill-opacity="0.16"/>
        <g stroke="#eefeff" stroke-opacity="0.88" stroke-width="1.05">
          <line x1="-32" y1="-62" x2="-32" y2="62"/><line x1="-21" y1="-62" x2="-21" y2="62"/>
          <line x1="-10.5" y1="-62" x2="-10.5" y2="62"/><line x1="0" y1="-62" x2="0" y2="62"/>
          <line x1="10.5" y1="-62" x2="10.5" y2="62"/><line x1="21" y1="-62" x2="21" y2="62"/>
          <line x1="32" y1="-62" x2="32" y2="62"/>
          <line x1="-48" y1="-44" x2="48" y2="-44"/><line x1="-48" y1="-29" x2="48" y2="-29"/>
          <line x1="-48" y1="-14.5" x2="48" y2="-14.5"/><line x1="-48" y1="0" x2="48" y2="0"/>
          <line x1="-48" y1="14.5" x2="48" y2="14.5"/><line x1="-48" y1="29" x2="48" y2="29"/>
          <line x1="-48" y1="44" x2="48" y2="44"/>
        </g>
        <!-- Crisp Hurricane Eye Stencil painted on strings -->
        <path d="M 0 -20 C 13 -18 18 -3 11 7 M 14 11 C 7 21 -7 21 -13 9 M -16 -7 C -11 -20 4 -23 13 -14"
              fill="none" stroke="#ffd966" stroke-width="2.4" stroke-linecap="round" stroke-opacity="0.92"/>
        <circle cx="0" cy="0" r="3.8" fill="#4af7ee"/>
      </g>
      <!-- Thin-blade aerodynamic obsidian + electric-cyan + champagne-gold frame -->
      <ellipse cx="0" cy="0" rx="46" ry="59" fill="none" stroke="#0a1424" stroke-width="9.5"/>
      <ellipse cx="0" cy="0" rx="46" ry="59" fill="none" stroke="url(#racketFrame)" stroke-width="5.6"/>
      <ellipse cx="0" cy="0" rx="42.8" ry="55.8" fill="none" stroke="#78fff8" stroke-opacity="0.82" stroke-width="1.3"/>
      <!-- Gold aero grommet fins at 12, 3, 9 o'clock -->
      <polygon points="0,-65 7,-57 0,-51 -7,-57" fill="url(#tempestGold)" stroke="#0a1424" stroke-width="1.7"/>
      <rect x="-50.5" y="-7" width="7" height="14" rx="2.2" fill="url(#tempestGold)" stroke="#0a1424" stroke-width="1.7"/>
      <rect x="43.5" y="-7" width="7" height="14" rx="2.2" fill="url(#tempestGold)" stroke="#0a1424" stroke-width="1.7"/>
      <!-- Sleek supersonic cyan-gold air stream curving smoothly along outer rim -->
      <path d="M -52 24 C -62 -8 -40 -52 10 -63 C 46 -70 66 -40 58 -10"
            fill="none" stroke="url(#windRibbonA)" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M 54 -22 C 60 16 32 52 -14 60"
            fill="none" stroke="url(#windRibbonB)" stroke-width="2.4" stroke-linecap="round"/>
    </g>
  </g>

  <!-- ============ LAYER 3: RECOLORED BASE LINGFENG FIGURE (100% INTACT SKIN & FACE) ============ -->
  <image href="{body_uri}" x="{BX}" y="{BY}" width="{BW}" height="{BH}" preserveAspectRatio="none"/>

  <!-- ============ LAYER 4: SCULPTED HURRICANE AERO-TECH COUTURE OVERLAYS ============ -->
  <g id="costume-overlays">
    <!-- Clean, sculpted upturned storm collar framing neck cleanly below jaw (y >= 198) -->
    <path d="M 220 208 L 236 196 L 250 222 L 266 232 L 284 222 L 298 196 L 314 208 L 308 242 L 266 262 L 224 242 Z"
          fill="url(#obsidianDeep)" stroke="#0a1424" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M 236 198 L 250 220 L 266 230 L 284 220 L 298 198" fill="none" stroke="url(#tempestGold)" stroke-width="3.0" stroke-linecap="round"/>
    <path d="M 226 237 L 266 256 L 306 237" fill="none" stroke="#4af7ee" stroke-width="2.0" stroke-linecap="round"/>

    <!-- Fitted Multi-Layered Aero-Tech Windbreaker Jacket Flanks (Sleek diagonal silver speed-ribs, never bulky!) -->
    <path d="M 192 220 C 210 216 228 224 238 246 L 244 344 L 220 356 L 194 426 L 180 420 C 181 354 185 282 192 220 Z"
          fill="url(#jacketShade)" stroke="#0a1424" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Narrow sculpted storm-silver aero speed rib on left chest flank -->
    <path d="M 196 244 L 226 258 L 232 284 L 200 272 Z" fill="url(#aeroSilver)" stroke="#0a1424" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M 202 286 L 234 298 L 237 316 L 204 306 Z" fill="#1e4d6e" stroke="#4af7ee" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M 238 246 L 244 344 L 220 356" fill="none" stroke="url(#tempestGold)" stroke-width="3.0" stroke-linecap="round"/>
    <path d="M 210 362 L 200 420" fill="none" stroke="#4af7ee" stroke-width="2.0" stroke-linecap="round"/>

    <path d="M 332 220 C 316 216 300 224 292 246 L 286 344 L 310 356 L 328 424 L 341 418 C 341 352 338 282 332 220 Z"
          fill="url(#jacketShade)" stroke="#0a1424" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Narrow sculpted storm-silver aero speed rib on right chest flank -->
    <path d="M 328 244 L 300 258 L 296 284 L 324 272 Z" fill="url(#aeroSilver)" stroke="#0a1424" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M 322 286 L 294 298 L 292 316 L 320 306 Z" fill="#1e4d6e" stroke="#4af7ee" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M 292 246 L 286 344 L 310 356" fill="none" stroke="url(#tempestGold)" stroke-width="3.0" stroke-linecap="round"/>
    <path d="M 316 362 L 324 418" fill="none" stroke="#4af7ee" stroke-width="2.0" stroke-linecap="round"/>

    <!-- Sculpted Carbon-Fiber & Gold Aero Shoulder Winglets -->
    <path d="M 168 250 C 174 216 200 200 232 206 L 236 224 C 214 222 196 236 186 258 Z"
          fill="url(#obsidianDeep)" stroke="#0a1424" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M 168 250 C 176 218 202 202 232 206" fill="none" stroke="url(#tempestGold)" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M 180 244 C 190 226 208 216 226 216" fill="none" stroke="#4af7ee" stroke-width="2.2" stroke-linecap="round"/>

    <path d="M 354 248 C 348 216 324 200 296 206 L 292 224 C 312 222 330 236 340 256 Z"
          fill="url(#obsidianDeep)" stroke="#0a1424" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M 354 248 C 346 218 324 202 296 206" fill="none" stroke="url(#tempestGold)" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M 342 242 C 332 226 316 216 300 216" fill="none" stroke="#4af7ee" stroke-width="2.2" stroke-linecap="round"/>

    <!-- Radiant Hurricane Eye Chest Core Emblem -->
    <g transform="translate(265, 292)">
      <circle cx="0" cy="0" r="28" fill="url(#eyeCoreGlow)"/>
      <circle cx="0" cy="0" r="18.5" fill="#091628" fill-opacity="0.95" stroke="url(#tempestGold)" stroke-width="2.4"/>
      <circle cx="0" cy="0" r="14.2" fill="none" stroke="#4af7ee" stroke-width="1.1" stroke-dasharray="5 3"/>
      <path d="M 0 -12 C 8.5 -11 12 -2.5 7.5 4 M 10 6.5 C 5.5 13 -4.5 13 -8.5 5.5 M -10 -4.5 C -7.5 -12 2 -14 7.5 -8.5"
            fill="none" stroke="url(#hurricaneCyan)" stroke-width="2.8" stroke-linecap="round"/>
      <circle cx="0" cy="0" r="4.2" fill="#ffffff" stroke="#ffd966" stroke-width="1.4"/>
    </g>

    <!-- Aero-Tech Waist Belt, Hurricane Clasp & Asymmetric Wind-Sash -->
    <path d="M 186 426 Q 262 440 334 428 L 338 448 Q 262 460 182 446 Z"
          fill="url(#obsidianDeep)" stroke="#0a1424" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M 186 428 Q 262 442 334 430" fill="none" stroke="url(#tempestGold)" stroke-width="2.6"/>
    <path d="M 182 444 Q 262 458 337 446" fill="none" stroke="#4af7ee" stroke-width="2.0"/>
    <g transform="translate(262, 442)">
      <polygon points="0,-12 18,0 0,12 -18,0" fill="url(#tempestGold)" stroke="#0a1424" stroke-width="2.2"/>
      <polygon points="0,-6.8 10.5,0 0,6.8 -10.5,0" fill="url(#hurricaneCyan)" stroke="#0a1424" stroke-width="1.3"/>
      <circle cx="0" cy="0" r="2.5" fill="#ffffff"/>
    </g>
    <!-- Whipping cyan-gold waist sash ribbon -->
    <path d="M 206 447 L 190 526 L 204 540 L 218 520 L 220 450 Z"
          fill="url(#capeLining)" stroke="#0a1424" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M 194 518 L 204 535 L 214 516" fill="none" stroke="url(#tempestGold)" stroke-width="2.6"/>
    <path d="M 211 462 L 204 512" fill="none" stroke="#ffffff" stroke-opacity="0.72" stroke-width="1.5" stroke-linecap="round"/>

    <!-- Tech Shorts Aero-Silver Wing Stripes & Gold Hem Trim -->
    <path d="M 183 452 L 172 518" fill="none" stroke="url(#aeroSilver)" stroke-width="4.0" stroke-linecap="round"/>
    <path d="M 185 454 L 175 516" fill="none" stroke="#4af7ee" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M 335 452 L 346 518" fill="none" stroke="url(#aeroSilver)" stroke-width="4.0" stroke-linecap="round"/>
    <path d="M 333 454 L 343 516" fill="none" stroke="#4af7ee" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M 171 520 Q 214 532 248 522" fill="none" stroke="url(#tempestGold)" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M 274 522 Q 310 532 347 518" fill="none" stroke="url(#tempestGold)" stroke-width="2.8" stroke-linecap="round"/>

    <!-- Anatomically Aligned Carbon-Gold Hurricane Knee Guard on Viewer-Left Knee (base x=142, y=605 -> SVG x=180, y=578) -->
    <g id="knee-guard">
      <path d="M 156 566 Q 180 560 205 568 L 201 612 Q 177 620 153 610 Z"
            fill="url(#obsidianDeep)" stroke="#0a1424" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M 158 572 Q 180 567 203 574" fill="none" stroke="url(#tempestGold)" stroke-width="2.6"/>
      <path d="M 155 604 Q 177 611 199 605" fill="none" stroke="url(#tempestGold)" stroke-width="2.6"/>
      <path d="M 164 588 L 178 581 L 193 588 L 178 596 Z" fill="url(#hurricaneCyan)" stroke="#0a1424" stroke-width="1.4"/>
      <circle cx="178" cy="588.5" r="2.0" fill="#ffffff"/>
    </g>

    <!-- Anatomically Fitted Aero Wristbands (aligned cleanly along real left/right wrist axes) -->
    <g transform="translate(107, 286) rotate(-52)">
      <rect x="-16" y="-8.5" width="32" height="17" rx="5" fill="url(#obsidianDeep)" stroke="#0a1424" stroke-width="2.2"/>
      <line x1="-13" y1="-4" x2="13" y2="-4" stroke="url(#tempestGold)" stroke-width="2.4"/>
      <line x1="-13" y1="4" x2="13" y2="4" stroke="#4af7ee" stroke-width="2.2"/>
    </g>
    <g transform="translate(377, 304) rotate(56)">
      <rect x="-15.5" y="-8" width="31" height="16" rx="5" fill="url(#obsidianDeep)" stroke="#0a1424" stroke-width="2.2"/>
      <line x1="-12.5" y1="-3.8" x2="12.5" y2="-3.8" stroke="url(#tempestGold)" stroke-width="2.4"/>
      <line x1="-12.5" y1="3.8" x2="12.5" y2="3.8" stroke="#4af7ee" stroke-width="2.2"/>
    </g>

    <!-- Aero Wing Sneakers & Compression Sock Rings -->
    <path d="M 156 710 Q 178 715 200 710" fill="none" stroke="url(#tempestGold)" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M 156 717 Q 178 722 200 717" fill="none" stroke="#4af7ee" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M 248 708 Q 272 713 294 708" fill="none" stroke="url(#tempestGold)" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M 248 715 Q 272 720 294 715" fill="none" stroke="#4af7ee" stroke-width="2.2" stroke-linecap="round"/>
    <!-- Luminous electric-cyan air-cushion soles -->
    <path d="M 134 794 Q 182 804 232 792" fill="none" stroke="#38f3ea" stroke-width="5.0" stroke-linecap="round"/>
    <path d="M 134 794 Q 182 804 232 792" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M 252 792 Q 312 805 372 792" fill="none" stroke="#38f3ea" stroke-width="5.0" stroke-linecap="round"/>
    <path d="M 252 792 Q 312 805 372 792" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Champagne-gold aero wing emblems on sneakers -->
    <path d="M 156 768 L 194 756 L 184 772 L 198 770 L 166 782 Z" fill="url(#tempestGold)" stroke="#0a1424" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M 284 762 L 326 752 L 314 768 L 330 767 L 294 778 Z" fill="url(#tempestGold)" stroke="#0a1424" stroke-width="1.5" stroke-linejoin="round"/>

    <!-- Crisp subtle swirl ring around held shuttlecock -->
    <g transform="translate(88, 206)">
      <ellipse cx="0" cy="0" rx="28" ry="11" transform="rotate(-18)" fill="none" stroke="#4af7ee" stroke-width="2.0" stroke-opacity="0.72"/>
      <ellipse cx="0" cy="0" rx="22" ry="8" transform="rotate(14)" fill="none" stroke="#ffd966" stroke-width="1.5" stroke-opacity="0.72"/>
    </g>
  </g>

  <!-- ============ LAYER 5: CLEAN HEAD OVERLAY + PRECISELY ALIGNED HEADBAND DETAILS ============ -->
  <image href="{head_uri}" x="{BX}" y="{BY}" width="{BW}" height="{BH}" preserveAspectRatio="none"/>

  <g id="head-accessories">
    <!-- Twin dynamic cyan-gold headband ribbon tails streaming from the left knot (base x=165, y=82 -> SVG x=200, y=113) -->
    <path d="M 200 112 C 170 116 142 130 118 152 C 138 147 162 143 184 140 C 194 130 200 120 204 113 Z"
          fill="url(#stormObsidian)" stroke="#0a1424" stroke-width="2.1" stroke-linejoin="round"/>
    <path d="M 197 117 C 170 123 148 134 128 148" fill="none" stroke="#4af7ee" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M 201 122 C 178 131 158 146 142 163 C 160 156 178 149 194 143 Z"
          fill="url(#tempestGold)" stroke="#0a1424" stroke-width="1.7" stroke-linejoin="round"/>

    <!-- Precise headband brow gold + cyan piping (base brow y=60..73 -> SVG y=93..105, completely above eyebrows!) -->
    <path d="M 222 98 Q 266 90 308 97" fill="none" stroke="url(#tempestGold)" stroke-width="2.3" stroke-linecap="round"/>
    <path d="M 224 106 Q 266 99 306 105" fill="none" stroke="#4af7ee" stroke-width="1.7" stroke-linecap="round"/>
    <!-- Central Champagne-Gold & Cyan Hurricane-Eye Forehead Crest -->
    <g transform="translate(274, 97)">
      <polygon points="0,-6.5 11.5,0 0,6.5 -11.5,0" fill="url(#tempestGold)" stroke="#0a1424" stroke-width="1.5"/>
      <circle cx="0" cy="0" r="3.2" fill="#4af7ee" stroke="#0a1424" stroke-width="1.0"/>
      <circle cx="-0.7" cy="-0.7" r="1.1" fill="#ffffff"/>
    </g>
  </g>

  <!-- ============ LAYER 6: CLEAN CAPE-ATTACHED WIND ACCENTS (SEAM-FREE FOR 6-LAYER IDLE!) ============ -->
  <g id="foreground-wind">
    <!-- Crisp storm wind streaks hugging the lower-left cape cleanly without crossing the leg seam -->
    <path d="M 152 440 C 110 462 84 504 68 560" fill="none" stroke="url(#windRibbonA)" stroke-width="3.6" stroke-linecap="round" opacity="0.78"/>
    <path d="M 142 456 C 108 478 90 512 78 556" fill="none" stroke="url(#windRibbonB)" stroke-width="1.8" stroke-linecap="round" opacity="0.82"/>
    <!-- Crisp 4-point storm sparks -->
    <path d="M 118 486 L 120.5 493 L 128 495.5 L 120.5 498 L 118 505 L 115.5 498 L 108 495.5 L 115.5 493 Z" fill="#68fff8"/>
    <path d="M 380 448 L 382.5 454.5 L 389 457 L 382.5 459.5 L 380 466 L 377.5 459.5 L 371 457 L 377.5 454.5 Z" fill="#ffd966"/>
  </g>
</svg>
</body>
</html>'''


def render_svg_png(svg_html: str, width: int, height: int, scale: int = 2) -> Image.Image:
    """Rasterize an SVG HTML document in Chromium at 2x scale and downsample with LANCZOS."""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=scale)
        page.set_content(svg_html)
        page.wait_for_timeout(120)
        png_bytes = page.locator('#art').screenshot(omit_background=True)
        browser.close()
    hi = Image.open(io.BytesIO(png_bytes)).convert('RGBA')
    return hi.resize((width, height), Image.Resampling.LANCZOS)


def build_portrait() -> Image.Image:
    if SRC.exists():
        cut = cutout(SRC)
        ys, xs = np.where(np.asarray(cut)[..., 3] > 40)
        cut = cut.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
        sc = min((W - 8) / cut.width, (H - 6) / cut.height)
        res = cut.resize((round(cut.width * sc), round(cut.height * sc)), Image.Resampling.LANCZOS)
        port = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        port.alpha_composite(res, ((W - res.width) // 2, H - res.height - 2))
        return port

    body_img, head_img = tempest_recolor_portrait()
    svg_html = build_portrait_svg(img_to_data_uri(body_img), img_to_data_uri(head_img))
    return render_svg_png(svg_html, W, H, scale=2)


def build_avatar(portrait: Image.Image) -> Image.Image:
    """Crop a sharp, expressive 144x144 avatar centered cleanly on Lingfeng's face & storm headband."""
    return portrait.crop((170, 46, 346, 222)).resize((144, 144), Image.Resampling.LANCZOS)


def build_rig() -> Image.Image:
    """Build 768x1024 12-part court animation atlas from Lingfeng's rig with 100% intact eyes & mouth."""
    rig = Image.open(ART / 'lingfeng/rig.png').convert('RGBA')
    arr = np.array(rig).astype(float)
    r, g, b, a = arr.transpose(2, 0, 1)
    yy, xx = np.mgrid[0:rig.height, 0:rig.width]
    skin = skin_mask(arr)
    mn = arr[..., :3].min(axis=2)
    mx = arr[..., :3].max(axis=2)

    # STRICT RIG FACE PROTECTION (measured in lingfeng/rig.png head 22,12,211,232):
    # Eyes & white sclera sit at x=112..224, y=144..178; smiling teeth sit at x=140..202, y=202..216.
    # Headband brow ends at y=126; headband tail is strictly x <= 98.
    rig_face_keep = (xx >= 104) & (xx <= 232) & (yy >= 127) & (yy <= 238)

    # 1. Head & HeadBack (y < 252, x < 512): headband ONLY above y<=127 or tail x<=102, NEVER touching face_keep!
    head_front = (yy < 252) & (xx < 256)
    head_back = (yy < 252) & (xx >= 256) & (xx < 512)
    hb_front = head_front & (~rig_face_keep) & ((yy >= 84) & (yy <= 128) | ((xx <= 104) & (yy >= 120) & (yy <= 186)))
    hb_back = head_back & (yy >= 92) & (yy <= 152)
    hb = (hb_front | hb_back) & (a > 25) & (~skin) & (mn > 155) & ((mx - mn) < 55)
    lum_hb = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    arr[hb, 0] = np.clip(12 + lum_hb[hb] * 26, 0, 255)
    arr[hb, 1] = np.clip(26 + lum_hb[hb] * 50, 0, 255)
    arr[hb, 2] = np.clip(44 + lum_hb[hb] * 76, 0, 255)

    # Hair: sleek obsidian-indigo matching portrait, NEVER touching rig_face_keep!
    hair_zone = (head_front | head_back) & (a > 25) & (~skin) & (~rig_face_keep) & (~hb)
    hair = hair_zone & (r < 140) & (g < 120) & (b < 125)
    lum_h = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    arr[hair, 0] = np.clip(10 + lum_h[hair] * 42, 0, 255)
    arr[hair, 1] = np.clip(18 + lum_h[hair] * 68, 0, 255)
    arr[hair, 2] = np.clip(34 + lum_h[hair] * 108, 0, 255)
    # Subtle electric-cyan highlight strictly on upper spiky crown tips
    hair_tips = hair & (yy < 64)
    t_tip = np.clip((64.0 - yy[hair_tips]) / 46.0, 0.0, 1.0) ** 1.3 * 0.62
    arr[hair_tips, 0] = np.clip(arr[hair_tips, 0] * (1 - t_tip) + 64 * t_tip, 0, 255)
    arr[hair_tips, 1] = np.clip(arr[hair_tips, 1] * (1 - t_tip) + 238 * t_tip, 0, 255)
    arr[hair_tips, 2] = np.clip(arr[hair_tips, 2] * (1 - t_tip) + 244 * t_tip, 0, 255)

    # 2. Jersey & sleeves (torso, torsoBack, upperArm) -> deep storm-obsidian aero fabric
    cloth_zone = (
        ((xx >= 516) & (yy <= 254))
        | ((xx <= 254) & (yy >= 256) & (yy <= 512))
        | ((xx >= 516) & (yy >= 256) & (yy <= 512))
    ) & (a > 20) & (~skin)
    red_cloth = cloth_zone & is_saturated_red(r, g, b)
    lum_c = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    arr[red_cloth, 0] = np.clip(12 + lum_c[red_cloth] * 36, 0, 255)
    arr[red_cloth, 1] = np.clip(28 + lum_c[red_cloth] * 66, 0, 255)
    arr[red_cloth, 2] = np.clip(48 + lum_c[red_cloth] * 98, 0, 255)
    dark_red = cloth_zone & (r > 75) & (r > g * 1.42) & (r > b * 1.38) & (g < 105) & (~red_cloth)
    arr[dark_red, 0] = np.clip(8 + lum_c[dark_red] * 24, 0, 255)
    arr[dark_red, 1] = np.clip(18 + lum_c[dark_red] * 48, 0, 255)
    arr[dark_red, 2] = np.clip(32 + lum_c[dark_red] * 72, 0, 255)

    # 3. Hips (shorts: x 256..512, y 256..512) -> matte carbon-obsidian + electric cyan side stripes
    hips_zone = (xx >= 256) & (xx <= 512) & (yy >= 256) & (yy <= 512) & (a > 20) & (~skin)
    hips_navy = hips_zone & (b >= r) & (r < 98) & (g < 105)
    lum_n = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    arr[hips_navy, 0] = np.clip(10 + lum_n[hips_navy] * 30, 0, 255)
    arr[hips_navy, 1] = np.clip(20 + lum_n[hips_navy] * 48, 0, 255)
    arr[hips_navy, 2] = np.clip(36 + lum_n[hips_navy] * 72, 0, 255)
    hips_red = hips_zone & is_saturated_red(r, g, b)
    arr[hips_red, 0] = 56
    arr[hips_red, 1] = 243
    arr[hips_red, 2] = 234

    # 4. Calf socks & Shoes (y >= 768) -> storm-silver + electric cyan + champagne gold
    foot_zone = (yy >= 768) & (a > 20) & (~skin)
    shoe_red = foot_zone & is_saturated_red(r, g, b)
    arr[shoe_red, 0] = np.clip(30 + r[shoe_red] * 0.14, 0, 255)
    arr[shoe_red, 1] = np.clip(190 + g[shoe_red] * 0.30, 0, 255)
    arr[shoe_red, 2] = np.clip(224 + b[shoe_red] * 0.14, 0, 255)
    shoe_orange = foot_zone & (r > 180) & (g > 110) & (b < 95) & ((r - b) > 100)
    arr[shoe_orange, 0] = 255
    arr[shoe_orange, 1] = 217
    arr[shoe_orange, 2] = 102
    shoe_w = foot_zone & (mn > 195) & ((mx - mn) < 34)
    arr[shoe_w, 0] = np.clip(r[shoe_w] * 0.94, 0, 255)
    arr[shoe_w, 1] = np.clip(g[shoe_w] * 0.98, 0, 255)
    arr[shoe_w, 2] = np.clip(b[shoe_w] * 1.00, 0, 255)

    base = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGBA')

    # High-craft 2x supersampled SVG armor & emblem detailing clipped cleanly to base rig alpha
    rig_svg = '''<!doctype html>
<html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;overflow:hidden;}</style></head>
<body>
<svg id="art" xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
  <defs>
    <linearGradient id="gGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff8d4"/><stop offset="45%" stop-color="#ffd966"/><stop offset="100%" stop-color="#c98520"/>
    </linearGradient>
    <linearGradient id="gCyan" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#dcffff"/><stop offset="50%" stop-color="#38f3ea"/><stop offset="100%" stop-color="#0b86a8"/>
    </linearGradient>
    <linearGradient id="gSilver" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#9ec5dc"/>
    </linearGradient>
  </defs>

  <!-- HEAD (22,12,211,232): crisp gold & cyan headband brow trim + forehead diamond crest (strictly above eyes!) -->
  <path d="M 102 104 Q 166 95 228 105" fill="none" stroke="url(#gGold)" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M 96 116 Q 164 108 226 116" fill="none" stroke="#4af7ee" stroke-width="3.0" stroke-linecap="round"/>
  <path d="M 32 142 Q 56 136 86 130" fill="none" stroke="#4af7ee" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M 34 152 Q 56 146 84 139" fill="none" stroke="url(#gGold)" stroke-width="2.6" stroke-linecap="round"/>
  <g transform="translate(182, 107)">
    <polygon points="0,-9 14,0 0,9 -14,0" fill="url(#gGold)" stroke="#0a1424" stroke-width="2.0"/>
    <circle cx="0" cy="0" r="4.0" fill="#4af7ee" stroke="#0a1424" stroke-width="1.3"/>
    <circle cx="-0.9" cy="-0.9" r="1.3" fill="#ffffff"/>
  </g>

  <!-- HEAD BACK (273,12,221,232): gold & cyan wrap band -->
  <path d="M 284 114 Q 384 102 486 116" fill="none" stroke="url(#gGold)" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M 286 126 Q 384 114 484 128" fill="none" stroke="#4af7ee" stroke-width="3.2" stroke-linecap="round"/>

  <!-- TORSO FRONT (538,12,204,232): sleek diagonal aero-silver speed panels + hurricane chest core + gold trim -->
  <path d="M 564 78 L 614 96 L 616 128 L 568 112 Z" fill="url(#gSilver)" stroke="#0a1424" stroke-width="2.2" stroke-linejoin="round" opacity="0.92"/>
  <path d="M 716 78 L 666 96 L 664 128 L 712 112 Z" fill="url(#gSilver)" stroke="#0a1424" stroke-width="2.2" stroke-linejoin="round" opacity="0.92"/>
  <path d="M 556 54 Q 600 42 620 68 L 618 178" fill="none" stroke="url(#gGold)" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M 724 54 Q 680 42 660 68 L 662 178" fill="none" stroke="url(#gGold)" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M 604 42 Q 640 76 676 42" fill="none" stroke="#4af7ee" stroke-width="3.6" stroke-linecap="round"/>
  <g transform="translate(640, 122)">
    <circle cx="0" cy="0" r="23" fill="#081526" stroke="url(#gGold)" stroke-width="3.0"/>
    <circle cx="0" cy="0" r="17.5" fill="none" stroke="#4af7ee" stroke-width="1.5" stroke-dasharray="6 4"/>
    <path d="M 0 -14 C 10.5 -13 14.5 -3 9 5 M 12.5 8 C 6.5 15.5 -6 15.5 -9.5 6.5 M -12.5 -5.5 C -8.5 -14.5 3 -16.5 9.5 -9.5"
          fill="none" stroke="url(#gCyan)" stroke-width="3.4" stroke-linecap="round"/>
    <circle cx="0" cy="0" r="4.8" fill="#ffffff" stroke="#ffd966" stroke-width="1.5"/>
  </g>
  <path d="M 578 224 Q 640 232 702 224" fill="none" stroke="url(#gGold)" stroke-width="5.2" stroke-linecap="round"/>
  <path d="M 580 214 Q 640 222 700 214" fill="none" stroke="#4af7ee" stroke-width="2.8" stroke-linecap="round"/>

  <!-- TORSO BACK (23,268,209,232): Twin Hurricane Wing-Blade Emblem + spine core -->
  <path d="M 92 296 Q 128 318 164 296" fill="none" stroke="url(#gGold)" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M 122 362 L 56 322 L 74 354 L 48 358 L 94 388 L 72 396 L 118 412 Z"
        fill="url(#gSilver)" stroke="#0a1424" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M 134 362 L 200 322 L 182 354 L 208 358 L 162 388 L 184 396 L 138 412 Z"
        fill="url(#gSilver)" stroke="#0a1424" stroke-width="2.4" stroke-linejoin="round"/>
  <path d="M 120 366 L 64 334 M 136 366 L 192 334" stroke="#4af7ee" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M 128 320 L 128 470" stroke="#4af7ee" stroke-width="3.0" stroke-dasharray="10 6" stroke-linecap="round"/>
  <g transform="translate(128, 384)">
    <polygon points="0,-16 14,0 0,16 -14,0" fill="url(#gGold)" stroke="#0a1424" stroke-width="2.4"/>
    <circle cx="0" cy="0" r="5.5" fill="#4af7ee" stroke="#ffffff" stroke-width="1.4"/>
  </g>
  <path d="M 66 480 Q 128 488 190 480" fill="none" stroke="url(#gGold)" stroke-width="5.2" stroke-linecap="round"/>

  <!-- HIPS (268,300,232,168): obsidian belt + gold buckle + cyan-gold hem stripes -->
  <rect x="292" y="308" width="184" height="18" rx="6" fill="#091526" stroke="url(#gGold)" stroke-width="3.2"/>
  <g transform="translate(384, 317)">
    <polygon points="0,-12 20,0 0,12 -20,0" fill="url(#gGold)" stroke="#0a1424" stroke-width="2.2"/>
    <circle cx="0" cy="0" r="4.2" fill="#4af7ee"/>
  </g>
  <path d="M 288 450 Q 332 458 372 450" fill="none" stroke="url(#gGold)" stroke-width="4.2" stroke-linecap="round"/>
  <path d="M 396 450 Q 436 458 480 450" fill="none" stroke="url(#gGold)" stroke-width="4.2" stroke-linecap="round"/>

  <!-- UPPER ARM (593,268,94,232): gold & cyan sleeve cuff -->
  <path d="M 596 364 Q 640 374 684 364" fill="none" stroke="url(#gGold)" stroke-width="5.2" stroke-linecap="round"/>
  <path d="M 596 355 Q 640 365 684 355" fill="none" stroke="#4af7ee" stroke-width="3.2" stroke-linecap="round"/>

  <!-- FOREARM (90,524,76,232): glowing cyan-gold hurricane wristband -->
  <rect x="92" y="692" width="72" height="34" rx="8" fill="#0b1a2e" stroke="#0a1424" stroke-width="2.6"/>
  <line x1="94" y1="700" x2="162" y2="700" stroke="url(#gGold)" stroke-width="4.2"/>
  <line x1="94" y1="716" x2="162" y2="716" stroke="#4af7ee" stroke-width="4.2"/>

  <!-- CALF (88,780,79,232): cyan-gold compression sock rings -->
  <line x1="92" y1="952" x2="164" y2="952" stroke="url(#gGold)" stroke-width="5.0"/>
  <line x1="92" y1="964" x2="164" y2="964" stroke="#4af7ee" stroke-width="4.0"/>

  <!-- SHOE FRONT & SHOE SIDE: gold wing + glowing cyan sole -->
  <path d="M 342 938 L 384 918 L 426 938 L 384 946 Z" fill="url(#gGold)" stroke="#0a1424" stroke-width="2.2"/>
  <path d="M 326 984 Q 384 996 442 984" fill="none" stroke="#38f3ea" stroke-width="7.0" stroke-linecap="round"/>
  <path d="M 326 984 Q 384 996 442 984" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>

  <path d="M 564 912 L 642 894 L 622 920 L 652 918 L 584 934 Z" fill="url(#gGold)" stroke="#0a1424" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M 536 960 Q 640 972 746 958" fill="none" stroke="#38f3ea" stroke-width="7.5" stroke-linecap="round"/>
  <path d="M 536 960 Q 640 972 746 958" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round"/>
</svg>
</body></html>'''

    overlay = render_svg_png(rig_svg, rig.width, rig.height, scale=2)
    out = Image.alpha_composite(base, overlay)
    out.putalpha(base.getchannel('A'))
    return out


def build_expression() -> tuple[Image.Image, list[int]]:
    """Map Lingfeng's artist-drawn 5-frame expression strip directly into Tempest's 548x820 face space.

    Because Tempest leaves 100% of Lingfeng's face, eyes, skin tones, and smile untouched,
    mapping his authentic painted expression frames gives silky-smooth glance, half-blink,
    full-blink, smile, and wink animations with zero harsh oval cutouts!
    """
    manifest = json.loads((ART / 'manifest.json').read_text())
    bx0, by0, bw0, bh0 = manifest['characters']['lingfeng']['expression']  # [190, 68, 99, 95]
    src = Image.open(ART / 'lingfeng/expression.png').convert('RGBA')

    rx = round(BX + bx0 * SX)
    ry = round(BY + by0 * SY)
    rw = round(bw0 * SX)
    rh = round(bh0 * SY)

    sheet = Image.new('RGBA', (rw * 5, rh), (0, 0, 0, 0))
    for i in range(5):
        tile = src.crop((i * bw0, 0, (i + 1) * bw0, bh0))
        scaled = tile.resize((rw, rh), Image.Resampling.LANCZOS)
        # Ensure nothing above the forehead hairline/headband (top 11px) can bleed onto the headband trim
        arr = np.array(scaled)
        arr[:11, :, 3] = 0
        sheet.paste(Image.fromarray(arr, 'RGBA'), (i * rw, 0))
    return sheet, [rx, ry, rw, rh]


def texture_revision() -> str:
    h = hashlib.sha256()
    for kind in ['portrait', 'avatar', 'rig', 'expression', 'idle']:
        p = DST / (kind + '.png')
        if p.exists():
            h.update(p.read_bytes())
    return h.hexdigest()[:12]


def save_indexed(im: Image.Image, path: Path) -> None:
    """Save crisp 256-color RGBA-palette indexed PNG (matching base character assets & WeChat package budget)."""
    q = im.convert('RGBA').quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    q.save(path, optimize=True)


def main():
    portrait = build_portrait()
    # Save full RGBA portrait temporarily so build-portrait-idles.py cuts all 6 layers with full 8-bit alpha
    portrait.save(DST / 'portrait.png', optimize=True)

    avatar = build_avatar(portrait)
    rig = build_rig()
    expr_sheet, expr_rect = build_expression()

    manifest_path = ART / 'manifest.json'
    data = json.loads(manifest_path.read_text())
    tempest = data.setdefault('tempest', {})
    tempest.update({
        'name': '凌风·飓风之子',
        'package': 'characters-3',
        'portrait': [W, H],
        'expression': expr_rect,
    })
    manifest_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')

    # Build the 6-layer articulated idle.png atlas using tools/build-portrait-idles.py
    subprocess.run([sys.executable, str(ROOT / 'tools/build-portrait-idles.py'), '--tempest-only'], check=True)

    # Quantize all 5 shipped assets cleanly to 256-color RGBA indexed PNGs (~220 KiB total vs ~980 KiB RGBA)
    idle_im = Image.open(DST / 'idle.png').convert('RGBA')
    save_indexed(portrait, DST / 'portrait.png')
    save_indexed(avatar, DST / 'avatar.png')
    save_indexed(rig, DST / 'rig.png')
    save_indexed(expr_sheet, DST / 'expression.png')
    save_indexed(idle_im, DST / 'idle.png')

    # Re-read manifest after idle builder updated tempest['idle'], then compute final textureRevision & sprite-data
    data = json.loads(manifest_path.read_text())
    data['tempest']['textureRevision'] = texture_revision()
    manifest_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    (ROOT / 'js/character-sprite-data.js').write_text(
        '/* Generated by tools/build-character-bitmaps.py. */\n'
        '(function(G){G.YY.CharacterSpriteData=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) +
        ';})(typeof GameGlobal!=="undefined"?GameGlobal:typeof window!=="undefined"?window:globalThis);\n'
    )
    print(
        'Built tempest assets:',
        portrait.size,
        avatar.size,
        rig.size,
        'expr:', expr_rect,
        'idle pivots:', len(data['tempest'].get('idle', {}).get('pivots', [])),
        'rev:', data['tempest']['textureRevision'],
    )


if __name__ == '__main__':
    main()
