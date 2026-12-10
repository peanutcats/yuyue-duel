"""Build rigid, registered idle cutouts from the shipped indexed portraits.

All coordinates below are percentages of the individual painting. The hem follows
the actual garment, including satchels and hands. The face patch travels with the
head. A held object belongs to its gripping hand, including its transparent gaps.
"""
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'assets/characters/painted'

# Neck pivot, lower edge of the head, lower edge of the upper-body painting.
# A bent arm holding a book/ball against the chest is kept together with it.
SEAMS = {
 'bobo': ('53,20','0,19 38,19 44,17.7 50,19.4 59,20.2 65,18.2 100,18','0,57 26,57 30,49.7 46,51.2 61,52.5 81,50.7 100,51'),
 'canglan': ('55,20','0,28 18,28 30,22.5 40,20.1 46,18.6 54,20 62,20.4 69,18.1 100,18','0,30 29,31.8 31,46.3 44,47.6 61,48.4 77,47.9 100,47'),
 'dingding': ('49,21.4','0,19.8 39,19.8 41,18 47,20.1 55,21.2 61,20.4 69,18 100,18','0,62 24,66 26,62 29,49.4 50,49.7 63,49.8 77,48 100,47.8'),
 'dong': ('54,19.8','0,19 39,19 42,17.7 52,19.4 60,19.5 66,18 100,18','0,50 24,50.6 45,51.8 61,52.1 81,51.6 100,51'),
 'guoge': ('52,20.2','0,18 34,18 40,16.6 47,18.7 56,19.6 64,18.4 100,17','0,62 18,62 21,60 24,50.4 50,51.5 68,51.6 88,50.7 100,50'),
 'houzi': ('53,21','0,19 40,19 43,17.5 49,19.8 56,20.5 63,19.2 69,17 100,17','0,53 30,52 34,50.5 48,51.4 63,52 78,51.4 100,50.3'),
 'laochen': ('57,20.4','0,19 39,19 43,17.7 49,19 56,19.8 65,19.9 72,18 100,18','0,50.1 25,50.8 45,51.9 60,52.4 82,51.2 100,50'),
 'lingfeng': ('48,21','0,18 37,18 40,17.5 44,19.2 51,20.3 57,19.2 63,17.2 100,17','0,49.5 31,49.8 46,50.8 57,51.2 65,50.4 100,49.8'),
 'linyu': ('50,20.3','0,18 39,18.3 43,17.4 49,19.1 54,19.6 59,18.6 100,18','0,32 24,32.6 32,35.1 33,48.2 39,49.3 60,49.6 74,48.4 100,48'),
 'lu': ('55,20.9','0,19 38,19 43,17.7 49,19.3 57,20.3 65,19.6 72,18 100,18','0,52.7 22,53.4 45,54.2 59,54.4 80,53.4 100,52.6'),
 'mage': ('51,21','0,19 34,18.7 40,17.3 46,19.2 55,20.5 62,19.6 70,18 100,18','0,54 27,54.5 32,50.1 47,51.2 66,51.7 68,54.6 97,54.9 100,52'),
 'miaomiao': ('35,20.8','0,26 13,25 22,22 28,19.4 30,17.8 37,19.6 41,20 47,18 100,17','0,49.2 20,50 34,50.8 48,50.8 56,50.2 100,50'),
 'muqiu': ('44,19.2','0,20.3 20,20.3 33,18.7 37,17.3 45,18.7 52,19 57,17.2 100,17','0,40 27,40.5 42,41.4 55,41.7 64,41.1 100,40.1'),
 'nan': ('51,20.7','0,19 35,19 41,17.6 48,19.2 55,20 63,19.3 69,17.5 100,17.5','0,51.9 27,52.1 45,52.8 62,53 82,52.4 100,52'),
 'pupil': ('51,22.6','0,19.5 34,19.3 41,18.5 46,20.1 53,21.6 60,21.8 67,19.9 75,18 100,17','0,49.8 22,51 31,51.2 49,52.6 65,52.9 77,51.8 100,50'),
 'ranran': ('51,21.4','0,30.5 10,30.6 14,26.5 25,21.7 36,20.4 40,18.6 47,20.4 53,21 59,20 65,18.8 75,23.3 80,28.4 81,29.5 100,17','0,44.9 27,45.8 41,46.8 55,47.6 67,47.5 78,46.7 100,46'),
 'ruibao': ('54,20.6','0,18.6 38,18.6 42,17.5 48,19 56,19.9 64,19.7 73,17.9 100,17.9','0,53.4 23,54 37,55.2 54,56.3 65,56.4 79,55.6 90,54.4 100,54'),
 'sun': ('49,21.6','0,19 37,19 39,17.7 44,19.9 51,20.6 56,19.9 63,18 100,18','0,52.6 28,53.2 41,54.5 53,55.4 62,55.3 69,54.7 100,53.2'),
 'tianchu': ('41,20.7','0,19.1 24,19.1 29,17.7 35,19.5 43,20.3 49,19.8 57,17.5 100,17.5','0,51.6 19,52 36,52.8 50,53.3 63,52.8 65,36.2 100,34.4'),
 'xiaoguan': ('54,18.8','0,16.7 39,16.7 44,15.8 50,17.5 58,18.5 65,18 72,15.8 100,15.8','0,45 39,45.6 53,46.1 66,46.4 81,46 100,45.5'),
 'xiaohong': ('49,20.8','0,19.5 34,19.2 39,17.7 46,19.5 53,20 61,19.2 67,17.5 100,17.5','0,52.4 24,53 41,53.8 59,54.2 76,53.5 100,52.8'),
 'xingxing': ('51,20.6','0,23.1 16,22.2 32,21 39,19.8 45,18.5 50,19.3 57,20.3 61,19.5 66,20.6 78,21.6 90,23.7 100,24','0,48.2 22,48.6 43,50 59,50.8 77,50.4 90,49.4 100,49'),
 'zhu': ('35,20.5','0,19.1 22,19 25,17.5 30,19 37,19.8 42,19.1 47,17 100,17','0,51.2 21,51.8 35,52.7 48,53.1 56,52.5 100,51.5'),
 'zhuzhu': ('49.6,17.6','0,18.4 39.2,19 43,19.2 45.5,18.3 46.9,16.0 49,16.7 50.4,16.5 53,14.4 54.6,14.7 56,17.9 58,17.3 62,17.2 100,17.2','0,34.2 44.3,34.1 48,34.3 52,34.6 56.5,34.8 59.3,35.4 62,36.5 100,36'),
}


