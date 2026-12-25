"""Build Canglan's 7-day check-in prestige skin 'tide' (月澜汐影) artwork.

Produces:
- assets/characters/painted/tide/portrait.png   (548x820 high-craft cel-shaded key art)
- assets/characters/painted/tide/avatar.png     (144x144 cropped avatar matching portrait)
- assets/characters/painted/tide/rig.png        (768x1024 12-part court animation atlas)
- assets/characters/painted/tide/hair.png       (215x480 back ponytail with moon-pearl ornament)
- assets/characters/painted/tide/expression.png (5-frame expression strip aligned to portrait)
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
DST = ART / 'tide'
DST.mkdir(exist_ok=True)

# Placement of Canglan's 293x864 base painting inside the 548x820 Tide portrait.
BX, BY, BW, BH = 140, 14, 270, 796


def img_to_data_uri(im: Image.Image) -> str:
    buf = io.BytesIO()
    im.save(buf, format='PNG')
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode('ascii')


def is_canglan_blue_fabric(r, g, b):
    """True for Canglan's bright sky-blue jersey/stripe/shoe fabric — never warm skin."""
    return (b > r * 1.28) & (b > 95) & ((b - r) > 36)


def recolor_blue_to_moon_teal(arr, mask):
    """Shift Canglan's bright azure jersey into deep luminous moonlit celadon-teal."""
    r = arr[mask, 0]
    g = arr[mask, 1]
    b = arr[mask, 2]
    # Light-blue diagonal sash / collar highlights -> luminous seafoam-pearl aqua
    is_light = (r > 105) & (g > 175) & (b > 220)
    # Deep royal azure -> rich celadon-sapphire teal
    nr = np.where(is_light, np.clip(r * 0.92 + 52, 0, 255), np.clip(r * 0.42 + 4, 0, 255))
    ng = np.where(is_light, np.clip(g * 1.04 + 28, 0, 255), np.clip(g * 0.86 + 18, 0, 255))
    nb = np.where(is_light, np.clip(b * 0.96 + 10, 0, 255), np.clip(b * 0.72 + 12, 0, 255))
    arr[mask, 0] = nr
    arr[mask, 1] = ng
    arr[mask, 2] = nb


def recolor_hair_moon_sheen(arr, mask):
    """Subtle moonlit midnight-teal sheen on hair highlights without altering dark outlines."""
    r = arr[mask, 0]
    g = arr[mask, 1]
    b = arr[mask, 2]
    # Hair highlights are bluish-slate (b > r + 14, r: 30..105)
    hi = (b > r + 10) & (r > 24) & (r < 115) & (b < 165)
    idx = np.where(mask)
    ys, xs = idx[0][hi], idx[1][hi]
    arr[ys, xs, 0] = np.clip(r[hi] * 0.76, 0, 255)
    arr[ys, xs, 1] = np.clip(g[hi] * 1.08 + 10, 0, 255)
    arr[ys, xs, 2] = np.clip(b[hi] * 1.06 + 12, 0, 255)


def build_base_recolored_canglan() -> tuple[Image.Image, Image.Image]:
    """Recolor Canglan's garments cleanly while leaving 100% of her skin & face intact."""
    src = Image.open(ART / 'canglan/portrait.png').convert('RGBA')
    w, h = src.size  # 293 x 864
    arr = np.array(src).astype(float)
    r, g, b, a = arr.transpose(2, 0, 1)
    yy, xx = np.mgrid[0:h, 0:w]
    out = arr.copy()

    # 1. Subtle moonlit teal sheen on hair highlights (y < 235)
    hair_zone = (yy < 235) & (a > 20) & (~((yy >= 55) & (yy <= 165) & (xx >= 112) & (xx <= 216)))
    recolor_hair_moon_sheen(out, hair_zone)

    # 2. Yellow hair tie (x: 88..112, y: 34..72) -> bright champagne moon-gold
    tie = (yy >= 34) & (yy <= 72) & (xx >= 88) & (xx <= 112) & (a > 40) & (r > 150) & (g > 110) & (b < 120)
    out[tie, 0] = np.clip(r[tie] * 1.02 + 12, 0, 255)
    out[tie, 1] = np.clip(g[tie] * 1.10 + 18, 0, 255)
    out[tie, 2] = np.clip(b[tie] * 1.40 + 75, 0, 255)

    # 3. Jersey (y: 162..432, x >= 44) -> deep moonlit celadon-teal + seafoam sash
    shirt_zone = (yy >= 162) & (yy <= 432) & (xx >= 44) & (a > 20)
    shirt_blue = shirt_zone & is_canglan_blue_fabric(r, g, b)
    recolor_blue_to_moon_teal(out, shirt_blue)

    # 4. Shorts (y: 405..510, x: 64..252): pearl-ivory body with moon-teal stripes
    shorts_zone = (yy >= 405) & (yy <= 510) & (xx >= 64) & (xx <= 252) & (a > 20)
    shorts_blue = shorts_zone & is_canglan_blue_fabric(r, g, b)
    recolor_blue_to_moon_teal(out, shorts_blue)
    # Give white shorts a gentle cool moon-pearl tint
    shorts_white = shorts_zone & (r > 180) & (g > 185) & (b > 195) & (~shorts_blue)
    out[shorts_white, 0] = np.clip(r[shorts_white] * 0.96, 0, 255)
    out[shorts_white, 1] = np.clip(g[shorts_white] * 1.00 + 2, 0, 255)
    out[shorts_white, 2] = np.clip(b[shorts_white] * 1.01 + 4, 0, 255)

    # 5. Racket shaft & frame (x <= 132, y: 495..738) -> celadon-aqua crystal
    racket_zone = (yy >= 495) & (yy <= 738) & (xx <= 132) & (a > 20)
    racket_blue = racket_zone & is_canglan_blue_fabric(r, g, b)
    recolor_blue_to_moon_teal(out, racket_blue)

    # 6. Socks & Sneakers (y >= 742) -> midnight teal uppers + luminous aqua soles
    shoe_zone = (yy >= 742) & (a > 20)
    shoe_blue = shoe_zone & is_canglan_blue_fabric(r, g, b)
    recolor_blue_to_moon_teal(out, shoe_blue)
    shoe_navy = shoe_zone & (b > r + 14) & (r < 95) & (g < 110) & (~shoe_blue)
    out[shoe_navy, 0] = np.clip(r[shoe_navy] * 0.55, 0, 255)
    out[shoe_navy, 1] = np.clip(g[shoe_navy] * 0.92 + 12, 0, 255)
    out[shoe_navy, 2] = np.clip(b[shoe_navy] * 0.92 + 8, 0, 255)

    # Remove original ground shadow completely (PortraitMotion draws its own soft shadow)
    # Shadow lies along y >= 826 between and outside the shoes, grey-tan tone (not navy/cyan shoe).
    floor_shadow = (yy >= 824) & (
        (a < 235)
        | ((r > 125) & (g > 112) & (b > 98) & (r < 235) & (g < 225) & (b < 215) & (np.abs(r - g) < 26) & ((r - b) > -8) & ((r - b) < 42))
    )
    out[floor_shadow, 3] = 0

    # 7. Clean head layer above collar line (y < 168, excluding back ponytail tip? Keep entire head + ponytail cleanly!)
    head_mask = ((yy < 168) | ((yy < 235) & (xx < 105))) & (a > 10)
    head_arr = out.copy()
    head_arr[~head_mask, 3] = 0

    body_img = Image.fromarray(np.clip(out, 0, 255).astype('uint8'), 'RGBA')
    head_img = Image.fromarray(np.clip(head_arr, 0, 255).astype('uint8'), 'RGBA')
    return body_img, head_img


