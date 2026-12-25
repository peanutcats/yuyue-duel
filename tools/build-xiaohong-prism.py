"""Build Xiao Hong's prestige skin 'prism' (星轨棱镜) artwork.

Produces:
- assets/characters/painted/prism/portrait.png   (548x820 high-craft cel-shaded key art)
- assets/characters/painted/prism/avatar.png     (144x144 cropped avatar matching portrait)
- assets/characters/painted/prism/rig.png        (768x1024 12-part court animation atlas)
- assets/characters/painted/prism/expression.png (5-frame expression strip)
"""
import base64
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/characters/painted'
DST = ART / 'prism'
DST.mkdir(exist_ok=True)


def img_to_data_uri(im: Image.Image) -> str:
    buf = io.BytesIO()
    im.save(buf, format='PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')


def is_saturated_red(r, g, b):
    """True only for Xiao Hong's bright crimson jersey/shoe fabric — never warm skin shadows."""
    return (r > 120) & (r > g * 1.95) & (r > b * 1.80) & (g < 118) & (b < 118)


def build_base_recolored_xiaohong() -> tuple[Image.Image, Image.Image, tuple[int, int]]:
    """Recolor Xiao Hong's garments cleanly while leaving 100% of his skin intact."""
    src = Image.open(ART / 'xiaohong/portrait.png').convert('RGBA')
    w, h = src.size  # 328 x 864
    arr = np.array(src).astype(float)
    r, g, b, a = arr.transpose(2, 0, 1)
    yy, xx = np.mgrid[0:h, 0:w]

    out = arr.copy()

    # 1. Shirt fabric (strictly saturated crimson red, never neck/arm skin shadows)
    shirt_zone = (yy >= 170) & (yy <= 465) & (a > 20)
    red_shirt = shirt_zone & is_saturated_red(r, g, b)
    # Transform red jersey into rich royal astral ruby-crimson with deeper sapphire shadows
    out[red_shirt, 0] = np.clip(r[red_shirt] * 0.88 + 10, 0, 255)
    out[red_shirt, 1] = np.clip(g[red_shirt] * 0.50 + 8, 0, 255)
    out[red_shirt, 2] = np.clip(b[red_shirt] * 0.96 + 34, 0, 255)

    # Yellow collar & sleeve trim -> bright champagne gold
    yellow_trim = shirt_zone & (r > 195) & (g > 150) & (b < 95) & ((r - b) > 120)
    out[yellow_trim, 0] = np.clip(r[yellow_trim] * 1.02, 0, 255)
    out[yellow_trim, 1] = np.clip(g[yellow_trim] * 1.07 + 6, 0, 255)
    out[yellow_trim, 2] = np.clip(b[yellow_trim] * 1.5 + 58, 0, 255)

    # 2. Shorts (y: 445..575) -> deeper midnight astral navy
    shorts_zone = (yy >= 445) & (yy <= 580) & (a > 20)
    navy_shorts = shorts_zone & (b > r * 1.18) & (r < 92)
    out[navy_shorts, 0] = np.clip(r[navy_shorts] * 0.62, 0, 255)
    out[navy_shorts, 1] = np.clip(g[navy_shorts] * 0.76, 0, 255)
    out[navy_shorts, 2] = np.clip(b[navy_shorts] * 1.18 + 14, 0, 255)
    shorts_red = shorts_zone & is_saturated_red(r, g, b)
    out[shorts_red, 0] = 248
    out[shorts_red, 1] = 205
    out[shorts_red, 2] = 115

    # 3. Shoes & sock stripe (y >= 742, strict red only — never calf skin)
    shoe_zone = (yy >= 742) & (a > 20)
    shoe_red = shoe_zone & is_saturated_red(r, g, b)
    out[shoe_red, 0] = np.clip(r[shoe_red] * 0.88 + 6, 0, 255)
    out[shoe_red, 1] = np.clip(g[shoe_red] * 0.45 + 10, 0, 255)
    out[shoe_red, 2] = np.clip(b[shoe_red] * 0.98 + 34, 0, 255)
    # Remove original ground shadow completely (PortraitMotion draws its own soft shadow)
    floor_shadow = (yy >= 822) & ((a < 210) | ((r > 135) & (r < 215) & (np.abs(r - g) < 28) & (np.abs(g - b) < 30)))
    # Keep actual shoe soles cleanly by checking bottom edge pixels only where alpha < 225 or grey-brown outside shoes
    soft_shadow = (yy >= 820) & (a < 235)
    out[soft_shadow, 3] = 0

    # 4. Recolor Xiao Hong's glasses frames directly in pixel space into gleaming champagne gold
    #    Portrait glasses rim pixels are dark blue-gray (b > r + 4, r < 110) inside y:84..128, x:114..222
    glasses_zone = (yy >= 84) & (yy <= 128) & (xx >= 114) & (xx <= 222) & (a > 200)
    frame_px = glasses_zone & (b > r + 3) & (r < 112) & (g < 118)
    # Exclude eyebrows (y < 93) and dark irises
    iris_keep = (((xx - 145) ** 2 / 78 + (yy - 104) ** 2 / 64) <= 1) | (((xx - 190) ** 2 / 72 + (yy - 102) ** 2 / 60) <= 1)
    rim = frame_px & (yy >= 92) & (~iris_keep)
    # Warm metallic champagne gold on the existing exact glasses strokes!
    lum = (r[rim] + g[rim] + b[rim]) / (3.0 * 115.0)
    out[rim, 0] = np.clip(185 + lum * 70, 0, 255)
    out[rim, 1] = np.clip(142 + lum * 75, 0, 255)
    out[rim, 2] = np.clip(58 + lum * 55, 0, 255)

    # 5. Extract clean head layer above collar line (y < 180)
    head_mask = (yy < 180) & (a > 10)
    head_arr = out.copy()
    head_arr[~head_mask, 3] = 0

    body_img = Image.fromarray(np.clip(out, 0, 255).astype('uint8'), 'RGBA')
    head_img = Image.fromarray(np.clip(head_arr, 0, 255).astype('uint8'), 'RGBA')
    return body_img, head_img, (w, h)