def points(spec):
    return [tuple(map(float, p.split(','))) for p in spec.split()]


# shoulder, elbow, wrist; outline of the freely moving arm; hand + prop mask.
# The arm starts at a painted sleeve/strap. A torso sleeve can mask the joint.
ARMS = {
 'zhuzhu': ('39,20.7 36.4,32.5 28.25,46.9',
            '12,18.7 39,18.7 43.2,19.2 43.7,20 43.3,22.2 42.2,24.3 40.65,28.15 40.8,29.3 41.1,31.1 40.6,33.4 40.1,35.9 38.7,38.6 36.2,40.9 34.8,43.6 33.5,46.9 32.8,50.6 28,53.2 18,61.8 8,63 7,43',
            '0,43 23,43 28.7,46.25 32.6,44.9 34,47.7 35,53 22,64 3,64'),
 'lingfeng': ('61.7,27 65.1,40.4 78.2,32.5',
             '59.6,34.4 64.9,33.7 67.1,33.0 68.5,35.8 70,34.8 71.7,30.3 73,26.5 74.5,22 81,0 100,0 100,41 73,48 60.5,47 59.9,40',
             '70,29.2 71.9,25.2 75,23.3 77,19 81,0 100,0 100,32 81.8,38 75.5,36'),
 'miaomiao': ('51.3,28 53.5,41.1 63.3,46.7',
             '50,33.4 54.8,32.2 57,35.8 57,40 62,42.7 64,43.6 66.4,40.9 68,32.5 76,21 100,19 100,58 62,58 53.8,47.5 49.9,43.4 49,39',
             '58.9,44.3 62.5,43 65,43.8 66.5,40.7 74,22 100,18 100,61 64,56 61.4,52.6 59,49.7'),
 'muqiu': ('62.6,26.6 68.3,40.6 74,50.9',
            '61,33.1 66,31.3 68,35.6 72,42 79,50.2 82,53 83,62 97,66 100,68 100,93 69,91 68.5,63 68,55 67.6,50.9 63.4,43.1 60.7,39.4',
            '68,51.5 74,49.7 80,50 100,63 100,96 68,95 65,60'),
 'xiaoguan': ('27.9,26.3 20.1,40.4 16.9,53.1',
              '0,30.1 22,30 33.6,32.2 32.6,35.6 29.9,39.5 24,46.8 23.2,51.9 25.9,57.3 24.2,64.8 29,70 29,87 0,90',
              '0,51.2 15,52.3 22.9,52.9 26,53.9 28.5,65.2 29,89 0,94'),
 'sun': ('66.6,25.7 72.4,43.4 76.7,56.4',
         '65.9,22.2 70.3,24 72.2,28.6 73.6,34 79.3,43 80,51 83.4,58.4 86,64 96,66 100,69 100,93 74,93 74,65 72.2,61.3 73.6,56 70,51.8 68.5,48.2 67.4,47.4 68.4,44 67.2,40 66.5,37.3 66.6,32.7',
         '70,56 76.6,54.7 81.8,54 87,62 100,68 100,96 73,95 70,66'),
 'linyu': ('66.4,27.2 70.4,39.5 81.5,30.9',
           '64.7,34.6 67.4,32.5 71.7,31.9 75,29.1 78.1,23 100,18 100,40 76,44.8 68.6,44 64.1,39',
           '76,28.7 79.5,23.4 84,20 100,19 100,33.4 84.4,33.1 81.1,32.1 79.3,30.8'),
 'pupil': ('68.4,27 78.8,38.5 88.7,28.5',
           '70.6,34.8 73,32.3 76.3,32.9 81.3,28.9 82,23 89,16 100,14 100,45 78,44 73.7,41.4 70.5,38',
           '83,26.1 84.6,21 91,15.2 100,15 100,30.5 88.2,29.3 85.5,28.6'),
 'ranran': ('74,27.5 82.2,36.6 85.5,23.4',
            '72.9,32.5 75.3,29.7 78.2,29.7 79.8,27.7 80.7,20.2 84,15.6 100,13.6 100,40.2 84.3,40.6 77.3,38.9 72.7,35.6',
            '78.6,22.1 80.1,18.7 84,14.8 100,14 100,26 87.3,24.9 82.8,24'),
 'zhu': ('57.8,28.8 62,39.2 79.9,32',
         '56.8,35.4 60.1,32.8 65.5,32.4 68.1,31.1 76.8,28.9 80,23.3 100,23.6 100,40 68,45 61.5,43.1 56.5,38.8',
         '76.3,30 78.2,27 80.3,23.3 100,22 100,33.3 83.5,33.1 79.1,33 77,32.3'),
 'dingding': ('74.1,28 80.7,40.1 84.6,30.4',
            '70,35.7 75.7,33.1 79.8,32.5 80.1,30.2 74.3,25.2 74.2,19 82,16 96,12 100,15 100,45 83.5,45 76.3,43.9 70.5,38.2',
            '76.3,29 72.8,26.4 73,17 100,12 100,34.3 86.9,32.2 81.8,31.4'),
 'houzi': ('27,27 23.7,40.4 15.5,47.3',
           '0,34.2 21.2,34 28,35.5 36.1,37.1 34,40.7 29.5,44.6 23.3,48.2 17.3,52.7 10,56.7 0,54',
           '0,44.8 10.5,45.3 16.5,46.6 19.6,48.9 16,52.5 10,57 0,55'),
 'guoge': ('25.2,26 11.5,40.5 7.7,53',
           '0,23.8 22.1,22.5 30.1,23.7 33.5,27.3 33.1,30.7 27,33.8 21,37 18,42 15.4,48.5 14.5,53.8 21.2,59.7 17.3,62.7 0,64',
           '0,52.5 8.2,52 15.7,52.7 22,56.7 21.5,65 0,65'),
}

