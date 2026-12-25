'use strict';
// 仅用本地可信的历史工程目录和本机内存 SQLite。每个服务版本需在独立 Node 进程运行。
// node docs/review-141/versions.cjs <1.40 工程目录> [服务端工程目录]
const path = require('node:path');
const {loadGame} = require('../../tools/wechat-test-harness');
if (!process.argv[2]) throw Error('请指定 1.40 工程目录，操作见报告附录');
const oldClient = require(path.resolve(process.argv[2], 'tools/wechat-test-harness'));
const root = process.argv[3] ? path.resolve(process.argv[3]) : path.resolve(__dirname, '../..');
const {Accounts} = require(path.join(root, 'server/accounts'));
const {SQLiteStore} = require(path.join(root, 'server/account-store'));
function observe(label, p) {
  console.log(label, JSON.stringify({rosterV:p.rosterV??null, checkIn:p.retention?.checkInDays??null,
    marks:p.tournament.progress.marks, selected:p.sel.char, ruibao:p.chars.includes('ruibao'),
    count:p.chars.length, stages:Object.keys(p.stages).length}));
}
function legacy() {
  const h=oldClient.loadGame(), p=h.YY.Profile;
  try {
    // 按旧版奖励表构造一份剧情全通存档，省略比赛和剧情演出。
    for(const st of h.YY.STAGES){
      p.setStars(st.id,3);
      for(const id of st.rewards?.chars||[])p.unlock('char',id);
    }
    p.choose('char','xiaohong'); p.save();
    observe('1.40 已获剧情奖励',p.d);
  } finally {h.app.destroy();}
  for(let i=1;i<=3;i++){
    const next=loadGame({storage:h.storage});
    try {
      observe('1.41 本机读取 '+i,next.YY.Profile.d);
      next.YY.Profile.save();
    } finally {next.app.destroy();}
  }
}
async function roundtrip(){
  const service=new Accounts({store:new SQLiteStore(':memory:'),exchange:async()=>({openid:'qa-local-only',key:'local'})});
  const day1=Date.parse('2026-12-15T12:00:00+08:00');
  const h=loadGame({timeOrigin:day1+3*86400000}), Y=h.YY, p=Y.Profile;
  const older=oldClient.loadGame();
  try {
    const session=await service.authenticate((await service.login('test-case')).token);
    for(let i=0;i<4;i++)Y.Retention.claimCheckIn(p.d,day1+86400000*i);
    if(!p.buyChar('ruibao').ok || !p.choose('char','ruibao'))throw Error('无法建立签到兑换样本');
    const src=h.app.account.capture();
    observe('新客户端上传前',src.profile);
    const first=await service.write(session,{baseRevision:0,save:src});
    observe('账号服务写入后',first.save.profile);
    h.app.account.apply(first.save);
    observe('新客户端读回',h.app.account.capture().profile);
    older.app.account.apply(first.save);
    older.YY.Profile.setStars('0-1',2);
    const back=await service.write(session,{baseRevision:first.revision,save:older.app.account.capture()});
    h.app.account.apply(back.save);
    observe('旧客户端保存后新客户端再次读回',h.app.account.capture().profile);
  } finally {h.app.destroy();older.app.destroy();await service.close();}
}
legacy();
roundtrip().catch(e=>{console.error(e);process.exitCode=1;});
