"""Process the original gpt-image-2.6 portrait and build a compatible joint atlas."""
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np
import sys
root=Path(__file__).resolve().parents[1]
dst=root/'assets/characters/painted/forge'
dst.mkdir(exist_ok=True)
src=Path(sys.argv[1]) if len(sys.argv)>1 else root/'output/imagegen/clockwork/original.png'
im=Image.open(src).convert('RGB')
rgb=np.asarray(im).astype(float)
r,g,b=rgb.transpose(2,0,1)
# Key out the background, including the open spaces between racket strings.
# Reconstruct the edge colour in straight alpha before resampling. The
# generated key is a little darker at the corners than behind the strings.
spill=np.minimum(r,b)-g
a=np.clip((spill-10)/206,0,1)
a=np.where((r>205)&(b>200)&(g<65),1,a)
rgb=np.maximum(0,rgb-a[:,:,None]*[240,10,243])/np.maximum(.01,1-a[:,:,None])
residual=np.maximum(0,np.minimum(rgb[:,:,0],rgb[:,:,2])-rgb[:,:,1]-5)
rgb[:,:,[0,2]]-=residual[:,:,None]
fig=Image.fromarray(np.clip(np.dstack([rgb,(1-a)*255]),0,255).astype('uint8'))
fig=fig.crop(fig.getbbox())
def save(img,name):
    img.save(dst/(name+'.png'),optimize=True)
save(fig.resize((548,820),Image.Resampling.LANCZOS),'portrait')
save(fig.crop((419,0,748,329)).resize((144,144),Image.Resampling.LANCZOS),'avatar')
rig=Image.open(dst.parent/'dingding/rig.png').convert('RGBA')
rgb=np.array(rig).astype(float)
r,g,b,_=rgb.transpose(2,0,1)
cloth=(g>r*1.14)&(g>b*1.1)
trim=(g>b*1.39)&(r>b*1.32)&(g>=r*.96)
rgb[cloth,:3]=np.clip(g[cloth,None]*[.17,.23,.35],0,255)
rgb[trim,:3]=np.clip(g[trim,None]*[1,.72,.32],0,255)
base=Image.fromarray(rgb.astype('uint8'))
dl=Image.new('RGBA',rig.size)
d=ImageDraw.Draw(dl)
ink='#171b29';brass='#c58342';gold='#f2c47a';edge='#673728';cyan='#6ffff5';sea='#047185'
def disc(x,y,r,fill,border,w=3): d.ellipse((x-r,y-r,x+r,y+r),fill,border,w)
def hub(x,y,r):
    for f,b,c in [(1,ink,brass),(.86,brass,gold),(.67,edge,ink),(.49,sea,'#77d9e7'),(.26,cyan,'#d9fff6')]:
        disc(x,y,r*f,b,c,2)
    for i in range(8):
        ang=i*np.pi/4
        disc(x+np.sin(ang)*r*.77,y+np.cos(ang)*r*.77,2,ink,gold,1)
for x in (25,282):
    d.line([(x+4,114),(x+72,61),(x+134,40),(x+196,60)],edge,21)
    d.line([(x+4,114),(x+72,61),(x+134,40),(x+196,60)],brass,8)
for x,y in [(109,67),(177,55)]:
    disc(x,y,34,edge,ink);disc(x,y-4,30,brass,gold);disc(x,y-7,24,sea,ink)
    d.arc((x-19,y-26,x+19,y+12),190,311,cyan,5)
    d.line((x-10,y+5,x+8,y-14),cyan,3)
    d.arc((x-31,y-35,x+31,y+25),195,294,'#fff4c6',4)
    d.arc((x-18,y-24,x+18,y+10),24,132,'#154459',5)
    disc(x-9,y-17,4,'#f6fffc',cyan,1)
    for j in range(6):
        angle=j*np.pi/3
        disc(x+np.cos(angle)*28,y-4+np.sin(angle)*28,2,edge,gold,1)
# Rear goggle strap and brass clasp
d.line([(287,120),(345,100),(400,96),(482,122)],ink,19)
d.line([(287,120),(345,100),(400,96),(482,122)],edge,11)
d.line([(287,116),(345,96),(400,92),(482,118)],brass,3)
d.rounded_rectangle((358,85,386,109),4,ink,gold,3)
d.line([(368,86),(368,108)],brass,3)
for x,y in [(640,12),(128,268)]:
    d.polygon([(x-67,y+24),(x-26,y+67),(x+6,y+84),(x+65,y+20),(x+45,y+55),(x,y+116),(x-43,y+68)],'#f3dbb4',edge,4)
    for side in [1,-1]:
        d.line([(x+60*side,y+28),(x+23*side,y+130),(x+42*side,y+231)],ink,26)
        d.line([(x+60*side,y+28),(x+23*side,y+130),(x+42*side,y+231)],brass,11)
        for n in range(6):disc(x+(54-5*n)*side,y+42+n*15,3,gold,edge,1)
    d.polygon([(x-49,y+15),(x,y+35),(x+58,y+11),(x+40,y+48),(x-4,y+71),(x-52,y+41)],sea,ink,3)
    d.line([(x-45,y+30),(x-3,y+55),(x+35,y+36)],cyan,3)
    hub(x,y+104,32)
    for n in range(7):
        d.line([(x-53,y+128+9*n),(x-51,y+132+9*n)],brass,2)
        d.line([(x+54,y+128+9*n),(x+52,y+132+9*n)],brass,2)
    d.arc((x-30,y+74,x+30,y+134),194,276,'#fff2cc',3)
    disc(x-5,y+99,4,'#f2ffff',cyan,1)
    d.rectangle((x-94,y+196,x+94,y+225),edge,ink,3)
    d.rounded_rectangle((x-22,y+196,x+22,y+222),6,brass,gold,3)
    d.line([(x+11,y+144),(x-11,y+144),(x-12,y+162),(x+10,y+162),(x+10,y+181),(x-12,y+181)],gold,6)
for x,y,r in [(640,321,45),(127,610,37),(383,923,35),(573,897,31),(377,321,29),(125,953,32)]:
    if x in [127,640,125]:
        for i in range(-2,3):
            yi=y+i*27
            d.rounded_rectangle((x-58,yi,x+58,yi+27),6,ink,brass,5)
    hub(x,y,r)
for y in [678,697,720]:d.rounded_rectangle((81,y,173,y+16),5,brass,edge,3)
d.line((107,659,107,716),cyan,5)
for x,y in [(382,995),(648,942)]:d.line((x-109,y,x+109,y),cyan,7)
rig=Image.alpha_composite(base,dl);rig.putalpha(base.getchannel('A'))
save(rig,'rig')
