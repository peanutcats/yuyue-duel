'use strict';

// One notebook per master match. Keep actual contacts (including the AI's
// replies), never proposed shots, inputs or future trajectories. q is cleared
// on serveReady, so only the bounded samples below cross point boundaries.
module.exports=function learning({Y,m,p,o,s,q,short,long,smash,visible},tell){
  const labels={short:'短球',long:'高远',attack:'扣杀',drive:'平抽'};
  const home={short:1.95,long:4.7,attack:3.15,drive:3.08};
  const human=[],results=[];
  let point=0;
  const family=t=>t==='sserve'||short(t)?'short':t==='lserve'||long(t)?'long':smash(t)?'attack':'drive';
  function context(){
    return {prev:q.human?.kind,before:q.human?.prev,feed:q.feed?.kind,served:q.feed?.serve,
      skill:q.setup?.id};
  }
  // Prefer a repeated specific sequence over a general tendency. Recency
  // within the same sequence matters even in a single long rally.
  function predict(serving=false){
    const c=context();
    const tests=serving?[()=>true]:[
      q.setup?.read&& (r=>r.skill===c.skill),
      c.before&&c.feed&& (r=>r.prev===c.prev&&r.before===c.before&&r.feed===c.feed),
      c.prev&&c.feed&& (r=>r.prev===c.prev&&r.feed===c.feed),
      c.before&& (r=>r.prev===c.prev&&r.before===c.before),
      c.feed&& (r=>r.feed===c.feed&&r.served===c.served),
      c.prev&& (r=>r.prev===c.prev),
      r=>r.won||r.pressure
    ];
    for(const matches of tests){
      if(!matches)continue;
      const votes={},depths={};
      let total=0,n=0,latest;
      for(let i=human.length-1;i>=0&&n<6;i--){
        const r=human[i],age=point-r.point;
        if(age>6)break;
        if(r.serve!==serving||!matches(r))continue;
        if(!n)latest=r.kind;
        const weight=(r.won?1.8:r.pressure?1.35:1)*.8**age*.7**n;
        n++;
        votes[r.kind]=(votes[r.kind]||0)+weight;
        depths[r.kind]=(depths[r.kind]||0)+weight*r.depth;
        total+=weight;
      }
      if(n<2)continue;
      const share=votes[latest]/total;
      // A conflicting recent stroke cancels the old read immediately.
      // Do not fall through to a broader guess that contradicts it.
      if(share<.64||votes[latest]<1.05)return null;
      const confidence=Math.min(.9,(votes[latest]-.45)*.46)*share;
      return {kind:latest,depth:depths[latest]/votes[latest],confidence};
    }
    return null;
  }
  function anticipate(serve=false){
    q.expect=predict(serve);
    // Occasional high interceptions are easy to miss in a stream of lifts.
    // Learn from repeated attempts within a rally as well as point winners.
    // Wait for a reachable high ball before committing to the interception.
    q.guardNet=!serve&&(results.filter(r=>point-r.point<=4&&r.netKill).length>=2||
      human.slice(-12).filter(r=>point-r.point<=2&&r.netKill).length>=2);
    if(q.guardNet&&q.expect?.kind==='long')q.expect.depth=Math.min(3.6,q.expect.depth);
    const plan=q.expect;
    // Two consecutive losses to the same finish justify committing earlier,
    // but only if the current sequence also points to that finish.
    if(!serve&&plan&&plan.kind===q.repeatLoss){
      plan.commit=true;
      plan.confidence=Math.min(.95,plan.confidence+.16);
    }
    if(plan?.confidence>=.58){
      const cue=serve?'接发':q.setup?Y.SKILLS[q.setup.id]?.short:q.human?labels[q.human.kind]+'后':'回位';
      tell('adjust',(cue||'预判')+'防'+labels[plan.kind]);
    }
  }
  function event(e){
    if(e.type==='serveReady'){
      const last=results[results.length-1],prior=results[results.length-2];
      if(last?.point===point-1&&prior?.point===point-2&&last.threat&&last.threat===prior.threat)
        q.repeatLoss=last.threat;
      if((e.server??m.server)===p.idx)anticipate(true);
      return;
    }
    if(e.type==='point'){
      const won=e.kind!=='error'&&e.winner===q.lastHand;
      if(won&&e.winner===p.idx&&q.human){
        const hit=q.human;
        hit.won=true;
        // Use the actual landing to tune depth, especially for directed
        // smashes. A point won on our own error is not a successful pattern.
        if(Number.isFinite(e.x)&&e.x*o.side>0){
          const depth=Math.abs(e.x);
          hit.depth=hit.kind==='attack'?Y.clamp(2.45+.2*depth,2.8,3.65):
            Y.clamp(depth+.45,hit.depth-.55,hit.depth+.55);
        }
      }
      // Keep the last decisive exchange separately. A 100-shot rally
      // should not erase the lesson from the previous point.
      if(q.feed&&q.lastHand!=null){
        const fault=e.kind==='error'&&e.winner===p.idx&&q.lastHand===o.idx;
        if(fault&&q.human)q.human.pressure=true;
        results.push({...q.feed,point,fault,success:e.winner===o.idx,
          threat:e.winner===p.idx?q.human?.kind:null,
          netKill:won&&e.winner===p.idx&&q.human.netKill,
          finish:won&&e.winner===p.idx?q.human.kind:null});
        if(results.length>6)results.shift();
      }
      point++;
      return;
    }
    if(e.type==='skill'&&e.p===p.idx&&visible()&&Y.SKILLS[e.id]&&!Y.SKILLS[e.id].stealth){
      q.setup={id:e.id,seen:m.time};
      return;
    }
    if(e.type!=='hit')return;
    q.readBall=null;
    q.guardNet=false;
    if(e.device||!visible()){
      q.lastHand=null;
      // An actual self-pass preserves the preceding exchange. Autonomous
      // returns break the chain and cannot earn credit for a manual stroke.
      if(e.device&&e.p===p.idx&&visible()&&(s.assistSetup===p.idx||e.skill==='gongdan')){
        if(e.skill&&!Y.SKILLS[e.skill]?.stealth)q.setup={id:e.skill,seen:m.time};
      }else q.human=q.feed=q.expect=q.setup=null;
      return;
    }
    const serve=!!(e.serve||e.isServe),kind=family(e.shot);
    q.lastHand=e.p;
    if(e.p===o.idx){
      q.feed={kind,serve,prev:q.human?.kind};
      anticipate();
    }else{
      const prev=q.human;
      const alternating=prev&&!serve&&((prev.kind==='long'&&kind==='short')||(prev.kind==='short'&&kind==='long'));
      const hit={...context(),point,serve,kind,depth:home[kind],netKill:e.shot==='kill',
        streak:kind===prev?.kind?prev.streak+1:1,alternations:alternating?prev.alternations+1:0};
      if(q.expect?.kind===kind)q.readBall=q.expect;
      q.human=hit;
      human.push(hit);
      if(human.length>48)human.shift();
      q.expect=q.setup=null;
    }
  }
  function observe(ai){
    if(q.expect?.commit&&s.live&&s.lastHitter===o.idx&&s.selfToss!==o.idx&&visible()){
      ai.homeAt=Math.min(ai.homeAt,m.time+.025);
    }
    if(q.guardNet&&s.live&&!s.ctl&&s.lastHitter===o.idx&&visible()&&s.crossedNet&&s.y>=1.78&&
       Math.abs(s.x)<2&&Math.abs(p.x-s.x)<1.5){
      q.guardNet=false;
      q.expect={kind:'attack',depth:3.05,confidence:.8};
      ai.homeD=position(ai.homeD);
      tell('adjust','守中 · 防抢扑');
    }
    // A visible device setup can change the read after our own stroke.
    const setup=q.setup;
    if(!setup||setup.read||!visible()||m.time<setup.seen+ai.L.react)return;
    setup.read=true;
    if(m.phase!=='rally'||s.lastHitter===p.idx&&s.selfToss!==p.idx)return;
    anticipate();
    if(q.expect&&s.lastHitter===o.idx)ai.homeD=position(ai.homeD);
  }
  function position(base){
    const plan=q.expect;
    if(!plan)return base;
    return Y.lerp(base,plan.depth,plan.confidence);
  }
  // Compare different replies to the same situation. Only the immediate
  // preceding feed gets blamed for a winner, never every stroke of a rally.
  function reply(serve,canHit,foe){
    let options=canHit?['short','long','attack']:['short','long'];
    const scores={short:0,long:0,attack:0,drive:0};
    let worst=0,best=0,smashRisk=0;
    for(let i=results.length-1;i>=0;i--){
      const r=results[i],age=point-r.point;
      if(age>6)break;
      if(r.serve!==serve)continue;
      const similarity=serve||r.prev===q.human?.kind?1:.3;
      const weight=similarity*.81**age;
      scores[r.kind]+=weight*(r.success?1.3:r.fault?-1.3:-1.6);
      if(r.finish==='attack'||r.fault&&r.prev==='attack')smashRisk+=weight;
    }
    for(const kind of options){
      worst=Math.min(worst,scores[kind]);
      best=Math.max(best,scores[kind]);
    }
    if(serve)worst=Math.min(worst,scores.drive);
    // During a long rally exploit a predictable return even before the
    // first point ends. Mix lengths to keep making the player turn.
    const alternate=!serve&&q.human?.alternations>=3;
    const deep=!serve&&q.human?.kind==='long'&&q.human.streak>=3;
    const repeat=alternate||deep||!serve&&q.readBall?.confidence>=.68;
    if(worst>-.8&&best<1.55&&!repeat)return;
    // A second punish forces a change. After one, occasionally keep the
    // original tactic. Repeated successful replies remain worth mixing in.
    if(!alternate&&!deep&&worst>-1.55&&m.random()>(repeat?.78:worst<-.8?.52:.38))return;
    if(worst<=-1.55){
      const safer=options.filter(k=>scores[k]>worst+.25);
      if(safer.length)options=safer;
    }
    if(repeat){
      if(q.human.kind==='attack')scores.short-=1.2;
      if(q.human.kind==='short')scores.long+=.55;
      if(q.human.kind==='long'&&o.stamina<38)scores.attack-=1;
      if(q.feed)scores[q.feed.kind]-=.55;
    }
    // A habitual lift gives time to build a two-shot attack. Pull the
    // defender off centre, then drive at the vacated end.
    if(deep){
      if(foe>3.55)scores.short+=1.5;
      else if(foe<2.6)scores.long+=1.5;
      if(canHit&&(!o.onGround||o.stamina>42))scores.attack+=2;
      // Repeating safe clears gives the other side a full recovery.
      if(q.feed?.kind==='long')scores.long-=2;
    }
    if(alternate){
      // Pin the next drop to the back line. Inviting a net exchange from
      // the rear court leaves no time to cover a tight tumble.
      if(q.human.kind==='long')scores.long+=2.3;
      else if(foe>3.2)scores.short+=2.3;
    }
    if(smashRisk>=1.15&&canHit)scores.attack+=.65;
    const value=k=>scores[k]+(k==='attack'?.48:k==='long'?(3.35-foe)*.38:(foe-3.35)*.38);
    const pick=options.reduce((a,b)=>value(a)>value(b)?a:b);
    if(worst<=-1.55)tell('adjust',(serve?'换发 · ':'变招 · ')+labels[pick]);
    return {short:'drop',long:'clear',attack:'smash'}[pick];
  }
  return {event,observe,position,reply};
};
