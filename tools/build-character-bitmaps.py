"""Prepare generated character masters for Canvas/Web/WeChat (no API calls).

Requires Pillow, numpy, scipy and rembg[cpu]. Original masters/prompts are kept
outside the shipped bundle; only optimized transparent PNGs and metadata ship.
"""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
PARTS = ['head', 'headBack', 'torso', 'torsoBack', 'hips', 'upperArm',
         'forearm', 'hand', 'thigh', 'calf', 'shoe', 'shoeSide']
VERSION = 'painted-20261114'


def save_png(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.convert('RGBA').quantize(colors=256, method=Image.Quantize.FASTOCTREE,
                                  dither=Image.Dither.NONE).save(path, optimize=True)


def matte(image, session, ident):
    from rembg import remove
    result = remove(image.convert('RGBA'), session=session)
    rgba = np.array(result)
    original = np.array(image.convert('RGB'))
    alpha = rgba[:, :, 3].astype(float)
    # The neutral studio backdrop is uniform. Refine semantic segmentation
    # with connected color regions so pale shoes, skirts and props stay opaque.
    border=np.concatenate([original[:20].reshape(-1,3),original[:,:20].reshape(-1,3),original[:,-20:].reshape(-1,3)])
    background=np.median(border,axis=0)
    eligible=np.linalg.norm(original.astype(float)-background,axis=2)<65
    regions,count=ndimage.label(eligible)
    edges=np.unique(np.concatenate([regions[0],regions[-1],regions[:,0],regions[:,-1]]))
    drop=np.zeros(count+1,bool);drop[edges]=True;drop[0]=False
    for i in range(1,count+1):
        region=regions==i
        if region.sum()<8:continue
        color=np.median(original[region],axis=0)
        if np.linalg.norm(color-background)<18 or (alpha[region].mean()<65 and color.mean()<background.mean()+10):drop[i]=True
    mask=~drop[regions]
    neutral=original.max(axis=2).astype(int)-original.min(axis=2).astype(int)<38
    luminance=original.mean(axis=2)
    floor=np.indices(mask.shape)[0]>image.height*.91
    mask &= ~(floor & neutral & (alpha<100) & (luminance<background.mean()-15) & (luminance>90))
    labels,count=ndimage.label(mask)
    sizes=np.bincount(labels.ravel());keep=sizes>100;keep[0]=False
    alpha=(mask*keep[labels]*255).astype('uint8')
    if ident == 'zhuzhu':
        # White brush hairs are too small for the segmentation network.
        crop = original[331:394, 332:360].astype(float)
        bg = np.median(original[:30].reshape(-1, 3), axis=0)
        eligible = np.linalg.norm(crop - bg, axis=2) < 65
        seeds = np.zeros(eligible.shape, bool)
        seeds[0] = seeds[-1] = True
        seeds[:, 0] = seeds[:, -1] = True
        outside = ndimage.binary_propagation(seeds & eligible, mask=eligible)
        alpha[331:394, 332:360] = np.maximum(alpha[331:394, 332:360], (~outside * 255).astype('uint8'))
    rgba[:, :, :3] = original
    rgba[:, :, 3] = alpha
    return Image.fromarray(rgba)


def chroma_portrait(image):
    # Fine racket strings are partially mixed with the screen at capture scale.
    # Estimate the screen contribution before unmixing the foreground colour.
    rgb = np.asarray(image.convert('RGB'), dtype=np.float32)
    screen = np.median(rgb[:16].reshape(-1, 3), axis=0)
    red = (rgb[:, :, 0] - rgb[:, :, 1]) / (screen[0] - screen[1])
    blue = (rgb[:, :, 2] - rgb[:, :, 1]) / (screen[2] - screen[1])
    alpha = 1 - np.clip(np.minimum(red, blue), 0, 1)
    alpha[alpha < .055] = 0
    alpha[alpha > .965] = 1
    a = alpha[:, :, None]
    foreground = np.clip((rgb - (1 - a) * screen) / np.maximum(a, .001), 0, 255)
    rgba = np.dstack((foreground, alpha * 255)).astype('uint8')
    return Image.fromarray(rgba)


def fit_portrait_head(image, fit):
    # Scale the head about the base of the neck. Ease the width back to the
    # unmodified collar so the head and the standing pose stay connected.
    width, height = image.size
    cx, collar, scale = fit['neckX'] * width, round(fit['neckY'] * height), fit['scale']
    top = collar * (1 - scale)
    def source_row(dest_y):
        sy = collar + (dest_y - collar) / scale
        u = max(0, min(1, (collar - sy) / (height * .027)))
        sx = 1 + (scale - 1) * u * u * (3 - 2 * u)
        return cx - cx / sx, sy, cx + (width - cx) / sx

    mesh = []
    for y in range(int(top), collar):
        left, sy, right = source_row(y)
        next_left, next_sy, next_right = source_row(y + 1)
        mesh.append(((0, y, width, y + 1), (left, sy, next_left, next_sy, next_right, next_sy, right, sy)))
    mesh.append(((0, collar, width, height), (0, collar, 0, height, width, height, width, collar)))
    fitted = image.transform(image.size, Image.Transform.MESH, mesh, Image.Resampling.BICUBIC)
    alpha = np.array(fitted.getchannel('A'))
    labels, _ = ndimage.label(alpha > 32)
    keep = np.bincount(labels.ravel()) > 40
    keep[0] = False
    alpha[~ndimage.binary_dilation(keep[labels], iterations=2)] = 0
    fitted.putalpha(Image.fromarray(alpha))
    return fitted


def chroma_part(cell):
    rgba = np.array(cell.convert('RGBA'))
    rgb = rgba[:, :, :3].astype(float)
    # Generated atlas has a flat magenta screen, not a transparent checkerboard.
    strength = np.minimum(rgb[:, :, 0], rgb[:, :, 2]) - rgb[:, :, 1]
    key = (strength > 75) & (rgb[:, :, 0] > 140) & (rgb[:, :, 2] > 140)
    rgba[:, :, 3] = np.where(key, 0, rgba[:, :, 3])
    mask = rgba[:, :, 3] > 0
    labels, _ = ndimage.label(mask)
    sizes = np.bincount(labels.ravel())
    keep = sizes > max(40, cell.width * cell.height * .001)
    keep[0] = False
    rgba[:, :, 3] *= keep[labels]
    # Slightly inset the chroma boundary to prevent pink seams when scaled down.
    alpha = Image.fromarray(rgba[:, :, 3]).filter(ImageFilter.MinFilter(3))
    rgba[:, :, 3] = np.array(alpha)
    part = Image.fromarray(rgba)
    box = alpha.getbbox()
    if not box:
        raise ValueError('Empty rig cell')
    return part.crop(box)


def build_atlas(image, destination):
    atlas = Image.new('RGBA', (768, 1024))
    parts = {}
    for i, name in enumerate(PARTS):
        col, row = i % 3, i // 3
        cell = image.crop((round(col * image.width / 3), round(row * image.height / 4),
                           round((col + 1) * image.width / 3), round((row + 1) * image.height / 4)))
        part = ImageOps.contain(chroma_part(cell), (232, 232), Image.Resampling.LANCZOS)
        x, y = col * 256 + (256 - part.width) // 2, row * 256 + (256 - part.height) // 2
        atlas.alpha_composite(part, (x, y))
        parts[name] = [x, y, part.width, part.height]
    save_png(atlas, destination)
    return parts


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', type=Path, default=ROOT / 'output/imagegen/character-production-20261114')
    parser.add_argument('--only', default='')
    parser.add_argument('--portraits-only', action='store_true')
    parser.add_argument('--chroma', action='store_true', help='Portrait masters have a solid magenta backdrop')
    args = parser.parse_args()
    source, out = args.source, ROOT / 'assets/characters/painted'
    roster = json.loads((source / 'roster.json').read_text())
    # Archived art briefs describe the pixels; display names follow the live roster.
    names = json.loads(subprocess.check_output([
        'node', '-e', "require('./js/core');require('./js/char');require('./js/roster');console.log(JSON.stringify(Object.fromEntries(YY.CHARS.map(c=>[c.id,YY.charName(c.id)]))));"
    ], cwd=ROOT, text=True))
    previous = json.loads((out / 'manifest.json').read_text()) if (out / 'manifest.json').exists() else {}
    manifest = previous.get('characters', {})
    if not args.chroma:
        from rembg import new_session
        session = new_session('u2netp')
    for char in roster:
        ident = char['id']
        if args.only and ident not in args.only.split(','):
            continue
        folder = out / ident
        folder.mkdir(parents=True, exist_ok=True)
        original = Image.open(source / 'sources' / f'{ident}.png').convert('RGBA')
        cache = source / 'sources' / f'{ident}-matte-v2.png'
        if original.getchannel('A').getextrema()[0] == 0:
            cutout = original
        elif args.chroma:
            cutout = chroma_portrait(original)
        elif cache.exists() and cache.stat().st_mtime >= (source / 'sources' / f'{ident}.png').stat().st_mtime:
            cutout = Image.open(cache).convert('RGBA')
        else:
            cutout = matte(original, session, ident)
            cutout.save(cache)
        if 'headFit' in char:
            cutout = fit_portrait_head(cutout, char['headFit'])
        if 'bodyFit' in char:
            neck = round(cutout.height * char['bodyFit']['neckY'])
            body = cutout.crop((0, neck, cutout.width, cutout.height))
            body = body.resize((body.width, round(body.height * char['bodyFit']['scale'])), Image.Resampling.LANCZOS)
            figure = Image.new('RGBA', (cutout.width, neck + body.height))
            figure.paste(cutout.crop((0, 0, cutout.width, neck)))
            figure.paste(body, (0, neck))
            cutout = figure
        bbox = cutout.getchannel('A').getbbox()
        figure = cutout.crop((max(0,bbox[0]-5),max(0,bbox[1]-5),min(cutout.width,bbox[2]+5),min(cutout.height,bbox[3]+5)))
        figure = ImageOps.contain(figure, (576, 864), Image.Resampling.LANCZOS)
        save_png(figure, folder / 'portrait.png')
        # The portrait and avatar literally contain the same facial pixels.
        height = bbox[3] - bbox[1]
        head_h = height / char.get('heads', 4.65 if ident == 'pupil' else 5.1)
        top_mask = np.array(cutout.getchannel('A'))[bbox[1]:int(bbox[1]+head_h*.82)] > 170
        ys, xs = np.where(top_mask)
        cx = float(np.median(xs)) if len(xs) else cutout.width / 2
        size = int(head_h * 1.75)
        top = int(bbox[1] - head_h * .09)
        avatar = cutout.crop((int(cx-size/2),top,int(cx+size/2),top+size)).resize((256,256),Image.Resampling.LANCZOS)
        bg = Image.new('RGBA', (256,256), '#152d3c')
        bg.alpha_composite(avatar)
        save_png(bg, folder / 'avatar.png')
        item = {'name':names[ident],'package':manifest.get(ident, {}).get('package',f'characters-{list(names).index(ident)//6}'),
                'portrait':[figure.width,figure.height],'sourceSha256':hashlib.sha256((source/'sources'/f'{ident}.png').read_bytes()).hexdigest()}
        rig = source / 'sources' / f'{ident}-rig.png'
        if not args.portraits_only and rig.exists():
            item['parts'] = build_atlas(Image.open(rig), folder / 'rig.png')
        elif ident in manifest and 'parts' in manifest[ident]:
            item['parts'] = manifest[ident]['parts']
        hair = source / 'sources' / f'{ident}-hair.png'
        if hair.exists():
            hair_piece = ImageOps.contain(chroma_part(Image.open(hair)), (320,480), Image.Resampling.LANCZOS)
            save_png(hair_piece, folder / 'hair.png')
            item['hair'] = [hair_piece.width,hair_piece.height]
            item['hairHeight'] = {'zhuzhu':1.08,'xingxing':.77,'ranran':.71,'canglan':.76,'miaomiao':.72}[ident]
        elif args.portraits_only and 'hair' in manifest.get(ident, {}):
            for key in ['hair', 'hairHeight']:
                item[key] = manifest[ident][key]
        # Expression patches are registered to this portrait's pixel coordinates.
        # Keep them on a rebuild of the same portrait; a new drawing needs fresh registration.
        old = manifest.get(ident, {})
        if old.get('expression') and old.get('sourceSha256') == item['sourceSha256']:
            item['expression'] = old['expression']
        if old.get('idle') and old.get('sourceSha256') == item['sourceSha256'] and old.get('portrait') == item['portrait']:
            item['idle'] = old['idle']
        texture_hash = hashlib.sha256()
        for kind in ['portrait', 'avatar', 'rig'] + (['hair'] if 'hair' in item else []) + (['expression'] if item.get('expression') else []) + (['idle'] if item.get('idle') else []):
            asset = folder / (kind + '.png')
            if asset.exists():
                texture_hash.update(asset.read_bytes())
        item['textureRevision'] = texture_hash.hexdigest()[:12]
        manifest[ident] = item
        print(ident, 'prepared', 'rig' if 'parts' in item else 'portrait/avatar', flush=True)
    data = {'revision':VERSION,'model':'gpt-image-2','mode':'explicit-api-fallback',
            'characters':manifest,'parts':PARTS}
    (out / 'manifest.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    # No runtime fetch: metadata works in both Canvas hosts and offline packages.
    (ROOT / 'js/character-sprite-data.js').write_text('/* Generated by tools/build-character-bitmaps.py. */\n(function(G){G.YY.CharacterSpriteData='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';})(typeof GameGlobal!=="undefined"?GameGlobal:typeof window!=="undefined"?window:globalThis);\n')
    prompts = json.loads((out/'prompts.json').read_text()) if (out/'prompts.json').exists() else {}
    prompts.update({f.name:f.read_text() for f in (source/'prompts').glob('*.txt')})
    preview = ROOT / 'output/imagegen/character-preview-20261114/prompts'
    if preview.exists():
        prompts.update({'approved-preview/'+f.name:f.read_text() for f in preview.glob('*.txt')})
    (out / 'prompts.json').write_text(json.dumps(prompts,ensure_ascii=False,indent=2)+'\n')


if __name__ == '__main__':
    main()
