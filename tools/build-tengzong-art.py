"""Build Tengzong (滕总 · 马戏团演员) character bitmap assets.

Produces:
- assets/characters/painted/tengzong/portrait.png   (548x820 high-craft cel-shaded standee)
- assets/characters/painted/tengzong/avatar.png     (256x256 cropped avatar from portrait)
- assets/characters/painted/tengzong/rig.png        (768x1024 12-part court animation atlas)
- assets/characters/painted/tengzong/expression.png (5-frame expression strip aligned to portrait)
"""
import hashlib
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/characters/painted'
DST = ART / 'tengzong'
DST.mkdir(parents=True, exist_ok=True)

PARTS = [
    'head', 'headBack', 'torso', 'torsoBack', 'hips', 'upperArm',
    'forearm', 'hand', 'thigh', 'calf', 'shoe', 'shoeSide',
]


def save_png(image: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    image.convert('RGBA').quantize(
        colors=256,
        method=Image.Quantize.FASTOCTREE,
        dither=Image.Dither.NONE,
    ).save(path, optimize=True)


def rasterize_svg(svg_markup: str, width: int, height: int, scale: int = 2) -> Image.Image:
    html = (
        '<!doctype html><html><head><meta charset="utf-8"><style>'
        'html,body{margin:0;padding:0;background:transparent;overflow:hidden;}'
        'svg{display:block;}'
        '</style></head><body>'
        + svg_markup
        + '</body></html>'
    )
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(
            viewport={'width': width, 'height': height},
            device_scale_factor=scale,
        )
        page.set_content(html)
        png_bytes = page.locator('svg').first.screenshot(omit_background=True)
        browser.close()
    img = Image.open(io.BytesIO(png_bytes)).convert('RGBA')
    if img.size != (width, height):
        img = img.resize((width, height), Image.Resampling.LANCZOS)
    return img


def star4(cx: float, cy: float, R: float, r: float) -> str:
    pts = []
    for i in range(8):
        ang = -np.pi / 2 + i * np.pi / 4
        rad = R if i % 2 == 0 else r
        pts.append(f'{cx + np.cos(ang) * rad:.1f},{cy + np.sin(ang) * rad:.1f}')
    return ' '.join(pts)


def portrait_svg() -> str:
    """548x820 high-craft cel-shaded standee of Tengzong (滕总 · 马戏团演员)."""
    ink = '#281816'
    skin = '#f9cba0'
    skin_s = '#df9e72'
    skin_d = '#c9845c'
    skin_hi = '#ffe5cb'
    hair = '#2c1e22'
    hair_s = '#1b1115'
    hair_hi = '#664946'
    red = '#dc283e'
    red_s = '#9c1428'
    red_d = '#6d0c1c'
    red_hi = '#f4586a'
    ivory = '#fff6e4'
    ivory_s = '#e4d3b6'
    navy = '#1c2a4d'
    navy_s = '#111a33'
    navy_hi = '#2f4478'
    gold = '#f6c344'
    gold_s = '#c6881d'
    gold_hi = '#fff3bc'
    cyan = '#52daf7'
    sole = '#d88827'

    racket_strings = []
    for dx in (-26, -18, -10, -2, 6, 14, 22):
        h_half = np.sqrt(max(0, 1 - (dx / 35.0) ** 2)) * 46.0
        racket_strings.append(
            f'<line x1="{dx}" y1="{-h_half:.1f}" x2="{dx}" y2="{h_half:.1f}" '
            f'stroke="#f6eee0" stroke-width="1.35" opacity="0.88"/>'
        )
    for dy in (-36, -27, -18, -9, 0, 9, 18, 27, 36):
        w_half = np.sqrt(max(0, 1 - (dy / 47.0) ** 2)) * 34.0
        racket_strings.append(
            f'<line x1="{-w_half:.1f}" y1="{dy}" x2="{w_half:.1f}" y2="{dy}" '
            f'stroke="#f6eee0" stroke-width="1.35" opacity="0.88"/>'
        )
    racket_strings_svg = '\n'.join(racket_strings)

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="548" height="820" viewBox="0 0 548 820">
  <defs>
    <radialGradient id="spotGlow" cx="50%" cy="38%" r="48%">
      <stop offset="0%" stop-color="#ffe8a3" stop-opacity="0.30"/>
      <stop offset="56%" stop-color="#ff6b6b" stop-opacity="0.09"/>
      <stop offset="100%" stop-color="#ff6b6b" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="coatGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="{red_hi}"/>
      <stop offset="28%" stop-color="{red}"/>
      <stop offset="100%" stop-color="{red_s}"/>
    </linearGradient>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="{gold_hi}"/>
      <stop offset="48%" stop-color="{gold}"/>
      <stop offset="100%" stop-color="{gold_s}"/>
    </linearGradient>
    <linearGradient id="tailGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="{red}"/>
      <stop offset="100%" stop-color="{red_d}"/>
    </linearGradient>
    <linearGradient id="shoeShade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="{ivory}"/>
      <stop offset="100%" stop-color="{ivory_s}"/>
    </linearGradient>
  </defs>

  <!-- Subtle Circus Spotlight Ring Halo behind figure -->
  <g id="aura">
    <ellipse cx="266" cy="312" rx="196" ry="222" fill="url(#spotGlow)"/>
    <circle cx="266" cy="300" r="142" fill="none" stroke="url(#goldGrad)" stroke-width="3.0" stroke-dasharray="16 9" opacity="0.52"/>
    <circle cx="266" cy="300" r="127" fill="none" stroke="{red_hi}" stroke-width="1.5" opacity="0.32"/>
    <polygon points="{star4(110, 146, 13, 4.0)}" fill="{gold_hi}" stroke="{gold_s}" stroke-width="1.3"/>
    <polygon points="{star4(428, 178, 11, 3.4)}" fill="{gold}" stroke="{ink}" stroke-width="1.2"/>
    <polygon points="{star4(444, 326, 8.5, 2.8)}" fill="{cyan}" stroke="{ink}" stroke-width="1.1"/>
    <polygon points="{star4(88, 398, 9, 2.8)}" fill="{gold_hi}" stroke="{gold_s}" stroke-width="1.1"/>
    <circle cx="144" cy="118" r="3.4" fill="{cyan}" opacity="0.85"/>
    <circle cx="406" cy="140" r="3.0" fill="{gold_hi}" opacity="0.9"/>
  </g>

  <!-- Flowing Crimson-Gold Ringmaster Coattails behind hips -->
  <g id="coattails" stroke="{ink}" stroke-width="3.0" stroke-linejoin="round" stroke-linecap="round">
    <!-- Left fluttering tail -->
    <path d="M 196 426 C 166 476 132 536 96 588 C 114 600 136 608 156 610 C 176 566 196 516 214 466 Z" fill="url(#tailGrad)"/>
    <path d="M 196 444 C 176 492 158 544 146 588 L 156 610 C 176 566 196 516 214 466 Z" fill="{navy}" stroke="none"/>
    <path d="M 96 588 C 114 600 136 608 156 610 L 160 598 C 140 595 120 588 104 578 Z" fill="url(#goldGrad)" stroke-width="2.0"/>
    <path d="M 116 574 Q 152 518 190 450" fill="none" stroke="{gold}" stroke-width="2.2"/>
    <!-- Right fluttering tail -->
    <path d="M 332 426 C 358 474 390 532 424 584 C 406 596 384 604 364 606 C 346 562 328 514 312 464 Z" fill="url(#tailGrad)"/>
    <path d="M 332 444 C 350 490 364 542 374 584 L 364 606 C 346 562 328 514 312 464 Z" fill="{navy}" stroke="none"/>
    <path d="M 424 584 C 406 596 384 604 364 606 L 360 594 C 380 591 400 584 416 574 Z" fill="url(#goldGrad)" stroke-width="2.0"/>
    <path d="M 404 570 Q 370 516 336 450" fill="none" stroke="{gold}" stroke-width="2.2"/>
  </g>

  <!-- SCULPTED ATHLETIC LEGS, SOCKS & COURT SHOES -->
  <g id="legs" stroke="{ink}" stroke-width="3.0" stroke-linejoin="round" stroke-linecap="round">
    <!-- Left Leg (viewer's left, weight-bearing, sculpted quad -> knee -> gastrocnemius calf -> ankle) -->
    <path d="M 204 510 C 194 554 190 590 194 616 C 186 646 184 676 193 712 L 195 748 L 235 748 L 238 712 C 248 676 250 644 244 614 C 249 586 254 552 256 510 Z" fill="{skin}"/>
    <!-- Athletic cel shadows on left leg -->
    <path d="M 204 510 C 194 554 190 590 194 616 C 186 646 184 676 193 712 L 210 712 C 204 676 204 646 210 616 C 206 588 210 554 218 510 Z" fill="{skin_s}" stroke="none"/>
    <path d="M 202 510 L 256 510 L 254 532 C 236 528 216 528 200 532 Z" fill="{skin_d}" opacity="0.45" stroke="none"/>
    <!-- Knee & shin muscle lines -->
    <path d="M 208 606 Q 218 618 232 608" fill="none" stroke="{skin_d}" stroke-width="2.2"/>
    <path d="M 212 624 Q 220 631 228 625" fill="none" stroke="{skin_d}" stroke-width="1.8"/>
    <path d="M 234 636 C 240 656 238 674 231 694" fill="none" stroke="{skin_s}" stroke-width="2.2"/>
    <!-- Left Crew Sock -->
    <path d="M 192 702 C 206 706 224 706 238 702 L 236 752 L 193 752 Z" fill="{ivory}"/>
    <path d="M 192 702 L 208 704 L 207 752 L 193 752 Z" fill="{ivory_s}" stroke="none"/>
    <path d="M 192 713 C 206 717 224 717 238 713" fill="none" stroke="{red}" stroke-width="5.0"/>
    <path d="M 192 722 C 206 726 224 726 237 722" fill="none" stroke="{gold}" stroke-width="3.2"/>
    <!-- Left Court Shoe (front three-quarter sneaker with sculpted toe box & tongue) -->
    <path d="M 189 746 C 176 754 156 774 154 792 C 154 806 174 814 204 814 C 230 814 246 806 248 794 C 249 778 242 758 236 746 C 224 756 202 756 189 746 Z" fill="url(#shoeShade)"/>
    <!-- Tongue & Crimson collar overlays -->
    <path d="M 192 745 C 204 738 220 738 232 745 L 228 764 C 216 768 202 768 190 764 Z" fill="{red}" stroke-width="2.2"/>
    <path d="M 164 786 C 176 776 188 776 202 786 C 216 792 232 790 245 782 L 246 792 C 222 802 182 802 158 794 Z" fill="{red}" stroke-width="2.0"/>
    <!-- Gum outsole -->
    <path d="M 156 796 C 180 808 224 808 247 794 L 246 804 C 222 816 178 816 156 804 Z" fill="{sole}" stroke-width="2.2"/>
    <!-- Crisp laces & gold star aglet -->
    <path d="M 195 762 L 220 760 M 191 770 L 222 768 M 188 778 L 222 776" stroke="{ink}" stroke-width="2.2"/>
    <path d="M 168 792 C 190 800 220 800 242 790" fill="none" stroke="{gold}" stroke-width="2.6"/>
    <polygon points="{star4(210, 751, 6.8, 2.4)}" fill="{gold_hi}" stroke="{ink}" stroke-width="1.3"/>

    <!-- Right Leg (viewer's right, natural relaxed counter-stance, sculpted quad -> calf) -->
    <path d="M 276 510 C 280 554 286 588 292 616 C 292 646 298 678 308 712 L 311 748 L 350 748 L 350 712 C 356 676 356 644 346 614 C 344 584 340 550 332 510 Z" fill="{skin}"/>
    <path d="M 276 510 C 280 554 286 588 292 616 C 292 646 298 678 308 712 L 322 712 C 314 678 310 646 308 616 C 302 588 298 554 294 510 Z" fill="{skin_s}" stroke="none"/>
    <path d="M 276 510 L 332 510 L 336 532 C 316 528 296 528 278 532 Z" fill="{skin_d}" opacity="0.45" stroke="none"/>
    <path d="M 304 606 Q 315 618 328 608" fill="none" stroke="{skin_d}" stroke-width="2.2"/>
    <path d="M 310 624 Q 318 631 326 625" fill="none" stroke="{skin_d}" stroke-width="1.8"/>
    <path d="M 340 636 C 346 654 346 674 341 694" fill="none" stroke="{skin_s}" stroke-width="2.2"/>
    <!-- Right Crew Sock -->
    <path d="M 306 702 C 320 706 338 706 352 702 L 350 752 L 309 752 Z" fill="{ivory}"/>
    <path d="M 306 702 L 322 704 L 324 752 L 309 752 Z" fill="{ivory_s}" stroke="none"/>
    <path d="M 307 713 C 320 717 338 717 352 713" fill="none" stroke="{red}" stroke-width="5.0"/>
    <path d="M 308 722 C 320 726 338 726 351 722" fill="none" stroke="{gold}" stroke-width="3.2"/>
    <!-- Right Court Shoe (angled 3/4 side view) -->
    <path d="M 306 746 C 300 760 298 780 301 794 C 305 806 326 814 360 814 C 386 814 402 804 401 792 C 398 776 376 762 352 746 C 338 756 318 756 306 746 Z" fill="url(#shoeShade)"/>
    <path d="M 305 752 C 318 762 338 762 350 750 L 372 770 C 350 780 320 782 302 774 Z" fill="{red}" stroke-width="2.2"/>
    <path d="M 302 786 C 330 798 370 798 398 786" fill="none" stroke="{gold}" stroke-width="3.4"/>
    <path d="M 300 796 C 330 808 372 808 400 794 L 398 804 C 370 816 328 816 302 804 Z" fill="{sole}" stroke-width="2.2"/>
    <path d="M 336 762 L 360 758 M 342 770 L 368 766 M 350 778 L 376 774" stroke="{ink}" stroke-width="2.2"/>
    <polygon points="{star4(328, 782, 7.2, 2.5)}" fill="{gold_hi}" stroke="{ink}" stroke-width="1.3"/>
  </g>

  <!-- ATHLETIC SHORTS WITH NATURAL FABRIC FOLDS & CIRCUS SASH BELT -->
  <g id="shorts" stroke="{ink}" stroke-width="3.0" stroke-linejoin="round" stroke-linecap="round">
    <path d="M 196 426 L 336 426 L 348 532 C 322 536 296 538 274 536 L 266 490 L 258 536 C 236 538 210 536 184 532 Z" fill="{navy}"/>
    <!-- Cloth cel shadows -->
    <path d="M 196 426 L 222 426 L 210 534 L 186 532 Z" fill="{navy_s}" stroke="none"/>
    <path d="M 254 468 L 266 490 L 278 468 L 266 516 Z" fill="{navy_s}" stroke="none"/>
    <path d="M 294 452 L 316 522 L 328 522 L 314 452 Z" fill="{navy_hi}" opacity="0.45" stroke="none"/>
    <!-- Crimson & Gold side stripes -->
    <path d="M 197 446 L 188 530" stroke="{red}" stroke-width="7.0"/>
    <path d="M 204 446 L 195 530" stroke="{gold}" stroke-width="2.5"/>
    <path d="M 335 446 L 344 530" stroke="{red}" stroke-width="7.0"/>
    <path d="M 328 446 L 337 530" stroke="{gold}" stroke-width="2.5"/>
    <path d="M 186 524 C 212 528 236 530 257 528 M 275 528 C 296 530 320 528 346 524" fill="none" stroke="{gold}" stroke-width="3.0"/>
    <!-- Waist sash & gold diamond buckle -->
    <rect x="193" y="420" width="146" height="24" rx="5" fill="{red}" stroke="{ink}" stroke-width="3.0"/>
    <line x1="195" y1="424" x2="337" y2="424" stroke="{gold}" stroke-width="2.2"/>
    <line x1="195" y1="440" x2="337" y2="440" stroke="{gold}" stroke-width="2.2"/>
    <polygon points="266,414 286,432 266,450 246,432" fill="url(#goldGrad)" stroke="{ink}" stroke-width="2.6"/>
    <polygon points="{star4(266, 432, 8.8, 3.1)}" fill="{ivory}" stroke="{ink}" stroke-width="1.2"/>
  </g>

  <!-- RIGHT ARM (viewer's right — Tengzong's left arm gripping Crimson-Gold Racket) -->
  <g id="racketArm" stroke="{ink}" stroke-width="3.0" stroke-linejoin="round" stroke-linecap="round">
    <!-- Short crimson sleeve with cloth fold -->
    <path d="M 332 232 C 364 240 384 266 392 308 L 348 318 C 340 288 332 266 322 252 Z" fill="url(#coatGrad)"/>
    <path d="M 348 304 L 392 296 L 394 310 L 348 318 Z" fill="url(#goldGrad)" stroke-width="2.2"/>
    <!-- Seamless tapered athletic bicep -> elbow -> forearm -->
    <path d="M 352 316 C 358 352 368 386 386 436 L 418 424 C 406 382 398 346 388 310 Z" fill="{skin}"/>
    <path d="M 352 316 C 358 352 368 386 386 436 L 398 432 C 382 386 372 352 366 314 Z" fill="{skin_s}" stroke="none"/>
    <!-- Gold wristband -->
    <path d="M 382 414 L 416 400 L 424 420 L 390 434 Z" fill="url(#goldGrad)" stroke="{ink}" stroke-width="2.6"/>
    <line x1="386" y1="424" x2="420" y2="410" stroke="{red}" stroke-width="3.2"/>

    <!-- Crimson-Gold Badminton Racket (cleanly angled beside leg, portrait-gear compatible) -->
    <g id="racketProp">
      <path d="M 398 428 L 414 422 L 426 466 L 410 472 Z" fill="#23222a" stroke="{ink}" stroke-width="2.6"/>
      <line x1="402" y1="440" x2="418" y2="434" stroke="{gold}" stroke-width="2.0"/>
      <line x1="406" y1="454" x2="422" y2="448" stroke="{gold}" stroke-width="2.0"/>
      <line x1="418" y1="469" x2="449" y2="578" stroke="{ink}" stroke-width="7.8"/>
      <line x1="418" y1="469" x2="449" y2="578" stroke="{gold}" stroke-width="3.6"/>
      <polygon points="442,572 456,568 458,582 444,586" fill="{red}" stroke="{ink}" stroke-width="2.2"/>
      <g transform="translate(463,625) rotate(-16)">
        <ellipse cx="0" cy="0" rx="35" ry="47" fill="rgba(255,250,235,0.16)" stroke="none"/>
        {racket_strings_svg}
        <ellipse cx="0" cy="0" rx="35" ry="47" fill="none" stroke="{ink}" stroke-width="9.0"/>
        <ellipse cx="0" cy="0" rx="35" ry="47" fill="none" stroke="{red}" stroke-width="5.0"/>
        <path d="M -33 -14 A 35 47 0 0 0 -33 14" fill="none" stroke="{gold}" stroke-width="4.2"/>
        <path d="M 33 -14 A 35 47 0 0 1 33 14" fill="none" stroke="{gold}" stroke-width="4.2"/>
        <polygon points="{star4(0, -2, 12, 4.2)}" fill="{gold}" opacity="0.68" stroke="none"/>
      </g>
    </g>

    <!-- Gripping Hand (clean natural knuckles & thumb) -->
    <path d="M 388 430 C 383 444 389 462 404 468 C 416 472 426 462 426 446 C 426 434 420 424 410 422 Z" fill="{skin}"/>
    <path d="M 396 442 L 414 438 M 398 452 L 416 448 M 402 460 L 416 457" stroke="{ink}" stroke-width="2.0"/>
    <path d="M 411 430 C 422 430 426 440 420 449 C 414 452 407 446 407 438 Z" fill="{skin_hi}" stroke="{ink}" stroke-width="2.2"/>
  </g>

  <!-- ATHLETIC V-TAPER TORSO (Sporty Circus Ringmaster Vest Jersey) -->
  <g id="torso" stroke="{ink}" stroke-width="3.0" stroke-linejoin="round" stroke-linecap="round">
    <!-- Neck with realistic sternocleidomastoid shadow -->
    <path d="M 244 194 L 288 194 L 292 232 C 276 244 256 244 240 232 Z" fill="{skin}"/>
    <path d="M 244 194 C 258 216 276 218 289 202 L 288 194 Z" fill="{skin_s}" stroke="none"/>
    <path d="M 254 226 Q 266 234 278 226" fill="none" stroke="{skin_d}" stroke-width="1.6"/>

    <!-- Tapered athletic shirt body (broad shoulders -> trim waist) -->
    <path d="M 190 234 L 240 218 C 256 232 276 232 292 218 L 342 234 C 348 268 342 350 336 422 L 196 422 C 190 350 184 268 190 234 Z" fill="{ivory}"/>
    <path d="M 240 224 L 254 224 L 248 420 L 236 420 Z" fill="{ivory_s}" stroke="none"/>

    <!-- Tailored Crimson Ringmaster Vest Side Panels with subtle folds -->
    <path d="M 190 234 L 240 220 L 250 326 L 236 422 L 196 422 C 190 350 186 270 190 234 Z" fill="url(#coatGrad)"/>
    <path d="M 342 234 L 292 220 L 282 326 L 296 422 L 336 422 C 342 350 346 270 342 234 Z" fill="url(#coatGrad)"/>
    <!-- Subtle cloth fold highlights on crimson vest -->
    <path d="M 200 354 Q 214 366 230 358 M 330 352 Q 316 364 300 356" fill="none" stroke="{red_d}" stroke-width="2.2" opacity="0.55"/>
    <path d="M 202 260 C 206 296 206 334 204 380" fill="none" stroke="{red_hi}" stroke-width="3.2" opacity="0.35"/>

    <!-- Gold Lapel Piping -->
    <path d="M 239 222 L 250 326 L 236 420" fill="none" stroke="url(#goldGrad)" stroke-width="4.8"/>
    <path d="M 293 222 L 282 326 L 296 420" fill="none" stroke="url(#goldGrad)" stroke-width="4.8"/>

    <!-- Double-breasted Gold Frogging & Buttons -->
    <line x1="220" y1="290" x2="246" y2="294" stroke="{gold}" stroke-width="3.4"/>
    <line x1="218" y1="332" x2="244" y2="336" stroke="{gold}" stroke-width="3.4"/>
    <line x1="216" y1="374" x2="240" y2="378" stroke="{gold}" stroke-width="3.4"/>
    <circle cx="220" cy="290" r="4.6" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>
    <circle cx="218" cy="332" r="4.6" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>
    <circle cx="216" cy="374" r="4.6" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>

    <line x1="312" y1="290" x2="286" y2="294" stroke="{gold}" stroke-width="3.4"/>
    <line x1="314" y1="332" x2="288" y2="336" stroke="{gold}" stroke-width="3.4"/>
    <line x1="316" y1="374" x2="292" y2="378" stroke="{gold}" stroke-width="3.4"/>
    <circle cx="312" cy="290" r="4.6" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>
    <circle cx="314" cy="332" r="4.6" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>
    <circle cx="316" cy="374" r="4.6" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>

    <!-- Center Placket & Left-Chest Circus Star Crest -->
    <polygon points="266,274 276,292 266,310 256,292" fill="{gold}" stroke="{ink}" stroke-width="1.9"/>
    <polygon points="{star4(266, 292, 6.2, 2.2)}" fill="{red}" stroke="none"/>
    <polygon points="{star4(309, 264, 11.5, 4.2)}" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>

    <!-- Crisp Collar & Crimson-Gold Bowtie -->
    <path d="M 237 218 C 254 236 278 236 295 218 L 299 232 C 278 248 254 248 233 232 Z" fill="{ivory}" stroke="{ink}" stroke-width="2.6"/>
    <path d="M 266 242 L 243 230 L 241 254 Z" fill="{red}" stroke="{ink}" stroke-width="2.4"/>
    <path d="M 266 242 L 289 230 L 291 254 Z" fill="{red}" stroke="{ink}" stroke-width="2.4"/>
    <rect x="260" y="236" width="12" height="13" rx="4" fill="{gold}" stroke="{ink}" stroke-width="2.0"/>

    <!-- Structured Circus Gold Shoulder Epaulettes -->
    <path d="M 180 238 C 188 220 212 214 232 224 L 222 240 C 206 236 190 240 178 248 Z" fill="url(#goldGrad)" stroke="{ink}" stroke-width="2.6"/>
    <path d="M 352 238 C 344 220 320 214 300 224 L 310 240 C 326 236 342 240 354 248 Z" fill="url(#goldGrad)" stroke="{ink}" stroke-width="2.6"/>
  </g>

  <!-- LEFT ARM (viewer's left — SEAMLESS single-contour bent arm balancing circus ball + shuttle!) -->
  <g id="propArm" stroke="{ink}" stroke-width="3.0" stroke-linejoin="round" stroke-linecap="round">
    <!-- Short crimson sleeve -->
    <path d="M 192 234 C 160 244 140 272 132 310 L 176 322 C 184 292 192 268 202 252 Z" fill="url(#coatGrad)"/>
    <path d="M 132 298 L 178 310 L 174 324 L 128 312 Z" fill="url(#goldGrad)" stroke-width="2.2"/>
    <!-- ONE continuous seamless skin contour from sleeve -> elbow -> upturned forearm -> wrist -->
    <path d="M 100 294 L 130 294 C 132 324 138 348 144 360 C 150 348 156 334 162 318 L 178 322 C 174 364 164 404 140 404 C 116 404 104 366 100 294 Z" fill="{skin}"/>
    <!-- Subtle inner elbow crease & forearm cel shadow -->
    <path d="M 130 398 C 114 388 106 346 102 296 L 114 296 C 118 344 126 382 140 396 Z" fill="{skin_s}" stroke="none"/>
    <path d="M 142 360 C 148 353 154 345 158 336" fill="none" stroke="{ink}" stroke-width="2.2"/>
    <!-- Gold wristband -->
    <rect x="97" y="294" width="36" height="20" rx="5" fill="url(#goldGrad)" stroke="{ink}" stroke-width="2.6"/>
    <line x1="99" y1="304" x2="131" y2="304" stroke="{red}" stroke-width="3.2"/>

    <!-- Natural Open Showman Hand cradling the Circus Ball -->
    <path d="M 99 294 C 91 282 88 268 95 260 C 101 256 108 262 111 271 L 119 258 C 125 256 131 262 129 272 L 136 266 C 142 268 142 278 134 287 L 128 294 Z" fill="{skin}"/>

    <!-- Striped Circus Acrobat Star Ball balanced directly on fingertips -->
    <g transform="translate(116,238)">
      <circle cx="0" cy="0" r="24" fill="{ivory}" stroke="{ink}" stroke-width="3.0"/>
      <path d="M -18 -16 C -6 -6 -6 10 -16 18 A 24 24 0 0 1 -18 -16 Z" fill="{red}" stroke="none"/>
      <path d="M 18 -16 C 6 -6 6 10 16 18 A 24 24 0 0 0 18 -16 Z" fill="{navy}" stroke="none"/>
      <path d="M -23 2 Q 0 10 23 2" fill="none" stroke="{gold}" stroke-width="4.0"/>
      <circle cx="0" cy="0" r="24" fill="none" stroke="{ink}" stroke-width="3.0"/>
      <polygon points="{star4(0, -6, 8.5, 3.0)}" fill="{gold}" stroke="{ink}" stroke-width="1.3"/>
      <path d="M -32 -6 A 34 12 -12 0 1 32 -14" fill="none" stroke="{gold_hi}" stroke-width="2.4" stroke-linecap="round" opacity="0.88"/>
    </g>
    <!-- Shuttlecock perched atop circus ball -->
    <g transform="translate(120,198) rotate(12)">
      <path d="M -7 8 L -18 -18 Q 0 -24 18 -18 L 7 8 Z" fill="{ivory}" stroke="{ink}" stroke-width="2.3"/>
      <line x1="-10" y1="-18" x2="-4" y2="6" stroke="{gold_s}" stroke-width="1.3"/>
      <line x1="0" y1="-20" x2="0" y2="6" stroke="{gold_s}" stroke-width="1.3"/>
      <line x1="10" y1="-18" x2="4" y2="6" stroke="{gold_s}" stroke-width="1.3"/>
      <ellipse cx="0" cy="11" rx="8.5" ry="7.5" fill="{red}" stroke="{ink}" stroke-width="2.3"/>
      <line x1="-8" y1="8" x2="8" y2="8" stroke="{gold}" stroke-width="2.5"/>
    </g>
  </g>

  <!-- HANDSOME ATHLETIC HEAD, LAYERED SHORT MALE HAIR & MINI CIRCUS TOP HAT -->
  <g id="head" stroke="{ink}" stroke-width="3.0" stroke-linejoin="round" stroke-linecap="round">
    <!-- Short tapered nape hair behind ears (NO bob!) -->
    <path d="M 218 142 C 214 156 218 170 226 180 L 236 174 Z" fill="{hair_s}" stroke="{ink}" stroke-width="2.4"/>
    <path d="M 316 142 C 320 156 316 170 308 180 L 298 174 Z" fill="{hair_s}" stroke="{ink}" stroke-width="2.4"/>

    <!-- Ears -->
    <path d="M 218 134 C 206 132 205 154 214 162 C 218 164 221 162 223 158 Z" fill="{skin}"/>
    <path d="M 213 142 C 210 147 211 153 215 155" fill="none" stroke="{skin_d}" stroke-width="1.8"/>
    <path d="M 316 132 C 328 130 329 152 320 160 C 316 162 313 160 311 156 Z" fill="{skin}"/>
    <path d="M 321 140 C 324 145 323 151 319 153" fill="none" stroke="{skin_d}" stroke-width="1.8"/>

    <!-- Tapered Athletic Male Oval Face & Clean Chin -->
    <path d="M 220 116 C 220 84 242 70 268 70 C 294 70 316 86 316 116 C 316 150 308 174 290 192 C 278 202 258 202 246 192 C 228 176 220 152 220 116 Z" fill="{skin}"/>
    <!-- Crisp two-tone cel face shadow -->
    <path d="M 222 122 C 222 152 230 176 248 190 C 256 196 266 199 276 198 C 254 192 238 174 234 146 C 232 132 232 118 234 108 Z" fill="{skin_s}" stroke="none" opacity="0.65"/>
    <!-- Subtle warm cheek tone -->
    <ellipse cx="239" cy="157" rx="8.5" ry="4.0" fill="#f08074" opacity="0.24" stroke="none"/>
    <ellipse cx="297" cy="155" rx="8.5" ry="4.0" fill="#f08074" opacity="0.24" stroke="none"/>

    <!-- Sharp Charismatic Eyes (NO GLASSES) -->
    <g id="eyeL">
      <ellipse cx="247" cy="138" rx="11.2" ry="10.8" fill="#ffffff" stroke="none"/>
      <ellipse cx="249" cy="138.5" rx="7.2" ry="8.8" fill="#2d1a14" stroke="none"/>
      <ellipse cx="249" cy="142" rx="4.2" ry="3.4" fill="#78462c" stroke="none"/>
      <circle cx="245.5" cy="134.5" r="3.0" fill="#ffffff" stroke="none"/>
      <circle cx="252" cy="142" r="1.3" fill="#ffffff" stroke="none"/>
      <path d="M 234 136 C 239 126 254 126 260 135" fill="none" stroke="{ink}" stroke-width="4.0"/>
      <path d="M 238 147 C 244 150 251 150 256 147" fill="none" stroke="{ink}" stroke-width="1.6" opacity="0.65"/>
    </g>
    <g id="eyeR">
      <ellipse cx="291" cy="136" rx="10.8" ry="10.6" fill="#ffffff" stroke="none"/>
      <ellipse cx="292.5" cy="136.5" rx="7.0" ry="8.6" fill="#2d1a14" stroke="none"/>
      <ellipse cx="292.5" cy="140" rx="4.0" ry="3.2" fill="#78462c" stroke="none"/>
      <circle cx="289" cy="132.5" r="2.9" fill="#ffffff" stroke="none"/>
      <circle cx="295.5" cy="140" r="1.3" fill="#ffffff" stroke="none"/>
      <path d="M 279 134 C 284 124 299 124 304 133" fill="none" stroke="{ink}" stroke-width="4.0"/>
      <path d="M 282 145 C 288 148 295 148 300 145" fill="none" stroke="{ink}" stroke-width="1.6" opacity="0.65"/>
    </g>

    <!-- Expressive Confident Male Eyebrows (slight playful arch on right brow) -->
    <path d="M 233 121 C 241 115 252 115 260 120" fill="none" stroke="{hair}" stroke-width="4.4"/>
    <path d="M 279 117 C 289 109 300 110 308 117" fill="none" stroke="{hair}" stroke-width="4.4"/>

    <!-- Clean Nose & Confident Grin -->
    <path d="M 270 144 L 273 155 L 268 158" fill="none" stroke="{ink}" stroke-width="2.1"/>
    <path d="M 252 170 C 264 180 282 179 292 168 C 283 174 265 175 252 170 Z" fill="#ffffff" stroke="{ink}" stroke-width="2.2"/>
    <path d="M 250 169 C 264 182 282 181 294 167" fill="none" stroke="{ink}" stroke-width="2.4"/>

    <!-- Stylish Short Spiky/Swept Male Hair (sharp anime locks, clean sideburns, NO bob!) -->
    <path d="M 218 134
             L 210 122 L 216 112 L 208 98 L 220 88
             C 226 68 248 56 276 56
             C 300 56 320 68 326 88
             L 334 98 L 326 112 L 330 122 L 318 136
             L 314 118 L 308 100
             L 298 114 L 294 98
             L 278 116 L 272 98
             L 254 114 L 250 98
             L 234 114 L 228 102
             L 222 122 Z" fill="{hair}"/>
    <!-- Layered hair gloss highlights -->
    <path d="M 228 86 C 246 72 272 70 294 80" fill="none" stroke="{hair_hi}" stroke-width="4.8" opacity="0.76"/>
    <path d="M 298 84 C 310 88 318 96 322 106" fill="none" stroke="{hair_hi}" stroke-width="3.8" opacity="0.68"/>
    <path d="M 244 96 C 254 88 268 88 278 94" fill="none" stroke="{hair_hi}" stroke-width="3.2" opacity="0.62"/>

    <!-- Jaunty Tilted Crimson-Gold Mini Circus Top Hat + Shuttle-Feather Plume -->
    <g transform="translate(248,54) rotate(-14)">
      <path d="M 24 -8 C 46 -26 62 -36 74 -24 C 66 -10 52 -2 28 2 Z" fill="{ivory}" stroke="{ink}" stroke-width="2.5"/>
      <path d="M 26 -4 C 44 -18 58 -24 68 -20" fill="none" stroke="{gold}" stroke-width="2.1"/>
      <path d="M -32 8 L -38 -40 C -14 -48 14 -48 38 -40 L 32 8 Z" fill="url(#coatGrad)" stroke="{ink}" stroke-width="3.2"/>
      <path d="M -22 -34 L -18 2 L -8 2 L -10 -36 Z" fill="{red_hi}" opacity="0.45" stroke="none"/>
      <path d="M -33 -6 C -12 -1 12 -1 33 -6 L 32 9 C 12 14 -12 14 -32 9 Z" fill="url(#goldGrad)" stroke="{ink}" stroke-width="2.6"/>
      <path d="M -52 10 C -28 22 28 22 52 10 C 48 2 38 4 32 8 C 12 14 -12 14 -32 8 C -38 4 -48 2 -52 10 Z" fill="{red_s}" stroke="{ink}" stroke-width="3.0"/>
      <path d="M -48 10 C -24 19 24 19 48 10" fill="none" stroke="{gold}" stroke-width="2.1"/>
      <polygon points="{star4(8, 2, 10.5, 3.6)}" fill="{gold_hi}" stroke="{ink}" stroke-width="1.8"/>
    </g>
  </g>
</svg>'''


def rig_svg() -> str:
    """768x1024 12-part skeletal animation atlas matching Tengzong's upgraded portrait."""
    ink = '#281816'
    skin = '#f9cba0'
    skin_s = '#df9e72'
    skin_hi = '#ffe5cb'
    hair = '#2c1e22'
    hair_s = '#1b1115'
    hair_hi = '#664946'
    red = '#dc283e'
    red_s = '#9c1428'
    red_hi = '#f4586a'
    ivory = '#fff6e4'
    ivory_s = '#e4d3b6'
    navy = '#1c2a4d'
    navy_s = '#111a33'
    gold = '#f6c344'
    gold_s = '#c6881d'
    gold_hi = '#fff3bc'
    sole = '#d88827'

    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="768" height="1024" viewBox="0 0 768 1024">
  <defs>
    <linearGradient id="rcoat" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="{red_hi}"/>
      <stop offset="30%" stop-color="{red}"/>
      <stop offset="100%" stop-color="{red_s}"/>
    </linearGradient>
    <linearGradient id="rgold" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="{gold_hi}"/>
      <stop offset="48%" stop-color="{gold}"/>
      <stop offset="100%" stop-color="{gold_s}"/>
    </linearGradient>
  </defs>

  <!-- CELL 0 (0,0): head (front three-quarter aimed viewer-right, short spiky hair, NO bob!) -->
  <g transform="translate(128,144)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <!-- Short nape behind left ear -->
    <path d="M -68 24 C -74 44 -66 60 -52 68 L -42 54 Z" fill="{hair_s}"/>
    <path d="M -66 6 C -82 4 -84 32 -70 40 C -64 43 -58 40 -56 34 Z" fill="{skin}"/>
    <path d="M -70 16 C -74 22 -72 30 -66 32" fill="none" stroke="{skin_s}" stroke-width="2.4"/>
    <path d="M 62 6 C 74 6 76 30 64 38 C 58 40 54 36 54 32 Z" fill="{skin}"/>
    <!-- Tapered Male Face Oval -->
    <path d="M -62 -16 C -62 -56 -32 -74 6 -74 C 42 -74 64 -52 64 -12 C 64 30 56 60 32 78 C 14 90 -10 92 -32 78 C -54 62 -62 32 -62 -16 Z" fill="{skin}"/>
    <path d="M -60 -10 C -60 30 -50 60 -28 76 C -16 84 -2 86 10 84 C -16 80 -38 56 -42 20 C -44 2 -44 -14 -42 -24 Z" fill="{skin_s}" stroke="none" opacity="0.68"/>
    <!-- Eyes aimed slightly viewer-right -->
    <ellipse cx="-14" cy="14" rx="13.5" ry="13.2" fill="#ffffff" stroke="none"/>
    <ellipse cx="-10" cy="14.5" rx="8.8" ry="10.8" fill="#2d1a14" stroke="none"/>
    <ellipse cx="-10" cy="18.5" rx="5.2" ry="4.2" fill="#78462c" stroke="none"/>
    <circle cx="-14.5" cy="9.5" r="3.6" fill="#ffffff" stroke="none"/>
    <path d="M -29 11 C -23 -1 -4 -1 2 10" fill="none" stroke="{ink}" stroke-width="4.8"/>

    <ellipse cx="38" cy="12" rx="12.8" ry="12.8" fill="#ffffff" stroke="none"/>
    <ellipse cx="41" cy="12.5" rx="8.4" ry="10.4" fill="#2d1a14" stroke="none"/>
    <ellipse cx="41" cy="16.5" rx="4.8" ry="3.8" fill="#78462c" stroke="none"/>
    <circle cx="37" cy="7.5" r="3.4" fill="#ffffff" stroke="none"/>
    <path d="M 24 9 C 30 -3 47 -3 53 8" fill="none" stroke="{ink}" stroke-width="4.8"/>

    <path d="M -31 -8 C -21 -15 -6 -15 4 -10" fill="none" stroke="{hair}" stroke-width="5.4"/>
    <path d="M 24 -12 C 34 -20 48 -20 57 -12" fill="none" stroke="{hair}" stroke-width="5.4"/>
    <path d="M 16 20 L 20 35 L 13 39" fill="none" stroke="{ink}" stroke-width="2.6"/>
    <path d="M -4 55 C 12 68 34 66 45 52 C 34 59 12 61 -4 55 Z" fill="#ffffff" stroke="{ink}" stroke-width="2.8"/>
    <path d="M -6 53 C 12 70 34 68 47 50" fill="none" stroke="{ink}" stroke-width="3.0"/>

    <!-- Short Spiky Male Hair -->
    <path d="M -68 6 L -78 -10 L -70 -24 L -80 -40 L -64 -52
             C -54 -76 -26 -90 8 -90 C 40 -90 64 -76 74 -52
             L 82 -38 L 72 -22 L 76 -8 L 64 8
             L 58 -16 L 52 -32 L 40 -14 L 34 -34
             L 16 -12 L 8 -34 L -12 -14 L -20 -34
             L -38 -14 L -46 -30 L -56 -8 Z" fill="{hair}"/>
    <path d="M -50 -54 C -28 -72 4 -74 30 -62" fill="none" stroke="{hair_hi}" stroke-width="6.0" opacity="0.74"/>
    <path d="M 36 -54 C 50 -48 58 -38 62 -26" fill="none" stroke="{hair_hi}" stroke-width="4.8" opacity="0.68"/>

    <!-- Mini Circus Top Hat -->
    <g transform="translate(-14,-82) rotate(-14)">
      <path d="M 26 -8 C 52 -30 70 -40 82 -26 C 72 -10 56 -2 30 2 Z" fill="{ivory}" stroke="{ink}" stroke-width="3.0"/>
      <path d="M -34 10 L -40 -42 C -14 -50 14 -50 40 -42 L 34 10 Z" fill="url(#rcoat)" stroke="{ink}" stroke-width="3.8"/>
      <path d="M -35 -6 C -12 0 12 0 35 -6 L 34 10 C 12 16 -12 16 -34 10 Z" fill="url(#rgold)" stroke="{ink}" stroke-width="3.2"/>
      <path d="M -56 12 C -28 24 28 24 56 12 C 52 2 40 4 34 10 C 12 16 -12 16 -34 10 C -40 4 -52 2 -56 12 Z" fill="{red_s}" stroke="{ink}" stroke-width="3.6"/>
      <polygon points="{star4(8, 2, 12, 4.2)}" fill="{gold_hi}" stroke="{ink}" stroke-width="2.0"/>
    </g>
  </g>

  <!-- CELL 1 (256,0): headBack -->
  <g transform="translate(384,144)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -66 6 C -80 6 -82 32 -68 40 Z" fill="{skin}"/>
    <path d="M 66 6 C 80 6 82 32 68 40 Z" fill="{skin}"/>
    <path d="M -70 12 L -80 -6 L -72 -24 L -80 -40 L -64 -54
             C -50 -80 -22 -92 0 -92 C 24 -92 52 -80 66 -54
             L 80 -40 L 72 -24 L 80 -6 L 70 12
             C 62 46 44 74 20 84 C 8 90 -8 90 -20 84 C -44 74 -62 46 -70 12 Z" fill="{hair}"/>
    <path d="M -58 34 C -36 72 36 72 58 34 C 48 62 26 80 0 84 C -26 80 -48 62 -58 34 Z" fill="{hair_s}" stroke="none"/>
    <path d="M -46 -46 C -20 -66 20 -66 46 -46" fill="none" stroke="{hair_hi}" stroke-width="6.0" opacity="0.68"/>
    <g transform="translate(12,-82) rotate(14)">
      <path d="M -26 -8 C -52 -30 -70 -40 -82 -26 C -72 -10 -56 -2 -30 2 Z" fill="{ivory}" stroke="{ink}" stroke-width="3.0"/>
      <path d="M -34 10 L -40 -42 C -14 -50 14 -50 40 -42 L 34 10 Z" fill="url(#rcoat)" stroke="{ink}" stroke-width="3.8"/>
      <path d="M -35 -6 C -12 0 12 0 35 -6 L 34 10 C 12 16 -12 16 -34 10 Z" fill="url(#rgold)" stroke="{ink}" stroke-width="3.2"/>
      <path d="M -56 12 C -28 24 28 24 56 12 C 52 2 40 4 34 10 C 12 16 -12 16 -34 10 C -40 4 -52 2 -56 12 Z" fill="{red_s}" stroke="{ink}" stroke-width="3.6"/>
    </g>
  </g>

  <!-- CELL 2 (512,0): torso front -->
  <g transform="translate(640,128)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -24 -106 L 24 -106 L 28 -78 C 12 -66 -12 -66 -28 -78 Z" fill="{skin}"/>
    <path d="M -86 -76 L -28 -86 C -12 -74 12 -74 28 -86 L 86 -76 C 92 -38 86 46 78 104 L -78 104 C -86 46 -92 -38 -86 -76 Z" fill="{ivory}"/>
    <path d="M -86 -76 L -28 -86 L -18 14 L -32 104 L -78 104 C -86 46 -90 -36 -86 -76 Z" fill="url(#rcoat)"/>
    <path d="M 86 -76 L 28 -86 L 18 14 L 32 104 L 78 104 C 86 46 90 -36 86 -76 Z" fill="url(#rcoat)"/>
    <path d="M -28 -84 L -18 14 L -32 102 M 28 -84 L 18 14 L 32 102" fill="none" stroke="url(#rgold)" stroke-width="5.8"/>
    <circle cx="-54" cy="-18" r="5.6" fill="{gold_hi}" stroke="{ink}" stroke-width="2.2"/>
    <circle cx="-56" cy="24" r="5.6" fill="{gold_hi}" stroke="{ink}" stroke-width="2.2"/>
    <circle cx="-58" cy="64" r="5.6" fill="{gold_hi}" stroke="{ink}" stroke-width="2.2"/>
    <circle cx="54" cy="-18" r="5.6" fill="{gold_hi}" stroke="{ink}" stroke-width="2.2"/>
    <circle cx="56" cy="24" r="5.6" fill="{gold_hi}" stroke="{ink}" stroke-width="2.2"/>
    <circle cx="58" cy="64" r="5.6" fill="{gold_hi}" stroke="{ink}" stroke-width="2.2"/>
    <polygon points="{star4(48, -44, 13, 5)}" fill="{gold_hi}" stroke="{ink}" stroke-width="2.0"/>
    <polygon points="0,-30 12,-10 0,10 -12,-10" fill="{gold}" stroke="{ink}" stroke-width="2.0"/>
    <path d="M 0 -64 L -26 -78 L -28 -50 Z" fill="{red}" stroke="{ink}" stroke-width="2.6"/>
    <path d="M 0 -64 L 26 -78 L 28 -50 Z" fill="{red}" stroke="{ink}" stroke-width="2.6"/>
    <rect x="-7" y="-71" width="14" height="15" rx="4" fill="{gold}" stroke="{ink}" stroke-width="2.2"/>
    <path d="M -96 -72 C -86 -90 -62 -94 -44 -86 L -54 -68 C -70 -72 -84 -68 -96 -58 Z" fill="url(#rgold)"/>
    <path d="M 96 -72 C 86 -90 62 -94 44 -86 L 54 -68 C 70 -72 84 -68 96 -58 Z" fill="url(#rgold)"/>
    <rect x="-80" y="84" width="160" height="22" rx="4" fill="{red}" stroke="{ink}" stroke-width="3.0"/>
    <polygon points="0,78 20,95 0,112 -20,95" fill="url(#rgold)" stroke="{ink}" stroke-width="2.6"/>
  </g>

  <!-- CELL 3 (0,256): torsoBack -->
  <g transform="translate(128,384)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -86 -76 L -28 -88 L 28 -88 L 86 -76 C 92 -38 86 46 78 104 L -78 104 C -86 46 -92 -38 -86 -76 Z" fill="url(#rcoat)"/>
    <path d="M -32 -86 C -10 -76 10 -76 32 -86 L 32 -70 C 10 -60 -10 -60 -32 -70 Z" fill="{ivory}"/>
    <line x1="0" y1="-64" x2="0" y2="86" stroke="{gold}" stroke-width="4.0"/>
    <polygon points="{star4(0, -10, 26, 9.5)}" fill="url(#rgold)" stroke="{ink}" stroke-width="2.6"/>
    <polygon points="{star4(0, -10, 11, 4.0)}" fill="{ivory}" stroke="none"/>
    <path d="M -96 -72 C -86 -90 -62 -94 -44 -86 L -54 -68 C -70 -72 -84 -68 -96 -58 Z" fill="url(#rgold)"/>
    <path d="M 96 -72 C 86 -90 62 -94 44 -86 L 54 -68 C 70 -72 84 -68 96 -58 Z" fill="url(#rgold)"/>
    <rect x="-80" y="84" width="160" height="22" rx="4" fill="{navy}" stroke="{ink}" stroke-width="3.0"/>
    <line x1="-78" y1="86" x2="78" y2="86" stroke="{gold}" stroke-width="3.0"/>
  </g>

  <!-- CELL 4 (256,256): hips -->
  <g transform="translate(384,384)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -84 -74 L 84 -74 L 98 66 L 14 74 L 0 22 L -14 74 L -98 66 Z" fill="{navy}"/>
    <path d="M -84 -74 L -56 -74 L -68 66 L -96 64 Z" fill="{navy_s}" stroke="none"/>
    <path d="M -84 -48 L -94 64" stroke="{red}" stroke-width="8.5"/>
    <path d="M -74 -48 L -84 64" stroke="{gold}" stroke-width="3.0"/>
    <path d="M 84 -48 L 94 64" stroke="{red}" stroke-width="8.5"/>
    <path d="M 74 -48 L 84 64" stroke="{gold}" stroke-width="3.0"/>
    <path d="M -96 58 L -14 66 M 14 66 L 96 58" stroke="{gold}" stroke-width="4.0"/>
    <rect x="-86" y="-82" width="172" height="28" rx="6" fill="{red}" stroke="{ink}" stroke-width="3.4"/>
    <polygon points="0,-88 22,-68 0,-48 -22,-68" fill="url(#rgold)" stroke="{ink}" stroke-width="2.8"/>
  </g>

  <!-- CELL 5 (512,256): upperArm -->
  <g transform="translate(640,384)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -38 -20 C -40 24 -36 58 -30 82 C -26 102 26 102 30 82 C 36 58 40 24 38 -20 Z" fill="{skin}"/>
    <path d="M -38 -20 C -40 24 -36 58 -30 82 C -26 96 -14 100 -8 100 L -14 -20 Z" fill="{skin_s}" stroke="none"/>
    <path d="M -46 -64 C -46 -108 46 -108 46 -64 L 50 4 C 24 14 -24 14 -50 4 Z" fill="url(#rcoat)"/>
    <path d="M -50 -6 L 50 -6 L 50 8 L -50 8 Z" fill="url(#rgold)" stroke="{ink}" stroke-width="2.8"/>
    <path d="M -44 -76 C -22 -102 22 -102 44 -76 L 34 -62 C 16 -76 -16 -76 -34 -62 Z" fill="url(#rgold)" stroke="{ink}" stroke-width="2.8"/>
  </g>

  <!-- CELL 6 (0,512): forearm -->
  <g transform="translate(128,640)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -34 -94 C -36 -108 36 -108 34 -94 C 38 -42 32 32 26 92 C 24 106 -24 106 -26 92 C -32 32 -38 -42 -34 -94 Z" fill="{skin}"/>
    <path d="M -34 -94 C -34 -104 -14 -106 -10 -106 L -14 102 C -22 100 -25 96 -26 92 Z" fill="{skin_s}" stroke="none"/>
    <rect x="-32" y="42" width="64" height="36" rx="8" fill="url(#rgold)" stroke="{ink}" stroke-width="3.2"/>
    <line x1="-30" y1="60" x2="30" y2="60" stroke="{red}" stroke-width="5.2"/>
  </g>

  <!-- CELL 7 (256,512): hand -->
  <g transform="translate(384,640)" stroke="{ink}" stroke-width="4.0" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -34 40 L 34 40 L 32 96 C 24 104 -24 104 -32 96 Z" fill="{skin}"/>
    <path d="M -62 -28 C -64 -62 -46 -80 -22 -78 L 28 -78 C 52 -78 64 -58 60 -26 C 58 14 48 44 26 52 L -26 52 C -50 46 -60 12 -62 -28 Z" fill="{skin}"/>
    <path d="M -54 -28 L 26 -28 M -56 -2 L 28 -2 M -50 24 L 24 24" stroke="{ink}" stroke-width="3.6"/>
    <path d="M 18 -86 C 46 -88 64 -62 56 -32 C 48 -14 26 -14 18 -26 C 12 -38 14 -68 18 -86 Z" fill="{skin_hi}" stroke="{ink}" stroke-width="3.6"/>
  </g>

  <!-- CELL 8 (512,512): thigh -->
  <g transform="translate(640,640)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -52 -96 C -52 -106 52 -106 52 -96 C 54 -36 48 34 40 94 C 36 106 -36 106 -40 94 C -48 34 -54 -36 -52 -96 Z" fill="{skin}"/>
    <path d="M -52 -96 C -52 -104 -24 -105 -18 -105 L -22 102 C -34 100 -38 98 -40 94 Z" fill="{skin_s}" stroke="none"/>
  </g>

  <!-- CELL 9 (0,768): calf -->
  <g transform="translate(128,896)" stroke="{ink}" stroke-width="3.8" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -38 -98 C -38 -108 38 -108 38 -98 C 48 -52 44 -4 30 96 C 24 106 -24 106 -30 96 C -44 -4 -48 -52 -38 -98 Z" fill="{skin}"/>
    <path d="M -38 -98 C -46 -52 -42 -4 -30 96 L -14 102 C -22 -4 -22 -52 -18 -104 Z" fill="{skin_s}" stroke="none"/>
    <path d="M -36 32 L 36 32 L 30 98 C 24 106 -24 106 -30 98 Z" fill="{ivory}"/>
    <line x1="-35" y1="48" x2="35" y2="48" stroke="{red}" stroke-width="7.8"/>
    <line x1="-34" y1="62" x2="34" y2="62" stroke="{gold}" stroke-width="4.8"/>
  </g>

  <!-- CELL 10 (256,768): shoe front -->
  <g transform="translate(384,896)" stroke="{ink}" stroke-width="4.0" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -44 -102 L 44 -102 L 46 -28 L -46 -28 Z" fill="{ivory}"/>
    <line x1="-44" y1="-80" x2="44" y2="-80" stroke="{red}" stroke-width="8.5"/>
    <line x1="-44" y1="-64" x2="44" y2="-64" stroke="{gold}" stroke-width="5.2"/>
    <path d="M -52 -32 C -68 -8 -74 36 -66 68 C -56 96 -28 106 0 106 C 28 106 56 96 66 68 C 74 36 68 -8 52 -32 C 30 -16 -30 -16 -52 -32 Z" fill="{ivory}"/>
    <path d="M -48 -24 C -24 -6 24 -6 48 -24 L 58 14 C 24 28 -24 28 -58 14 Z" fill="{red}" stroke-width="3.0"/>
    <path d="M -66 56 C -34 78 34 78 66 56" fill="none" stroke="{gold}" stroke-width="6.0"/>
    <path d="M -68 68 C -36 94 36 94 68 68 L 62 86 C 32 108 -32 108 -62 86 Z" fill="{sole}" stroke-width="3.4"/>
    <path d="M -26 4 L 26 4 M -30 22 L 30 22 M -32 40 L 32 40" stroke="{ink}" stroke-width="3.4"/>
    <polygon points="{star4(0, -10, 12, 4.2)}" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>
  </g>

  <!-- CELL 11 (512,768): shoeSide -->
  <g transform="translate(640,896)" stroke="{ink}" stroke-width="4.0" stroke-linejoin="round" stroke-linecap="round">
    <path d="M -86 -94 L -12 -94 L -10 -14 L -86 -14 Z" fill="{ivory}"/>
    <line x1="-86" y1="-72" x2="-12" y2="-72" stroke="{red}" stroke-width="8.5"/>
    <line x1="-86" y1="-56" x2="-12" y2="-56" stroke="{gold}" stroke-width="5.2"/>
    <path d="M -94 -20 C -98 18 -96 50 -86 70 L 82 70 C 102 68 106 46 92 30 C 66 10 34 0 -4 -22 C -26 -4 -66 -4 -94 -20 Z" fill="{ivory}"/>
    <path d="M -92 -12 C -74 16 -46 34 -4 30 C 24 28 46 38 66 52 L -86 54 Z" fill="{red}" stroke-width="3.0"/>
    <path d="M -88 46 C -20 56 42 54 96 48" fill="none" stroke="{gold}" stroke-width="5.2"/>
    <path d="M -90 58 L 96 56 C 98 70 84 80 68 80 L -82 80 C -92 78 -94 68 -90 58 Z" fill="{sole}" stroke-width="3.4"/>
    <path d="M -2 -8 L 16 -14 M 12 4 L 30 -2 M 28 16 L 46 10" stroke="{ink}" stroke-width="3.4"/>
    <polygon points="{star4(-44, 24, 11, 3.8)}" fill="{gold_hi}" stroke="{ink}" stroke-width="1.9"/>
  </g>
</svg>'''


def build_expression(portrait: Image.Image) -> tuple[Image.Image, list[int]]:
    """Build a 5-frame expression strip aligned to Tengzong's 548x820 portrait."""
    rx, ry, rw, rh = 224, 112, 92, 76
    face = portrait.crop((rx, ry, rx + rw, ry + rh))
    eyes = [
        (247, 138, 16, 13, (238, 152, 256, 158)),
        (291, 136, 16, 13, (284, 150, 302, 156)),
    ]
    ink = (40, 24, 22)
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
                arr[mask & (yy < ly + 2)] = np.concatenate([skin, [255]])
        out = Image.fromarray(arr, 'RGBA')
        for i, (cx, cy, ex, ey, _) in enumerate(eyes):
            lx, ly = cx - rx, cy - ry
            wink = mode == 'wink' and i == 1
            if mode == 'half':
                def draw(d, s, lx=lx, ly=ly, ex=ex):
                    d.arc([(lx - ex + 1) * s, (ly - 4) * s, (lx + ex - 1) * s, (ly + 5) * s],
                          8, 172, fill=ink + (255,), width=int(2.4 * s))
                stroke(out, draw)
            elif mode == 'closed' or wink:
                def draw(d, s, lx=lx, ly=ly, ex=ex):
                    d.arc([(lx - ex + 1) * s, (ly - 5) * s, (lx + ex - 1) * s, (ly + 5) * s],
                          12, 168, fill=ink + (255,), width=int(2.5 * s))
                stroke(out, draw)
            elif mode == 'smile':
                def draw(d, s, lx=lx, ly=ly, ex=ex):
                    d.arc([(lx - ex + 1) * s, (ly - 2) * s, (lx + ex - 1) * s, (ly + 9) * s],
                          192, 348, fill=ink + (255,), width=int(2.5 * s))
                stroke(out, draw)
        return out

    sheet = Image.new('RGBA', (rw * 5, rh), (0, 0, 0, 0))
    for i, mode in enumerate(('glance', 'half', 'closed', 'smile', 'wink')):
        sheet.paste(make_frame(mode), (i * rw, 0))
    return sheet, [rx, ry, rw, rh]


def extract_rig_parts(rig: Image.Image) -> dict[str, list[int]]:
    parts = {}
    alpha = np.array(rig.getchannel('A'))
    for i, name in enumerate(PARTS):
        col, row = i % 3, i // 3
        x0, y0 = col * 256, row * 256
        sub = alpha[y0:y0 + 256, x0:x0 + 256]
        ys, xs = np.where(sub > 8)
        if not len(xs):
            raise ValueError(f'Empty rig cell: {name}')
        bx0, bx1 = int(xs.min()), int(xs.max()) + 1
        by0, by1 = int(ys.min()), int(ys.max()) + 1
        parts[name] = [x0 + bx0, y0 + by0, bx1 - bx0, by1 - by0]
    return parts


def main() -> None:
    portrait = rasterize_svg(portrait_svg(), 548, 820, scale=2)
    save_png(portrait, DST / 'portrait.png')

    avatar_crop = portrait.crop((148, 4, 386, 242)).resize((256, 256), Image.Resampling.LANCZOS)
    bg = Image.new('RGBA', (256, 256), '#152d3c')
    bg.alpha_composite(avatar_crop)
    save_png(bg, DST / 'avatar.png')

    rig = rasterize_svg(rig_svg(), 768, 1024, scale=2)
    parts = extract_rig_parts(rig)
    save_png(rig, DST / 'rig.png')

    expr_sheet, expr_rect = build_expression(portrait)
    save_png(expr_sheet, DST / 'expression.png')

    manifest_path = ART / 'manifest.json'
    data = json.loads(manifest_path.read_text())
    src_hash = hashlib.sha256((DST / 'portrait.png').read_bytes()).hexdigest()
    tex_hash = hashlib.sha256()
    for kind in ('portrait', 'avatar', 'rig', 'expression'):
        tex_hash.update((DST / f'{kind}.png').read_bytes())

    data['characters']['tengzong'] = {
        'name': '滕总',
        'package': 'characters-3',
        'portrait': [portrait.width, portrait.height],
        'sourceSha256': src_hash,
        'parts': parts,
        'expression': expr_rect,
        'textureRevision': tex_hash.hexdigest()[:12],
    }
    manifest_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
    (ROOT / 'js/character-sprite-data.js').write_text(
        '/* Generated by tools/build-character-bitmaps.py. */\n'
        '(function(G){G.YY.CharacterSpriteData='
        + json.dumps(data, ensure_ascii=False, separators=(',', ':'))
        + ';})(typeof GameGlobal!=="undefined"?GameGlobal:typeof window!=="undefined"?window:globalThis);\n'
    )
    print('Built upgraded tengzong art assets:', parts)


if __name__ == '__main__':
    main()
