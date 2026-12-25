'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');
const art=require('../minigame/src/cup-illustrations');

function enter(t,width=667,height=375) {
  const h=loadGame({width,height,safe:true}), {app,YY:Y}=h;
  t.after(()=>app.destroy());
  const data=Y.Profile.d.tournament=Y.Tournament.empty();
  const run=Y.Tournament.enroll(data,{format:'trial',series:'open',hero:'lingfeng',starter:'tafeng'});
  app.show('tournament');app.ui.draw();
  return {...h,ui:app.ui,run,R:Y.CupTrial};
}
function catalog(R) {
  return [...Object.keys(R.cards),...Object.keys(R.evolution.cards).filter(id=>!id.includes(':'))];
}

test('trial artwork covers every card, tactic, combo and school with distinct drawings',t=>{
  const {ui,R,YY:Y}=enter(t);
  const seen=new Map();
  function check(id,group) {
    const spec=art.recipe(id,group);
    assert.ok(spec,id);
    assert.ok(!seen.has(spec),id+' repeats '+seen.get(spec));
    seen.set(spec,id);
    assert.equal(art.draw(ui,{id,group},50,50,80,true),true,id);
  }
  for(const id of catalog(R))check(id);
  for(const id of R.intents)check(id,'school');
  for(const {id} of R.relics.sets)check(id,'combo');
  for(const id of Object.keys(R.kit.tactics))check(id,'tactic');
  for(const stat of ['accel','power','control','regen','stamCost','move','jump','touch','final'])check(stat,'seal');
  const types=['learn','art','flow','craft',...Object.keys(R.upgrades)];
  assert.equal(new Set(types.map(kind=>art.recipe(kind+':tafeng'))).size,types.length);
  for(const c of Y.CHARS)for(const sk of c.acts) {
    assert.ok(Y.SkillIcons.paths[sk],sk);
    for(const kind of types)assert.equal(art.draw(ui,{id:kind+':'+sk},40,40,36),true);
  }
});

test('effect text, costs and cooldowns fit the three-card offer and codex at compact widths',t=>{
  for(const [width,height] of [[667,375],[844,390]]) {
    const {ui,R,YY:Y,run}=enter(t,width,height);
    const ids=[...catalog(R),...Object.keys(R.signatures).map(k=>'craft:'+k)];
    for(const c of Y.CHARS)for(const sk of c.acts) {
      for(const type of ['learn','art','flow',...Object.keys(R.upgrades)])ids.push(type+':'+sk);
    }
    ui.g.measureText=text=>{
      const size=Number(ui.g.font.match(/([0-9.]+)px/)?.[1]||14);
      return {width:[...text].reduce((sum,c)=>sum+size*(c.charCodeAt(0)>127?1.08:c===' '?.32:.58),0)};
    };
    ui.textWidths.clear();ui.wrappedText.clear();
    const wrap=ui.fitWrap.bind(ui), line=ui.fitLine.bind(ui);
    ui.fitWrap=(...args)=>{assert.ok(wrap(...args),args[0]);return true;};
    ui.fitLine=(...args)=>{const out=line(...args);assert.equal(out,args[0]);return out;};
    const w=Math.min(1060,ui.W-40),h=Math.min(372,ui.H-66-Math.max(60,ui.capB+6));
    const counts=R.kit.status(run).counts;
    for(const id of ids) {
      const c=R.describe(id,run);
      assert.ok(c.desc,id);
      assert.doesNotMatch(c.desc,/undefined|摊主手记|对手可以|对手可用|建议|用这招|大幅|应对方法/);
      if(c.active)assert.ok(c.desc.includes(c.cd+' 秒'),id);
      if(c.benefit)assert.ok(c.cost&&c.desc.includes(c.cost),id);
      if(c.skill)assert.ok(c.desc.includes(Y.SKILLS[c.skill].name),id);
      if(id.startsWith('learn:'))assert.equal(c.desc,R.skillText(c.icon));
      ui.cupTrialCard({...c,direction:c.tags?.[0]},0,0,(w-24)/3,h-44,{synergyCounts:counts});
      ui.cupTrialCard(c,0,0,w-12-Math.round((w-12)*.65),h-34);
    }
  }
});

test('touching a recipe, missing card, resonance and skill does not modify the build',t=>{
  const {app,run,R,ui,click,texts}=enter(t);
  for(const id of ['force0','thunder','flash','mint']){
    run.build.picks.push({id,round:1});R.kit.receive(run,id);
  }
  const saved=JSON.stringify(run.build);
  app.show('cupBuild');
  click('cup-load-item-force0');click('cup-related-storm');
  assert.equal(ui.work.combo,'storm');
  assert.ok(texts.includes('还差 1 张'));
  click('cup-piece-gStorm');assert.equal(ui.work.info.piece,'gStorm');
  click('cup-detail-back');assert.equal(ui.work.info,null);
  click('cup-syn-power');assert.equal(ui.work.info.tag,'power');
  click('cup-load-skill-tafeng');assert.equal(ui.work.info.skill,'tafeng');
  click('cup-load-active');click('cup-load-item-mint');
  assert.equal(ui.work.pick,'mint');
  assert.equal(JSON.stringify(run.build),saved);
});
