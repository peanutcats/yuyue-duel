'use strict';

// Rate only skills actually equipped. AI.castId remains the only way to
// request a skill, with the same energy, cooldown and stage checks as a player.
module.exports=function skills({Y,m,p,o,s,q,smash,long,visible},stage,tell){
  const tech=stage?.boss?.pattern==='tech';
  const equipped=id=>p.kit?.act.includes(id);
  const has=id=>o.kit?.act.includes(id);
  const ready=id=>Y.skillRecastReady(m,o,id);
  const role=id=>id==='youyou'?'attack':Y.aiSkillRoles[id];
  const movement=new Set(['liubai','ouzhou','dianbu','tangqiu']);
  const answers=new Set(['yuyue','huichao','chaolai','hongxian','rongzai','sanbu','tongqin','shensuo','xuanpai','jindou','yueliang','gongdan','meida','jieli','dangteng','feisuo','tongyin']);
  const threat=()=>equipped('gongdan')||equipped('kongjie')||equipped('zipao')||equipped('jingmo')||
    equipped('huoquan')||equipped('jibei')||p.kit?.act.some(id=>role(id)==='attack');
  const distance=()=>Math.abs(p.x+p.vx*.14);
  // Stable for a whole stroke. A cheap spell should not consume the energy
  // needed to answer a live attacking setup or an impending second stage.
  function reserve(id){
    const other=o.kit.act.find(k=>k&&k!==id);
    if(!other||ready(other)||Y.skillPrepared(m,o,other))return false;
    const expected=q.expect?.confidence>=.5?q.expect.kind:null;
    const chase=(expected==='short'||expected==='long')&&movement.has(other);
    const cover=chase||answers.has(other)&&(threat()||o.stamina<35||q.adapt==='attack'||q.adapt==='board'||expected==='attack');
    const chain=Y.aiSkillPartner[id]===other;
    return (cover||chain)&&o.energy<Y.skillEnergyCost(o,id)+Y.skillEnergyCost(o,other);
  }
  function pre(id){
    if(tech||reserve(id)||Y.skillPrepared(m,o,id))return false;
    // Contact-dependent devices need a real path. Helpers and lasting zones
    // can instead cover the unguarded half before a serve.
    switch(id){
      case 'haomao':case 'yueqiu':case 'jiaoyan':case 'caiqiu':return !!q.adapt||o.stamina<55;
      case 'jibei':case 'fuzhi':return q.adapt==='long'||has('yimo')||has('jieli');
      case 'jiewang':return q.adapt==='short'||equipped('dixia');
      case 'shuangji':case 'biaozhi':return p.kit?.act.some(k=>movement.has(k));
      case 'chaolai':return threat()||q.adapt==='attack';
      default:return false;
    }
  }
  function interval(ai,incoming){
    // Look again before an intercept expires. Probability is still rolled
    // once per stroke, never every frame.
    const left=ai.plan?.tContact-m.time;
    return Math.min(ai.SL.interval,incoming?(left<.45?.05:.13):.22);
  }
  function followup(ai,incoming){
    if(!incoming||m.time<ai.reactAt||o.skillCd>0||s.ctl||!visible())return false;
    const pl=ai.plan;
    if(!pl||pl.leave||pl.swung)return false;
    const dx=pl.standX-o.x,t=pl.tContact-m.time,step=Math.sign(dx*o.dir);
    const mark=o.cnt.club?.silhouette;
    if(mark&&ready('liubai')&&Math.abs(mark.x-pl.standX)+.75<Math.abs(dx)&&t>.1)return ai.castId('liubai');
    const clone=m.entOf('clone',o.idx);
    if(clone&&ready('fuzhi')&&Math.abs(clone.x-pl.standX)+1<Math.abs(dx)&&t>.12)return ai.castId('fuzhi');
    if(o.buff.silkReady>0&&o.cnt.ribbon?.shots&&ready('jiewang')&&t>.18&&
        Math.abs(pl.x)<2.3&&o.cnt.ribbon.deep!==(distance()<3.15)&&q.woven!==m.hitCount){
      q.woven=m.hitCount;
      return ai.castId('jiewang',distance()<3.15?1:-1);
    }
    for(const id of o.kit.act){
      if(!movement.has(id)||id==='liubai'||!ready(id))continue;
      const dash=o.cnt.club?.dash||o.cnt.ribbon?.dash||m.newcomerEnt(o,'splitBurst');
      if(dash||!o.onGround&&id!=='dianbu'||Y.skillStageWait(m,o,id)>0)continue;
      if(t>.15&&Math.abs(dx)>1.15&&Math.abs(dx)>m.maxSpeed(o)*(t-.18))
        return ai.castId(id,id==='tangqiu'?step:{x:step,y:0});
    }
    return false;
  }
  function skill(ai,id,{incoming,afterHit,landMine,planGap,landingGap,lost}){
    const pl=ai.plan,toss=s.selfToss===o.idx;
    const no={use:false};
    if(!visible()||!s.live||s.netHit||s.ctl||ready(id)||Y.skillPrepared(m,o,id))return no;
    if(!incoming&&!afterHit||incoming&&(!pl||pl.leave||pl.swung||!landMine&&!toss))return no;
    const left=incoming?pl.tContact-m.time:Infinity;
    const reach=incoming&&pl.band!=='none',miss=incoming&&!reach;
    const high=reach&&(pl.band==='smash'||pl.y>=2||pl.y>=1.78&&Math.abs(pl.x)<1.9);
    const gap=miss?landingGap:planGap;
    const fast=smash(s.shot)||s.speed>15;
    const urgent=incoming&&!toss&&(miss||lost||gap>1&&gap>m.maxSpeed(o)*(left-.16)||fast&&left<.32);
    const cleanse=incoming&&id==='rongzai'&&(s.clubShot?.load||o.cnt.club?.overload||o.slow>0||o.cooldown>0);
    const rescue=!!cleanse||urgent&&(answers.has(id)||movement.has(id)||id==='tafeng');
    const opp=distance(),open=opp<2.35||opp>4.5||p.slow>0||p.stamina<30||!p.onGround;
    const finishing=high&&(open||pl.band==='smash'||Math.abs(pl.x)<1.9);
    const linked=Y.aiSkillPartner[ai.lastSkill]===id&&(toss||Y.skillPrepared(m,o,ai.lastSkill)||
      m.ents.some(e=>e.o===o.idx&&e.sid===ai.lastSkill&&e.t>0));
    if(urgent&&!rescue&&!reach||toss&&!['kongjie','diban'].includes(id))return no;
    if(!rescue&&!finishing&&!linked&&reserve(id))return no;
    if(afterHit&&(s.isServe&&s.crossedNet||m.pred?.netHit||s.selfToss>=0))return no;
    const moving=Math.abs(p.vx)>1.7;
    const toward={x:Math.sign(((pl?.standX??o.x)-o.x)*o.dir),y:0};
    const setup=afterHit&&!s.crossedNet&&s.y>1.3;
    const stable=reach&&left>.09&&(!urgent||gap<.8);
    const near=Math.abs(s.x-o.x)<3.2&&s.y<3.8;
    let use,aim;
    if(movement.has(id)){
      const length=id==='liubai'?1.15:id==='ouzhou'?1.65:1.4;
      use=incoming&&left>.13&&gap>length*.75&&(urgent||gap>1.8&&left<.8);
      aim=id==='tangqiu'?toward.x:toward;
    }else switch(id){
      case 'gongdan':{
        const pts=m.pred?.pts,elapsed=m.time-m.pred?.t0;
        use=incoming&&!toss&&!high&&left>.2&&!m.pred?.hidden&&
          !!pts?.some((v,i)=>i&&v.t-elapsed>.16&&v.y<pts[i-1].y&&v.y>1.1&&v.y<2.4&&v.x*o.side>.55);
        break;
      }
      case 'kongjie':use=stable&&(toss||finishing||high&&o.cnt.club?.hot);break;
      case 'rongzai':use=cleanse||incoming&&fast&&left<.4;break;
      case 'lingxin':use=stable&&(p.stamina<66||moving||high||linked);break;
      case 'kuorong':use=setup&&long(s.shot)&&m.pred?.apex>Y.yunhengRules.fog.height||stable&&opp<2.8&&!high;break;
      case 'luokuan':use=stable&&(open||moving)&&o.stamina>12;aim=opp>3.5?-1:1;break;
      case 'feibai':use=stable&&(high||open||moving);break;
      case 'tafeng':use=incoming&&(o.buff.prone>0||gap>1.5&&left>.22||!o.onGround&&s.y>o.y+2.2);break;
      case 'yuyue':use=urgent&&s.vy<0&&s.y<2.2&&o.onGround&&landingGap>.8&&landingGap<4.4;aim=Math.sign((m.pred.landX-o.x)*o.dir);break;
      case 'chaolai':use=miss||setup&&long(s.shot)&&(threat()||o.stamina<40);break;
      case 'huichao':use=urgent||s.puddle&&near;break;
      case 'hongxian':use=incoming&&s.crossedNet&&near&&(miss||pl.band==='low'&&gap>1);break;
      case 'jiewang':use=reach&&Math.abs(pl.x)<2.3&&Math.abs(o.x)<Y.ranranRules.forecourt&&left>.18;aim=opp<3.2?1:-1;break;
      case 'jieli_jump':use=reach&&o.onGround&&pl.band==='smash'&&left>.34&&left<.55&&gap<1.1;break;
      case 'yimo':use=incoming&&s.y>2.3&&left>.38&&(gap>1.45||o.cnt.nv?.platform||high&&open);break;
      case 'weichui':use=stable&&(high||open);aim={x:high?-1:1,y:0};break;
      case 'zipao':use=stable&&(high||open||m.geometryNodes(o).length>0);break;
      case 'diban':use=reach&&near&&(toss||s.bun||pl.band==='low'||p.onGround&&open);break;
      case 'huiguo':use=setup&&(s.bun||s.cookShot||Math.abs(m.pred?.landX-p.x)<1.6)||stable&&linked;break;
      case 'baozi':use=incoming&&near&&s.y>.7&&(urgent||has('diban')||moving);break;
      case 'shensuo':case 'xuanpai':use=incoming&&(urgent||fast||o.stamina<35)&&ai.devReach(id==='shensuo'?'pole':'spin');break;
      case 'youyou':use=stable&&opp>3.3;break;
      case 'tongqin':case 'sanbu':use=incoming&&(urgent||fast||o.stamina<38||gap>1.6||s.skillTag&&left<.42);break;
      case 'jiaban':case 'gongwei':case 'jingmo':use=stable&&(high||open||linked||moving);break;
      case 'yipai':case 'bianpai':use=stable&&(open||moving||linked);aim={x:opp<3.25?1:-1,y:0};break;
      case 'meida':{
        const def=Y.SKILLS.meida;
        use=reach&&pl.band!=='smash'&&left>def.warm+.03&&left<def.dur&&gap<.9&&
          pl.y>.6&&pl.y<2.24&&(moving||fast||o.stamina<50||opp>3.8);
        break;
      }
      case 'jiezou':case 'jingxiang':case 'shuizhong':use=stable&&(moving||open||m.rally>=3);break;
      case 'tingyixia':use=stable&&!finishing&&(moving||open||m.rally>=2);break;
      case 'shuangji':use=setup&&p.onGround&&(moving||Math.abs(m.pred?.landX-p.x)>2);break;
      case 'jiaoyan':case 'tianan':case 'fanlun':case 'caiqiu':
        use=setup||incoming&&left>.48&&(gap>1.3||linked);break;
      case 'huoquan':use=stable&&(high||linked||open)||setup&&has('caiqiu');break;
      case 'qianhua':use=reach&&left>.5&&gap<1.2;break;
      case 'qiquan':use=stable&&finishing&&o.market?.coins>=80;break;
      case 'jiepan':use=setup&&p.onGround&&moving&&o.market?.coins>=90;break;
      case 'zangshu':use=setup&&m.time-s.hitAt<.32&&(moving||open||fast||m.entOf('clone',o.idx));break;
      case 'dixia':use=stable&&pl.y<=2.25&&!finishing;break;
      case 'chuanmen':use=afterHit&&!s.isServe&&s.y<3.2&&Math.abs(m.pred?.landX)<3.5&&
        m.realT(m.pred.t-(m.time-m.pred.t0))>.23;break;
      case 'huanzuo':use=setup&&p.onGround&&!moving&&Math.abs(m.pred?.landX-p.x)<1.8;break;
      // Other specialised actions (moon intercept, planted recipes, sketches,
      // etc.) already have geometric or resource checks in the shared AI.
      default:return {rescue,score:rescue?5:0};
    }
    const value=rescue?5:linked||id==='meida'?4:finishing&&role(id)==='attack'?3:stable&&open?1.5:0;
    return {use:!!use,aim,rescue,score:value,bonus:(value>0?.16:0)+(stage?.boss?.pattern?.13:stage?.elite?.06:0)};
  }
  function commit(pick){
    if(!tech||q.launched||pick.rescue)return true;
    // Advertise the actual winning proposal. A later poll must pass the
    // same checks again. A changed situation can expire or replace the plan.
    if(q.program!==pick.id||m.time>q.programAt+1.6){
      q.program=pick.id;q.programAt=m.time+.32;
      tell('tech-'+pick.id,'预备 · '+Y.SKILLS[pick.id].short);
    }
    return m.time>=q.programAt;
  }
  return {pre,interval,followup,skill,commit};
};
