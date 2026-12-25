'use strict';

// The trial receiver plans from the published flight, including any mid-flight
// replacement. Contact, reach, movement and recovery still belong to Match.
module.exports=function footwork({Y,m,p,o,s,q,smash,visible},stage,read,tell){
  const {C,clamp}=Y,boss=stage?.boss?.pattern;
  const controlled=new Set(['relay','wok','yoyo','orbit','tether','cradle','vineBow','botanyCup','cupSilk']);
  const prepared=()=>q.bracedUntil>=m.time;
  function hold(ai){
    if(m.phase!=='rally'||!s.live||s.netHit||o.cnt.school?.visit)return false;
    if(s.hide||s.veil>0){
      // Keep the last visible destination, never sample the concealed path.
      ai.moveTo(ai.plan?.standX??o.side*ai.homeD,.18);
      return true;
    }
    if(!visible())return false;
    // A self-pass can still sail over the net. Release the guard as soon as
    // it crosses, even if there is no new hit event (e.g. a gate exit).
    const setup=s.selfToss===p.idx&&!s.crossedNet&&s.x*p.side>0;
    const waiting=s.ctl?.o===p.idx&&controlled.has(s.ctl.k);
    const sameSide=s.lastHitter===p.idx&&!s.ctl&&!s.crossedNet&&m.pred&&!m.pred.hidden&&m.pred.landX*p.side>0;
    // Some routes are selected at the net. Do not react to the provisional
    // landing as if it were final, or inspect the player's depth choice.
    const turning=s.lastHitter===p.idx&&!s.crossedNet&&(s.teacherTrap||s.silkShot);
    if(!setup&&!waiting&&!sameSide&&!turning)return false;
    ai.plan=null;
    if(q.holdHit!==m.hitCount){
      q.holdHit=m.hitCount;
      q.readAt=m.time+ai.L.react*.65;
    }
    if(m.time<q.readAt){m.inputs[o.idx].move=0;return true;}
    const high=s.y>2.25||s.vy>3.6||!p.onGround||s.tossSkill==='gongdan'&&setup;
    let depth=turning?3.1:high?clamp(2.8+Math.abs(s.x)*.22,2.85,3.18):2.72;
    if(setup&&q.expect)depth=clamp(Y.lerp(depth,q.expect.depth,q.expect.confidence),2.48,3.65);
    q.bracedUntil=m.time+.18;
    if(high&&setup)tell('guard','守中 · 防补杀');
    ai.moveTo(o.side*depth,.09);
    return true;
  }
  function track(ai){
    if(!s.live||s.netHit||!visible())return;
    const catchable=s.lastHitter!==o.idx||s.selfToss===o.idx;
    if(!catchable){
      // A high clear to a jumping attacker is also a cue to split-step.
      if(!p.onGround&&s.y>2.3&&s.x*p.side>0&&Math.abs(p.x-s.x)<1.7){
        q.splitUntil=m.time+.16;
        ai.homeD=clamp(ai.homeD,2.82,3.35);
      }
    }
    if(q.holdHit!=null){
      q.holdHit=null;
      ai.seenHit=-1;
    }
    if(q.flight!==s.ver||q.self!==s.selfToss||q.path!==m.pred){
      // Deflections, late cuts and wind can change the path without a hit.
      // Discard the stale destination, never cancel an actual swing.
      if(catchable&&ai.seenHit===m.hitCount){
        if(s.selfToss===o.idx&&q.self!==o.idx)ai.seenHit=-1;
        else{
          ai.plan=null;
          ai.reactAt=Math.max(ai.reactAt||0,m.time+Math.min(.095,ai.L.react*.32));
          ai.skillThinkAt=ai.reactAt;
        }
      }
      q.flight=s.ver;q.self=s.selfToss;q.path=m.pred;
    }
  }
  function receive(ai,toss){
    if(!visible())return;
    if(!toss){
      const fast=smash(s.shot)||Math.abs(s.vx)>14;
      const ready=prepared()||(boss==='wall'&&q.block)||(boss==='mirror'&&q.adapt&&q.adapt===q.pattern);
      const split=q.splitUntil>=m.time;
      const delay=ai.reactAt-m.time;
      if(ready||fast){
        // Recognising the wind-up buys time, never information about the
        // chosen direction before contact. A disguised drop remains viable.
        const factor=fast&&ready?.26:ready||split?.68:.86;
        const cap=fast&&ready?(.05+(1-read)*.12)*(.85+m.random()*.35):.5;
        ai.reactAt=m.time+clamp(delay*factor,.046,cap);
        ai.err*=ready?.54:split?.84:1;
        if(fast)m.inputs[o.idx].move=0;
      }
      // Credit only a prediction made before the opponent's actual stroke.
      // A wrong read leaves the opponent free to exploit our positioning.
      const confidence=q.readBall?.confidence||0;
      if(confidence&&!ready){
        ai.reactAt=m.time+Math.max(.055,(ai.reactAt-m.time)*(1-.5*confidence));
        if(q.readBall.kind==='attack'&&confidence>=.6)
          ai.reactAt=Math.min(ai.reactAt,m.time+.07+.08*(1-confidence));
        ai.err*=1-.34*confidence;
        ai.resid*=1-.34*confidence;
      }
      // Repeated sprints with little stamina make the next stop less
      // precise. Keep the same error when refining that contact.
      const fatigue=clamp((m.rally-10)/25,0,1)*clamp((55-o.stamina)/35,0,1);
      ai.err*=1+fatigue*.7;
      ai.resid*=1+fatigue*.7;
    }
    q.bracedUntil=q.splitUntil=0;
    ai.skillThinkAt=ai.reactAt;
    ai.skillWait=null;
  }
  function flightTime(t){
    if(!(s.rush>0)||s.bun||s.nf?.fast>1||m.slowT>0)return m.realT(t);
    const pace=m.shuttleScale(),burst=Math.min(t/pace,s.rush);
    return burst+(t-burst*pace)/Y.returnPace(s);
  }
  // Don't spend the swing on a ball about to be caught by our own board.
  // A miss or a changed path immediately hands control back to the racket.
  function waitForLift(pl){
    if(s.selfToss===o.idx||pl.swung||!visible()||m.pred?.hidden)return false;
    const prep=o.cnt.mirage?.ready?.meida;
    if(prep?.shot===m.hitCount&&prep.t>0&&prep.warm<=pl.tContact-m.time&&
       Math.abs(pl.standX-o.x)<.45&&pl.y>.6&&pl.y<2.24)return true;
    const b=m.clubReady(o,'gongdan');
    if(!b?.n||!m.pred?.pts||pl.band==='smash')return false;
    const elapsed=m.time-m.pred.t0;
    return m.pred.pts.some(v=>{
      if(v.t<elapsed||v.vy>=0||v.x*o.side<.1||Math.hypot(v.x-b.x,(v.y-b.y)*.7)>b.radius)return false;
      const t=flightTime(v.t-elapsed);
      return t>=b.warm&&t<b.t&&t<pl.tContact-m.time+.06;
    });
  }
  function contact(ai,c){
    const pr=m.pred;
    if(!visible()||!pr?.pts||pr.hidden||s.ctl||s.selfToss===o.idx)return c;
    const elapsed=m.time-pr.t0;
    if(c.band!=='none'&&(s.speed<12||c.band==='smash'||c.tContact-m.time>.26))return c;
    // findContact requires a full run to the ideal stand point. For a fast
    // block or a late scramble, test the actual racket arc reachable en route.
    const reach=m.reachFor(o),max=m.maxSpeed(o)*(o.slow>0?.65:1);
    const accel=o.onGround?C.ACCEL*o.st.accel*(.6+.4*m.vigor(o)):C.AIR_ACCEL;
    let best,score=Infinity;
    for(const pt of pr.pts){
      const t=flightTime(pt.t-elapsed);
      if(t>.45)break;
      if(t<C.SW_W0-C.DT||pt.x*o.side<=C.SHUTTLE_R||pt.y<.14)continue;
      const y=Math.max(0,o.y+o.vy*t-.5*C.G*t*t);
      const dy=pt.y-y-C.SHOULDER;
      if(Math.abs(dy)>C.ARM+reach)continue;
      const stand=pt.x-o.dir*Math.max(.14,Math.sqrt(Math.max(0,C.ARM*C.ARM-dy*dy)));
      const v=clamp((stand-o.x)/.35,-1,1)*max,dt=Math.min(t,Math.abs(v-o.vx)/accel);
      const x=o.x+o.vx*dt+.5*Math.sign(v-o.vx)*accel*dt*dt+v*(t-dt);
      const err=m.ringError({x,y,dir:o.dir},pt);
      const cost=err+Math.abs(t-C.SW_SWEET)*.3;
      if(err>=reach||cost>=score)continue;
      score=cost;
      best={band:pt.y>=1.85?'over':'low',standX:stand+ai.err*.35,
        y:pt.y,x:pt.x,tContact:m.time+t,jumpAt:null,intercept:true};
    }
    return best||c;
  }
  return {hold,track,receive,contact,flightTime,waitForLift};
};