def build_portrait_svg(body_uri: str, head_uri: str) -> str:
    """Compose a 548x820 high-craft cel-shaded SVG key art around Xiao Hong."""
    bx, by, bw, bh = 122, 22, 300, 790
    return f'''<!doctype html>
<html>
<head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;background:transparent;overflow:hidden;}}
</style></head>
<body>
<svg id="art" xmlns="http://www.w3.org/2000/svg" width="548" height="820" viewBox="0 0 548 820">
  <defs>
    <linearGradient id="capeNavy" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1b2e5e"/>
      <stop offset="52%" stop-color="#101d40"/>
      <stop offset="100%" stop-color="#081024"/>
    </linearGradient>
    <linearGradient id="capeLining" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#2b4f94"/>
      <stop offset="48%" stop-color="#192e63"/>
      <stop offset="100%" stop-color="#0d1836"/>
    </linearGradient>
    <linearGradient id="crimsonSilk" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f24466"/>
      <stop offset="48%" stop-color="#c91e44"/>
      <stop offset="100%" stop-color="#7c102c"/>
    </linearGradient>
    <linearGradient id="champagneGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff7d4"/>
      <stop offset="28%" stop-color="#f8d278"/>
      <stop offset="60%" stop-color="#d8983e"/>
      <stop offset="85%" stop-color="#ffecb2"/>
      <stop offset="100%" stop-color="#a86822"/>
    </linearGradient>
    <linearGradient id="prismGlass" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.94"/>
      <stop offset="30%" stop-color="#9cfff6" stop-opacity="0.76"/>
      <stop offset="64%" stop-color="#74c6ff" stop-opacity="0.62"/>
      <stop offset="100%" stop-color="#ff85b5" stop-opacity="0.72"/>
    </linearGradient>
    <linearGradient id="prismFaceA" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ebfffe" stop-opacity="0.94"/>
      <stop offset="100%" stop-color="#54e8dc" stop-opacity="0.78"/>
    </linearGradient>
    <linearGradient id="prismFaceB" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#ffebae" stop-opacity="0.90"/>
      <stop offset="100%" stop-color="#ff6b9d" stop-opacity="0.76"/>
    </linearGradient>
    <linearGradient id="prismFaceC" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#87b8ff" stop-opacity="0.86"/>
      <stop offset="100%" stop-color="#2c3e8c" stop-opacity="0.84"/>
    </linearGradient>
    <linearGradient id="tabletGlass" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1c3864" stop-opacity="0.94"/>
      <stop offset="48%" stop-color="#112242" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#281845" stop-opacity="0.95"/>
    </linearGradient>
    <radialGradient id="coreGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="1"/>
      <stop offset="36%" stop-color="#8ffcf4" stop-opacity="0.84"/>
      <stop offset="72%" stop-color="#ffcf70" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#ffcf70" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fff8da" stop-opacity="0.95"/>
      <stop offset="45%" stop-color="#69f0e8" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#69f0e8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="racketRim" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff3be"/>
      <stop offset="32%" stop-color="#6ef7ee"/>
      <stop offset="65%" stop-color="#f7c865"/>
      <stop offset="100%" stop-color="#ff78a8"/>
    </linearGradient>
    <clipPath id="capeClip">
      <path d="M 185 206 C 122 226 68 290 48 390 C 32 468 18 538 14 585 C 58 575 112 560 156 544 C 176 536 184 480 188 430 Z"/>
    </clipPath>
    <clipPath id="racketClip">
      <ellipse cx="0" cy="-10" rx="52" ry="68"/>
    </clipPath>
  </defs>

  <!-- ============ LAYER 1: BACK BILLOWING CELESTIAL CAPE & STAR-TRAIL SASH ============ -->
  <g id="back-cape">
    <!-- Far trailing crimson-gold scarf tail behind left shoulder -->
    <path d="M 208 194 C 138 192 78 214 34 268 C 72 258 110 264 140 282 C 166 266 196 244 214 222 Z"
          fill="url(#crimsonSilk)" stroke="#161124" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M 198 202 C 136 202 88 220 52 258" fill="none" stroke="url(#champagneGold)" stroke-width="2.4" stroke-linecap="round"/>

    <!-- Main dramatic billowing astral coat-cape -->
    <path d="M 185 206 C 122 226 68 290 48 390 C 32 468 18 538 14 585 C 58 575 112 560 156 544 C 176 536 184 480 188 430 Z"
          fill="url(#capeNavy)" stroke="#161124" stroke-width="3.6" stroke-linejoin="round"/>
    <!-- Starry inner lining fold -->
    <path d="M 176 340 C 136 420 96 496 42 574 C 86 564 134 550 174 534 C 194 480 198 415 194 352 Z"
          fill="url(#capeLining)" stroke="#161124" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Constellation astrolabe geometry embroidered inside cape -->
    <g clip-path="url(#capeClip)" opacity="0.9">
      <circle cx="96" cy="485" r="78" fill="none" stroke="#f7cf73" stroke-width="1.3" stroke-opacity="0.55"/>
      <circle cx="96" cy="485" r="56" fill="none" stroke="#6ef7ee" stroke-width="1.15" stroke-dasharray="4 5" stroke-opacity="0.65"/>
      <circle cx="96" cy="485" r="34" fill="none" stroke="#f7cf73" stroke-width="1" stroke-opacity="0.52"/>
      <polygon points="56,515 112,422 152,508" fill="none" stroke="#ffdf8e" stroke-width="1.45" stroke-opacity="0.78"/>
      <line x1="112" y1="422" x2="96" y2="485" stroke="#85f7ee" stroke-width="1.1" stroke-opacity="0.7"/>
      <line x1="56" y1="515" x2="152" y2="508" stroke="#ffdf8e" stroke-width="1.1" stroke-opacity="0.55"/>
      <circle cx="56" cy="515" r="3.4" fill="#fff5cc"/>
      <circle cx="112" cy="422" r="4.0" fill="#8dfaf2"/>
      <circle cx="152" cy="508" r="3.4" fill="#ff9ac0"/>
      <circle cx="72" cy="365" r="2.2" fill="#ffdf8e"/>
      <circle cx="128" cy="340" r="1.9" fill="#8dfaf2"/>
      <circle cx="48" cy="445" r="1.9" fill="#ffffff"/>
      <path d="M 96 474 L 98.5 482.5 L 107 485 L 98.5 487.5 L 96 496 L 93.5 487.5 L 85 485 L 93.5 482.5 Z" fill="#fff7d4"/>
    </g>
    <path d="M 14 585 C 58 575 112 560 156 544" fill="none" stroke="url(#champagneGold)" stroke-width="6" stroke-linecap="round"/>
    <path d="M 22 574 C 66 564 114 550 155 535" fill="none" stroke="#e8364f" stroke-width="2.4" stroke-linecap="round"/>
    <!-- Right back coat-tail -->
    <path d="M 358 370 C 386 436 408 504 422 558 C 386 556 356 544 334 526 L 336 410 Z"
          fill="url(#capeNavy)" stroke="#161124" stroke-width="3.4" stroke-linejoin="round"/>
    <path d="M 340 518 C 362 536 390 546 418 549" fill="none" stroke="url(#champagneGold)" stroke-width="4.8" stroke-linecap="round"/>
    <path d="M 358 468 L 386 492 L 368 525 Z" fill="none" stroke="#ffdf8e" stroke-width="1.35" stroke-opacity="0.75"/>
    <circle cx="386" cy="492" r="2.8" fill="#8dfaf2"/>
    <circle cx="368" cy="525" r="2.4" fill="#fff5cc"/>
  </g>

  <!-- ============ LAYER 2: CELESTIAL PRISM RACKET SLUNG BEHIND BACK ============ -->
  <g id="back-racket" transform="translate(110, 290) rotate(-32)">
    <rect x="-5" y="138" width="10" height="84" rx="4" fill="#18223e" stroke="#161124" stroke-width="2.6"/>
    <path d="M -5 152 L 5 158 M -5 166 L 5 172 M -5 180 L 5 186 M -5 194 L 5 200" stroke="url(#champagneGold)" stroke-width="2.2"/>
    <rect x="-6.5" y="216" width="13" height="9" rx="2.5" fill="url(#champagneGold)" stroke="#161124" stroke-width="2.2"/>
    <rect x="-3.4" y="64" width="6.8" height="78" fill="url(#champagneGold)" stroke="#161124" stroke-width="2.2"/>
    <polygon points="0,48 11,64 0,76 -11,64" fill="url(#prismFaceA)" stroke="#161124" stroke-width="2.2"/>
    <g clip-path="url(#racketClip)">
      <ellipse cx="0" cy="-10" rx="52" ry="68" fill="#0d2042" fill-opacity="0.28"/>
      <g stroke="#effffe" stroke-opacity="0.86" stroke-width="1.15">
        <line x1="-36" y1="-80" x2="-36" y2="60"/><line x1="-24" y1="-80" x2="-24" y2="60"/>
        <line x1="-12" y1="-80" x2="-12" y2="60"/><line x1="0" y1="-80" x2="0" y2="60"/>
        <line x1="12" y1="-80" x2="12" y2="60"/><line x1="24" y1="-80" x2="24" y2="60"/>
        <line x1="36" y1="-80" x2="36" y2="60"/>
        <line x1="-54" y1="-58" x2="54" y2="-58"/><line x1="-54" y1="-42" x2="54" y2="-42"/>
        <line x1="-54" y1="-26" x2="54" y2="-26"/><line x1="-54" y1="-10" x2="54" y2="-10"/>
        <line x1="-54" y1="6" x2="54" y2="6"/><line x1="-54" y1="22" x2="54" y2="22"/>
        <line x1="-54" y1="38" x2="54" y2="38"/>
      </g>
      <polygon points="0,-34 22,6 -22,6" fill="none" stroke="#ffdf88" stroke-width="2.4" stroke-opacity="0.92"/>
    </g>
    <ellipse cx="0" cy="-10" rx="52" ry="68" fill="none" stroke="#161124" stroke-width="11"/>
    <ellipse cx="0" cy="-10" rx="52" ry="68" fill="none" stroke="url(#racketRim)" stroke-width="6.5"/>
    <ellipse cx="0" cy="-10" rx="48.5" ry="64.5" fill="none" stroke="#ffffff" stroke-opacity="0.65" stroke-width="1.4"/>
    <polygon points="0,-82 8,-74 0,-66 -8,-74" fill="url(#champagneGold)" stroke="#161124" stroke-width="2"/>
    <rect x="-56" y="-16" width="8" height="12" rx="2" fill="url(#champagneGold)" stroke="#161124" stroke-width="1.8"/>
    <rect x="48" y="-16" width="8" height="12" rx="2" fill="url(#champagneGold)" stroke="#161124" stroke-width="1.8"/>
  </g>

  <!-- ============ LAYER 3: BASE PAINTED XIAO HONG FIGURE ============ -->
  <image href="{body_uri}" x="{bx}" y="{by}" width="{bw}" height="{bh}" preserveAspectRatio="none"/>

  <!-- ============ LAYER 4: PRESTIGE COSTUME OVERLAYS ============ -->
  <g id="costume-overlays">
    <!-- Tailored high astral-navy collar framing neck cleanly -->
    <path d="M 218 192 L 236 179 L 245 218 L 268 232 L 295 218 L 304 179 L 322 192 L 316 238 L 268 264 L 224 238 Z"
          fill="url(#capeNavy)" stroke="#161124" stroke-width="3" stroke-linejoin="round"/>
    <path d="M 236 181 L 246 216 L 268 230 L 294 216 L 304 181" fill="none" stroke="url(#champagneGold)" stroke-width="3.2" stroke-linecap="round"/>

    <!-- Open Ceremonial Astral-Navy Tailored Over-Jacket Flanks -->
    <path d="M 196 204 C 212 200 228 206 238 228 L 244 335 L 210 342 L 194 426 L 176 418 C 178 360 184 282 196 204 Z"
          fill="url(#capeNavy)" stroke="#161124" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M 237 228 L 243 335 L 210 342" fill="none" stroke="url(#champagneGold)" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M 332 204 C 318 202 304 210 296 228 L 294 294 L 336 286 L 342 222 Z"
          fill="url(#capeNavy)" stroke="#161124" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M 297 228 L 295 292" fill="none" stroke="url(#champagneGold)" stroke-width="3.2" stroke-linecap="round"/>

    <!-- Structured Celestial Shoulder Pauldrons -->
    <path d="M 176 238 C 180 206 202 190 232 196 L 236 216 C 216 214 198 228 190 250 Z"
          fill="url(#crimsonSilk)" stroke="#161124" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M 176 238 C 182 208 204 192 232 196" fill="none" stroke="url(#champagneGold)" stroke-width="4.5" stroke-linecap="round"/>
    <polygon points="205,204 214,218 196,218" fill="url(#prismFaceA)" stroke="#161124" stroke-width="1.6"/>
    <path d="M 352 234 C 348 206 326 190 302 196 L 298 216 C 316 216 332 226 340 246 Z"
          fill="url(#crimsonSilk)" stroke="#161124" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M 352 234 C 346 208 326 192 302 196" fill="none" stroke="url(#champagneGold)" stroke-width="4.5" stroke-linecap="round"/>
    <polygon points="325,204 334,218 316,218" fill="url(#prismFaceA)" stroke="#161124" stroke-width="1.6"/>

    <!-- Center Chest Radiant Prism Core Emblem -->
    <g transform="translate(268, 272)">
      <circle cx="0" cy="0" r="34" fill="url(#coreGlow)"/>
      <circle cx="0" cy="0" r="22" fill="#0d1b36" fill-opacity="0.90" stroke="url(#champagneGold)" stroke-width="2.6"/>
      <circle cx="0" cy="0" r="17.5" fill="none" stroke="#6ef7ee" stroke-width="1.1" stroke-dasharray="5 3"/>
      <polygon points="0,-16 14,10 -14,10" fill="url(#prismGlass)" stroke="#161124" stroke-width="2"/>
      <polygon points="0,-16 14,10 0,2" fill="url(#prismFaceB)" opacity="0.86"/>
      <polygon points="0,-16 0,2 -14,10" fill="url(#prismFaceA)" opacity="0.92"/>
      <polygon points="-14,10 0,2 14,10" fill="url(#prismFaceC)" opacity="0.84"/>
      <polygon points="0,-16 14,10 -14,10" fill="none" stroke="#fff9df" stroke-width="1.4"/>
      <circle cx="0" cy="2" r="3.2" fill="#ffffff"/>
    </g>

    <!-- Geometric Gold & Ruby Belt + Waist Astrolabe Sash -->
    <path d="M 188 430 Q 266 446 340 434 L 343 456 Q 266 468 186 452 Z"
          fill="url(#capeNavy)" stroke="#161124" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M 188 432 Q 266 448 340 436" fill="none" stroke="url(#champagneGold)" stroke-width="2.6"/>
    <path d="M 186 450 Q 266 466 342 454" fill="none" stroke="url(#champagneGold)" stroke-width="2.6"/>
    <g transform="translate(266, 449)">
      <polygon points="0,-14 18,0 0,14 -18,0" fill="url(#champagneGold)" stroke="#161124" stroke-width="2.4"/>
      <polygon points="0,-8 10,0 0,8 -10,0" fill="url(#prismFaceA)" stroke="#161124" stroke-width="1.5"/>
      <circle cx="0" cy="0" r="2.8" fill="#ffffff"/>
    </g>
    <path d="M 204 454 L 194 522 L 210 536 L 222 520 L 218 456 Z"
          fill="url(#crimsonSilk)" stroke="#161124" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M 200 515 L 210 530 L 219 514" fill="none" stroke="url(#champagneGold)" stroke-width="2.6"/>
    <polygon points="210,486 217,498 203,498" fill="#ffea9c" stroke="#161124" stroke-width="1.3"/>

    <!-- Shorts Gold Geometric Side Trim -->
    <path d="M 189 456 L 179 532" fill="none" stroke="url(#champagneGold)" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M 342 458 L 352 534" fill="none" stroke="url(#champagneGold)" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M 178 532 Q 220 546 254 536" fill="none" stroke="url(#champagneGold)" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M 278 536 Q 316 546 353 533" fill="none" stroke="url(#champagneGold)" stroke-width="2.8" stroke-linecap="round"/>

    <!-- Right Forearm Astral-Gold Geometric Bracer -->
    <path d="M 140 315 C 154 312 172 316 184 328 L 180 374 C 164 378 144 374 134 362 Z"
          fill="url(#capeNavy)" stroke="#161124" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M 142 322 C 156 320 172 324 182 333" fill="none" stroke="url(#champagneGold)" stroke-width="3.2"/>
    <path d="M 136 358 C 150 368 166 371 180 368" fill="none" stroke="url(#champagneGold)" stroke-width="3.2"/>
    <polygon points="159,336 168,351 150,351" fill="url(#prismFaceA)" stroke="#161124" stroke-width="1.6"/>
    <circle cx="159" cy="346" r="2.2" fill="#ffffff"/>

    <!-- Sneakers Astral Prism Upgrades -->
    <path d="M 164 786 Q 194 795 224 786" fill="none" stroke="#68f5ed" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M 164 786 Q 194 795 224 786" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>
    <polygon points="193,744 202,756 184,756" fill="url(#champagneGold)" stroke="#161124" stroke-width="1.6"/>
    <circle cx="193" cy="752" r="2.4" fill="#70f7ee"/>
    <path d="M 282 778 Q 332 794 384 785" fill="none" stroke="#68f5ed" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M 282 778 Q 332 794 384 785" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round"/>
    <polygon points="315,754 326,766 306,768" fill="url(#champagneGold)" stroke="#161124" stroke-width="1.6"/>
    <circle cx="316" cy="763" r="2.4" fill="#70f7ee"/>
    <path d="M 176 722 Q 196 726 214 722" fill="none" stroke="url(#champagneGold)" stroke-width="3.2"/>
    <path d="M 288 720 Q 308 724 328 720" fill="none" stroke="url(#champagneGold)" stroke-width="3.2"/>

    <!-- ============ LAYER 5: HOLOGRAPHIC CELESTIAL STAR-CHART TABLET & FLOATING CRYSTAL PRISM ============ -->
    <g id="astral-tablet" transform="translate(358, 298) rotate(13)">
      <rect x="-56" y="-76" width="112" height="152" rx="14" fill="url(#starGlow)" opacity="0.5"/>
      <rect x="-52" y="-72" width="104" height="144" rx="11" fill="url(#tabletGlass)" stroke="#161124" stroke-width="3.6"/>
      <rect x="-50" y="-70" width="100" height="140" rx="9.5" fill="none" stroke="url(#champagneGold)" stroke-width="3.6"/>
      <rect x="-44" y="-64" width="88" height="128" rx="6" fill="none" stroke="#70f7ee" stroke-opacity="0.55" stroke-width="1.2"/>
      <path d="M -22 -76 L 22 -76 L 18 -62 L -18 -62 Z" fill="url(#champagneGold)" stroke="#161124" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="0" cy="-69" r="4.2" fill="#75faf2" stroke="#161124" stroke-width="1.5"/>
      <g stroke="#6ef7ee" stroke-opacity="0.22" stroke-width="0.9">
        <line x1="-42" y1="-32" x2="42" y2="-32"/><line x1="-42" y1="0" x2="42" y2="0"/><line x1="-42" y1="32" x2="42" y2="32"/>
        <line x1="-22" y1="-62" x2="-22" y2="62"/><line x1="0" y1="-62" x2="0" y2="62"/><line x1="22" y1="-62" x2="22" y2="62"/>
      </g>
      <circle cx="0" cy="4" r="34" fill="none" stroke="#f7cf73" stroke-width="1.4" stroke-opacity="0.82"/>
      <circle cx="0" cy="4" r="24" fill="none" stroke="#6ef7ee" stroke-width="1.1" stroke-dasharray="4 3" stroke-opacity="0.8"/>
      <line x1="-40" y1="16" x2="-8" y2="6" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
      <g opacity="0.92" stroke-linecap="round">
        <line x1="6" y1="2" x2="40" y2="-16" stroke="#ff687c" stroke-width="2.3"/>
        <line x1="6" y1="4" x2="41" y2="-6" stroke="#ffba52" stroke-width="2.2"/>
        <line x1="6" y1="6" x2="41" y2="4" stroke="#fff278" stroke-width="2.2"/>
        <line x1="6" y1="8" x2="41" y2="14" stroke="#6cf5dc" stroke-width="2.2"/>
        <line x1="6" y1="10" x2="40" y2="24" stroke="#6ea8ff" stroke-width="2.2"/>
        <line x1="6" y1="12" x2="38" y2="34" stroke="#cc88ff" stroke-width="2.2"/>
      </g>
      <polygon points="-2,-26 24,24 -28,24" fill="url(#prismGlass)" stroke="#ffffff" stroke-width="2"/>
      <polygon points="-2,-26 24,24 -2,8" fill="url(#prismFaceB)" opacity="0.65"/>
      <polygon points="-2,-26 -2,8 -28,24" fill="url(#prismFaceA)" opacity="0.78"/>
      <circle cx="-2" cy="-26" r="3.6" fill="#fff7d4" stroke="#161124" stroke-width="1.2"/>
      <circle cx="24" cy="24" r="3.6" fill="#75faf2" stroke="#161124" stroke-width="1.2"/>
      <circle cx="-28" cy="24" r="3.6" fill="#ff94b8" stroke="#161124" stroke-width="1.2"/>
      <rect x="-32" y="-50" width="38" height="4" rx="2" fill="#f7cf73"/>
      <rect x="-32" y="-42" width="58" height="2.6" rx="1.3" fill="#6ef7ee" opacity="0.7"/>
      <polygon points="-44,-64 -16,-64 -44,-22" fill="#ffffff" opacity="0.22"/>
    </g>

    <!-- Floating Crystal Prism Gem hovering above the tablet -->
    <g transform="translate(432, 198)">
      <circle cx="0" cy="0" r="32" fill="url(#starGlow)"/>
      <ellipse cx="0" cy="0" rx="28" ry="10" transform="rotate(-24)" fill="none" stroke="url(#champagneGold)" stroke-width="2.2"/>
      <ellipse cx="0" cy="0" rx="24" ry="8" transform="rotate(32)" fill="none" stroke="#72faf0" stroke-width="1.3" stroke-dasharray="5 3"/>
      <polygon points="0,-24 17,0 0,24 -17,0" fill="url(#prismGlass)" stroke="#161124" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="0,-24 17,0 0,2" fill="url(#prismFaceB)" opacity="0.82"/>
      <polygon points="0,-24 0,2 -17,0" fill="url(#prismFaceA)" opacity="0.92"/>
      <polygon points="-17,0 0,2 0,24" fill="url(#prismFaceC)" opacity="0.82"/>
      <polygon points="17,0 0,24 0,2" fill="#6df2ff" opacity="0.72"/>
      <polygon points="0,-24 17,0 0,24 -17,0" fill="none" stroke="#ffffff" stroke-width="1.4"/>
      <path d="M 0 -30 L 2 -23 L 9 -21 L 2 -19 L 0 -12 L -2 -19 L -9 -21 L -2 -23 Z" fill="#ffffff"/>
    </g>

    <!-- Pointing hand + fingerless crimson-gold glove -->
    <path d="M 272 308 C 282 304 294 306 314 308 C 322 309 325 314 322 318 C 318 322 304 322 292 322 C 299 326 300 335 292 340 C 286 346 276 348 266 346 L 260 320 Z"
          fill="#f2c49c" stroke="#2a1a18" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M 258 318 L 284 313 L 286 344 L 260 347 Z"
          fill="url(#crimsonSilk)" stroke="#161124" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M 260 319 L 262 346" stroke="url(#champagneGold)" stroke-width="3.2"/>
    <polygon points="274,324 280,334 268,334" fill="#ffea9c"/>
  </g>

  <!-- ============ LAYER 6: CLEAN HEAD OVERLAY + PRISM TEMPLE CLIP & STAR HAIRPIN ============ -->
  <image href="{head_uri}" x="{bx}" y="{by}" width="{bw}" height="{bh}" preserveAspectRatio="none"/>

  <g id="head-accessories">
    <!-- Subtle luminous prism sheen on Xiao Hong's gold-recolored glasses lenses -->
    <path d="M 239 124 L 247 111" stroke="#ffffff" stroke-opacity="0.62" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M 285 122 L 293 109" stroke="#ffffff" stroke-opacity="0.62" stroke-width="1.8" stroke-linecap="round"/>
    <!-- Tiny golden prismatic starlight temple clip on viewer-left glasses temple -->
    <g transform="translate(231, 111)">
      <polygon points="0,-7 6,0 0,7 -6,0" fill="url(#prismFaceA)" stroke="#161124" stroke-width="1.5"/>
      <circle cx="0" cy="0" r="1.8" fill="#ffffff"/>
    </g>
    <!-- Delicate golden constellation hair pin tucked into his side-parted hair -->
    <g transform="translate(226, 78) rotate(-22)">
      <line x1="-14" y1="0" x2="14" y2="0" stroke="#161124" stroke-width="4.2" stroke-linecap="round"/>
      <line x1="-14" y1="0" x2="14" y2="0" stroke="url(#champagneGold)" stroke-width="2.4" stroke-linecap="round"/>
      <polygon points="-10,-6 -4,0 -10,6 -16,0" fill="#75faf2" stroke="#161124" stroke-width="1.4"/>
      <path d="M 8 -7 L 9.8 -1.8 L 15 0 L 9.8 1.8 L 8 7 L 6.2 1.8 L 1 0 L 6.2 -1.8 Z" fill="#fff7d4" stroke="#161124" stroke-width="1"/>
    </g>
  </g>
</svg>
</body>
</html>'''