# An upright racket in the still hand follows the torso, including the shaft
# where it crosses the otherwise separated head/neck region.
def pixel_points(spec, size):
    return [(round(x * size[0] / 100), round(y * size[1] / 100)) for x,y in points(spec)]


def polygon(size, coordinates):
    image = Image.new('1', size)
    ImageDraw.Draw(image).polygon(coordinates, fill=1)
    return np.array(image)


def connected(mask):
    # A racket head elsewhere above the chin line is not part of the head.
    labels, n = ndimage.label(mask, structure=np.ones((3,3), bool))
    if not n:
        raise ValueError('empty cutout')
    counts = np.bincount(labels.ravel(), minlength=n+1)
    counts[0] = 0
    return labels == counts.argmax()


def cut_parts(portrait, ident):
    size = portrait.size
    width, height = size
    alpha = np.array(portrait.convert('RGBA').getchannel('A'))
    visible = alpha > 0
    if ident == 'zhuzhu':
        # Ignore isolated matte residue around the transparent canvas border.
        visible &= ndimage.binary_dilation(connected(alpha > 14), iterations=2)
    neck_spec, chin, hem = SEAMS[ident]
    waist = pixel_points(hem, size)
    legs = polygon(size, waist + [(width,height),(0,height)]) & visible
    hip_x = pixel_points(neck_spec, size)[0][0]
    hip = (hip_x, round(np.interp(hip_x,[p[0] for p in waist],[p[1] for p in waist])))
    neck = pixel_points(neck_spec, size)[0]
    head = polygon(size,[(0,0),(width,0)] + pixel_points(chin, size)[::-1]) & visible
    parts = np.where(legs, 0, 1)
    anchors = [hip, neck]
    if ident in ARMS:
        joints, arm_path, hand_path = ARMS[ident]
        shoulder, elbow, wrist = pixel_points(joints, size)
        arm = polygon(size, pixel_points(arm_path, size)) & visible
        # Discard bits of the neighbouring garment across a transparent gap.
        arm &= ndimage.binary_dilation(connected(arm), iterations=2)
        hand = polygon(size, pixel_points(hand_path, size)) & arm
        # Bisect the upper/forearm directions at the elbow, in square pixels.
        upper = np.subtract(elbow, shoulder).astype(float)
        lower = np.subtract(wrist, elbow).astype(float)
        normal = upper/np.linalg.norm(upper) + lower/np.linalg.norm(lower)
        yy, xx = np.ogrid[:height, :width]
        fore = (xx-elbow[0])*normal[0] + (yy-elbow[1])*normal[1] >= 0
        parts[arm] = 3
        parts[arm & fore] = 4
        parts[hand] = 5
        anchors.extend([shoulder, elbow, wrist])
        head &= ~arm
    head &= ndimage.binary_dilation(connected(head), iterations=2)
    parts[head] = 2
    parts[~visible] = -1
    return parts, anchors


