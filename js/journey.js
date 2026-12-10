/* Native 2D learning and collection save schema. Loaded on the account server too;
 * progression is awarded only by explicitly registered native 2D sessions. */
(function(G){
 'use strict';const Y=G.YY,C=Y.AIChallenge;
 const LESSONS=['move','serve','shots','return','timing','stamina','energy','footwork','placement','rallyPlan','spatial'];
 const legacyLessons=['receive','clear','drop','net','drive','kill','smash','aim','tactics','skills'];
 const GROUPS=[{id:'first',name:'初羽启程',color:'#7edbb3',icon:'racket'},{id:'touch',name:'球路手札',color:'#76cde4',icon:'target'},{id:'explore',name:'球馆足迹',color:'#d7b8f1',icon:'map'},{id:'rival',name:'挑战印记',color:'#ffb978',icon:'bolt'},{id:'hero',name:'球友纪念',color:'#f1ce7e',icon:'shirt'}];
 const BADGES=[
  ['first-step','first','第一步','完成移动与回位课','move',1,'羽坛新芽'],
  ['first-rally','first','接住这一球','完成发球与接球两课','core',2,'初羽上场'],
  ['graduate','first','基础毕业','完成全部球场指导课','lessons',LESSONS.length,'球馆新星'],
  ['try-skill','first','试招成功','在角色课堂完成一个技能的施放与回球','workshops',1,'见招识羽'],
  ['first-game','first','打完就有收获','完成一场 2D 人机比赛，输赢均可','games',1,null],
  ['long-short','touch','长短有章','同场成功回出高远和短球各 2 次','patterns',1,'长短调度师'],
  ['net-point','touch','网前一寸','用搓、放、挡网球赢下一分','netPoints',1,'网前巧手'],
  ['air-point','touch','凌空落羽','用真正的跳杀赢下一分','smashPoints',1,'凌空一击'],
  ['rally-eight','touch','八拍不慌','完成一段至少 8 拍的回合','rally',8,'稳稳接住'],
  ['rally-sixteen','touch','来回之间','完成一段至少 16 拍的回合','rally',16,'回合编织者'],
  ['skill-follow','touch','有招有接','同场施放技能后亲手合法回球 3 次','linked',3,'连携初成'],
  ['two-skills','touch','双招协奏','同场使用两种主动技能并成功回球','dual',1,'双招合拍'],
  ['three-friends','explore','三种球风','用 3 名不同角色完成比赛','heroes',3,null],
  ['eight-friends','explore','球友满座','用 8 名不同角色完成比赛','heroes',8,'球馆交游录'],
  ['five-rivals','explore','初识百家','击败 5 名不同角色','rivals',5,null],
  ['all-rivals','explore','群英留影','击败 21 名不同角色，难度不限','rivals',21,'百家过招'],
  ['three-courts','explore','换个球馆','在 3 个场馆完成比赛','venues',3,'行走的球拍'],
  ['six-workshops','explore','招式拾遗','完成 6 个不同技能的角色课堂','workshops',6,'招式收藏家'],
  ['easy-win','rival','热身开张','赢下一场简单难度比赛','easyWins',1,null],
  ['normal-win','rival','切磋有成','赢下一场普通难度比赛','normalWins',1,'从容切磋'],
  ['hard-win','rival','破局时刻','赢下一场困难难度比赛','hardWins',1,'破局者'],
  ['nightmare-win','rival','夜幕初胜','赢下一场噩梦难度比赛','nightmareWins',1,'夜幕行者'],
  ['comeback','rival','逆风翻盘','曾落后至少 3 分，最终赢下比赛','comebacks',1,'逆风有我'],
  ['clean-win','rival','干净一局','至少亲手回球 8 次，零失误获胜','cleanWins',1,'一拍不苟'],
  ['cup-rookie','rival','街区首冠','在街区新秀杯夺冠','cup-rookie',1,'街区冠军'],
  ['cup-open','rival','城市之巅','在城市公开赛夺冠','cup-open',1,'城市冠军'],
  ['cup-masters','rival','大师金杯','在羽冠大师赛夺冠','cup-masters',1,'羽冠大师'],
  ['cup-formats','rival','全赛制冠军','在三种不同赛制中各夺冠一次','cup-formats',3,'全能杯王'],
 ].map(([id,group,name,desc,metric,need,title])=>({id,group,name,desc,metric,need,title}));
 const KEYS=['games','patterns','netPoints','smashPoints','rally','linked','dual','easyWins','normalWins','hardWins','nightmareWins','comebacks','cleanWins'];
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),count=n=>Number.isSafeInteger(n)&&n>=0?Math.min(n,999999):0;
 const blank=()=>({v:1,lessons:{},workshops:{},stats:{},heroes:{},rivals:[],venues:[],unlocked:{},equipped:null,tracked:null});
 function catalog(){return [...BADGES,...(Y.CHARS||[]).map(c=>({id:'hero-'+c.id,group:'hero',name:(Y.LOOKS?Y.charName(c.id):c.id)+' · 球友印',desc:'使用'+(Y.LOOKS?Y.charName(c.id):c.id)+'完成一场比赛，亲手合法回球至少 5 次并使用技能',metric:'seal',hero:c.id,need:1,title:null}))];}
 function clean(raw){
  const d=blank(),r=raw&&typeof raw==='object'?raw:{};
  for(const id of [...LESSONS,...legacyLessons])if(Number.isSafeInteger(r.lessons?.[id])&&r.lessons[id]>0)d.lessons[id]=r.lessons[id];
  for(const c of Y.CHARS||[])for(const id of c.acts)if(Number.isSafeInteger(r.workshops?.[id])&&r.workshops[id]>0)d.workshops[id]=r.workshops[id];
  for(const k of KEYS)d.stats[k]=count(r.stats?.[k]);
  for(const c of Y.CHARS||[])if(r.heroes?.[c.id])d.heroes[c.id]={games:count(r.heroes[c.id].games),seal:r.heroes[c.id].seal===true};
  d.rivals=(Y.CHARS||[]).filter(c=>Array.isArray(r.rivals)&&r.rivals.includes(c.id)).map(c=>c.id);
  d.venues=(Y.MATCH_VENUES||[]).filter(id=>Array.isArray(r.venues)&&r.venues.includes(id));
  const ids=catalog();for(const b of ids)if(Number.isSafeInteger(r.unlocked?.[b.id])&&r.unlocked[b.id]>0)d.unlocked[b.id]=r.unlocked[b.id];
  d.equipped=ids.some(b=>b.title&&b.id===r.equipped&&own(d.unlocked,b.id))?r.equipped:null;
  d.tracked=ids.some(b=>b.id===r.tracked)?r.tracked:null;return d;
 }
 function metric(d,b){switch(b.metric){case'move':return d.lessons.move?1:0;case'lessons':return LESSONS.filter(id=>d.lessons[id]).length;case'core':return Number(!!d.lessons.serve)+Number(!!(d.lessons.shots||d.lessons.receive));case'workshops':return Object.keys(d.workshops).length;case'heroes':return Object.values(d.heroes).filter(h=>h.games>0).length;case'rivals':return d.rivals.length;case'venues':return d.venues.length;case'seal':return d.heroes[b.hero]?.seal?1:0;default:return d.stats[b.metric]||0;}}
 function reward(d){const fresh=[];for(const b of catalog())if(!own(d.unlocked,b.id)&&metric(d,b)>=b.need){d.unlocked[b.id]=Date.now();fresh.push(b);}return fresh;}
 const sessions=new WeakMap();
 Y.Journey={lessons:LESSONS,groups:GROUPS,catalog,clean,blank,
  syncCups(d,records) {
   const formats=new Set(), fresh=[];
   for(const [id,r] of Object.entries(records)){
    const wins=Object.entries(r.crowns).filter(([,n])=>n>0);
    d.stats['cup-'+id]=wins.reduce((sum,[,n])=>sum+n,0);for(const [f] of wins)formats.add(f);
   }
   d.stats['cup-formats']=formats.size;
   for(const b of BADGES.filter(b=>b.metric.startsWith('cup-'))){
    if(metric(d,b)>=b.need && !own(d.unlocked,b.id)){d.unlocked[b.id]=Date.now();fresh.push(b);}
   }
   return fresh;
  },
  get data(){return Y.Profile.d.aiChallenges.journey||(Y.Profile.d.aiChallenges.journey=blank());},
  has(id){return own(this.data.unlocked,id);},progress(b){return{current:Math.min(b.need,metric(this.data,b)),total:b.need};},
  badge(id){return catalog().find(b=>b.id===id);},title(id){const b=catalog().find(b=>'journey-'+b.id===id&&b.title);if(!b)return null;return{id,name:b.title,color:GROUPS.find(g=>g.id===b.group).color,legend:b.group==='rival',rank:50,journey:b.id};},
  finishLesson(id){if(!LESSONS.includes(id))return[];this.data.lessons[id] ||= Date.now();const fresh=reward(this.data);Y.Profile.save();return fresh;},
  finishWorkshop(id){if(!(Y.CHARS||[]).some(c=>c.acts.includes(id)))return[];this.data.workshops[id] ||= Date.now();const fresh=reward(this.data);Y.Profile.save();return fresh;},
  track(id){if(id!==null&&!this.badge(id))return false;this.data.tracked=id;Y.Profile.save();return true;},
  begin(m,{hero,rival,level,venue}){if(m.courtMode==='3d'||m.practice||!Y.CHARS.some(c=>c.id===hero)||!Y.CHARS.some(c=>c.id===rival))return;sessions.set(m,{hero,rival,level,venue,hits:0,long:0,short:0,linked:0,skills:new Set(),netPoints:0,smashPoints:0,rally:0,behind:0,last:null,skillAt:-99,linkedAt:-99,result:null});},
  event(m,e){const r=sessions.get(m);if(!r||r.result)return;
   if(e.type==='skill'&&e.p===0){r.skills.add(e.id);r.skillAt=m.time;}
   const confirm=()=>{if(!r.crossed)return;const hit=r.crossed;r.hits++;if(['clear','lift','flatclear','push'].includes(hit.shot))r.long++;if(['drop','net','tumble','slice','block'].includes(hit.shot))r.short++;if(hit.linked){r.linked++;r.linkedAt=hit.skillAt;}r.lastShot=hit.shot;r.crossed=null;};
   if(e.type==='hit'&&e.p===1&&!e.feed&&!e.dirty)confirm();
   if(e.type==='hit'&&e.p===0&&!e.feed&&!e.device&&!e.serve&&!e.dirty&&m.shuttle.cloneBy!==0)r.last={shot:e.shot,hit:m.hitCount,linked:m.time-r.skillAt<=5&&r.linkedAt!==r.skillAt,skillAt:r.skillAt};
   if(r.last&&m.shuttle.lastHitter===0&&m.shuttle.crossedNet&&!m.shuttle.netHit){r.crossed=r.last;r.last=null;}
   if(e.type==='point'){r.rally=Math.max(r.rally,e.rally||0);r.behind=Math.max(r.behind,m.score[1]-m.score[0]);if(e.inB&&!m.shuttle.netHit&&m.shuttle.lastHitter===0)confirm();if(e.winner===0&&e.kind==='winner'&&m.shuttle.lastHitter===0){if(['net','tumble','block'].includes(r.lastShot))r.netPoints++;if(r.lastShot==='smash')r.smashPoints++;}r.lastShot=null;r.last=null;r.crossed=null;}
  },
  finish(m,result){const r=sessions.get(m);if(!r||!result)return null;if(r.result)return r.result;
   const d=this.data,s=d.stats,add=(k,n=1)=>s[k]=Math.min(999999,(s[k]||0)+n);add('games');
   const h=d.heroes[r.hero]||(d.heroes[r.hero]={games:0,seal:false});h.games=Math.min(999999,h.games+1);if(r.hits>=5&&r.skills.size)h.seal=true;
   if(r.venue&&Y.MATCH_VENUES.includes(r.venue)&&!d.venues.includes(r.venue))d.venues.push(r.venue);
   if(r.long>=2&&r.short>=2)add('patterns');add('netPoints',r.netPoints);add('smashPoints',r.smashPoints);s.rally=Math.max(s.rally||0,r.rally);s.linked=Math.max(s.linked||0,r.linked);if(r.skills.size>=2&&r.hits>=1)add('dual');
   if(result.won){add(r.level+'Wins');if(!d.rivals.includes(r.rival))d.rivals.push(r.rival);if(r.behind>=3)add('comebacks');if(r.hits>=8&&!m.stats[0].errors)add('cleanWins');}
   const fresh=reward(d);r.result={fresh,won:result.won,hits:r.hits,tracked:d.tracked};Y.Profile.save();return r.result;
  },
 };
 const old={};for(const k of['empty','clean','title','has','equipped','equip'])old[k]=C[k];
 C.empty=()=>({...old.empty(),journey:blank()});
 C.clean=raw=>({...old.clean(raw),journey:clean(raw?.journey)});
 C.title=id=>Y.Journey.title(id)||old.title(id);
 C.has=id=>{const t=Y.Journey.title(id);return t?Y.Journey.has(t.journey):old.has.call(C,id);};
 C.equipped=()=>{const id=Y.Journey.data.equipped;return id&&Y.Journey.has(id)?Y.Journey.title('journey-'+id):old.equipped.call(C);};
 C.equip=id=>{const t=Y.Journey.title(id);if(t){if(!Y.Journey.has(t.journey))return false;Y.Journey.data.equipped=t.journey;C.data.equipped=null;Y.Profile.save();return true;}if(id===null||old.has.call(C,id)){Y.Journey.data.equipped=null;return old.equip.call(C,id);}return false;};
 const oldId=Y.titleId;Y.titleId=id=>Y.Journey.title(id)?id:oldId(id);Y.titleIds=ids=>[0,1].map(i=>Y.titleId(ids?.[i]));
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
