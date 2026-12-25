'use strict';
// Self-contained local preview. No server, audio worklet or project paths needed.
const fs=require('node:fs'),path=require('node:path');
const Y=require('../shared-game');
require('../../js/char');
const menu=require('./menu.json');
const names={
  hit:'高远', perfect:'甜区', power:'扣杀', touch:'轻吊 / 发球', kill:'扑球', mishit:'拍框失击', drive:'平抽', brush:'切搓',
  'net-tape':'擦网带',net:'触网',floor:'羽球落地',jump:'跃起',land:'落地',skid:'急停',swing:'挥拍','swing-power':'重挥',
  step:'场馆脚步','step-wood':'木地板','step-deck':'甲板','step-snow':'雪地', whiff:'挥空',reject:'技能不可用',
  'cheer-big':'制胜欢呼',cheer:'精彩球欢呼',applause:'得分掌声',point:'得分','point-lost':'失分',win:'胜利',lose:'落败',
  tired:'力竭',recover:'体力恢复',whistle:'终场哨',ready:'技能就绪',success:'训练达成',blip:'节拍','replay-in':'精彩回放',
  'field-shore':'潮水区域','field-wind':'风场',skill:'通用施法','skill-time':'时间','skill-power':'强攻','skill-flow':'流水',
  'skill-wind':'风向','skill-mirage':'幻影','skill-ice':'冰晶','skill-ink':'墨迹','skill-mechanical':'机械','skill-prism':'棱镜','skill-silk':'丝带',
  'paper-glide':'纸页滑行','office-return':'回位','paper-fold':'折纸',
  ...Object.fromEntries(menu.sounds.map(s=>[s.id==='click'?s.id:'menu-'+s.id,s.notes])),
};
const owners={};
for(const c of Y.CHARS)for(const id of [c.passive,...c.acts])owners[id]=Y.charName(c.id);
const categories=['击球与动作','得分与观众','技能释放','技能触发','场地与通用技能','试炼增益','剧情与表情','菜单','角色发力'];
function info(key,clip){
  const k=key.replace(/-\d+$/,''),num=key.slice(k.length+1);
  const skill=key.replace(/^(cast|accent)-/,'');
  const category=clip.group==='voice'?8:k.startsWith('cast-')?2:k.startsWith('accent-')?3:
    /^(menu-|click)/.test(k)?7:/^(story-|emote-)/.test(k)?6:k.startsWith('cue-')?5:
    clip.group==='skill'||k.startsWith('field-')?4:
    ['impact','motion','court'].includes(clip.group)||['recover','reject','tired'].includes(k)?0:1;
  const [,role,action]=key.split('-');
  const title=clip.group==='voice'?Y.charName(role)+' · '+({drive:'平抽',save:'救球',clear:'高远',jump:'跳杀'}[action]||'重杀'):
    owners[skill]?owners[skill]+' · '+Y.SKILLS[skill].name:(names[k]||k)+(num?' '+num:'');
  return {key,category,title,ms:Math.round(clip.duration*1000),
    src:'data:audio/'+(clip.format==='mp3'?'mpeg':'wav')+';base64,'+fs.readFileSync(clip.file).toString('base64')};
}
module.exports=function audition(output,effects){
  const clips=Object.entries(effects).map(([key,clip])=>info(key,clip)).sort((a,b)=>a.category-b.category);
  const demo=fs.readFileSync(path.join(output,'new-sound-demo.wav')).toString('base64');
  const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>羽跃对决 · 音效试听</title>
  <style>
  *{box-sizing:border-box}body{margin:0 auto;max-width:1060px;padding:24px 18px 70px;background:#0b1923;color:#f6f1df;font:15px/1.6 system-ui,sans-serif}
  h1,h2,p{margin:0}h1{font-size:clamp(23px,5vw,36px);letter-spacing:.03em}h2{margin:26px 0 10px;font-size:18px;color:#ffda82}
  p,small{color:#afc6d0}audio{width:100%;margin:14px 0 0;height:42px}
  nav{position:sticky;top:0;background:#0b1923;padding:14px 0;border-bottom:1px solid #365261;display:flex;flex-wrap:wrap;gap:8px}
  button,select,input{font:inherit;color:inherit;background:#142b38;border:1px solid #34515c;border-radius:7px;padding:9px 12px;text-align:left;min-width:0}
  input{flex:1;min-width:115px}button{cursor:pointer}button:hover,button.active{border-color:#73e6ce;background:#204a51}
  section{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:8px}
  section button{display:flex;flex-direction:column}small{font-size:12px}strong{font-weight:600}strong::before{content:'▶';color:#7de0c6;margin-right:9px;font-size:11px}
  </style><header><h1>羽跃对决 · 音效试听</h1><p>微信小游戏 · ${clips.length} 个音效 · 先听一段对局和菜单，再点选单个音效。</p>
  <audio controls id="demo" src="data:audio/wav;base64,${demo}"></audio>
  <p>0:01 凌风平抽　0:02 沧澜救球　0:03 瑞宝重杀　0:05 苗苗跳杀　0:08 技能　0:13 果哥制胜分　0:16 菜单</p></header>
  <nav><select id="category" aria-label="分类"><option value="">全部分类</option></select><input type="search" id="filter" placeholder="搜索角色、技能或文件名" aria-label="搜索音效"><button id="stop">停止播放</button></nav>
  <main></main><script>
  const clips=${JSON.stringify(clips)},groups=${JSON.stringify(categories)},player=new Audio();
  const demo=document.querySelector('#demo'),select=document.querySelector('#category'),query=document.querySelector('#filter'),list=document.querySelector('main');
  groups.forEach((g,i)=>select.add(new Option(g,i)));
  if(location.hash==='#effort')select.value='8';
  function clear(){player.pause();document.querySelector('button.active')?.classList.remove('active')}
  function stop(){clear();demo.pause()}
  demo.onplay=clear;player.onended=clear;document.querySelector('#stop').onclick=stop;
  function draw(){
    list.replaceChildren();
    const search=query.value.trim().toLowerCase();
    groups.forEach((g,i)=>{
      if(select.value!=='' && +select.value!==i)return;
      const rows=clips.filter(c=>c.category===i && (c.key+' '+c.title).toLowerCase().includes(search));
      if(!rows.length)return;
      const title=document.createElement('h2'),grid=document.createElement('section');
      title.textContent=g+' · '+rows.length;list.append(title,grid);
      rows.forEach(c=>{
        const b=document.createElement('button'),name=document.createElement('strong'),text=document.createElement('small');
        name.textContent=c.title;text.textContent=c.key+'　'+c.ms+' ms';b.append(name,text);
        b.onclick=()=>{stop();b.classList.add('active');player.src=c.src;player.play().catch(clear)};
        grid.append(b);
      });
    });
    if(!list.children.length)list.textContent='没有匹配的音效。';
  }
  select.onchange=query.oninput=draw;draw();
  </script></html>`;
  fs.writeFileSync(path.join(output,'audition.html'),html);
};