def build_portrait_svg(body_uri: str, head_uri: str) -> str:
    """Compose a 548x820 high-craft cel-shaded moonlit-tide SVG key art around Canglan."""
    return f'''<!doctype html>
<html>
<head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;background:transparent;overflow:hidden;}}
</style></head>
<body>
<svg id="art" xmlns="http://www.w3.org/2000/svg" width="548" height="820" viewBox="0 0 548 820">
  <defs>
    <!-- Deep moonlit ocean teal fabrics -->
    <linearGradient id="deepTeal" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#176a84"/>
      <stop offset="50%" stop-color="#0d425c"/>
      <stop offset="100%" stop-color="#072238"/>
    </linearGradient>
    <linearGradient id="celadonSilk" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#5ce8ec"/>
      <stop offset="48%" stop-color="#1e9eb3"/>
      <stop offset="100%" stop-color="#0d526b"/>
    </linearGradient>
    <linearGradient id="waterSilk" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#e8ffff" stop-opacity="0.88"/>
      <stop offset="38%" stop-color="#7ef5f8" stop-opacity="0.68"/>
      <stop offset="76%" stop-color="#229cb8" stop-opacity="0.54"/>
      <stop offset="100%" stop-color="#104e6e" stop-opacity="0.72"/>
    </linearGradient>
    <linearGradient id="pearlVeil" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#f5ffff" stop-opacity="0.92"/>
      <stop offset="52%" stop-color="#a8f4fa" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="#2da6be" stop-opacity="0.58"/>
    </linearGradient>
    <linearGradient id="moonGold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fffbe0"/>
      <stop offset="28%" stop-color="#f9d884"/>
      <stop offset="60%" stop-color="#d89d42"/>
      <stop offset="86%" stop-color="#ffefc0"/>
      <stop offset="100%" stop-color="#9e6920"/>
    </linearGradient>
    <radialGradient id="pearlOrb" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="40%" stop-color="#b4ffff"/>
      <stop offset="78%" stop-color="#45d2df"/>
      <stop offset="100%" stop-color="#126078"/>
    </radialGradient>
    <radialGradient id="moonHalo" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fffbe6" stop-opacity="0.52"/>
      <stop offset="42%" stop-color="#7df7f8" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#1ea8c4" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="aquaGlow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
      <stop offset="40%" stop-color="#7cf7ff" stop-opacity="0.62"/>
      <stop offset="100%" stop-color="#22a8c8" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="racketFrame" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff6cf"/>
      <stop offset="30%" stop-color="#6ef6f8"/>
      <stop offset="65%" stop-color="#f5c96e"/>
      <stop offset="100%" stop-color="#1e8ea8"/>
    </linearGradient>
    <clipPath id="racketHeadClip">
      <ellipse cx="0" cy="0" rx="43" ry="59"/>
    </clipPath>
    <clipPath id="leftTailClip">
      <path d="M 218 400 C 170 434 114 494 74 574 C 110 568 156 548 196 516 L 222 440 Z"/>
    </clipPath>
    <clipPath id="rightTailClip">
      <path d="M 354 398 C 402 442 444 504 468 576 C 430 572 384 550 352 518 L 344 438 Z"/>
    </clipPath>
  </defs>

  <!-- ============ LAYER 1: ETHEREAL MOONLIT TIDE HALO & FLOWING WATER-SILK RIBBONS (披帛) ============ -->
  <g id="back-moon-and-ribbons">
    <!-- Subtle luminous moonlit halo behind upper silhouette -->
    <circle cx="288" cy="228" r="142" fill="url(#moonHalo)"/>
    <!-- Delicate celestial crescent-moon & tide ring arc behind shoulders -->
    <circle cx="288" cy="228" r="118" fill="none" stroke="url(#moonGold)" stroke-width="1.6" stroke-opacity="0.58" stroke-dasharray="14 6 3 6"/>
    <circle cx="288" cy="228" r="106" fill="none" stroke="#8ff8ff" stroke-width="1.2" stroke-opacity="0.48"/>
    <!-- Gilded crescent moon crowning the upper-right halo -->
    <path d="M 378 134 A 34 34 0 1 1 344 176 A 26 26 0 1 0 378 134 Z"
          fill="url(#moonGold)" stroke="#122336" stroke-width="2.2" stroke-linejoin="round" opacity="0.92"/>
    <circle cx="388" cy="146" r="4.2" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.3"/>

    <!-- Flowing translucent water-silk ribbon (披帛) — Asymmetrical graceful S-flow -->
    <!-- Left sweeping arc: rises softly behind ponytail, cascades in an airy ribbon curl -->
    <path d="M 220 198 C 156 178 96 196 58 258 C 34 298 40 356 68 398 C 88 428 74 474 44 516
             C 78 492 106 446 98 396 C 92 356 66 312 86 272 C 110 226 164 214 218 226 Z"
          fill="url(#waterSilk)" stroke="#122336" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M 216 204 C 156 186 100 202 64 262 C 42 300 50 354 76 392 C 94 420 82 464 56 502"
          fill="none" stroke="url(#moonGold)" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M 212 218 C 164 208 114 218 88 264 C 70 296 86 338 92 378"
          fill="none" stroke="#ffffff" stroke-opacity="0.72" stroke-width="1.4" stroke-linecap="round"/>

    <!-- Right sweeping arc: billows higher behind crescent moon, drifts outward like tidal silk -->
    <path d="M 350 194 C 414 162 476 178 504 234 C 526 278 512 332 478 368 C 452 396 462 444 494 486
             C 458 462 432 418 442 372 C 452 328 484 290 468 248 C 450 204 400 196 348 218 Z"
          fill="url(#waterSilk)" stroke="#122336" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M 352 200 C 412 170 470 186 496 238 C 516 278 502 326 470 362 C 446 388 456 434 482 472"
          fill="none" stroke="url(#moonGold)" stroke-width="2.0" stroke-linecap="round"/>
    <path d="M 352 212 C 398 192 446 202 468 244 C 482 278 456 322 444 364"
          fill="none" stroke="#ffffff" stroke-opacity="0.70" stroke-width="1.4" stroke-linecap="round"/>

    <!-- Back ceremonial split overskirt sash tails (celadon-teal + gilded wave embroidery) -->
    <path d="M 218 400 C 170 434 114 494 74 574 C 110 568 156 548 196 516 L 222 440 Z"
          fill="url(#deepTeal)" stroke="#122336" stroke-width="3.2" stroke-linejoin="round"/>
    <g clip-path="url(#leftTailClip)" opacity="0.92">
      <!-- Stylized golden-aqua wave crests (海浪纹) -->
      <path d="M 88 552 Q 112 528 136 544 Q 158 518 184 532" fill="none" stroke="url(#moonGold)" stroke-width="2.0"/>
      <path d="M 102 524 Q 124 504 146 518 Q 168 494 192 508" fill="none" stroke="#7ef6ff" stroke-width="1.6" stroke-opacity="0.82"/>
      <circle cx="136" cy="510" r="3.0" fill="#fff8d6"/>
      <circle cx="164" cy="486" r="2.5" fill="#8ffaff"/>
    </g>
    <path d="M 74 574 C 110 568 156 548 196 516" fill="none" stroke="url(#moonGold)" stroke-width="4.6" stroke-linecap="round"/>

    <path d="M 354 398 C 402 442 444 504 468 576 C 430 572 384 550 352 518 L 344 438 Z"
          fill="url(#deepTeal)" stroke="#122336" stroke-width="3.2" stroke-linejoin="round"/>
    <g clip-path="url(#rightTailClip)" opacity="0.92">
      <path d="M 360 524 Q 388 508 412 528 Q 436 514 460 546" fill="none" stroke="url(#moonGold)" stroke-width="2.0"/>
      <path d="M 366 496 Q 390 482 414 502 Q 434 490 452 516" fill="none" stroke="#7ef6ff" stroke-width="1.6" stroke-opacity="0.82"/>
      <circle cx="408" cy="508" r="3.0" fill="#fff8d6"/>
      <circle cx="386" cy="482" r="2.5" fill="#8ffaff"/>
    </g>
    <path d="M 352 518 C 384 550 430 572 468 576" fill="none" stroke="url(#moonGold)" stroke-width="4.6" stroke-linecap="round"/>
  </g>

  <!-- ============ LAYER 2: BASE RECOLORED CANGLAN FIGURE ============ -->
  <image href="{body_uri}" x="{BX}" y="{BY}" width="{BW}" height="{BH}" preserveAspectRatio="none"/>

  <!-- ============ LAYER 3: MOONLIT TIDE COUTURE COSTUME OVERLAYS ============ -->
  <g id="costume-overlays">
    <!-- Structured gilded moon-collar framing neck cleanly (covers base collar with zero seam) -->
    <path d="M 239 169 Q 285 190 326 172 L 330 190 Q 285 211 236 188 Z"
          fill="url(#deepTeal)" stroke="#122336" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M 239 169 Q 285 190 326 172" fill="none" stroke="url(#moonGold)" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M 237 188 Q 285 210 329 190" fill="none" stroke="#8ffaff" stroke-width="1.8" stroke-linecap="round"/>
    <!-- Delicate pearl drop clasp at collar center -->
    <circle cx="285" cy="196" r="5.5" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.8"/>
    <path d="M 277 196 A 8 8 0 0 0 293 196" fill="none" stroke="url(#moonGold)" stroke-width="2.2"/>

    <!-- Gilded wave-accent shoulder epaulets & sleeve cuffs -->
    <path d="M 218 198 C 204 202 192 214 188 232" fill="none" stroke="url(#moonGold)" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M 186 242 Q 214 252 242 262" fill="none" stroke="url(#moonGold)" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M 188 249 Q 214 259 240 268" fill="none" stroke="#9efcff" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M 342 198 C 356 202 368 214 374 232" fill="none" stroke="url(#moonGold)" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M 350 264 Q 368 258 380 245" fill="none" stroke="url(#moonGold)" stroke-width="4.4" stroke-linecap="round"/>

    <!-- Ornate Crescent-Moon & Tide-Pearl Chest Crest on bodice -->
    <g transform="translate(284, 246)">
      <circle cx="0" cy="0" r="24" fill="url(#aquaGlow)" opacity="0.58"/>
      <!-- Curved gilded tide filigree wings -->
      <path d="M -38 -6 Q -22 -14 -12 0 Q -24 12 -40 4" fill="none" stroke="url(#moonGold)" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M 38 -6 Q 22 -14 12 0 Q 24 12 40 4" fill="none" stroke="url(#moonGold)" stroke-width="2.2" stroke-linecap="round"/>
      <!-- Outer jewel medallion -->
      <circle cx="0" cy="0" r="14.5" fill="#092c42" stroke="url(#moonGold)" stroke-width="2.4"/>
      <path d="M 5 -9 A 10 10 0 1 0 5 9 A 7.6 7.6 0 1 1 5 -9 Z" fill="url(#moonGold)"/>
      <circle cx="2.5" cy="0" r="4.6" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.2"/>
    </g>

    <!-- Diagonal luminous seafoam-gold wave embroidery accent across torso -->
    <path d="M 244 230 Q 294 254 344 294" fill="none" stroke="url(#moonGold)" stroke-width="2.4" stroke-linecap="round" opacity="0.92"/>
    <path d="M 240 268 Q 288 286 336 318" fill="none" stroke="#9cfdff" stroke-width="1.6" stroke-linecap="round" opacity="0.82"/>

    <!-- Ceremonial Deep-Teal & Gold Wave Obi Waist Sash -->
    <path d="M 212 384 Q 286 402 360 384 L 364 408 Q 286 426 208 406 Z"
          fill="url(#deepTeal)" stroke="#122336" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M 212 386 Q 286 404 360 386" fill="none" stroke="url(#moonGold)" stroke-width="2.8"/>
    <path d="M 209 405 Q 286 423 363 405" fill="none" stroke="url(#moonGold)" stroke-width="2.8"/>
    <!-- Translucent layered wave-petal overskirt flaps over sides of shorts (keeps athletic legs clear!) -->
    <path d="M 208 406 C 194 434 190 462 194 484 C 216 488 238 476 254 456 L 248 412 Z"
          fill="url(#pearlVeil)" stroke="#122336" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M 194 484 C 216 488 238 476 254 456" fill="none" stroke="url(#moonGold)" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M 362 406 C 374 434 378 462 374 486 C 350 488 326 476 312 456 L 320 412 Z"
          fill="url(#pearlVeil)" stroke="#122336" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M 312 456 C 326 476 350 488 374 486" fill="none" stroke="url(#moonGold)" stroke-width="3.2" stroke-linecap="round"/>
    <!-- Central Waist Crescent-Pearl Clasp & Hanging Tassel Ribbon -->
    <path d="M 278 416 L 268 472 L 284 488 L 298 470 L 292 416 Z"
          fill="url(#celadonSilk)" stroke="#122336" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M 271 466 L 284 482 L 296 465" fill="none" stroke="url(#moonGold)" stroke-width="2.8"/>
    <circle cx="284" cy="450" r="3.4" fill="#fff7d4"/>
    <g transform="translate(285, 406)">
      <ellipse cx="0" cy="0" rx="18" ry="13" fill="url(#moonGold)" stroke="#122336" stroke-width="2.2"/>
      <circle cx="0" cy="0" r="7.5" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.5"/>
      <path d="M -12 -3 Q 0 -10 12 -3" fill="none" stroke="#fffbe0" stroke-width="1.4"/>
    </g>

    <!-- Elegant Moon-Gold & Aqua Sport Wristbands (strictly on wrists, never covering fingers) -->
    <!-- Right wrist (holding racket) -->
    <path d="M 155 412 Q 170 418 184 414 L 182 428 Q 168 432 153 426 Z"
          fill="url(#deepTeal)" stroke="#122336" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M 155 414 Q 170 420 184 416" fill="none" stroke="url(#moonGold)" stroke-width="2.4"/>
    <circle cx="169" cy="422" r="3.2" fill="url(#pearlOrb)"/>
    <!-- Left wrist (just right of hand holding shuttlecock, cleanly on forearm/wrist) -->
    <path d="M 366 340 Q 379 349 387 362 L 377 372 Q 368 361 356 350 Z"
          fill="url(#deepTeal)" stroke="#122336" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M 366 342 Q 379 351 386 363" fill="none" stroke="url(#moonGold)" stroke-width="2.4"/>
    <circle cx="372" cy="356" r="3.2" fill="url(#pearlOrb)"/>

    <!-- ============ LAYER 4: UPGRADED LUMINOUS MOON-PEARL SHUTTLECOCK (in left hand) ============ -->
    <g id="moon-shuttle" transform="translate(324, 333) rotate(-20)">
      <circle cx="0" cy="-6" r="28" fill="url(#aquaGlow)" opacity="0.62"/>
      <!-- Glowing pearlescent feather skirt (completely covers base shuttle silhouette) -->
      <path d="M -25 -25 L -11 15 L 11 15 L 25 -25 Q 0 -32 -25 -25 Z"
            fill="#f2ffff" stroke="#122336" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M -25 -25 Q 0 -18 25 -25" fill="none" stroke="#6ef6ff" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M -20 -15 Q 0 -9 20 -15" fill="none" stroke="url(#moonGold)" stroke-width="2.1"/>
      <g stroke="#32a4bc" stroke-width="1.2" opacity="0.82">
        <line x1="-16" y1="-24" x2="-7" y2="13"/>
        <line x1="-6" y1="-26" x2="-2" y2="14"/>
        <line x1="6" y1="-26" x2="2" y2="14"/>
        <line x1="16" y1="-24" x2="7" y2="13"/>
      </g>
      <!-- Moon-gold band & pearl cork -->
      <rect x="-11" y="9" width="22" height="6" rx="2" fill="url(#moonGold)" stroke="#122336" stroke-width="1.6"/>
      <circle cx="0" cy="20" r="8.8" fill="url(#pearlOrb)" stroke="#122336" stroke-width="2.0"/>
    </g>

    <!-- ============ LAYER 5: UPGRADED MOONLIT CRYSTAL RACKET (「月澜琉璃拍」) ============ -->
    <g id="moon-racket" transform="translate(206, 623) rotate(-14.5)">
      <!-- Subtle aqua aura behind racket head -->
      <ellipse cx="0" cy="0" rx="54" ry="70" fill="url(#aquaGlow)" opacity="0.34"/>
      <!-- Luminous crystal-aqua strings & crescent stencil -->
      <g clip-path="url(#racketHeadClip)">
        <ellipse cx="0" cy="0" rx="43" ry="59" fill="#0b364d" fill-opacity="0.22"/>
        <g stroke="#e6ffff" stroke-opacity="0.88" stroke-width="1.1">
          <line x1="-30" y1="-62" x2="-30" y2="62"/><line x1="-20" y1="-62" x2="-20" y2="62"/>
          <line x1="-10" y1="-62" x2="-10" y2="62"/><line x1="0" y1="-62" x2="0" y2="62"/>
          <line x1="10" y1="-62" x2="10" y2="62"/><line x1="20" y1="-62" x2="20" y2="62"/>
          <line x1="30" y1="-62" x2="30" y2="62"/>
          <line x1="-46" y1="-44" x2="46" y2="-44"/><line x1="-46" y1="-30" x2="46" y2="-30"/>
          <line x1="-46" y1="-15" x2="46" y2="-15"/><line x1="-46" y1="0" x2="46" y2="0"/>
          <line x1="-46" y1="15" x2="46" y2="15"/><line x1="-46" y1="30" x2="46" y2="30"/>
          <line x1="-46" y1="44" x2="46" y2="44"/>
        </g>
        <!-- Golden crescent moon & wave stencil on strings -->
        <path d="M 8 -20 A 20 20 0 1 0 8 18 A 14.5 14.5 0 1 1 8 -20 Z" fill="#ffe694" fill-opacity="0.92"/>
        <path d="M -18 16 Q -4 8 10 16 Q 20 22 28 14" fill="none" stroke="#7cfaff" stroke-width="2.4" stroke-linecap="round"/>
      </g>
      <!-- Forged moon-gold & celadon crystal rim -->
      <ellipse cx="0" cy="0" rx="43" ry="59" fill="none" stroke="#122336" stroke-width="10.5"/>
      <ellipse cx="0" cy="0" rx="43" ry="59" fill="none" stroke="url(#racketFrame)" stroke-width="6.2"/>
      <ellipse cx="0" cy="0" rx="40" ry="56" fill="none" stroke="#ffffff" stroke-opacity="0.65" stroke-width="1.3"/>
      <!-- Gilded T-joint pearl clasp -->
      <polygon points="0,-68 9,-58 0,-48 -9,-58" fill="url(#moonGold)" stroke="#122336" stroke-width="2.0"/>
      <circle cx="0" cy="-58" r="3.6" fill="url(#pearlOrb)"/>
      <!-- Shaft gold-aqua trim -->
      <line x1="0" y1="-68" x2="0" y2="-118" stroke="#122336" stroke-width="7.8" stroke-linecap="round"/>
      <line x1="0" y1="-68" x2="0" y2="-118" stroke="url(#racketFrame)" stroke-width="4.4" stroke-linecap="round"/>
      <!-- Crown jewel at bottom tip of racket head -->
      <circle cx="0" cy="59" r="4.5" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.6"/>
      <rect x="-46.5" y="-5" width="7" height="10" rx="2" fill="url(#moonGold)" stroke="#122336" stroke-width="1.6"/>
      <rect x="39.5" y="-5" width="7" height="10" rx="2" fill="url(#moonGold)" stroke="#122336" stroke-width="1.6"/>
    </g>

    <!-- ============ LAYER 6: SOCKS & SNEAKERS MOON-AQUA UPGRADES ============ -->
    <!-- Sock gold stripes -->
    <path d="M 181 710 Q 198 714 214 710" fill="none" stroke="url(#moonGold)" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M 301 710 Q 317 714 333 710" fill="none" stroke="url(#moonGold)" stroke-width="3.6" stroke-linecap="round"/>
    <!-- Glowing aqua soles & golden wave side emblems -->
    <path d="M 164 794 Q 192 802 220 794" fill="none" stroke="#76faff" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M 164 794 Q 192 802 220 794" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>
    <circle cx="192" cy="762" r="4.8" fill="url(#moonGold)" stroke="#122336" stroke-width="1.5"/>
    <circle cx="192" cy="762" r="2.3" fill="#8ffaff"/>
    <path d="M 288 784 Q 336 798 386 790" fill="none" stroke="#76faff" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M 288 784 Q 336 798 386 790" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>
    <path d="M 304 764 Q 322 772 340 778" fill="none" stroke="url(#moonGold)" stroke-width="3.4" stroke-linecap="round"/>
    <circle cx="308" cy="765" r="3.4" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.2"/>
  </g>

  <!-- ============ LAYER 7: CLEAN HEAD OVERLAY + MOON-PEARL HAIRPIN & FLOWING RIBBONS ============ -->
  <image href="{head_uri}" x="{BX}" y="{BY}" width="{BW}" height="{BH}" preserveAspectRatio="none"/>

  <g id="head-accessories">
    <!-- Flowing translucent pearl-aqua ribbon tails trailing from ponytail tie -->
    <path d="M 224 68 C 192 78 164 114 152 164 C 166 144 184 126 196 106 C 206 90 218 80 228 74 Z"
          fill="url(#waterSilk)" stroke="#122336" stroke-width="2.0" stroke-linejoin="round"/>
    <path d="M 222 72 C 194 84 170 116 158 156" fill="none" stroke="url(#moonGold)" stroke-width="1.8" stroke-linecap="round"/>
    <!-- Gilded Crescent-Moon & Pearl Hair Ornament replacing plain yellow hairband -->
    <g transform="translate(229, 64) rotate(-18)">
      <circle cx="0" cy="0" r="16" fill="url(#aquaGlow)" opacity="0.65"/>
      <path d="M 4 -12 A 12 12 0 1 0 4 12 A 8.8 8.8 0 1 1 4 -12 Z"
            fill="url(#moonGold)" stroke="#122336" stroke-width="2.0" stroke-linejoin="round"/>
      <circle cx="2" cy="0" r="5.6" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.6"/>
      <circle cx="0.4" cy="-1.6" r="1.8" fill="#ffffff"/>
    </g>
    <!-- Delicate pearl drop earrings framing ears subtly -->
    <circle cx="243" cy="126" r="3.2" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.1"/>
    <circle cx="332" cy="124" r="3.2" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.1"/>
  </g>

  <!-- ============ LAYER 8: AMBIENT FLOATING MOON-PEARL DROPLETS & SPARKLES ============ -->
  <g id="ambient-droplets">
    <!-- Floating luminous water pearls around ribbons & shuttlecock -->
    <g transform="translate(88, 222)">
      <circle cx="0" cy="0" r="12" fill="url(#aquaGlow)" opacity="0.72"/>
      <path d="M 0 -9 C 5 -2 7 3 0 8 C -7 3 -5 -2 0 -9 Z" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.4"/>
    </g>
    <g transform="translate(466, 228)">
      <circle cx="0" cy="0" r="13" fill="url(#aquaGlow)" opacity="0.72"/>
      <path d="M 0 -10 C 6 -2 7 3 0 9 C -7 3 -6 -2 0 -10 Z" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.4"/>
    </g>
    <g transform="translate(426, 344)">
      <circle cx="0" cy="0" r="10" fill="url(#aquaGlow)" opacity="0.7"/>
      <circle cx="0" cy="0" r="4.5" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.3"/>
    </g>
    <g transform="translate(108, 492)">
      <circle cx="0" cy="0" r="11" fill="url(#aquaGlow)" opacity="0.68"/>
      <circle cx="0" cy="0" r="4.8" fill="url(#pearlOrb)" stroke="#122336" stroke-width="1.3"/>
    </g>
    <!-- Crisp 4-point moonlit glints -->
    <path d="M 412 162 L 414.4 170 L 422.4 172.4 L 414.4 174.8 L 412 182.8 L 409.6 174.8 L 401.6 172.4 L 409.6 170 Z" fill="#fffbe0"/>
    <path d="M 116 312 L 118 318.5 L 124.5 320.5 L 118 322.5 L 116 329 L 114 322.5 L 107.5 320.5 L 114 318.5 Z" fill="#aefcff"/>
    <path d="M 358 302 L 359.8 307.2 L 365 309 L 359.8 310.8 L 358 316 L 356.2 310.8 L 351 309 L 356.2 307.2 Z" fill="#fffbe0"/>
    <path d="M 148 612 L 150 618 L 156 620 L 150 622 L 148 628 L 146 622 L 140 620 L 146 618 Z" fill="#9cfcff"/>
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
    """Build 768x1024 12-part court animation atlas from Canglan's rig."""
    rig = Image.open(ART / 'canglan/rig.png').convert('RGBA')
    arr = np.array(rig).astype(float)
    r, g, b, a = arr.transpose(2, 0, 1)
    yy, xx = np.mgrid[0:rig.height, 0:rig.width]

    # 1. Subtle moon-teal sheen on hair parts (head x<250 y<250, headBack x:270..495 y<250)
    hair_head = (xx <= 250) & (yy <= 250) & (a > 20) & (~((xx >= 100) & (xx <= 225) & (yy >= 95) & (yy <= 215)))
    hair_back = (xx >= 270) & (xx <= 495) & (yy <= 250) & (a > 20)
    recolor_hair_moon_sheen(arr, hair_head | hair_back)

    # 2. Hair ties -> bright moon-gold
    tie_zone = ((xx >= 70) & (xx <= 110) & (yy >= 42) & (yy <= 95)) | ((xx >= 390) & (xx <= 430) & (yy >= 40) & (yy <= 95))
    tie_px = tie_zone & (a > 40) & (r > 150) & (g > 110) & (b < 120)
    arr[tie_px, 0] = np.clip(r[tie_px] * 1.02 + 12, 0, 255)
    arr[tie_px, 1] = np.clip(g[tie_px] * 1.10 + 18, 0, 255)
    arr[tie_px, 2] = np.clip(b[tie_px] * 1.40 + 75, 0, 255)

    # 3. Torso front, torso back, upper arm sleeve -> deep moonlit celadon-teal
    torso_front = (xx >= 530) & (yy <= 255)
    torso_back = (xx <= 240) & (yy >= 255) & (yy <= 512)
    upper_arm = (xx >= 565) & (yy >= 255) & (yy <= 512)
    cloth_zones = torso_front | torso_back | upper_arm
    blue_cloth = cloth_zones & (a > 20) & is_canglan_blue_fabric(r, g, b)
    recolor_blue_to_moon_teal(arr, blue_cloth)

    # 4. Hips/shorts (x: 256..512, y: 280..480) -> pearl-white + celadon-teal stripes
    shorts_zone = (xx >= 256) & (xx <= 512) & (yy >= 280) & (yy <= 480) & (a > 20)
    shorts_blue = shorts_zone & is_canglan_blue_fabric(r, g, b)
    recolor_blue_to_moon_teal(arr, shorts_blue)

    # 5. Forearm wristband & Calf sock stripes (blue -> teal)
    wrist_sock = ((xx <= 200) & (yy >= 680) & (yy <= 760)) | ((xx <= 200) & (yy >= 920))
    ws_blue = wrist_sock & (a > 20) & is_canglan_blue_fabric(r, g, b)
    recolor_blue_to_moon_teal(arr, ws_blue)

    # 6. Shoes (x >= 280, y >= 768) -> midnight teal uppers + glowing seafoam soles
    shoe_zone = (xx >= 280) & (yy >= 768) & (a > 20)
    shoe_blue = shoe_zone & is_canglan_blue_fabric(r, g, b)
    recolor_blue_to_moon_teal(arr, shoe_blue)
    shoe_navy = shoe_zone & (b > r + 14) & (r < 95) & (g < 110) & (~shoe_blue)
    arr[shoe_navy, 0] = np.clip(r[shoe_navy] * 0.55, 0, 255)
    arr[shoe_navy, 1] = np.clip(g[shoe_navy] * 0.92 + 12, 0, 255)
    arr[shoe_navy, 2] = np.clip(b[shoe_navy] * 0.92 + 8, 0, 255)

    base = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGBA')
    dl = Image.new('RGBA', rig.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(dl)

    ink = '#122336'
    teal_dark = '#0a3a52'
    gold = '#f6d178'
    gold_hi = '#fff7d4'
    aqua = '#76f8ff'

    def moon_emblem(cx, cy, rad):
        d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=teal_dark, outline=gold, width=3)
        d.arc((cx - rad * 0.72, cy - rad * 0.72, cx + rad * 0.72, cy + rad * 0.72), 45, 315, fill=gold_hi, width=3)
        d.ellipse((cx - rad * 0.34, cy - rad * 0.34, cx + rad * 0.34, cy + rad * 0.34), fill=aqua, outline=ink, width=2)
        d.ellipse((cx - rad * 0.14, cy - rad * 0.22, cx + rad * 0.08, cy), fill='#ffffff')

    # Head front: moon-pearl hairpin over hair tie (around x=86, y=68)
    d.ellipse((74, 52, 102, 82), fill=gold, outline=ink, width=2)
    d.ellipse((81, 60, 95, 74), fill=aqua, outline=ink, width=2)

    # Head back: moon-pearl hairpin over hair tie (around x=408, y=68)
    d.ellipse((394, 52, 422, 82), fill=gold, outline=ink, width=2)
    d.ellipse((401, 60, 415, 74), fill=aqua, outline=ink, width=2)

    # Torso front (x: 545..734, y: 12..244, center ~640)
    cx = 640
    d.arc((cx - 38, 22, cx + 38, 66), 12, 168, fill=gold, width=6)
    d.ellipse((cx - 7, 57, cx + 7, 71), fill=aqua, outline=ink, width=2)
    d.line([(cx - 88, 102), (cx - 50, 114)], fill=gold, width=5)
    d.line([(cx + 50, 114), (cx + 88, 102)], fill=gold, width=5)
    moon_emblem(cx, 114, 24)
    # Waist obi sash on torso front
    d.rectangle((cx - 72, 206, cx + 72, 232), fill=teal_dark, outline=ink, width=3)
    d.line([(cx - 72, 208), (cx + 72, 208)], fill=gold, width=3)
    d.line([(cx - 72, 230), (cx + 72, 230)], fill=gold, width=3)
    d.ellipse((cx - 12, 209, cx + 12, 229), fill=gold, outline=ink, width=2)
    d.ellipse((cx - 6, 213, cx + 6, 225), fill=aqua)

    # Torso back (x: 35..221, y: 268..500, center ~128)
    bx = 128
    d.arc((bx - 36, 282, bx + 36, 316), 15, 165, fill=gold, width=5)
    d.line([(bx - 88, 358), (bx - 52, 368)], fill=gold, width=5)
    d.line([(bx + 52, 368), (bx + 88, 358)], fill=gold, width=5)
    # Back crescent wave emblem
    d.arc((bx - 32, 344, bx + 32, 408), 30, 330, fill=gold, width=4)
    d.arc((bx - 24, 358, bx + 24, 406), 195, 345, fill=aqua, width=4)
    d.ellipse((bx - 6, 368, bx + 6, 380), fill=gold_hi)
    d.rectangle((bx - 70, 464, bx + 70, 490), fill=teal_dark, outline=ink, width=3)
    d.line([(bx - 70, 466), (bx + 70, 466)], fill=gold, width=3)

    # Hips/shorts (x: 268..500, y: 303..464, center ~384)
    hx = 384
    d.rectangle((296, 304, 472, 330), fill=teal_dark, outline=ink, width=3)
    d.line([(296, 306), (472, 306)], fill=gold, width=3)
    d.line([(296, 328), (472, 328)], fill=gold, width=3)
    d.ellipse((hx - 14, 305, hx + 14, 329), fill=gold, outline=ink, width=2)
    d.ellipse((hx - 7, 310, hx + 7, 324), fill=aqua)
    # Gold side hems
    d.line([(274, 434), (376, 444)], fill=gold, width=4)
    d.line([(392, 444), (494, 434)], fill=gold, width=4)

    # UpperArm sleeve (x: 595..685, y: 268..370)
    d.line([(596, 342), (684, 354)], fill=gold, width=6)
    d.line([(596, 350), (684, 362)], fill=aqua, width=3)

    # Forearm wrist band (x: 91..165, y: 716..748)
    d.rectangle((96, 718, 160, 742), fill=teal_dark, outline=ink, width=2)
    d.line([(96, 720), (160, 720)], fill=gold, width=4)
    d.line([(96, 740), (160, 740)], fill=gold, width=3)
    d.ellipse((123, 725, 133, 735), fill=aqua)

    # Calf sock (x: 92..164, y: 954..990)
    d.line([(96, 956), (160, 956)], fill=gold, width=5)
    d.line([(96, 966), (160, 966)], fill=aqua, width=4)

    # Shoe front (x: 317..451, y: 780..1012) & Shoe side (x: 524..756, y: 819..973)
    d.line([(326, 990), (442, 990)], fill=aqua, width=8)
    d.line([(326, 990), (442, 990)], fill='#ffffff', width=2)
    d.line([(348, 804), (420, 804)], fill=gold, width=5)
    moon_emblem(384, 926, 16)

    d.line([(534, 954), (748, 954)], fill=aqua, width=7)
    d.line([(534, 954), (748, 954)], fill='#ffffff', width=2)
    d.line([(552, 836), (620, 836)], fill=gold, width=5)
    d.line([(562, 906), (636, 932)], fill=gold, width=6)
    d.ellipse((556, 900, 570, 914), fill=aqua, outline=ink, width=2)

    out = Image.alpha_composite(base, dl)
    out.putalpha(base.getchannel('A'))
    return out


def build_hair() -> Image.Image:
    """Build 215x480 back ponytail layer with moon-gold crescent & pearl clasp."""
    hair = Image.open(ART / 'canglan/hair.png').convert('RGBA')
    arr = np.array(hair).astype(float)
    r, g, b, a = arr.transpose(2, 0, 1)
    yy, xx = np.mgrid[0:hair.height, 0:hair.width]

    # Subtle moon-teal sheen on hair highlights
    recolor_hair_moon_sheen(arr, a > 20)

    # Upgrade hair tie band (x: 82..136, y: 92..122) to gleaming moon-gold
    tie = (yy >= 92) & (yy <= 122) & (xx >= 82) & (xx <= 136) & (a > 40) & (r > 150) & (g > 110) & (b < 120)
    arr[tie, 0] = np.clip(r[tie] * 1.02 + 12, 0, 255)
    arr[tie, 1] = np.clip(g[tie] * 1.10 + 18, 0, 255)
    arr[tie, 2] = np.clip(b[tie] * 1.40 + 75, 0, 255)

    base = Image.fromarray(np.clip(arr, 0, 255).astype('uint8'), 'RGBA')
    dl = Image.new('RGBA', hair.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(dl)
    ink = '#122336'
    gold = '#f6d178'
    gold_hi = '#fff7d4'
    aqua = '#7ef8ff'

    # Decorative ribbon tails & crescent-pearl hair clasp at (109, 108)
    d.polygon([(94, 114), (72, 166), (82, 174), (102, 120)], fill=(120, 244, 252, 195), outline=ink)
    d.polygon([(124, 114), (146, 168), (136, 176), (116, 120)], fill=(120, 244, 252, 195), outline=ink)
    d.line([(92, 118), (76, 165)], fill=gold, width=2)
    d.line([(126, 118), (142, 167)], fill=gold, width=2)
    d.ellipse((93, 94, 125, 124), fill=gold, outline=ink, width=3)
    d.arc((97, 98, 121, 120), 210, 330, fill=gold_hi, width=2)
    d.ellipse((101, 101, 117, 117), fill=aqua, outline=ink, width=2)
    d.ellipse((105, 104, 110, 109), fill='#ffffff')

    # Keep ribbon tails visible where drawn on top of hair, composite cleanly
    return Image.alpha_composite(base, dl)


def build_expression() -> tuple[Image.Image, list[int]]:
    """Scale Canglan's authentic hand-painted 5-frame expression strip to align with Tide portrait."""
    src_expr = Image.open(ART / 'canglan/expression.png').convert('RGBA')
    # Canglan expression box is [112, 60, 110, 91] on 293x864
    sx = BW / 293.0
    sy = BH / 864.0
    rx = round(BX + 112 * sx)
    ry = round(BY + 60 * sy)
    rw = round(110 * sx)
    rh = round(91 * sy)

    sheet = Image.new('RGBA', (rw * 5, rh), (0, 0, 0, 0))
    for i in range(5):
        frame = src_expr.crop((i * 110, 0, (i + 1) * 110, 91))
        scaled = frame.resize((rw, rh), Image.Resampling.LANCZOS)
        sheet.paste(scaled, (i * rw, 0))
    return sheet, [rx, ry, rw, rh]


def main():
    body_img, head_img = build_base_recolored_canglan()
    svg_html = build_portrait_svg(img_to_data_uri(body_img), img_to_data_uri(head_img))
    portrait = render_portrait(svg_html)
    portrait.save(DST / 'portrait.png', optimize=True)

    # Cropped 144x144 avatar framing Canglan's face, crescent hairpin & golden collar
    avatar = portrait.crop((182, 8, 386, 212)).resize((144, 144), Image.Resampling.LANCZOS)
    avatar.save(DST / 'avatar.png', optimize=True)

    rig = build_rig()
    rig.save(DST / 'rig.png', optimize=True)

    hair = build_hair()
    hair.save(DST / 'hair.png', optimize=True)

    expr_sheet, expr_rect = build_expression()
    expr_sheet.save(DST / 'expression.png', optimize=True)

    manifest_path = ART / 'manifest.json'
    data = json.loads(manifest_path.read_text())
    tide_meta = data.setdefault('tide', {
        'name': '沧澜·月澜汐影',
        'package': data['characters']['canglan']['package'],
        'portrait': [548, 820],
    })
    tide_meta['name'] = '沧澜·月澜汐影'
    tide_meta['package'] = data['characters']['canglan']['package']
    tide_meta['portrait'] = [548, 820]
    tide_meta['hair'] = list(hair.size)
    tide_meta['hairHeight'] = data['characters']['canglan'].get('hairHeight', 0.76)
    tide_meta['expression'] = expr_rect
    manifest_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    print('Built tide assets cleanly:', portrait.size, avatar.size, rig.size, hair.size, 'expr:', expr_rect)


if __name__ == '__main__':
    main()
