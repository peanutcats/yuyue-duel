'use strict';
// Tactical decisions use public loadouts, visible paths and committed strokes.
// Award guardian bonuses only on confirmed events, never on proposed inputs.
module.exports=function rival(env,run,stage){
  const {Y,m,p,o,s,q,short,long,smash,cue,once,recover}=env;
  const boss=stage?.boss?.pattern,act=stage?.act||0,face=stage?.persona,elite=stage?.elite;
  const memory=[],names={board:'网前空接',attack:'重杀',short:'短吊',long:'后场',drive:'平抽'};
  const read=({rookie:.35,open:.57,masters:.7}[run.series]||.5)+.06*act+(boss?.08:elite?.04:0);
  const tell=(id,label)=>{if(once('rival-'+id))cue(label,'rival','',1);};
  const second=()=>Math.max(...m.score)>=8;
  const thunder=()=>boss==='storm'&&(m.score[0]+m.score[1])%2===0;
  const front=()=>boss==='net'||boss==='duo'&&second();
  const strike=()=>boss==='cannon'||thunder()&&(q.enemyHits||0)<2;
  const visible=()=>!Y.clubHintHidden(m,o.idx)&&!Y.teacherConcealed?.(m,p);
  const carries=id=>p.kit?.act.includes(id);
  const active=id=>m.clubReady(p,id)||m.newcomerEnt(p,id);
  const exposed=()=>Math.abs(p.x+Y.clamp(p.vx*.17,-.85,.85));
  const defences=new Set(['mini','appoint','clone','moon','vineNet','geoPlane','geoNode','board',
    'paperCart','paperStage','paperPuppet','circusGlobe','wind','mouthFlower','circusHoop']);
  function reward(id,label,stam,energy){
    if(!once('guardian-'+id))return;
    if(stam)recover(stam,o);
    if(energy)m.gainEnergy(o,energy);
    cue(label,'rival','',o.idx);
  }
  function guardianReturn(e){
    if(boss==='net'&&q.pattern==='short'&&Math.abs(e.x)<2.3)
      reward('net','封网戒备 · +8体',8,0);
    if(boss==='cannon'&&e.shot==='smash')reward('cannon','重锤蓄压 · +6能',0,6);
    if(boss==='wall'&&q.block){
      if(short(e.shot))reward('wall','钢铁耐力 · +14体',14,0);
      q.block=false;q.blocked=true;
    }
    if(boss==='chase'&&q.behind&&((q.behind==='clear'&&long(e.shot))||(q.behind==='drop'&&short(e.shot)))){
      if(!q.used.has('guardian-chase'))o.slow=0;
      reward('chase','暮光反扑 · 解缓 +7能',0,7);
    }
    q.behind=null;
    if(thunder()&&q.enemyHits<=2)reward('storm'+q.enemyHits,'暴风节拍 · +5体 +4能',5,4);
    if(boss==='mirror'&&q.adapt&&q.adapt===q.pattern)reward('mirror','镜面反制 · +10能',0,10);
  }
  // Look for the opening left by a skill. Evaluate both halves, not simply
  // the number of props (an expired puppet or a decorative spark is harmless).
  function counter(ai,pl,foe){
    if(m.sk.netUp>.2||p.cnt.school?.visit)return 'clear';
    if(p.buff.silkReady>0&&p.cnt.ribbon?.field?.guards>0&&Math.abs(p.x)<2.6)return 'clear';
    const cover=m.ents.filter(e=>e.o===p.idx&&e.t>0&&e.n!==0&&e.x*p.side>0&&
      !(e.cupPaused>m.time)&&defences.has(e.k));
    const pad=active('jibei');
    if(pad?.raised)cover.push(pad);
    if(cover.length){
      const value=depth=>Math.abs(depth-foe)*.55-cover.reduce((n,e)=>
        n+Math.max(0,2.5-Math.abs(depth-e.x*p.side)),0);
      const diff=value(m.halfOf(0)-.85)-value(1.25);
      if(Math.abs(diff)>.48)return diff>0?'clear':'drop';
    }
    // Do not feed high-speed charges to a counter or give a free high
    // contact to a player with an active finisher.
    if(active('rongzai')||active('tongqin')||m.entOf('vineNet',0))return foe>2.6?'drop':'clear';
    if(active('kongjie')||active('jingmo')||active('yimo')||active('gongwei')||p.buff.gold>0){
      if(foe>2.8)return 'drop';
      if(pl.y>=1.7)ai.shotMod=.72;
      return 'clear';
    }
    if(m.clubReady(o,'kuorong')||m.entOf('reel',1))return 'clear';
    if(m.entOf('teacherPlan',1))return foe<3.35?'clear':'drop';
    if(o.buff.silkReady>0&&o.cnt.ribbon?.shots&&Math.abs(pl.x)<2.3)return 'drop';
    if(o.cnt.club?.overload||o.stamina<18)return foe>3.4?'drop':'clear';
    if(pl.band!=='smash'&&(p.cnt.club?.overload||p.slow>0||p.stamina<25))return foe>3.25?'drop':'clear';
    // Equipped but not yet used: make a softer prediction than for visible
    // fields. Don't keep lifting to a high-point specialist or feeding a net kit.
    if(carries('jiewang')||carries('dixia')||carries('chuanmen')){
      if(foe<3.1)return 'clear';
    }
    if((carries('yimo')||carries('kongjie')||carries('jindou')||carries('jibei'))&&foe>4)return 'drop';
  }
  function hoop(ai){
    const board=m.clubReady?.(p,'gongdan');
    if(!board||board.warm>0||!board.n||!visible())return;
    if(q.observed!==board){q.observed=board;q.readyAt=m.time+ai.L.react;}
    if(m.time>=q.readyAt)return board;
  }
  function avoids(board,pl){
    const env=m.physEnv();
    // Test both arc families, including descent before the intended landing.
    function score(deep){
      const target=deep?5.6:1.45,angle=deep?(pl.y<1.7?60:50):7;
      const [vx,vy]=m.launchFrom(pl.x,pl.y,o.dir,angle,target,deep?1.6:.14,env);
      const path=Y.simulate(pl.x,pl.y,vx,vy,6,true,false,env);
      if(path.netHit||path.landX*p.side<=0||Math.abs(path.landX)>m.halfOf(0))return -20;
      let clearance=9,prev=pl.y;
      for(const v of path.pts){
        if(v.x*p.side>.1&&v.y<prev&&v.t<board.t)clearance=Math.min(clearance,Math.hypot(v.x-board.x,(v.y-board.y)*.7)-board.radius);
        prev=v.y;
      }
      return Math.abs(Math.abs(p.x)-target)+Math.min(1,clearance)-(clearance<0?9:0);
    }
    return score(true)>score(false)?'clear':'drop';
  }
  const context={...env,visible};
  const study=run.series==='masters'?require('./cup-rival-learning')(context,tell):null;
  const aiPlan={
    ...require('./cup-rival-footwork')(context,stage,read,tell),
    ...require('./cup-rival-skills')(context,stage,tell),
    memory,
    event(e){
      study?.event(e);
      if(e.type==='serveReady'){
        const habit=memory.find(x=>x&&memory.filter(y=>y===x).length>=2);
        if(habit&&(study||boss==='mirror'||act===2||elite||habit==='board'||act===1&&m.random()<read)){
          q.adapt=habit;
          if(!study||boss==='mirror'||habit==='board')tell('read','预判 · '+names[habit]);
        }
        if(thunder())tell('storm','雷霆快攻 · 两拍');
      }
      if(e.type==='skill'&&e.p===0&&e.id==='gongdan'){
        q.observed=m.clubReady(p,'gongdan');q.readyAt=m.time+(aiPlan.react||.25);
      }
      if(boss==='tech'&&e.type==='skill'&&e.p===1&&e.paid>0){
        q.launched=true;
        const n=Math.min(8,e.paid);
        reward('tech','过载电路 · +'+n+'能',0,n);
      }
      if(e.type==='hit'){
        if(e.device&&e.p===0&&e.skill==='gongdan')q.lob=Math.abs(e.x)<2.3;
        if(e.device){q.pattern=null;q.block=false;q.behind=null;}
        if(e.device||e.serve||e.isServe)return;
        if(e.p===1){
          q.enemyHits=(q.enemyHits||0)+1;
          if(boss)guardianReturn(e);
          if(thunder()&&q.enemyHits===2)tell('rest','快攻结束 · 回中');
        }else{
          q.pattern=q.lob&&smash(e.shot)?'board':short(e.shot)?'short':long(e.shot)?'long':smash(e.shot)?'attack':'drive';
          q.lob=false;
          q.pressNet=front()&&short(e.shot);
          if(q.pressNet)tell('net','封网 · 留意后场');
          if(boss==='wall'&&smash(e.shot)&&Math.abs(o.x)>2.3&&Math.abs(o.x)<4.4&&!q.blocked){
            q.block=true;tell('wall','稳守 · 挡杀放短');
          }
        }
      }
      if(e.type==='point'){
        const winner=e.winner===0&&(!study||e.kind!=='error'&&q.lastHand===p.idx);
        memory.push(winner?q.pattern||null:null);
        if(memory.length>3)memory.shift();
      }
    },
    observe(ai){
      aiPlan.react=ai.L.react;
      if(!['serve','rally'].includes(m.phase))return;
      study?.observe(ai);
      const b=hoop(ai);
      if(b&&q.adapt==='board')tell('hoop','防空接 · 留意后场');
      if(!visible()||s.selfToss===p.idx||s.ctl)return;
      if(boss==='chase'&&m.phase==='rally'&&s.lastHitter===0&&Math.abs(p.vx)>2.3&&q.chaseVer!==s.ver){
        q.chaseVer=s.ver;q.chase=p.vx*p.dir>0?'clear':'drop';tell('chase',q.chase==='clear'?'追身 · 压后':'追身 · 偷前');
      }
      if(boss==='wall'&&q.block&&s.lastHitter===1){q.block=false;q.blocked=true;}
      if(boss==='cannon'&&s.live&&s.lastHitter===0&&Math.abs(o.x)>3.55&&s.y>2.3)tell('slam','架拍 · 防跳杀');
    },
    serve(ai){
      const board=hoop(ai);
      if(board&&m.random()<Math.min(.92,read+(q.adapt?.15:0)))return Math.abs(board.x)<3.2?'clear':'drop';
      if(study&&visible()){
        const change=study.reply(true,false,exposed());
        if(change)return change;
      }
      if(m.random()>.8)return;
      if(front()||face==='net'&&!boss)return 'drop';
      if(boss==='duo'||strike()||face==='length'&&!boss)return 'clear';
    },
    jump(ai,base){
      if(smash(s.shot)||Math.abs(s.vx)>14||o.stamina<18||o.buff.prismThorns>0)return false;
      const board=hoop(ai);
      if(board&&Math.abs(board.x)<2.4&&m.random()<read)return false;
      if(boss==='wall'&&q.block)return false;
      if(study&&q.human?.alternations>=3&&o.stamina<65)return false;
      if(study&&q.human?.kind==='long'&&q.human.streak>=3){
        const deep=m.pred&&!m.pred.hidden&&o.side*m.pred.landX>5;
        return o.stamina>(deep?52:32);
      }
      if(strike()||!boss&&face==='power')return o.stamina>22&&m.random()<.92;
      if(m.rally>=10&&o.stamina>28&&m.random()<read)return true;
      if(visible()&&m.pred?.apex>=3&&o.stamina>30&&(p.slow>0||exposed()<2.3||p.stamina<26))
        return base||m.random()<read;
      return base;
    },
    receiveDepth(){return study?study.position(2.9):2.9;},
    home(h){
      if(study&&q.expect&&visible())return study.position(h);
      if(q.adapt&&(!study||q.adapt==='board')&&m.random()<(boss==='mirror'?.94:read))return ({board:3.15,attack:3.25,short:1.85,long:4.7,drive:3.1})[q.adapt];
      if(visible()&&(active('jingmo')||active('kongjie')||p.buff.gold>0||m.entOf('teacherPlan',0)))return 3.15;
      if(o.kit?.act.includes('chuanmen')&&o.energy>=Y.skillEnergyCost(o,'chuanmen')&&short(o.lastShot))return 2.35;
      if(m.newcomerEnt(o,'jibei')?.raised)return Math.abs(m.newcomerEnt(o,'jibei').x);
      if(front())return q.pressNet?1.5:1.95;
      if(boss==='wall')return q.enemyHits>=4?1.85:3.25;
      if(boss==='duo'||boss==='cannon')return 4.45;
      if(thunder())return q.enemyHits>=2?3.25:2.35;
      if(!boss&&face==='net')return 2.1;
      if(!boss&&face==='length')return 4.15;
      return h;
    },
    shot(ai,pl){
      if(pl.leave||pl.band==='none'||!visible())return;
      const b=hoop(ai),first=!q.enemyHits,foe=exposed();
      const kill=Math.abs(pl.x)<=1.9&&pl.y>=1.78;
      const canHit=(kill||pl.y>=2)&&o.stamina>=Y.C.SMASH_COST*m.costMul(o,false)*(!o.onGround?1:.35);
      if(b&&m.random()<Math.min(.95,read+(q.adapt==='board'?.24:0))){
        const btn=avoids(b,pl);
        tell('around',btn==='clear'?'绕板 · 挑深':'绕板 · 放短');
        return btn;
      }
      if(boss==='wall'&&q.block)return 'drop';
      if(boss==='chase'&&q.chaseVer===s.ver){q.behind=q.chase;return q.chase;}
      if(s.selfToss===o.idx&&canHit)return 'smash';
      if(study&&!b&&s.selfToss!==o.idx&&!(kill&&canHit)&&m.sk.netUp<=.2){
        // Repeated rear-court half-smashes can leave us too tired to jump
        // when a short lift finally arrives. Build that opening instead.
        const saveJump=q.human?.kind==='long'&&q.human.streak>=5&&Math.abs(pl.x)>4;
        const conserve=o.onGround&&(saveJump||q.readBall?.commit&&o.stamina<32);
        const change=study.reply(false,canHit&&!conserve,foe);
        if(change){
          if(change==='clear'){
            if(pl.y>=1.7&&foe<3.1&&q.repeatLoss!=='short')ai.shotMod=.72;
            if(pl.y>=1)pl.aim={x:0,y:.5};
          }else if(change==='smash'){
            ai.shotMod=foe<3.4?-.75:.75;
            pl.aim={x:0,y:foe<3.4?.46:-.4};
          }else if(pl.y>1.65&&Math.abs(pl.x)>4.1){
            if(q.human?.streak>=3)pl.aim={x:0,y:.32};
            else ai.shotMod=.72;
          }
          return change;
        }
      }
      // Break long, settled rallies by committing to a corner or taking
      // a loose high ball. Running the same pattern gives away the open end.
      if(m.rally>=10&&m.random()<Math.min(.85,.25+(m.rally-10)*.04)){
        const deep=foe<3.35;
        if(canHit&&(kill||pl.band==='smash'||o.stamina>30&&Math.abs(foe-3.35)>1.25)){
          ai.shotMod=deep?-.75:.75;
          return 'smash';
        }
        pl.aim={x:0,y:deep?.5:-.65};
        return deep?'clear':'drop';
      }
      if(m.random()<read){
        const answer=counter(ai,pl,foe);
        if(answer)return answer;
      }
      if(canHit&&(strike()||kill&&(front()||m.random()<read)||
          pl.band==='smash'&&(foe<2.6||foe>4.2||!p.onGround||p.slow>0||p.stamina<32))){
        if(!kill)ai.shotMod=foe<3.4?-.75:.75;
        return 'smash';
      }
      if(smash(s.shot)&&pl.band==='low')return foe<2.9?'clear':'drop';
      if(Math.abs(p.vx)>2.2&&m.random()<read){
        const deep=p.vx*p.dir>0;
        pl.aim={x:0,y:deep?.45:-.45};
        return deep?'clear':'drop';
      }
      if(m.random()>(boss?.75:elite?.7:.55))return;
      if(front())return foe>3||first?'drop':'clear';
      if(boss==='duo')return foe>4.3?'drop':'clear';
      if(boss==='cannon')return 'clear';
      if(boss==='wall'){
        if(q.enemyHits>=4){tell('open','离开中场 · 后场空当');return canHit?'smash':'drop';}
        return foe<3?'clear':'drop';
      }
      if(boss==='storm')return thunder()&&q.enemyHits<2?'drop':'clear';
      if(boss==='mirror'&&q.adapt)return foe<3?'clear':'drop';
      if(q.adapt==='board'&&foe<2.6)return 'clear';
      if(face==='net')return canHit&&Math.abs(pl.x)<2?'smash':first||foe>3.3?'drop':'clear';
      if(face==='length')return foe>4.5?'drop':'clear';
      if(face==='power')return canHit?'smash':'clear';
      if(face==='counter'&&smash(s.shot))return 'drop';
      if(face==='switch')return long(o.lastShot)?'drop':'clear';
      if(face==='trap')return foe>3.4?'drop':'clear';
    }
  };
  return aiPlan;
};
