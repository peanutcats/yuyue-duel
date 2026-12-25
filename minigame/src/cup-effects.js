'use strict';
const shortShots=new Set(['drop','slice','net','tumble','block']),longShots=new Set(['clear','flatclear','lift']),attacks=new Set(['smash','halfsmash','kill']);
// 效果家族：决定触发音效与特效。q=1 是「轻触发」——只有粒子和很轻的提示音，不进文字徽章，避免刷屏。
const F={heal:'heal',charge:'charge',weaken:'weaken',drain:'drain',slow:'slow',leaf:'leaf',crit:'crit',synergy:'synergy',gold:'gold',cast:'cast',rival:'rival',guard:'guard'};
module.exports=function attachCupEffects(Y,m,run,stage=null){
  if(Y.CupTrial.kit?.current(run))return require('./cup-rules')(Y,m,run,stage);
  const {skills,cards}=Y.CupTrial.buildOf(run),p=m.players[0],rival=m.players[1],has=id=>cards.has(id),talents=!run.build?.medal?run.build?.talents:null;
  p.cupThrift=skills.filter(id=>has('thrift:'+id));p.cupSignature=skills.find(id=>has('craft:'+id));
  const recover=n=>{p.stamina=Math.min(Y.C.STAM_MAX,p.stamina+n);},rivalRecover=n=>{rival.stamina=Math.min(Y.C.STAM_MAX,rival.stamina+n);};
  const energy=n=>m.gainEnergy(p,n),weaken=f=>{m.shuttle.oppQ=Math.min(m.shuttle.oppQ??1,f);},names=Y.CupTrial.cards;
  const modern=Y.CupTrial.current(run),hall=stage?.boss?null:stage?.hall;
  const synLevel={};for(const s of Y.CupTrial.synergies(run))synLevel[s.id]=s.level;
  const form=m.tournament?.run===run&&Y.CupTrial.practice(run),practice=form?{...form,done:0}:null;
  let personalHits=0,personalShot='',paidCast=false,streak=0,lastFamily='';
  let hits=0,previousShot='',previousType='',previousCast=null,castsThisPoint=0,firstPerfect=true,follow=null,arcaneFollow=false,vortexFollow=false,overdriveHits=0,chasing=false,amuletUsed=false,firstMatchCast=false,rescueMidPending=false,refundedThisPoint=0;
  const used=new Set();
  const bonus=Y.CupTrial.openingBonus(run);
  if(bonus)energy(bonus);
  const feats={polePoints:0,rollPoints:0,boardPoints:0,netWins:0,smashWins:0,castsWon:0,families:new Set(),behind:false};
  // 一次 emit 汇总本拍所有触发：label 保持「只含需要念出来的名字」，cues 带上家族与轻重供特效/音效使用。
  const emitCue=(list,who=0,tone=null)=>{
    if(!list.length)return;
    const a=m.players[who],label=list.filter(c=>c.q!==1).map(c=>c.n).join(' · ');
    m.emit({type:'cupProc',p:who,label,tone,cues:list,x:a.x,y:a.y+2.2,z:a.z});
  };
  const one=(n,f,q=2)=>({n,f,q});
  m.cupEffects={
    feats,synLevel,practice,
    event(e){
      if(e.type==='serveReady'){streak=0;lastFamily='';personalHits=0;personalShot='';paidCast=false;hits=0;previousShot=previousType='';previousCast=follow=null;castsThisPoint=0;firstPerfect=true;arcaneFollow=vortexFollow=false;overdriveHits=0;rescueMidPending=false;refundedThisPoint=0;used.clear();}
      else if(e.type==='skill'){
        if(modern&&e.paid===0)return;
        if(!firstMatchCast&&hall?.firstCastRefund){firstMatchCast=true;m.gainEnergy(m.players[e.p],hall.firstCastRefund);emitCue([one('落日抢先',e.p===1?F.rival:F.charge,3)],e.p,'#ffcf76');}
        if(e.p===1&&hall?.skillStam)rivalRecover(hall.skillStam);
        if(e.p===0&&skills.includes(e.id)){
          castsThisPoint++;const castCues=[];
          paidCast=true;
          // 多张返能牌按实际扣款共享上限，避免低费技能靠交替施放无限循环。
          let remaining=modern&&Number.isFinite(e.paid)?Math.floor(e.paid*.8):Infinity;
          const refund=amount=>{
            const back=Math.min(remaining,amount);
            if(back>0){remaining-=back;energy(back);}
            return back;
          };
          if(!previousCast&&has('gClock')){refund(9);castCues.push(one(names.gClock.name,F.gold,1));}
          if(hits&&!previousCast&&has('rebound')){recover(10);castCues.push(one(names.rebound.name,F.heal,1));}
          if(has('relay')&&previousCast&&previousCast!==e.id){refund(12);castCues.push(one(names.relay.name,F.charge));}
          if(has('follow:'+e.id)&&!used.has(e.id)){follow=e.id;used.add(e.id);}
          if(has('echo:'+e.id)){recover(14);refund(6);castCues.push(one('余韵回充',F.cast));}
          if(has('shock:'+e.id)){rival.slow=Math.max(rival.slow,.55);m.spend(rival,10);castCues.push(one('震场余威',F.cast));}
          if(has('overdriveHit'))overdriveHits=2;
          if(has('gDynamo')){recover(16);refund(8);castCues.push(one(names.gDynamo.name,F.gold));}
          if(has('skillVortex')&&castsThisPoint>=2){refund(10);vortexFollow=true;castCues.push(one(names.skillVortex.name,F.cast));}
          if(synLevel.arcane>=1)m.spend(rival,10);
          if(synLevel.arcane>=2){arcaneFollow=true;
            if(castsThisPoint>=2){
              const cap=Math.max(0,Math.floor((e.paid??Y.skillEnergyCost(p,e.id))*.5))-refundedThisPoint,back=Math.min(14,cap);
              if(back>0)refundedThisPoint+=refund(back);
              castCues.push(one('万法归宗',F.synergy,3));
            }}
          if(stage?.boss?.mirrorCast){m.gainEnergy(rival,6);rivalRecover(8);emitCue([one('镜面反制',F.rival,3)],1,'#86dcff');}
          emitCue(castCues,0,'#86dcff');
          previousCast=e.id;
        }
      }else if(e.type==='point'){
        chasing=e.loser===0;if(m.score[1]-m.score[0]>=2)feats.behind=true;
        if(e.winner===0){
          if(previousCast){feats.castsWon++;if(synLevel.arcane>=1){energy(10);recover(12);}}
          if(e.kind==='winner'&&!m.shuttle.isServe){
            if(run.hero==='dingding'&&e.finisher==='shensuo')feats.polePoints++;
            if(run.hero==='pupil'&&e.finisher==='dixia')feats.rollPoints++;
            if(run.hero==='xiaohong'&&e.finisher==='fanshe')feats.boardPoints++;
            if(!e.finisher&&!m.shuttle.cupDevice){
              const f=shortShots.has(e.shot)?'short':attacks.has(e.shot)?'attack':longShots.has(e.shot)?'long':'';
              if(f)feats.families.add(f);if(f==='short')feats.netWins++;if(f==='attack')feats.smashWins++;
            }
          }
          const winCues=[];
          if(has('rations')){recover(16);energy(6);winCues.push(one(names.rations.name,F.heal));}
          if(has('gDrum')){energy(8);winCues.push(one(names.gDrum.name,F.gold,1));}
          if(has('gSovereign')){m.spend(rival,12);rival.energy=Math.max(0,rival.energy-8);winCues.push(one(names.gSovereign.name,F.gold,3));}
          emitCue(winCues,0,'#9ee4b8');
        }else{
          const loseCues=[];
          if(has('breath')){recover(14);loseCues.push(one(names.breath.name,F.heal,1));}
          if(has('gNerve')){energy(12);recover(9);loseCues.push(one(names.gNerve.name,F.gold));}
          if(has('fragileEdge'))m.spend(p,10);if(has('gambler'))p.energy=Math.max(0,p.energy-12);
          if(hall?.shortWinStam&&e.kind==='winner'&&shortShots.has(e.shot)){rivalRecover(hall.shortWinStam);emitCue([one(hall.mechanic,F.rival,1)],1,'#ffcf76');}
          emitCue(loseCues,0,'#9ee4b8');
        }
      }
    },
    hit(type,q,ctx,assisted=false){
      const cues=[],kind=shortShots.has(type)?'short':longShots.has(type)?'long':'',isAttack=attacks.has(type),isPerfect=!assisted&&Y.hitTier(q)==='perfect',tired=p.stamina<35,beforeStam=p.stamina;
      const save=!assisted&&ctx.save,rescue=!assisted&&(ctx.save||ctx.lowSave);
      hits++;
      if(talents?.amulet&&!amuletUsed&&beforeStam<(talents.amulet>=6?40:30)){amuletUsed=true;recover(6+talents.amulet*6);energy(3+talents.amulet*3);cues.push(one('羽冠护符',F.guard,3));}
      if(has('chase')&&chasing&&hits===1){energy(12);cues.push(one(names.chase.name,F.charge,1));}
      if(has('weave')&&previousType&&previousType!==type){recover(4);cues.push(one(names.weave.name,F.heal,1));}
      if(has('tempoBank')&&hits===3){energy(10);cues.push(one(names.tempoBank.name,F.charge));}
      if(has('netCharge')&&kind==='short'){energy(isPerfect?6:3);cues.push(one(names.netCharge.name,F.charge,1));}
      if(has('pressLine')&&kind==='long'&&isPerfect){weaken(.82);cues.push(one(names.pressLine.name,F.weaken));}
      if(has('switchGrip')&&previousShot==='short'&&isAttack){weaken(.76);cues.push(one(names.switchGrip.name,F.weaken));}
      if(has('deepRest')&&isPerfect){recover(5);cues.push(one(names.deepRest.name,F.heal,1));}
      if(has('lastCall')&&Math.max(...m.score)>=m.opt.target-1){energy(8);cues.push(one(names.lastCall.name,F.charge));}
      if(has('gFerry')&&kind&&previousShot&&previousShot!==kind){recover(9);energy(5);cues.push(one(names.gFerry.name,F.gold));}
      if(has('gStorm')&&isAttack&&!used.has('gStorm')){used.add('gStorm');m.spend(rival,18);rival.slow=Math.max(rival.slow,.5);cues.push(one(names.gStorm.name,F.gold,3));}
      if(has('gMirror')&&kind==='short'&&isPerfect&&!used.has('gMirror')){used.add('gMirror');weaken(.60);cues.push(one(names.gMirror.name,F.gold,3));}
      if(has('gHook')&&rescue){recover(15);rival.slow=Math.max(rival.slow,.4);cues.push(one(names.gHook.name,F.gold));}
      if(has('gChain')&&hits%4===0){recover(16);energy(12);cues.push(one(names.gChain.name,F.gold));}
      if(has('comboSpark')&&(hits===2||hits===4||hits===6)){energy(hits===2?5:hits===4?8:12);cues.push(one(names.comboSpark.name,F.charge));}
      if(has('netTrap')&&kind==='short'&&previousShot==='short'){rival.slow=Math.max(rival.slow,.7);recover(6);cues.push(one(names.netTrap.name,F.slow));}
      if(has('overdriveHit')&&overdriveHits>0){overdriveHits--;energy(6);recover(6);cues.push(one(names.overdriveHit.name,F.cast));}
      if(has('critFeather')&&m.random()<.22){weaken(.66);m.spend(rival,12);cues.push(one('暴击疾羽',F.crit,3));}
      if(has('phantomDrop')&&kind==='short'&&m.random()<.30){ctx.cupLeaf=true;weaken(.80);cues.push(one(names.phantomDrop.name,F.leaf));}
      if(has('shockWave')&&isAttack&&m.random()<.34){rival.slow=Math.max(rival.slow,.65);energy(8);cues.push(one(names.shockWave.name,F.slow));}
      if(has('siphonHit')&&isPerfect&&m.random()<.45&&rival.energy>0){
        const taken=Math.min(10,rival.energy);rival.energy-=taken;energy(taken);cues.push(one(names.siphonHit.name,F.charge,3));
      }
      if(has('mirageStep')&&rescue){recover(14);if(m.random()<.40)weaken(.74);cues.push(one(names.mirageStep.name,F.heal));}
      if(has('berserk')&&isAttack){m.spend(rival,10);m.spend(p,6);cues.push(one(names.berserk.name,F.drain,3));}
      if(has('bloodEngine')){energy(7);cues.push(one(names.bloodEngine.name,F.charge,1));}
      if(has('fragileEdge')&&isPerfect){weaken(.76);cues.push(one(names.fragileEdge.name,F.weaken));}
      if(has('gambler')&&m.random()<.35){weaken(.64);energy(12);cues.push(one('孤注一掷',F.crit,3));}
      if(has('apexHunter')&&rival.stamina<45){weaken(.72);energy(6);cues.push(one(names.apexHunter.name,F.weaken));}
      if(has('flowMaster')&&hits>=4){recover(8);energy(6);cues.push(one(names.flowMaster.name,F.heal,1));}
      if(has('gTitan')&&isAttack&&m.random()<.55){m.spend(rival,20);weaken(.70);cues.push(one(names.gTitan.name,F.gold,3));}
      if(has('gPhantom')&&kind==='short'&&m.random()<.45){ctx.cupLeaf=true;rival.slow=Math.max(rival.slow,.75);cues.push(one(names.gPhantom.name,F.gold,3));}
      if(has('gPhoenix')&&beforeStam<40&&!used.has('gPhoenix')){used.add('gPhoenix');recover(38);energy(16);weaken(.64);cues.push(one(names.gPhoenix.name,F.gold,3));}
      if(has('gChrono')&&kind&&previousShot&&previousShot!==kind){recover(12);energy(10);weaken(.74);cues.push(one(names.gChrono.name,F.gold,3));}
      previousType=type;
      if(has('cut')&&m.random()<.28){weaken(.78);cues.push(one(names.cut.name,F.weaken));}
      if(has('leaf')&&kind==='short'&&m.random()<.32){ctx.cupLeaf=true;cues.push(one(names.leaf.name,F.leaf));}
      if(has('frost')&&kind==='short'&&m.random()<.35){rival.slow=Math.max(rival.slow,.8);cues.push(one(names.frost.name,F.slow));}
      if(has('thunder')&&isAttack&&m.random()<.38){m.spend(rival,14);cues.push(one(names.thunder.name,F.drain));}
      if(has('spring')&&kind==='long'&&m.random()<.40){recover(14);cues.push(one(names.spring.name,F.heal));}
      if(has('coil')&&m.random()<.25){energy(8);cues.push(one(names.coil.name,F.charge));}
      if(has('third')&&hits%3===0){recover(12);cues.push(one(names.third.name,F.heal));}
      if(has('switch')&&kind&&previousShot&&previousShot!==kind){energy(6);cues.push(one(names.switch.name,F.charge));}
      if(stage?.boss?.antiShort&&kind==='short'&&previousShot==='short'){rivalRecover(8);m.gainEnergy(rival,8);emitCue([one('封网戒备',F.rival,3)],1,'#ffcf76');}
      if(hall?.rallyEnergy&&hits%3===0){m.gainEnergy(rival,hall.rallyEnergy);emitCue([one(hall.mechanic,F.rival,1)],1,'#ffcf76');}
      if(hall?.rallyStam&&hits===5){rivalRecover(hall.rallyStam);emitCue([one(hall.mechanic,F.rival,2)],1,'#ffcf76');}
      if(stage?.boss?.rallyHeal6&&hits===6){rivalRecover(stage.boss.rallyHeal6);emitCue([one('钢铁耐力',F.rival,3)],1,'#9ee4b8');}
      const prevKind=previousShot,switched=!!(kind&&prevKind&&prevKind!==kind),losing=m.score[0]<m.score[1];
      previousShot=kind;
      if(has('rescue')&&rescue){recover(8);energy(4);cues.push(one(names.rescue.name,F.heal));}
      if(has('rescueMid')){
        if(rescueMidPending&&!used.has('rescueMid')){used.add('rescueMid');rescueMidPending=false;recover(6);energy(4);cues.push(one(names.rescueMid.name,F.heal,1));}
        else if(rescue&&!used.has('rescueMid'))rescueMidPending=true;
      }
      if(has('stepChase')&&switched&&!used.has('stepChase')){used.add('stepChase');m.spend(rival,6);energy(5);cues.push(one(names.stepChase.name,F.charge));}
      if(has('supportTap')&&hits===2&&!used.has('supportTap')){used.add('supportTap');recover(5);cues.push(one(names.supportTap.name,F.heal,1));}
      if(has('sparkDebt')){energy(5);m.spend(p,5);cues.push(one(names.sparkDebt.name,F.charge,1));}
      if(has('first')&&firstPerfect&&isPerfect){firstPerfect=false;weaken(.64);cues.push(one(names.first.name,F.weaken,3));}
      if(has('surge')&&!used.has('surge')&&(losing||save)){used.add('surge');energy(3);recover(3);cues.push(one(names.surge.name,F.charge,1));}
      if(has('reserve')&&tired&&!used.has('reserve')){used.add('reserve');recover(28);cues.push(one(names.reserve.name,F.heal,3));}
      if(has('counter')&&!assisted&&attacks.has(m.shuttle.shot)&&!used.has('counter')){used.add('counter');energy(18);cues.push(one(names.counter.name,F.charge,3));}
      if(follow){weaken(.68);follow=null;cues.push(one('压拍追击',F.cast));}
      if(vortexFollow){weaken(.72);vortexFollow=false;cues.push(one(names.skillVortex.name,F.weaken,1));}
      if(arcaneFollow){weaken(.70);arcaneFollow=false;cues.push(one('万法归宗',F.synergy));}
      if(synLevel.power>=1&&isAttack){
        const deep=prevKind==='long';
        m.spend(rival,deep?10:4);energy(deep?8:5);if(deep)weaken(.80);
        if(synLevel.power>=2&&!used.has('synPower')){used.add('synPower');weaken(.70);rival.slow=Math.max(rival.slow,.6);m.spend(rival,16);cues.push(one('雷霆万钧',F.synergy,3));}
        else cues.push(one('破风重压',F.synergy,1));
      }
      if(synLevel.trick>=1&&kind==='short'&&switched){
        m.spend(rival,7);energy(5);
        if(synLevel.trick>=2&&m.random()<.75){ctx.cupLeaf=true;weaken(.74);cues.push(one('镜花水月',F.synergy,3));}
        else cues.push(one('织网寒丝',F.synergy,1));
      }
      if(synLevel.endure>=1){
        if(hits===3||hits===6){recover(10);energy(5);cues.push(one('气定神闲',F.synergy,1));}
        if(rescue&&!used.has('synEndureSave')){used.add('synEndureSave');recover(6);}
      }
      if(synLevel.endure>=2){
        if(beforeStam>65){m.spend(rival,6);energy(4);}
        else if(beforeStam<45&&!used.has('synEndure')){used.add('synEndure');recover(20);cues.push(one('永动疾风',F.synergy,3));}
        if(hits===4){recover(12);cues.push(one('永动疾风',F.synergy,1));}
      }
      if(synLevel.gambit>=1&&(losing||save)){
        if(losing||!used.has('synGambitSave')){if(save)used.add('synGambitSave');m.spend(rival,8);energy(5);recover(5);cues.push(one('破釜沉舟',F.synergy,1));}
      }
      if(synLevel.gambit>=2&&(m.score[0]<m.score[1]||Math.max(...m.score)>=m.opt.target-1)&&m.random()<.45){weaken(.70);rival.slow=Math.max(rival.slow,.5);recover(10);energy(8);cues.push(one('背水狂澜',F.synergy,3));}
      if(practice&&!used.has('practice')&&practice.done<practice.target){
        if(assisted)personalShot='';
        else{
          personalHits++;
          const success=practice.id==='power'?isAttack&&(personalShot==='long'||isPerfect):
            practice.id==='trick'?kind&&personalShot&&kind!==personalShot:
            practice.id==='endure'?personalHits>=3:
            practice.id==='arcane'?paidCast:rescue||chasing;
          personalShot=kind;
          if(success){
            used.add('practice');practice.done++;
            if(practice.ready)switch(practice.id){
              case 'power':weaken(.66);break;
              case 'trick':rival.slow=Math.max(rival.slow,.55);break;
              case 'endure':recover(14);energy(5);break;
              case 'arcane':{const taken=Math.min(8,rival.energy);rival.energy-=taken;energy(taken);break;}
              case 'gambit':recover(10);weaken(.75);break;
            }
            const title=practice.ready?practice.name:'试招';
            cues.unshift(one(title+' '+practice.done+'/'+practice.target,F.synergy,3));
          }
        }
      }
      if(stage?.readAfter&&!used.has('read')){
        const family=assisted?'':kind||(isAttack?'attack':'drive');
        streak=family&&lastFamily===family?streak+1:1;
        lastFamily=family;
        if(family&&streak>=stage.readAfter){
          used.add('read');
          rival.slow=0;rivalRecover(12);m.gainEnergy(rival,8);
          emitCue([one('识破球路',F.rival,3)],1,'#ffcf76');
        }
      }
      emitCue(cues,0,'#9ee4b8');
    },
  };
};
