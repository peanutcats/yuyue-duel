'use strict';

// Local-only experiment. The game sees an in-memory WeChat API and a virtual
// clock. The numbers describe client calls, not provider billing windows.
const {loadGame}=require('./wechat-test-harness');
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const start=Date.parse('2026-12-22T14:00:00+08:00');
async function scenario(name, linked, action) {
  const storage=new Map(),calls={};
  const count=key=>{calls[key]=(calls[key]||0)+1;};
  const user={id:'YY0000000000000001',nickname:'本地测试'};
  let remote, h;
  if(action==='link'){
    const seed=loadGame({timeOrigin:start,storage});
    seed.YY.Profile.setStars('1-1',3);
    seed.app.destroy();
  }
  if(linked){
    const seed=loadGame({timeOrigin:start});
    remote=seed.app.account.capture();
    seed.app.destroy();
    storage.set('yuyue.cloud.current',JSON.stringify(user.id));
    storage.set('yuyue.cloud.cache.'+user.id,JSON.stringify({user,save:remote,revision:1,dirty:false}));
  }
  h=loadGame({timeOrigin:start,storage,showAnnouncement:true,wxOverrides:{
    login({success}){count('wx.login');success({code:'mock'});},
    cloud:{
      init(){count('cloud.init');},
      connectContainer(){throw Error('Unexpected socket request');},
      async callContainer({method,path,data}){
        count(method+' '+path);
        if(path.includes('bookings'))return {statusCode:200,data:{now:h.app.bookings.now(),mine:[],open:[]}};
        if(path==='/api/announcement')return {statusCode:200,data:{ok:true}};
        if(method==='PUT')remote=data.save;
        return {statusCode:200,data:{user,token:'mock',revision:remote?1:0,save:remote||null}};
      },
    },
  }});
  try {
    h.app.drawFrame=()=>{};
    await wait();h.frames(1,550);await wait();
    if(h.app.screen==='announcement')h.app.closeAnnouncement();
    if(action==='play') h.app.startAI('normal');
    if(action==='account'||action==='link')await h.app.account.authToken();
    if(action==='link'&&remote?.profile.stages['1-1']!==3)throw Error('首次绑定未保留已有进度');
    if(action==='bulletin')h.app.show('announcement');
    await wait();
    for(let i=0;i<20;i++){h.frames(1,15000);await wait();}
    if(action==='wake')for(let i=0;i<3;i++){
      h.events.Hide();await wait();h.advance(3000);h.events.Show({});await wait();h.frames(1,550);await wait();
    }
    return {name,calls,requests:Object.entries(calls).reduce((n,[k,v])=>n+(k.includes('/')?v:0),0)};
  } finally {h.app.destroy();}
}
(async()=>{
  const result=[];
  for(const args of [['新玩家首页',false],['本机人机模式',false,'play'],['老玩家首页',true],
    ['老玩家切回三次',true,'wake'],['主动打开公告',false,'bulletin'],['主动登录',false,'account'],
    ['游客重启后绑定微信',false,'link']]){
    result.push(await scenario(...args));
  }
  console.log(JSON.stringify(result,null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