def render_portrait(svg_html: str) -> Image.Image:
    """Rasterize the 548x820 SVG at 2x scale in Chromium and downsample with LANCZOS."""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 548, 'height': 820}, device_scale_factor=2)
        page.set_content(svg_html)
        page.wait_for_timeout(120)
        png_bytes = page.locator('#art').screenshot(omit_background=True)
        browser.close()
    hi = Image.open(io.BytesIO(png_bytes)).convert('RGBA')
    return hi.resize((548, 820), Image.Resampling.LANCZOS)


def build_rig() -> Image.Image:
    """Build 768x1024 12-part court animation atlas from Xiao Hong's rig."""
    rig = Image.open(ART / 'xiaohong/rig.png').convert('RGBA')
    arr = np.array(rig).astype(float)
    r, g, b, a = arr.transpose(2, 0, 1)
    yy, xx = np.mgrid[0:rig.height, 0:rig.width]

    # 1. Head glasses frames -> champagne gold directly in pixel space!
    #    Exact measured glasses bbox: x 64..216, y 124..180
    head_glasses = (xx >= 64) & (xx <= 216) & (yy >= 124) & (yy <= 180) & (a > 200)
    g_rim = head_glasses & (b > r + 4) & (r < 115) & (g < 120)
    lum_g = (r[g_rim] + g[g_rim] + b[g_rim]) / (3.0 * 115.0)
    arr[g_rim, 0] = np.clip(188 + lum_g * 67, 0, 255)
    arr[g_rim, 1] = np.clip(145 + lum_g * 74, 0, 255)
    arr[g_rim, 2] = np.clip(58 + lum_g * 55, 0, 255)

    # 2. Shirt & sleeve fabric (strict saturated red only -> NEVER touches skin!)
    torso_front = (xx >= 515) & (yy <= 255)
    torso_back = (xx <= 255) & (yy >= 255) & (yy <= 512)
    upper_arm = (xx >= 540) & (yy >= 255) & (yy <= 512)
    cloth_zones = torso_front | torso_back | upper_arm

    red_cloth = cloth_zones & (a > 20) & is_saturated_red(r, g, b)
    lum = (r[red_cloth] * 0.55 + g[red_cloth] * 0.25 + b[red_cloth] * 0.20) / 255.0
    arr[red_cloth, 0] = np.clip(lum * 38 + 8, 0, 255)
    arr[red_cloth, 1] = np.clip(lum * 64 + 14, 0, 255)
    arr[red_cloth, 2] = np.clip(lum * 136 + 32, 0, 255)

    yellow_trim = cloth_zones & (a > 20) & (r > 195) & (g > 150) & (b < 95) & ((r - b) > 120)
    arr[yellow_trim, 0] = np.clip(r[yellow_trim] * 1.02 + 8, 0, 255)
    arr[yellow_trim, 1] = np.clip(g[yellow_trim] * 1.06 + 8, 0, 255)
    arr[yellow_trim, 2] = np.clip(b[yellow_trim] * 1.3 + 52, 0, 255)

    # 3. Shorts (x 256..512, y 256..512): deeper astral midnight navy + gold stripes
    shorts_zone = (xx >= 256) & (xx <= 512) & (yy >= 256) & (yy <= 512) & (a > 20)
    shorts_navy = shorts_zone & (b > r * 1.15) & (r < 92)
    arr[shorts_navy, 0] = np.clip(r[shorts_navy] * 0.65, 0, 255)
    arr[shorts_navy, 1] = np.clip(g[shorts_navy] * 0.78, 0, 255)
    arr[shorts_navy, 2] = np.clip(b[shorts_navy] * 1.16 + 14, 0, 255)
    shorts_red = shorts_zone & is_saturated_red(r, g, b)
    arr[shorts_red, 0] = 248
    arr[shorts_red, 1] = 205
    arr[shorts_red, 2] = 115

    # 4. Shoes (x >= 256, y >= 768 — strictly excludes calf in x < 256!)
    shoe_zone = (xx >= 256) & (yy >= 768) & (a > 20)
    shoe_red = shoe_zone & is_saturated_red(r, g, b)
    arr[shoe_red, 0] = np.clip(r[shoe_red] * 0.90 + 6, 0, 255)
    arr[shoe_red, 1] = np.clip(g[shoe_red] * 0.44 + 10, 0, 255)
    arr[shoe_red, 2] = np.clip(b[shoe_red] * 0.98 + 34, 0, 255)

    base = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGBA')
    dl = Image.new('RGBA', rig.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(dl)

    ink = '#161124'
    navy = '#16254a'
    crimson = '#d6284c'
    gold = '#f5cb70'
    gold_hi = '#fff4c8'
    cyan = '#6cf7ee'
    rose = '#ff80b0'

    def prism_emblem(cx, cy, rad):
        d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill='#0d1a35', outline=gold, width=3)
        d.ellipse((cx - rad * 0.8, cy - rad * 0.8, cx + rad * 0.8, cy + rad * 0.8), outline=cyan, width=2)
        pts = [(cx, cy - rad * 0.72), (cx + rad * 0.64, cy + rad * 0.48), (cx - rad * 0.64, cy + rad * 0.48)]
        d.polygon(pts, fill=cyan, outline=ink, width=2)
        d.polygon([(cx, cy - rad * 0.72), (cx + rad * 0.64, cy + rad * 0.48), (cx, cy + rad * 0.1)], fill=rose)
        d.line(pts + [pts[0]], fill=gold_hi, width=2)
        d.ellipse((cx - 3, cy - 1, cx + 3, cy + 5), fill='#ffffff')

    # Head front: prism gem at temple + gold star hairpin (glasses already recolored pixel-perfectly!)
    d.polygon([(70, 134), (78, 143), (70, 152), (62, 143)], fill=cyan, outline=ink, width=2)
    d.line([(56, 74), (96, 62)], fill=ink, width=7)
    d.line([(56, 74), (96, 62)], fill=gold, width=4)
    d.polygon([(64, 62), (72, 70), (64, 78), (56, 70)], fill=cyan, outline=ink, width=2)

    # Head back: gold star hairpin clip
    d.line([(312, 82), (358, 72)], fill=ink, width=7)
    d.line([(312, 82), (358, 72)], fill=gold, width=4)
    d.polygon([(334, 68), (342, 76), (334, 84), (326, 76)], fill=cyan, outline=ink, width=2)

    # Torso front
    cx = 640
    d.polygon([(cx - 42, 42), (cx + 42, 42), (cx + 26, 212), (cx - 26, 212)], fill=crimson, outline=ink, width=3)
    d.line([(cx - 46, 38), (cx - 28, 216)], fill=ink, width=10)
    d.line([(cx - 46, 38), (cx - 28, 216)], fill=gold, width=5)
    d.line([(cx + 46, 38), (cx + 28, 216)], fill=ink, width=10)
    d.line([(cx + 46, 38), (cx + 28, 216)], fill=gold, width=5)
    d.arc((cx - 46, 20, cx + 46, 68), 10, 170, fill=gold, width=6)
    d.line([(cx - 94, 58), (cx - 44, 34)], fill=gold, width=6)
    d.line([(cx + 44, 34), (cx + 94, 58)], fill=gold, width=6)
    prism_emblem(cx, 114, 28)
    d.rectangle((cx - 86, 206, cx + 86, 234), fill=navy, outline=ink, width=3)
    d.line([(cx - 86, 208), (cx + 86, 208)], fill=gold, width=3)
    d.polygon([(cx, 205), (cx + 18, 220), (cx, 235), (cx - 18, 220)], fill=gold, outline=ink, width=2)
    d.polygon([(cx, 212), (cx + 9, 220), (cx, 228), (cx - 9, 220)], fill=cyan, outline=ink, width=1)

    # Torso back
    bx = 128
    d.polygon([(bx - 64, 294), (bx, 348), (bx + 64, 294), (bx + 42, 284), (bx, 318), (bx - 42, 284)],
              fill=crimson, outline=gold, width=3)
    d.ellipse((bx - 36, 356, bx + 36, 428), outline=gold, width=3)
    d.polygon([(bx, 360), (bx + 32, 416), (bx - 32, 416)], outline=cyan, width=3)
    d.ellipse((bx - 5, 355, bx + 5, 365), fill=gold_hi)
    d.ellipse((bx + 27, 411, bx + 37, 421), fill=cyan)
    d.ellipse((bx - 37, 411, bx - 27, 421), fill=rose)
    d.rectangle((bx - 88, 464, bx + 88, 490), fill=navy, outline=ink, width=3)
    d.line([(bx - 88, 466), (bx + 88, 466)], fill=gold, width=3)

    # Hips/shorts
    hx = 384
    d.rectangle((286, 298, 482, 324), fill=navy, outline=ink, width=3)
    d.line([(286, 300), (482, 300)], fill=gold, width=3)
    d.polygon([(hx, 297), (hx + 16, 312), (hx, 327), (hx - 16, 312)], fill=gold, outline=ink, width=2)
    d.polygon([(hx, 304), (hx + 8, 312), (hx, 320), (hx - 8, 312)], fill=cyan)
    d.polygon([(304, 322), (328, 322), (324, 384), (314, 396), (300, 382)], fill=crimson, outline=ink, width=3)
    d.line([(304, 378), (314, 390), (322, 378)], fill=gold, width=3)

    # UpperArm
    d.arc((596, 270, 684, 356), 195, 345, fill=gold, width=7)
    d.polygon([(640, 294), (654, 316), (626, 316)], fill=cyan, outline=ink, width=2)
    d.rectangle((596, 352, 684, 370), fill=crimson, outline=ink, width=2)
    d.line([(596, 354), (684, 354)], fill=gold, width=3)

    # Forearm bracer
    d.rounded_rectangle((89, 636, 166, 718), 10, fill=navy, outline=ink, width=3)
    d.line([(90, 642), (165, 642)], fill=gold, width=4)
    d.line([(90, 712), (165, 712)], fill=gold, width=4)
    d.polygon([(128, 658), (144, 686), (112, 686)], fill=cyan, outline=ink, width=2)
    d.ellipse((125, 673, 131, 679), fill='#ffffff')

    # Calf sock
    d.rectangle((86, 922, 168, 996), fill=navy, outline=ink, width=2)
    d.line([(86, 932), (168, 932)], fill=gold, width=5)
    d.line([(86, 944), (168, 944)], fill=cyan, width=4)

    # Shoes front & side
    d.line([(298, 988), (470, 988)], fill=cyan, width=8)
    d.line([(298, 988), (470, 988)], fill='#ffffff', width=2)
    prism_emblem(384, 912, 22)
    d.line([(530, 944), (748, 944)], fill=cyan, width=7)
    d.line([(530, 944), (748, 944)], fill='#ffffff', width=2)
    prism_emblem(586, 898, 20)

    out = Image.alpha_composite(base, dl)
    out.putalpha(base.getchannel('A'))
    return out


