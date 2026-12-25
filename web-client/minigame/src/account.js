'use strict';
class CloudAccount{
constructor(Y,P,config,options={}){
this.Y=Y;this.P=P;this.config=config;this.options=options;this.wx=P.wx||{};
this.enabled=config.account?.enabled!==false&&(!!options.request||typeof this.wx.login==='function');
this.status=this.enabled?'offline':'unavailable';this.message=this.enabled?'等待微信登录':'请在微信小游戏中登录云存档';this.revision=0;this.serial=0;this.retry=0;this.dirty=false;
this.rawSet=P.setStorage.bind(P);this.legacy=!!(P.getStorage('yuyue.sixteen.profile')||P.getStorage('yuyue.profile'));
this.signedOut=P.getStorage('yuyue.cloud.signedOut')==='true';
if(!this.enabled)return;
const id=P.read('yuyue.cloud.current',null),c=id&&P.read('yuyue.cloud.cache.'+id,null);
if(c?.user?.id===id&&c.save){this.user=c.user;this.revision=c.revision||0;this.dirty=!!c.dirty;this.updatedAt=c.updatedAt;this.apply(c.save);}
const prev=Y.Profile.onSave;Y.Profile.onSave=d=>{prev?.(d);if(!this.applying)this.changed();};
P.setStorage=(k,v)=>{const ok=this.rawSet(k,v);if(k==='yuyue.controls.v1')try{this.controls=JSON.parse(v);}catch(_){}if(!this.applying&&['yuyue.settings','yuyue.controls.v1'].includes(k))this.changed();return ok;};
}
capture(){return this.Y.CloudSave.clean({profile:this.Y.Profile.d,settings:this.getSettings?.()||this.P.read('yuyue.settings',{}),controls:this.controls||this.P.read('yuyue.controls.v1',null)});}
get cachedUser(){return (this.token || (!this.P.web&&!this.signedOut)) ? this.user : null;}
cache(save){
  if(!this.user)return;
  save ||= this.capture();
  this.localState=JSON.stringify(save);
  this.cacheError=this.rawSet('yuyue.cloud.cache.'+this.user.id,JSON.stringify({user:this.user,revision:this.revision,save,dirty:this.dirty,updatedAt:this.updatedAt}))===false;
}
foreground(hasBooking){
  if(!this.enabled||this.disposed||this.P.hidden?.())return;
  if(this.P.web){if(this.token)this.sync().catch(()=>{});return;}
  if(!this.cachedUser || this.conflict || this.pending)return;
  if(!this.dirty && (!hasBooking || (this.token && (!this.expires || this.expires>Date.now()))))return;
  this.sync({reuse:true}).catch(()=>{});
}
changed(){
if(!this.enabled||this.applying||this.disposed)return;
const save=this.user?this.capture():null;
if(save&&!this.cacheError&&this.localState===JSON.stringify(save))return;
this.serial++;this.dirty=true;this.cache(save);
if(this.pending){if(!this.user||this.user.id===this.pending.remote.user.id){const r=this.pending.remote;this.pending=null;this.user=r.user;this.setConflict(r);}return;}
if(this.conflict)return;
this.status=this.token?'pending':'offline';this.message=this.cacheError?'设备缓存写入失败，请保持联网完成同步':this.token?'有进度等待上传':'进度已保留，联网后同步';this.schedule();
}
schedule(ms=this.P.web?800:5000){
  // An existing linked account can back up real changes without logging in on launch.
  if(this.disposed||this.timer||(!this.token&&!this.cachedUser)||this.conflict||this.pending||this.P.hidden?.())return;
  this.timer=setTimeout(()=>{
    this.timer=null;
    if(this.P.hidden?.()||!this.dirty||this.disposed||this.conflict||this.pending)return;
    if(this.token && (!this.expires || Date.now()<this.expires))this.flush().catch(()=>{});
    else this.foreground(false);
  },ms);
  this.timer.unref?.();
}
apply(save){
this.applying=true;
try{save=this.Y.CloudSave.clean(save);this.Y.Profile.load(save.profile);this.Y.Profile.save();this.controls=save.controls;this.rawSet('yuyue.settings',JSON.stringify(save.settings));this.rawSet('yuyue.controls.v1',JSON.stringify(save.controls));this.onApply?.(save);}finally{this.applying=false;}
}
adopt(remote,save=remote.save){
if(this.canApply&&!this.canApply()){this.pending={remote,save};this.status='waiting';this.message='云存档已就绪，返回主页后载入';return;}
this.pending=null;this.user=remote.user;this.revision=remote.revision;this.updatedAt=remote.updatedAt;this.dirty=false;this.conflict=null;
this.apply(save||this.Y.CloudSave.clean(null));this.rawSet('yuyue.cloud.current',JSON.stringify(this.user.id));this.cache();this.status='synced';this.message='云存档已同步';
}
applyPending(){if(this.pending&&(!this.canApply||this.canApply())){const p=this.pending;this.adopt(p.remote,p.save);}}
async request(path,method='GET',data,token=this.token){
if(this.options.request)return this.options.request(path,method,data,token);
const header={'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})};let res;
if(this.config.networkTransport==='cloud'){
const cl=this.wx.cloud,cfg=this.config.cloud;if(!cl?.callContainer)throw Error('当前环境暂不支持云存档，请在微信中重新进入');
await this.timeout(require('./cloud-ready')(this.P,cfg.env));
res=await this.timeout(cl.callContainer({config:{env:cfg.env},path,method,header:{...header,'X-WX-SERVICE':cfg.service},data}));
}else{
const base=this.config.account?.apiUrl||String(this.config.serverUrl||'').replace(/^ws/,'http').replace(/\/ws$/,'');
if(!/^https:\/\//.test(base)&&!(this.config.allowLocalhost&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)))throw Error('云存档地址尚未配置');
res=await this.timeout(new Promise((ok,no)=>this.wx.request({url:base+path,method,header,data,timeout:12000,success:ok,fail:no})));
}
let body;try{body=typeof res.data==='string'?JSON.parse(res.data):res.data;}catch(_){throw Error('暂时无法同步进度，请稍后重试');}
if(res.statusCode<200||res.statusCode>=300)throw Object.assign(Error(body?.message||'云存档暂不可用'),{status:res.statusCode,code:body?.code,current:body?.current});return body;
}
timeout(p){return new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('网络连接超时，进度已保留')),14000);t.unref?.();Promise.resolve(p).then(ok,no).finally(()=>clearTimeout(t));});}
async login(w){
if(!this.enabled)throw Error(this.message);if(this.logging)return this.logging;
this.status='logging';this.message='正在使用微信登录…';
this.logging=(async()=>{
const d=await this.timeout(new Promise((ok,no)=>this.wx.login({timeout:10000,success:ok,fail:no})));
const r=await this.request('/api/account/login','POST',{code:d.code},null);this.token=r.token;this.expires=r.expires;
this.signedOut=false;this.rawSet('yuyue.cloud.signedOut','');
await this.reconcile(r);this.syncedAt=Date.now();await this.bindWechatProfile(w).catch(()=>{});return this.user;
})().catch(e=>{this.failed(e);throw e;}).finally(()=>{this.logging=null;});return this.logging;
}
canonicalSave(save){
const clean=save?.profile && this.Y.CloudSave?.clean ? this.Y.CloudSave.clean(save) : save;
const norm=v=>Array.isArray(v)?v.map(norm):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,norm(v[k])])):v;
return JSON.stringify(norm(clean));
}
async reconcile(r){
if(this.disposed)return;const same=this.user?.id===r.user.id,claim=this.P.read('yuyue.cloud.migrated',null),loc=this.capture();
const sameData=!!r.save&&this.canonicalSave(loc)===this.canonicalSave(r.save);
if(same&&sameData){
  this.user=r.user;this.revision=r.revision;this.dirty=false;this.updatedAt=r.updatedAt;
  this.status='synced';this.message='云存档已同步';this.cache(loc);return;
}
if(same&&(this.dirty||!r.save)||!this.user&&!claim&&(this.legacy||this.dirty)){
this.user=r.user;this.rawSet('yuyue.cloud.current',JSON.stringify(this.user.id));
if(!r.save||same&&this.revision===r.revision){this.revision=r.revision;this.dirty=true;this.cache();await this.flush();}
else if(sameData)this.adopt(r);else this.setConflict(r);
}else{
  this.adopt(r);
  if(!this.pending&&!r.save){this.dirty=true;await this.flush();}
}
if(!claim)this.rawSet('yuyue.cloud.migrated',JSON.stringify(r.user.id));
}
setConflict(r){this.telemetry?.event('save_conflict',{local:this.revision,remote:r.revision});this.conflict=r;this.status='conflict';this.message='本机与云端记录不同，请选择继续使用的进度';this.cache();}
failed(e){this.status='offline';this.message=e?.message||e?.errMsg||'连接失败，进度已保留';if(e?.status===401)this.token=null;this.cache();}
async flush(){
if(this.disposed||this.pending||this.conflict||!this.dirty)return;if(!this.token)throw Error('请先使用微信登录');if(this.writing)return this.writing;
const ser=this.serial,ow=this.user?.id,save=this.capture();this.status='syncing';this.message='正在同步云存档…';
this.writing=this.request('/api/account/save','PUT',{baseRevision:this.revision,save}).then(r=>{
if(this.disposed||this.user?.id!==ow)return;this.revision=r.revision;this.updatedAt=r.updatedAt;this.dirty=this.serial!==ser;this.syncedAt=Date.now();
this.status=this.dirty?'pending':'synced';this.message=this.dirty?'新进度等待同步':'云存档已同步';this.cache();this.retry=0;
if(!this.dirty&&ow)try{
  const key='yuyue.cloud.branch.'+ow;
  if(this.P.removeStorage)this.P.removeStorage(key);
  else this.wx.removeStorageSync?.((this.P.storagePrefix||'')+key);
}catch(_){}
}).catch(e=>{if(e.status===409&&e.current)this.setConflict(e.current);else{this.failed(e);if(this.token)this.schedule(Math.min(60000,5000*2**this.retry++));}throw e;}).finally(()=>{this.writing=null;if(this.dirty&&this.status==='pending')this.schedule();});return this.writing;
}
sync({reuse=false}={}){
  if(this.logging)return this.logging;
  if(!this.syncing)this.syncing=this.syncNow(reuse).finally(()=>{this.syncing=null;});
  return this.syncing;
}
async syncNow(reuse){
if(!this.enabled||this.disposed||this.conflict)return;
if(this.wx.checkSession&&this.token){const ok=await new Promise(r=>this.wx.checkSession({success:()=>r(true),fail:()=>r(false)}));if(!ok)return this.login();}
if(!this.token||this.expires&&Date.now()>=this.expires)return this.login();
if(this.pending){this.applyPending();if(this.pending)return;}if(this.conflict)return;
try{
  if(this.dirty){await this.flush();return;}
  const age=Date.now()-this.syncedAt;
  if(reuse&&age>=0&&age<60000)return;
  const token=this.token,serial=this.serial;
  const remote=await this.request('/api/account/save');
  if(this.disposed||this.token!==token||this.serial!==serial||this.writing)return;
  await this.reconcile(remote);
  this.syncedAt=Date.now();
  if(!this.userInfoSynced&&this.token&&!this.conflict&&!this.pending){this.userInfoSynced=true;this.refreshUserInfo().catch(()=>{});}
}catch(e){if(!this.conflict)this.failed(e);throw e;}
}
async authToken(){await this.sync({reuse:true});if(this.conflict)throw Error('请先在「个人资料」选择游戏进度');if(!this.token||this.pending)throw Error('请先返回主页载入游戏进度');return this.token;}
async resolve(which){
if(!['cloud','local'].includes(which))throw Error('请选择本机或云端进度');const r=this.conflict;if(!r)return;
if(this.canApply&&!this.canApply())throw Error('请先返回主页处理存档');
if(this.rawSet('yuyue.cloud.branch.'+this.user.id,JSON.stringify({savedAt:new Date().toISOString(),save:this.capture(),revision:this.revision}))===false)throw Error('本机进度备份失败，请检查设备存储后重试');
this.conflict=null;if(which==='cloud'){this.adopt(r);return;}
const prevRevision=this.revision;
this.revision=r.revision;this.dirty=true;this.serial++;try{await this.flush();}catch(e){if(!this.conflict){this.revision=prevRevision;this.setConflict(r);}throw e;}
}
async updateUserInfo(d){return this.savePublicProfile('/api/account/userinfo',{rawData:d.rawData,signature:d.signature});}
acceptUser(u){this.user=u;if(this.conflict?.user?.id===u.id)this.conflict.user=u;if(this.pending?.remote?.user?.id===u.id)this.pending.remote.user=u;this.cache();this.onUserChange?.(u);}
cleanNick(v){return typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim():'';}
isDefaultNick(u=this.user){const n=String(u?.nickname||'').trim();return !u?.id||!n||n==='羽友 '+String(u.id).slice(-6);}
savePublicProfile(path,data){
const w=(this.profileWriting||Promise.resolve()).catch(()=>{}).then(async()=>{const r=await this.request(path,'POST',data);this.acceptUser(r.user);return this.user;});
this.profileWriting=w;return w.catch(e=>{if(e.status===401)this.failed(e);throw e;}).finally(()=>{if(this.profileWriting===w)this.profileWriting=null;});
}
async updateNickname(v,o={}){const n=this.cleanNick(v);if(!n||[...n].length>24)throw Error('昵称需为 1–24 个字符');return this.savePublicProfile('/api/account/profile',o.defaultOnly?{nickname:n,defaultOnly:true}:{nickname:n});}
async bindDefaultNickname(v){const n=[...this.cleanNick(v)].slice(0,24).join('');return n&&n!=='微信用户'&&this.token&&this.isDefaultNick()?this.updateNickname(n,{defaultOnly:true}):null;}
async bindWechatProfile(w){
if(!this.token)return null;this.userInfoSynced=true;
const r=await this.refreshUserInfo(!!w?.userInfo).catch(()=>null);if(r||!w?.userInfo)return r;
if(w.rawData&&w.signature)try{return await this.updateUserInfo(w);}catch(_){}
return w.userInfo.nickName?this.bindDefaultNickname(w.userInfo.nickName).catch(()=>null):null;
}
async refreshUserInfo(force=false){
if(!this.token||!this.wx.getUserInfo)return null;
if(!force){if(!this.wx.getSetting)return null;const s=await new Promise((r,j)=>this.wx.getSetting({success:r,fail:j}));if(!s?.authSetting?.['scope.userInfo'])return null;}
const d=await new Promise((r,j)=>this.wx.getUserInfo({withCredentials:true,lang:'zh_CN',success:r,fail:j}));
if(d?.rawData&&d?.signature)try{return await this.updateUserInfo(d);}catch(e){if(d?.userInfo?.nickName)return this.bindDefaultNickname(d.userInfo.nickName).catch(()=>null);throw e;}
return d?.userInfo?.nickName?this.bindDefaultNickname(d.userInfo.nickName):null;
}
async history(){return (await this.request('/api/account/history')).history||[];}
async restore(e){if(this.dirty||this.conflict)throw Error('请先完成当前存档同步');this.adopt(await this.request('/api/account/save','PUT',{baseRevision:this.revision,save:e.save}));}
async logout(){if(this.token)await this.request('/api/account/logout','POST',{});this.token=null;this.expires=null;this.signedOut=true;this.rawSet('yuyue.cloud.signedOut','true');this.status='offline';this.message='已退出登录，设备上的进度已保留';}
dispose(){this.disposed=true;clearTimeout(this.timer);this.timer=null;}
}
if(typeof module!=='undefined')module.exports=CloudAccount;else globalThis.YY.CloudAccount=CloudAccount;