def joint_cap(result, pixels, parts, index, pivot, following):
    # Revolute cutouts need an actual round overlap. Extending the original
    # rectangular slice into the next segment leaves a square spur at a bend.
    cx,cy = pivot
    axis=np.subtract(following,pivot).astype(float)
    axis/=np.linalg.norm(axis)
    nx,ny=-axis[1],axis[0]
    # Find both sides of the sleeve/skin at the cut, in its local cross-section.
    radius_limit=round(parts.shape[0]*.047)
    offsets=np.arange(-radius_limit,radius_limit+1)
    xs=np.rint(cx+nx*offsets).astype(int).clip(0,parts.shape[1]-1)
    ys=np.rint(cy+ny*offsets).astype(int).clip(0,parts.shape[0]-1)
    inside=np.isin(parts[ys,xs],[index,index+1])
    valid=offsets[inside]
    if len(valid)<4:
        return
    mid=(valid[0]+valid[-1])/2
    radius=max(2,(valid[-1]-valid[0])/2)
    yy,xx=np.ogrid[:parts.shape[0],:parts.shape[1]]
    ax=xx-(cx+nx*mid)
    ay=yy-(cy+ny*mid)
    along=ax*axis[0]+ay*axis[1]
    side=ax*nx+ay*ny
    # The cap is hidden inside the relaxed limb, then uncovered by rotation.
    cap=(parts==index+1)&(along>=0)&(side**2+along**2<=radius**2)
    cy2,cx2=np.nonzero(cap)
    if len(cy2):
        # Sample along the same colour stripe, just behind the joint.
        u=(cx2-cx)*nx+(cy2-cy)*ny
        sx=np.rint(cx+nx*u-axis[0]*2).astype(int).clip(0,parts.shape[1]-1)
        sy=np.rint(cy+ny*u-axis[1]*2).astype(int).clip(0,parts.shape[0]-1)
        result[cy2,cx2]=pixels[sy,sx]


