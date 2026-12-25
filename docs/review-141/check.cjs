'use strict';
// 只使用仓库中的本机 wx 模拟器和内存数据。打印观察值，修复后可对照报告复测。
const {loadGame} = require('../../tools/wechat-test-harness');
const vm = require('node:vm');
const show = (name,data)=>console.log(name, JSON.stringify(data));
function observe(options, fn) {
  const h=loadGame(options);
  try {fn(h,h.app,h.YY);} finally {h.app.destroy();}
}
function finish(a,winner) {
  Object.assign(a.match,{phase:'over',winner,score:winner===0?[7,3]:[3,7]});
  a.showResult(a.match);
}
for(const courtMode of ['2d','3d']) observe({},(h,a,Y)=>{
  vm.runInContext('let rng=141;Math.random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296)',h.context);
  a.startAI('normal',{opp:'canglan'},{courtMode,skills:true,venue:'arena'});
  const m=a.match, player=Y.createAI(m,0,'hard','dingding');
  let casts=0;
  for(let i=0;i<1200/Y.C.DT&&m.winner<0;i++){
    player.update(Y.C.DT); a.ais[0].update(Y.C.DT); m.step(Y.C.DT);
    for(const e of m.events.splice(0)){
      if(e.type==='skill' && e.p===0)casts++;
      a.handleEvent(e,m);
    }
  }
  if(m.winner<0)throw Error('Match timeout');
  a.showResult(m);
  show('技能任务',{courtMode,score:m.score,casts,statsSkills:m.stats[0].skills??null,featured:Y.Profile.d.retention.dailyProgress.featured});
});
const reports=[];
observe({wxOverrides:{reportEvent:(name,p)=>{if(name==='match_end')reports.push(p)}}},(h,a,Y)=>{
  a.startLocal();finish(a,1);
  show('同屏败局',{historyWon:a.result.battle.won,dailyWin:Y.Profile.d.retention.dailyProgress.win,reports});
  h.frames(3);
  const label=a.ui.buttons.find(b=>b.id==='result-menu')?.label;
  h.click('result-menu');
  show('同屏结算返回',{label,destination:a.screen});
});
observe({},(h,a,Y)=>{
  const failed=[];
  for(const t of a.achievementEntries().filter(t=>t.hero&&!t.earned)){
    a.show('account');a.goToAchievement(t.id);
    if(a.screen==='ai'&&a.myChar()!==t.hero)failed.push(t.hero);
  }
  show('成就跳转',{wrong:failed.length,heroes:failed});
  const all=Y.STAGES.flatMap(s=>(s.rewards?.chars||[]).map(id=>({stage:s.id,id,price:Y.CHAR_PRICES[id]})));
  show('故事与兑换重复',{roles:all.filter(r=>r.price),priceTotal:all.reduce((acc,r)=>acc+(r.price||0),0)});
  const old={v:6,chars:['dingding','zhuzhu','sun','dong','pupil','linyu','muqiu','xiaoguan','xiaohong','bobo','miaomiao','mage','nan'],
    sel:{char:'xiaohong'},campaign:{revision:'sixteen-v3'},stages:{'2-3':3,'1-4':3,'8-2':3,'5-4':3,'11-1':3},tournament:{progress:{riskBoss:3}}};
  const first=Y.Profile.clean(old),second=Y.Profile.clean(first);
  show('旧档连续读取',{before:old.chars,first:first.chars,second:second.chars,selected:first.sel.char});
  show('相同进度比较',{sameAfterClean:JSON.stringify(Y.CloudSave.clean({profile:first}))===JSON.stringify(Y.CloudSave.clean({profile:second})),canonical:a.account.canonicalSave({profile:first})===a.account.canonicalSave({profile:second})});
});
let announce,apply=0;
observe({wxOverrides:{getUpdateManager:()=>({onUpdateReady:cb=>announce=cb,applyUpdate:()=>apply++})}},(h,a)=>{
  a.startQuick();announce();
  show('更新弹窗模拟确认',{mode:a.mode,phase:a.match.phase,paused:a.paused,apply});
});
observe({timeOrigin:Date.parse('2026-12-18T12:00:00+08:00')},(h,a,Y)=>{
  a.startQuick();h.events.Hide();h.advance(90000);h.events.Show({query:{}});a.togglePause();finish(a,0);
  show('切后台90秒',{simulation:a.match.time,recorded:a.result.battle.seconds});
});
async function cloud(){
  const h=loadGame();
  try {
    const c=h.app.account, delays=[];
    c.enabled=true; c.token='local-placeholder'; c.dirty=true;
    c.schedule=delay=>delays.push(delay);
    c.request=async()=>{throw Error('local offline simulation')};
    for(let i=0;i<5;i++)await c.flush().catch(()=>{});
    show('首次上传连续失败',{delays,finite:Number.isFinite(c.retry)});
  } finally {h.app.destroy();}
}
for (const [width,height] of [[568,320],[667,375],[844,390],[932,430],[1024,768],[1180,820],[1366,1024]]) {
  observe({width,height},(h,a)=>{
    h.click('tournament');h.click('cup-format-eight');a.ui.draw();
    show('八强赛选择球场',{width,height,courtButtons:a.ui.buttons.filter(b=>b.id.startsWith('court-mode-')).map(b=>b.id)});
  });
}
observe({},(h,a)=>{
  const draw=a.drawFrame, log=[];
  h.context.console={...console,error:(...args)=>log.push(args[0])};
  a.drawFrame=()=>{throw Error('simulated renderer error')};
  h.frames(10);
  a.drawFrame=draw;
  h.frames(60);
  show('模拟连续绘制失败后恢复组件',{errors:log.length,frameScheduled:a.raf!=null,running:a.running});
});
async function ads(){
  const adLog=[];
  let adLoaded;
  const h=loadGame({wxOverrides:{
    createCustomAd({style}){return {style,show(){adLog.push('native.show')},destroy(){},hide(){adLog.push('native.hide')}}},
    createInterstitialAd(){return {onLoad(f){adLoaded=f},show(){adLog.push('interstitial.show')},destroy(){}}}
  }});
  try {
    const a=h.app;
    h.context.console={...console,info:()=>{}};
    adLoaded();a.startQuick();h.advance(12000);finish(a,0);h.frames(3);
    await new Promise(resolve=>setImmediate(resolve));
    const before=a.P.now();h.click('result-menu');
    await new Promise(resolve=>setImmediate(resolve));
    show('普通结算退出模拟',{elapsedMs:Math.round(before),adLog});
  } finally {h.app.destroy();}
}
cloud().then(ads).catch(e=>{console.error(e);process.exitCode=1;});
