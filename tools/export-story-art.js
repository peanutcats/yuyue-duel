'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),SVGContext=require('./story-svg-context');
const root=path.resolve(__dirname,'..');
class PNGImage {
 set src(url) {
  const file=path.join(root,url.split('?')[0]);
  try {
   const png=fs.readFileSync(file);
   this.width=png.readUInt32BE(16);this.height=png.readUInt32BE(20);
   this.dataURL='data:image/png;base64,'+png.toString('base64');
   this.onload?.();
  } catch (error) {
   this.onerror?.(error);
   throw error;
  }
 }
}
const ctx=vm.createContext({console,Image:PNGImage});
for(const file of ['core','roster','character-art','character-sprite-data','portrait-motion','character-sprites','char','venues','render','story-art'])
 vm.runInContext(fs.readFileSync(path.join(root,'js',file+'.js'),'utf8'),ctx);
const Y=ctx.YY,out=path.join(root,'assets/story/sixteen');
const arts={...Y.STORY_ART,...Y.STORY_CGS};
async function main() {
 fs.mkdirSync(out,{recursive:true});
 for(const [id,art] of Object.entries(arts)){
  if(Y.STORY_CGS[id])await Y.loadStoryCG(id);
  const g=new SVGContext();
  Y.paintStoryArt(g,art,0,0,1280,720,Y.paintStoryCGActor);
  fs.writeFileSync(path.join(out,id+'.svg'),g.svg(art.name));
 }
 fs.writeFileSync(path.join(out,'index.html'),`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>十六根羽毛 · 美术册</title><style>*{box-sizing:border-box}body{margin:0;padding:42px;background:radial-gradient(at 10% 0,#243555,#090f21 65%);color:#f5f7fc;font:16px "PingFang SC",sans-serif}header{border-left:5px solid #ffcf4a;padding-left:22px;margin-bottom:35px}h1{font-weight:900;font-size:42px;margin:8px 0}p{color:#aabbd4}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:26px}figure{margin:0;padding:8px;background:linear-gradient(#273954aa,#131f37);border:1px solid #607ba64d;border-radius:18px;overflow:hidden}img{width:100%;border-radius:11px;display:block}figcaption{padding:15px 9px;color:#e9f0fa;font-weight:700}small{display:block;color:#ffcf4a;font-size:12px;margin-top:6px}</style><header><small>羽跃对决 · 故事美术</small><h1>十六根羽毛</h1><p>31 个场景 · 12 张 CG · 使用游戏立绘与角色图集</p></header><main>${Object.entries(arts).map(([id,a])=>`<figure><img src="${id}.svg?v=summer-cut" loading="lazy" alt="${a.name}"><figcaption>${a.name}<small>${id.startsWith('cg-')?'关键 CG':'故事场景'}</small></figcaption></figure>`).join('')}</main></html>`);
 console.log('故事美术已导出：'+Object.keys(arts).length+' 张场景与插画。');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
