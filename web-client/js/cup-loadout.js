'use strict';
const {cards, tactics, resonance} = require('./cup-cards');

module.exports = function loadoutRules(Y, expedition, legacy, randomFor, shuffle) {
  const evolution=require('./cup-evolution')(Y,cards,randomFor);
  const v5=evolution.current;
  const capacity = 10;
  const current = run => [4,5].includes(run?.rulesVersion) && expedition.current(run);
  const key = id => evolution.cards[id] ? id : id.startsWith('craft:') ? id.slice(6) : id.split(':')[0];
  const spec = id => typeof id==='string' ? evolution.cards[id] || (Object.prototype.hasOwnProperty.call(cards,key(id)) ? cards[key(id)] : undefined) : undefined;
  const tags = id => spec(id)?.tags || [];
  const price = id => spec(id)?.price || 0;
  const inventory = run => [...new Set(run.build.picks.filter(p=>p.round!==9&&!p.lost).map(p=>p.id).filter(id=>price(id)))];
  const spent = deck => Object.keys(deck).reduce((total,id)=>total+price(id),0);
  const size = run => run.format === 'trial' ? 4 : 3;
  const count = (deck,tag) => Object.values(deck).filter(t=>t===tag).length;
  const valid = (run,deck) => {
    const ids = Object.keys(deck), owned = new Set(inventory(run));
    return (v5(run)?ids.length===owned.size:spent(deck)<=capacity) && ids.every(id=>owned.has(id)&&tags(id).includes(deck[id])) &&
      (v5(run)||ids.filter(id=>id.startsWith('craft:')).length<=1);
  };
  // New payoffs can anchor their own build. Keep v4 eligibility unchanged on reload.
  const additions = {
    攻攻:['flash','hawk','nova','redBlade'],变变:['amber','current','aurora'],稳稳:['relayStep','tide','jet'],
    能能:['forkSpark','pulse','zenith'],逆逆:['iceheart','ember','redEcho','rallyMed'],
    攻变:['art:gongdan','amber','hawk'],攻稳:['relayStep','flash'],攻能:['charge','redBlade'],
    攻逆:['redEcho','nova'],变稳:['jet','current'],变能:['forkSpark','aurora'],变逆:['calm','iceheart'],
    稳能:['pulse','tide'],稳逆:['rallyMed','relayStep'],能逆:['ember','zenith']
  };
  const extended=Object.fromEntries(Object.values(tactics).map(t=>[t.id,t.cores.concat(additions[t.id])]));
  const coresFor=(run,t)=>v5(run)?extended[t.id]:t.cores;
  const unlocked = (run,deck) => Object.values(tactics).filter(tactic=>{
    const [a,b]=tactic.schools,cores=coresFor(run,tactic);
    const x=count(deck,a),y=count(deck,b),n=size(run);
    if(a===b ? x<n : Math.min(x,y)<n-2 || x+y<n)return false;
    return Object.entries(deck).some(([id,t])=>(t===a||t===b)&&cores.includes(key(id)));
  }).map(t=>t.id);
  function status(run,deck=run.build.equipped||{},choice=run.build.tactic){
    const moves=unlocked(run,deck);
    const active=moves.includes(choice)?choice:moves[0]||null;
    const counts=Object.fromEntries(expedition.intents.map(t=>[t,count(deck,t)]));
    return {deck,spent:v5(run)?Object.keys(deck).length:spent(deck),moves,active,counts,move:tactics[active],reserve:inventory(run).filter(id=>!deck[id])};
  }
  function save(run,deck,choice){
    if(!valid(run,deck))return false;
    const s=status(run,deck,choice);
    if(choice && choice!==s.active)return false;
    run.build.equipped={...deck};
    run.build.tactic=s.active;
    return true;
  }
  function editable(run){
    return current(run)&&!run.toss?.[run.results.length]&&!Y.Tournament.view(run).rank;
  }
  function change(run,deck,choice){
    if(!editable(run)||!deck||typeof deck!=='object')return false;
    return save(run,deck,choice??status(run,deck).active);
  }
  function direction(run,id){
    const intent=expedition.intentOf(run), deck=run.build.equipped||{};
    return tags(id).slice().sort((a,b)=>score(b)-score(a))[0];
    function score(t){return (unlocked(run,{...deck,[id]:t}).length*10)+(t===intent?4:0)+(count(deck,t)===1?2:0);}
  }
  function receive(run,id){
    if(!price(id))return;
    const next={...run.build.equipped,[id]:direction(run,id)};
    if(valid(run,next))save(run,next,status(run,next).active);
  }
  function restore(run,b){
    if(!current(run))return;
    if(v5(run)){
      const restored={...run.build.equipped};
      for(const id of inventory(run))if(tags(id).includes(b.equipped?.[id]))restored[id]=b.equipped[id];
      save(run,restored,status(run,restored,b.tactic).active);return;
    }
    const deck={};
    if(b.equipped&&typeof b.equipped==='object'){
      for(const id of inventory(run)){
        const tag=b.equipped[id];
        if(tags(id).includes(tag)&&valid(run,{...deck,[id]:tag}))deck[id]=tag;
      }
      save(run,deck,status(run,deck,b.tactic).active);
    }
  }
  function describe(id){
    const c=spec(id), sk=id.split(':')[1];
    if(evolution.cards[id])return {...c,desc:c.effect+c.trade};
    const effect=sk?c.effect.replace('这招','「'+Y.SKILLS[sk].name+'」'):c.effect;
    return {...c,id,icon:sk||legacy[id]?.icon||'spark',effect,desc:effect+c.trade,
      ...(c.kind==='契约'?{benefit:c.effect,cost:c.trade}:{})};
  }
  function synergies(run){
    const s=status(run);
    return expedition.intents.map(id=>{
      const a=expedition.archetypes[id],n=s.counts[id],base={need:2,name:a.short+'共鸣',desc:resonance[id]};
      const active=n>=2;
      return {...a,count:n,level:Number(active),tiers:[base],activeTier:active?base:null,nextNeed:active?null:2};
    });
  }
  // One state per assignment count, core and signature. A dual card cannot feed both sides.
  function route(run,move,pool=inventory(run)){
    const tactic=tactics[move];if(!tactic)return null;
    const [a,b]=tactic.schools,solo=a===b,n=size(run),best=new Map();
    const better=(r,old)=>!old||r.spent<old.spent||r.spent===old.spent&&r.kept>old.kept;
    best.set('',{deck:{},x:0,y:0,core:false,craft:false,spent:0,kept:0});
    for(const id of new Set(pool)){
      const isCraft=id.startsWith('craft:');
      for(const prev of [...best.values()])for(const t of tags(id)){
        if(t!==a&&t!==b||!v5(run)&&prev.craft&&isCraft)continue;
        const x=prev.x+Number(t===a),y=prev.y+Number(t!==a),cost=prev.spent+price(id);
        if(x>(solo?n:2)||y>2||!v5(run)&&cost>capacity||x+y>n)continue;
        const equipped=run.build.equipped?.[id];
        const r={deck:{...prev.deck,[id]:t},x,y,core:prev.core||coresFor(run,tactic).includes(key(id)),
          craft:prev.craft||isCraft,spent:cost,kept:prev.kept+(equipped===t?2:equipped?1:0)};
        const k=[x,y,r.core,r.craft].join('/');
        if(better(r,best.get(k)))best.set(k,r);
      }
    }
    let result=null;
    for(const r of best.values())if(r.core&&r.x+r.y===n&&better(r,result))result=r;
    return result;
  }
  function routes(run,pool=inventory(run)){
    return Object.keys(tactics).filter(id=>route(run,id,pool));
  }
  function preview(run,id,extra){
    // Follow the same ordered auto-equip operations as pick(), including when only the second card fits.
    const trial={...run,build:{...run.build,picks:run.build.picks.slice()}},reserve=[];
    for(const item of [id,extra]){
      if(!price(item))continue;
      trial.build.picks.push({id:item,round:run.results.length});
      receive(trial,item);
      if(!trial.build.equipped[item])reserve.push(item);
    }
    const before=v5(run)?status(run).moves:routes(run),after=v5(run)?status(trial).moves:routes(trial);
    return {dir:trial.build.equipped[id],spent:status(trial).spent,reserve,newMoves:after.filter(k=>!before.includes(k))};
  }
  // Only bind contact upgrades to a skill whose hit reports the owner of the shot.
  const contacts=new Set([
    'yuyue','huichao','fanshe','zipao','pingyi','hongxian','diban','baozi','yueliang','shensuo','xuanpai',
    'dangteng','haomao','yueqiu','qiquan','meida','tingyixia','jibei','yimo','weichui','bianpai',
    'tongqin','gongwei','jiaban','sanbu','yipai','jingmo','liubai','chuanmen','tianan','jiaoyan','fanlun',
  ]);
  // Expiry is only distinguishable from a cancellation for timed preparations and interceptors.
  const timed=new Set(['yueliang','shensuo','xuanpai','yueqiu','haomao','hongxian','gongdan','lingxin','rongzai','feibai','luokuan','meida','shuizhong']);
  function compatible(item){
    const [mod,id]=item.split(':');
    if(mod==='echo')return timed.has(id);
    if(mod==='follow'||mod==='shock')return contacts.has(id);
    return true;
  }
  const requiresSkill=new Set(['battery','sparkDebt','relay','rebound','overdriveHit','shockWave','comboSpark',
    'bloodEngine','skillVortex','gClock','gFlare','gDynamo']);
  function draft(run,n,owned,learn,mods,craft,gold,rolls){
    mods=mods.filter(compatible);
    const trial=run.format==='trial',stage=trial?expedition.room(run,n-1):null;
    const known=Number(!!run.build.starter)+[...owned].filter(id=>id.startsWith('learn:')).length;
    const pool=Object.keys(legacy).filter(id=>!owned.has(id)&&(known||!requiresSkill.has(id))&&(id!=='relay'||known>=2));
    if(v5(run)){
      const skills=[run.build.starter,...[...owned].filter(id=>id.startsWith('learn:')).map(id=>id.slice(6))].filter(Boolean);
      return evolution.draft(run,n,pool.concat(mods),learn,skills,gold,rolls,expedition.intentOf(run,n),tags);
    }
    const ordinary=pool.filter(id=>price(id)===1&&cards[id].kind!=='契约');
    const intent=expedition.intentOf(run,n);
    const counts=Object.fromEntries(expedition.intents.map(t=>[t,[...owned].filter(id=>tags(id).includes(t)).length]));
    const ordering=shuffle(expedition.intents,randomFor(run.seed,181,n));
    const preferred=intent||ordering.sort((a,b)=>counts[b]-counts[a])[0];
    const near=[...owned].filter(id=>price(id)).length>=size(run)-1;
    const theme=stage?.pool;
    const rank=id=>Number(cards[id]?.kind===theme)+Math.max(0,...tags(id).map(t=>(counts[t]===1?4:counts[t]===3?2:0)+(t===preferred?1:0)))+
      (near&&Object.values(tactics).some(t=>t.cores.includes(key(id))&&t.schools.every(s=>counts[s]>=1))?3:0);
    let last=[];
    for(let roll=0;roll<=rolls;roll++){
      const random=randomFor(run.seed,(gold?201:101)+roll,n),hand=[];
      function take(list,sort=false){
        const options=shuffle(list,random).filter(id=>!hand.includes(id)&&!last.includes(id));
        if(sort)options.sort((a,b)=>rank(b)-rank(a));
        if(options.length)hand.push(options[0]);
        return !!options.length;
      }
      if(gold){
        const golds=pool.filter(id=>price(id)===3);
        take(golds.filter(id=>tags(id).includes(preferred)))||take(golds,true);
        take(golds,true);take(golds);
      }else{
        const special=stage?.elite||stage?.boss||!trial&&n===Y.Tournament.view(run).length-1?'珍藏':'契约';
        const tech=(!known||n===1)&&learn.length?learn:stage?.boss&&craft.length?craft:learn.concat(mods);
        const free=ordinary.filter(id=>!tags(id).includes(preferred));
        if(!known||n===1||stage?.boss||stage?.pool==='技能'||random()<.5)
          take(tech)||take(mods)||take(free)||take(ordinary);
        else take(free)||take(ordinary);
        const focus=ordinary.filter(id=>tags(id).includes(preferred));
        const target=trial&&intent&&[1,2,4,5,7,8].includes(n)&&counts[intent]<4?focus:ordinary;
        take(target,n>=2)||take(ordinary,true);
        take(pool.filter(id=>cards[id].kind===special))||take(ordinary);
      }
      last=hand;
    }
    return last;
  }
  return {current,evolution,coresFor,inventory,compatible,capacity,previewDirection:direction,price,tags,spec,key,describe,spent,synergies,valid,status,editable,change,
    receive,restore,route,routes,preview,tactics,resonance,draft,size,unlocked};
};
