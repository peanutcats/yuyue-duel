'use strict';
class CloudAccount{
constructor(Y,P,config,options={}){
this.Y=Y;this.P=P;this.config=config;this.options=options;this.wx=P.wx||{};
this.enabled=config.account?.enabled!==false&&(!!options.request||typeof this.wx.login==='function');
this.status=this.enabled?'offline':'unavailable';this.message=this.enabled?'等待微信登录':'请在微信小游戏中登录云存档';this.revision=0;this.serial=0;this.dirty=false;
this.rawSet=P.setStorage.bind(P);this.legacy=!!(P.getStorage('yuyue.sixteen.profile')||P.getStorage('yuyue.profile'));
if(!this.enabled)return;
const id=P.read('yuyue.cloud.current',null),c=id&&P.read('yuyue.cloud.cache.'+id,null);
if(c?.user?.id===id&&c.save){this.user=c.user;this.revision=c.revision||0;this.dirty=!!c.dirty;this.updatedAt=c.updatedAt;this.apply(c.save);}
const prev=Y.Profile.onSave;Y.Profile.onSave=d=>{prev?.(d);if(!this.applying)this.changed();};
P.setStorage=(k,v)=>{const ok=this.rawSet(k,v);if(k==='yuyue.controls.v1')try{this.controls=JSON.parse(v);}catch(_){}if(!this.applying&&['yuyue.settings','yuyue.controls.v1'].includes(k))this.changed();return ok;};
}
capture(){return this.Y.CloudSave.clean({profile:this.Y.Profile.d,settings:this.getSettings?.()||this.P.read('yuyue.settings',{}),controls:this.controls||this.P.read('yuyue.controls.v1',null)});}
cache(){if(this.user)this.cacheError=this.rawSet('yuyue.cloud.cache.'+this.user.id,JSON.stringify({user:this.user,revision:this.revision,save:this.capture(),dirty:this.dirty,updatedAt:this.updatedAt}))===false;}
changed(){
if(!this.enabled||this.applying)return;this.serial++;this.dirty=true;this.cache();
if(this.pending){if(!this.user||this.user.id===this.pending.remote.user.id){const r=this.pending.remote;this.pending=null;this.user=r.user;this.setConflict(r);}return;}
if(this.conflict)return;
this.status=this.token?'pending':'offline';this.message=this.cacheError?'设备缓存写入失败，请保持联网完成同步':this.token?'有进度等待上传':'进度已保留，联网后同步';this.schedule();
}
schedule(ms=800){if(this.disposed||this.timer||!this.token||this.conflict||this.pending)return;this.timer=setTimeout(()=>{this.timer=null;this.flush().catch(()=>{});},ms);this.timer.unref?.();}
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
if(!this.cloudReady)this.cloudReady=Promise.resolve(cl.init({env:cfg.env,traceUser:false})).catch(e=>{this.cloudReady=null;throw e;});
await this.cloudReady;res=await this.timeout(cl.callContainer({config:{env:cfg.env},path,method,header:{...header,'X-WX-SERVICE':cfg.service},data}));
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
await this.reconcile(r);await this.bindWechatProfile(w).catch(()=>{});return this.user;
})().catch(e=>{this.failed(e);throw e;}).finally(()=>{this.logging=null;});return this.logging;
}
async reconcile(r){
if(this.disposed)return;const same=this.user?.id===r.user.id,claim=this.P.read('yuyue.cloud.migrated',null),loc=this.capture();
if(same&&!this.dirty&&this.revision===r.revision&&r.save&&JSON.stringify(loc)===JSON.stringify(r.save)){this.user=r.user;this.updatedAt=r.updatedAt;this.status='synced';this.message='云存档已同步';this.cache();return;}
if(same&&this.dirty||!this.user&&!claim&&(this.legacy||this.dirty)){
this.user=r.user;this.rawSet('yuyue.cloud.current',JSON.stringify(this.user.id));
if(!r.save||same&&this.revision===r.revision){this.revision=r.revision;this.dirty=true;this.cache();await this.flush();}
else if(JSON.stringify(loc)===JSON.stringify(r.save))this.adopt(r);else this.setConflict(r);
}else this.adopt(r);
if(!claim)this.rawSet('yuyue.cloud.migrated',JSON.stringify(r.user.id));
if(!this.pending&&!r.save&&!this.dirty){this.dirty=true;await this.flush();}
}
setConflict(r){this.conflict=r;this.status='conflict';this.message='本机与云端记录不同，请选择继续使用的进度';this.cache();}
failed(e){this.status='offline';this.message=e?.message||e?.errMsg||'连接失败，进度已保留';if(e?.status===401)this.token=null;this.cache();}
async flush(){
if(this.disposed||this.pending||this.conflict||!this.dirty)return;if(!this.token)throw Error('请先使用微信登录');if(this.writing)return this.writing;
const ser=this.serial,ow=this.user?.id,save=this.capture();this.status='syncing';this.message='正在同步云存档…';
this.writing=this.request('/api/account/save','PUT',{baseRevision:this.revision,save}).then(r=>{
if(this.disposed||this.user?.id!==ow)return;this.revision=r.revision;this.updatedAt=r.updatedAt;this.dirty=this.serial!==ser;
this.status=this.dirty?'pending':'synced';this.message=this.dirty?'新进度等待同步':'云存档已同步';this.cache();this.retry=0;
}).catch(e=>{if(e.status===409&&e.current)this.setConflict(e.current);else{this.failed(e);if(this.token)this.schedule(Math.min(60000,5000*2**(this.retry++||0)));}throw e;}).finally(()=>{this.writing=null;if(this.dirty&&this.status==='pending')this.schedule();});return this.writing;
}
async sync(){
if(!this.enabled)return;if(this.logging)return this.logging;
if(this.wx.checkSession&&this.token){const ok=await new Promise(r=>this.wx.checkSession({success:()=>r(true),fail:()=>r(false)}));if(!ok)return this.login();}
if(!this.token||this.expires&&Date.now()>=this.expires)return this.login();
if(this.pending){this.applyPending();if(this.pending)return;}if(this.conflict)return;
try{if(this.dirty)await this.flush();if(this.conflict)return;await this.reconcile(await this.request('/api/account/save'));if(!this.userInfoSynced&&this.token&&!this.conflict&&!this.pending){this.userInfoSynced=true;this.refreshUserInfo().catch(()=>{});}}catch(e){if(!this.conflict)this.failed(e);throw e;}
}
async authToken(){await this.sync();if(this.conflict)throw Error('请先在「个人资料」选择游戏进度');if(!this.token||this.pending)throw Error('请先返回主页载入游戏进度');return this.token;}
async resolve(which){
if(!['cloud','local'].includes(which))throw Error('请选择本机或云端进度');const r=this.conflict;if(!r)return;
if(this.canApply&&!this.canApply())throw Error('请先返回主页处理存档');
if(this.rawSet('yuyue.cloud.branch.'+this.user.id,JSON.stringify({savedAt:new Date().toISOString(),save:this.capture(),revision:this.revision}))===false)throw Error('本机进度备份失败，请检查设备存储后重试');
this.conflict=null;if(which==='cloud'){this.adopt(r);return;}
this.revision=r.revision;this.dirty=true;this.serial++;try{await this.flush();}catch(e){if(!this.conflict)this.setConflict(r);throw e;}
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
async bindDefaultNickname(v){const n=[...this.cleanNick(v)].slice(0,24).join('');return n&&this.token&&this.isDefaultNick()?this.updateNickname(n,{defaultOnly:true}):null;}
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
async logout(){if(this.token)await this.request('/api/account/logout','POST',{});this.token=null;this.expires=null;this.status='offline';this.message='已退出登录，设备上的进度已保留';}
dispose(){this.disposed=true;clearTimeout(this.timer);this.timer=null;}
}
if(typeof module!=='undefined')module.exports=CloudAccount;else globalThis.YY.CloudAccount=CloudAccount;