def build_expression(portrait: Image.Image) -> tuple[Image.Image, list[int]]:
    """Build a 5-frame expression strip aligned to Xiao Hong's Prism portrait."""
    rx, ry, rw, rh = 232, 92, 86, 68
    face = portrait.crop((rx, ry, rx + rw, ry + rh))
    eyes = [
        (254, 118, 12, 8, (245, 127, 263, 130)),
        (296, 116, 11, 8, (288, 125, 304, 128)),
    ]
    ink = (42, 28, 22)
    ss = 4

    def sample_skin(arr, box):
        x0, y0, x1, y1 = box
        patch = arr[max(0, y0 - ry):max(1, y1 - ry), max(0, x0 - rx):max(1, x1 - rx), :3]
        return np.median(patch.reshape(-1, 3), axis=0)

    def stroke(canvas, draw_fn):
        big = Image.new('RGBA', (rw * ss, rh * ss), (0, 0, 0, 0))
        d = ImageDraw.Draw(big)
        draw_fn(d, ss)
        small = big.resize((rw, rh), Image.Resampling.LANCZOS)
        canvas.alpha_composite(small)

    def make_frame(mode):
        if mode == 'glance':
            return Image.new('RGBA', (rw, rh), (0, 0, 0, 0))
        arr = np.array(face).copy()
        yy, xx = np.ogrid[:rh, :rw]
        for i, (cx, cy, ex, ey, box) in enumerate(eyes):
            lx, ly = cx - rx, cy - ry
            skin = sample_skin(arr, box)
            mask = ((xx - lx) / ex) ** 2 + ((yy - ly) / ey) ** 2 <= 1
            wink = mode == 'wink' and i == 1
            if mode in ('closed', 'smile') or wink:
                arr[mask] = np.concatenate([skin, [255]])
            elif mode == 'half':
                arr[mask & (yy < ly + 1)] = np.concatenate([skin, [255]])
        out = Image.fromarray(arr, 'RGBA')
        for i, (cx, cy, ex, ey, _) in enumerate(eyes):
            lx, ly = cx - rx, cy - ry
            wink = mode == 'wink' and i == 1
            if mode == 'half':
                def draw(d, s, lx=lx, ly=ly, ex=ex):
                    d.arc([(lx - ex + 1) * s, (ly - 3) * s, (lx + ex - 1) * s, (ly + 4) * s], 8, 172, fill=ink + (255,), width=int(2.1 * s))
                stroke(out, draw)
            elif mode == 'closed' or wink:
                def draw(d, s, lx=lx, ly=ly, ex=ex):
                    d.arc([(lx - ex + 1) * s, (ly - 4) * s, (lx + ex - 1) * s, (ly + 4) * s], 12, 168, fill=ink + (255,), width=int(2.2 * s))
                stroke(out, draw)
            elif mode == 'smile':
                def draw(d, s, lx=lx, ly=ly, ex=ex):
                    d.arc([(lx - ex + 1) * s, (ly - 2) * s, (lx + ex - 1) * s, (ly + 8) * s], 192, 348, fill=ink + (255,), width=int(2.2 * s))
                stroke(out, draw)
        return out

    sheet = Image.new('RGBA', (rw * 5, rh), (0, 0, 0, 0))
    for i, mode in enumerate(('glance', 'half', 'closed', 'smile', 'wink')):
        sheet.paste(make_frame(mode), (i * rw, 0))
    return sheet, [rx, ry, rw, rh]