def make_layer(portrait, parts, index, anchors, transparent):
    pixels = np.asarray(portrait)
    own = parts == index
    result = np.full(pixels.shape, transparent, dtype=np.uint8)
    result[own] = pixels[own]
    if index in (0,1):
        h,w = parts.shape
        # Repaint only the hidden socket, using the nearest interior fabric/skin.
        # Padding is underneath the next piece. Transparent exterior remains clear.
        dist, near = ndimage.distance_transform_edt(~own, return_indices=True)
        def socket(target, pivot, radius, reach):
            yy,xx = np.ogrid[:h,:w]
            cx,cy = pivot
            return (parts == target) & (dist <= reach*h) & ((xx-cx)**2 + (yy-cy)**2 <= (radius*h)**2)
        if index == 0:
            pad = (parts == 1) & (dist <= .014*h)
        else:
            pad = socket(2,anchors[1],.127,.018)
            if len(anchors)>2:
                pad |= socket(3, anchors[2], .081, .022)
        result[pad] = pixels[near[0][pad], near[1][pad]]
    elif index == 3:
        joint_cap(result,pixels,parts,index,anchors[3],anchors[4])
    elif index == 4:
        direction=tuple(2*w-e for w,e in zip(anchors[4],anchors[3]))
        joint_cap(result,pixels,parts,index,anchors[4],direction)
    ys,xs = np.where(result != transparent)
    x,y,r,b = int(xs.min()),int(ys.min()),int(xs.max()+1),int(ys.max()+1)
    return result[y:b,x:r], (x,y)


def pack(layers):
    # Shelf packing with a two-pixel transparent gutter on every edge.
    order = sorted(range(len(layers)),key=lambda j:-layers[j][0].shape[0])
    best = None
    for width in range(max(m.shape[1] for m,_ in layers)+4, 1153, 12):
        x=y=2
        row_height=used_width=0
        placements=[None]*len(layers)
        for i in order:
            bitmap,_=layers[i]
            h,w=bitmap.shape
            if x+w+2>width:
                x,y,row_height=2,y+row_height+4,0
            placements[i]=(x,y)
            x+=w+4
            used_width=max(used_width,x-2)
            row_height=max(row_height,h)
        height=y+row_height+2
        cost=height*used_width
        if best is None or cost<best[0]:
            best=(cost, (used_width,height), placements)
    return best[1:]


def build(ident, meta):
    image=Image.open(ART/ident/'portrait.png')
    assert image.mode=='P' and image.size==tuple(meta['portrait'])
    alpha=image.info['transparency']
    transparent=alpha.index(0) if isinstance(alpha,bytes) else alpha
    parts,anchors=cut_parts(image,ident)
    layers=[make_layer(image, parts, i, anchors, transparent) for i in range(6 if ident in ARMS else 3)]
    (aw,ah),places=pack(layers)
    atlas=np.full((ah,aw),transparent,dtype=np.uint8)
    rectangles=[]
    for (tile,(x,y)),(sx,sy) in zip(layers,places):
        h,w=tile.shape
        atlas[sy:sy+h,sx:sx+w]=tile
        rectangles.append([sx,sy,w,h,x,y])
    bitmap=Image.frombytes('P',(aw,ah),atlas.tobytes())
    bitmap.putpalette(image.getpalette())
    target=ART/ident/'idle.png'
    bitmap.save(target,transparency=alpha,optimize=True)
    meta['idle']={'pivots':anchors,'layers':rectangles}
    # Include registration as well as texture data in the browser cache version.
    digest=hashlib.sha256()
    for kind in ['portrait','avatar','rig','hair','expression','idle']:
        asset=ART/ident/(kind+'.png')
        if asset.exists():
            digest.update(asset.read_bytes())
    meta['textureRevision']=digest.hexdigest()[:12]


if __name__ == '__main__':
    path=ART/'manifest.json'
    data=json.loads(path.read_text())
    assert set(SEAMS)==set(data['characters'])
    for ident,meta in data['characters'].items():
        build(ident, meta)
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
    script=ROOT/'js/character-sprite-data.js'
    wrapper=script.read_text()
    start=wrapper.index('CharacterSpriteData=')+len('CharacterSpriteData=')
    end=wrapper.index(';})(typeof',start)
    script.write_text(wrapper[:start]+json.dumps(data,ensure_ascii=False,separators=(',',':'))+wrapper[end:])