def main():
    body_img, head_img, _ = build_base_recolored_xiaohong()
    svg_html = build_portrait_svg(img_to_data_uri(body_img), img_to_data_uri(head_img))
    portrait = render_portrait(svg_html)
    portrait.save(DST / 'portrait.png', optimize=True)

    avatar = portrait.crop((170, 14, 374, 218)).resize((144, 144), Image.Resampling.LANCZOS)
    avatar.save(DST / 'avatar.png', optimize=True)

    rig = build_rig()
    rig.save(DST / 'rig.png', optimize=True)

    expr_sheet, expr_rect = build_expression(portrait)
    expr_sheet.save(DST / 'expression.png', optimize=True)

    manifest_path = ART / 'manifest.json'
    data = json.loads(manifest_path.read_text())
    prism_meta = data.setdefault('prism', {
        'name': '小红·星轨棱镜',
        'package': data['characters']['xiaohong']['package'],
        'portrait': [548, 820],
    })
    prism_meta['name'] = '小红·星轨棱镜'
    prism_meta['package'] = data['characters']['xiaohong']['package']
    prism_meta['portrait'] = [548, 820]
    prism_meta['expression'] = expr_rect
    manifest_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print('Built prism assets cleanly:', portrait.size, avatar.size, rig.size, 'expr:', expr_rect)


if __name__ == '__main__':
    main()
