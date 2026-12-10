'use strict';
const crypto = require('node:crypto');
const { createStore } = require('./account-store');
const rankings=require('./leaderboard');
const { YY } = require('./rooms');
require('../js/cloud-save');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const fail=(status,code,message,extra)=>Object.assign(Error(message),{status,code,...extra});
const validToken=token=>typeof token==='string'&&/^[A-Za-z0-9_-]{43}$/.test(token);
const publicUser=a=>({...a.user,nickname:a.user.nickname||'羽友 '+a.user.id.slice(-6)});
const cleanNickname=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim():'';
const snapshot=a=>({user:publicUser(a),revision:a.revision,updatedAt:a.updatedAt,save:a.save});
const SAFE_TRANSPORT_CODES=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ENETUNREACH','EHOSTUNREACH','ETIMEDOUT','EPROTO','CERT_HAS_EXPIRED','CERT_NOT_YET_VALID','DEPTH_ZERO_SELF_SIGNED_CERT','SELF_SIGNED_CERT_IN_CHAIN','UNABLE_TO_VERIFY_LEAF_SIGNATURE','UNABLE_TO_GET_ISSUER_CERT_LOCALLY','ERR_TLS_CERT_ALTNAME_INVALID','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET']);
function transportCodes(error) {
  const codes=new Set(),pending=[error],seen=new Set();
  while(pending.length&&seen.size<12){const e=pending.shift();if(!e||typeof e!=='object'||seen.has(e))continue;seen.add(e);if(SAFE_TRANSPORT_CODES.has(e.code))codes.add(e.code);if(e.cause)pending.push(e.cause);if(Array.isArray(e.errors))pending.push(...e.errors.slice(0,4));}
  return [...codes];
}
function avatarUrl(value) {
  if(!value)return '';
  try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&/(^|\.)(qlogo\.cn|qpic\.cn)$/.test(u.hostname)&&value.length<=1024)return u.href;}catch(_){}
  return '';
}
class Accounts {
  constructor(options={}) {
    this.appId=(options.appId||process.env.WX_APP_ID||'wx4c24e883bac82367').trim();this.secret=(options.secret||process.env.WX_APP_SECRET||'').trim();
    this.store=options.store||createStore();this.exchange=options.exchange||this.exchangeWechat.bind(this);this.enabled=!!this.store;
    this.fetchWechat=options.fetchWechat===undefined?globalThis.fetch:options.fetchWechat;this.logger=options.logger||console;
    this.sessionTTL=options.sessionTTL||7*86400000;this.limits=new Map();this.links=new Map();
    this.rankCache=null;
    this.rankRefresh=null;
    this.rankedMatchChanged=false;
    this.rankRetryAt=0;
  }
  refreshRankings(){
    if(!this.rankRefresh){
      const changed=this.rankedMatchChanged;
      this.rankedMatchChanged=false;
      this.rankRefresh=this.store.rankingRows().then(rows=>{
        this.rankCache=rankings.compile(rows);
        this.rankRetryAt=0;
        return this.rankCache;
      }).catch(error=>{
        if(changed)this.rankedMatchChanged=true;
        this.rankRetryAt=Date.now()+5000;
        this.logger.warn?.('[leaderboard] refresh failed',error.code||error.name);
        throw error;
      }).finally(()=>{this.rankRefresh=null;});
    }
    return this.rankRefresh;
  }
  async leaderboard(kind,userId){
    // A reader following a committed match must observe a refresh started after that write.
    if(this.rankedMatchChanged && this.rankRefresh) await this.rankRefresh;
    let snapshot=this.rankCache;
    const age=snapshot?Date.now()-snapshot.at:Infinity;
    if(this.rankedMatchChanged || age>=120000){
      snapshot=await this.refreshRankings();
    }else if(age>=15000 && Date.now()>=this.rankRetryAt){
      // Refresh both boards once. Other readers can use the last completed snapshot.
      this.refreshRankings().catch(()=>{});
    }
    return rankings.page(snapshot,kind,userId);
  }
  async recordRankedMatch(result){
    if(!result||!/^[-_a-zA-Z0-9]{32}$/.test(result.id)||!Array.isArray(result.players)||result.players.length!==2||
      result.players.some(k=>typeof k!=='string'||!k||k.length>128)||result.players[0]===result.players[1]||![0,1].includes(result.winner))
      throw fail(400,'INVALID_RESULT','比赛记录无效');
    await this.store.recordRankedMatch(result.id,result.players[result.winner],result.players[1-result.winner]);
    this.rankedMatchChanged=true;
  }
  async exchangeWechat(code) {
    if(!this.secret)throw fail(503,'NOT_CONFIGURED','微信登录服务尚未配置');
    const url=new URL('https://api.weixin.qq.com/sns/jscode2session');
    url.search=new URLSearchParams({appid:this.appId,secret:this.secret,js_code:code,grant_type:'authorization_code'}).toString();
    const started=Date.now(),requestId=crypto.randomBytes(6).toString('hex');let phase='connect',r,d;
    const failure=(status,apiCode,diagnostic,message,extra={})=>{
      // Never log the URL, raw error/stack or WeChat response: these may include
      // AppSecret, login codes, session_key or OpenID. Only whitelisted metadata.
      this.logger.error('[wechat-login]',JSON.stringify({event:'code2session_failure',requestId,diagnostic,phase,elapsedMs:Date.now()-started,node:process.version,...extra}));
      return fail(status,apiCode,`${message}（${diagnostic}）`,{requestId,diagnostic});
    };
    if(typeof this.fetchWechat!=='function'||typeof globalThis.AbortSignal?.timeout!=='function')throw failure(503,'WECHAT_UNAVAILABLE','WX_RUNTIME','微信登录暂不可用，请稍后重试');
    try{
      r=await this.fetchWechat(url,{signal:AbortSignal.timeout(8000),redirect:'error',headers:{Accept:'application/json'}});
      if(r.ok){phase='response';d=await r.json();}
    }catch(e){
      const codes=transportCodes(e),extra={transportCodes:codes};
      if(e.name==='TimeoutError'||e.name==='AbortError'||codes.some(c=>/TIMEOUT|ETIMEDOUT/.test(c)))throw failure(503,'WECHAT_UNAVAILABLE','WX_TIMEOUT','服务器连接微信超时，请稍后重试',extra);
      if(codes.some(c=>['ENOTFOUND','EAI_AGAIN'].includes(c)))throw failure(503,'WECHAT_UNAVAILABLE','WX_DNS','服务器解析微信域名失败，请检查云托管网络',extra);
      if(codes.some(c=>/CERT|ISSUER|EPROTO|LEAF_SIGNATURE/.test(c)))throw failure(503,'WECHAT_UNAVAILABLE','WX_TLS','服务器无法建立微信安全连接，请检查服务运行环境',extra);
      if(e.name==='SyntaxError'&&phase==='response')throw failure(502,'WECHAT_UNAVAILABLE','WX_RESPONSE','微信登录接口返回格式异常，请稍后重试',extra);
      if(e.name==='ReferenceError')throw failure(503,'WECHAT_UNAVAILABLE','WX_RUNTIME','微信登录暂不可用，请稍后重试',extra);
      throw failure(503,'WECHAT_UNAVAILABLE','WX_NETWORK','服务器无法连接微信登录服务，请检查公网出口',extra);
    }
    if(!r.ok){
      // A response body from a proxy/WAF is not trustworthy diagnostic content.
      try{await r.body?.cancel();}catch(_){}
      const status=Number.isInteger(r.status)&&r.status>=100&&r.status<=599?r.status:502;
      throw failure(503,'WECHAT_UNAVAILABLE','WX_HTTP_'+status,'微信登录接口响应异常，请稍后重试',{httpStatus:status});
    }
    phase='wechat';
    if(d&&Number.isInteger(d.errcode)&&d.errcode!==0){
      const extra={wechatErrcode:d.errcode};
      if([40001,40013,40125].includes(d.errcode))throw failure(503,'WECHAT_CONFIG_ERROR','WX_CONFIG','微信登录服务配置异常，请检查 AppID 与 AppSecret',extra);
      if(d.errcode===45011)throw failure(429,'WECHAT_RATE_LIMIT','WX_RATE_LIMIT','微信登录请求过于频繁，请稍后重试',extra);
      if(d.errcode===-1)throw failure(503,'WECHAT_UNAVAILABLE','WX_BUSY','微信登录服务繁忙，请稍后重试',extra);
      throw failure(401,'WECHAT_LOGIN_FAILED','WX_CODE','微信登录凭证已失效，请重新登录',extra);
    }
    if(!d||typeof d.openid!=='string'||!d.openid||typeof d.session_key!=='string'||!d.session_key)throw failure(502,'WECHAT_UNAVAILABLE','WX_RESPONSE','微信登录接口返回格式异常，请稍后重试');
    return {openid:d.openid,key:d.session_key};
  }
  rate(ip,kind) {
    const key=kind+':'+ip,t=Date.now(),r=this.limits.get(key)||{at:t,n:0};
    if(t-r.at>60000){r.at=t;r.n=0;}if(++r.n>(kind==='login'?20:120))throw fail(429,'RATE_LIMIT','操作频繁，请稍后重试');
    if(this.limits.size>=5000)for(const [k,v]of this.limits){if(t-v.at>60000)this.limits.delete(k);}if(this.limits.size>=5000)this.limits.delete(this.limits.keys().next().value);
    this.limits.set(key,r);
  }
  async authenticate(token) {
    if(!this.enabled)throw fail(503,'NOT_CONFIGURED','云存档服务尚未配置');
    if(!validToken(token))throw fail(401,'UNAUTHORIZED','请先使用微信登录');
    const s=await this.store.session(hash(token));if(!s||s.expires<=Date.now())throw fail(401,'SESSION_EXPIRED','登录已过期，请重新登录');
    const a=await this.store.read(s.openid);if(!a)throw fail(401,'UNAUTHORIZED','账号不存在');
    return {...s,user:publicUser(a)};
  }
  async login(code) {
    if(!this.enabled)throw fail(503,'NOT_CONFIGURED','云存档服务尚未配置');
    if(typeof code!=='string'||! /^[\w-]{1,256}$/.test(code))throw fail(400,'INVALID_CODE','缺少有效微信登录凭证');
    const s=await this.exchange(code);if(!s||typeof s.openid!=='string'||s.openid.length>128||typeof s.key!=='string')throw fail(401,'WECHAT_LOGIN_FAILED','微信登录失败');
    const account=await this.store.update(s.openid,a=>snapshot(a));
    const token=crypto.randomBytes(32).toString('base64url'),expires=Date.now()+this.sessionTTL;
    await this.store.session(hash(token),{openid:s.openid,key:s.key,expires});
    return {...account,token,expires};
  }
  cleanSave(value) {
    if(!value||value.v!==1||!value.profile||typeof value.profile!=='object'||Array.isArray(value.profile))throw fail(400,'INVALID_SAVE','存档格式无效');
    // Bound recursive data before gameplay sanitizers inspect checkpoint content.
    let nodes=0;function walk(v,depth=0){if(++nodes>12000||depth>16)throw fail(413,'SAVE_TOO_LARGE','存档超过限制');if(v&&typeof v==='object')for(const [k,x]of Object.entries(v)){if(['__proto__','prototype','constructor'].includes(k))throw fail(400,'INVALID_SAVE','存档字段无效');walk(x,depth+1);}}
    walk(value);const save=YY.CloudSave.clean(value);if(Buffer.byteLength(JSON.stringify(save))>96*1024)throw fail(413,'SAVE_TOO_LARGE','存档超过限制');return save;
  }
  async write(s,d) {
    if(!Number.isSafeInteger(d.baseRevision)||d.baseRevision<0)throw fail(400,'INVALID_REVISION','存档版本无效');
    const save=this.cleanSave(d.save),hasJourney=!!d.save?.profile?.aiChallenges?.journey;
    return this.store.update(s.openid,a=>{
      // Older clients do not know the native 2D collection schema. Their normal
      // uploads must not erase a newer client's learning progress and medals.
      if(!hasJourney&&a.save?.profile?.aiChallenges?.journey)save.profile.aiChallenges.journey=YY.Journey.clean(a.save.profile.aiChallenges.journey);
      const previousCup=a.save?.profile?.tournament, incomingCup=d.save.profile.tournament;
      if(previousCup && (!incomingCup?.progress || (previousCup.progress?.revision===2 && incomingCup.progress.revision!==2))){
        const previous=YY.Tournament.clean(previousCup), current=save.profile.tournament;
        if(!incomingCup || previous.run?.build) save.profile.tournament=previous;
        else {
          current.progress=previous.progress;
          for(const [id,r] of Object.entries(current.records)){
            const old=previous.records[id];
            r.crowns.trial=old.crowns.trial;
            r.bestStars=Math.max(r.bestStars,old.bestStars);
            const classic=r.log.filter(e=>e.f!=='trial').map(e=>{
              const stored=old.log.find(p=>p.f===e.f&&p.at===e.at&&p.hero===e.hero);
              return stored?.medal?{...e,medal:true}:e;
            });
            r.log=classic.concat(old.log.filter(e=>e.f==='trial'))
              .sort((a,b)=>a.at-b.at).slice(-12);
          }
        }
        const journey=save.profile.aiChallenges.journey, oldJourney=a.save.profile.aiChallenges?.journey;
        for(const b of YY.Journey.catalog().filter(b=>b.metric.startsWith('cup-'))){
          if(oldJourney?.unlocked?.[b.id])journey.unlocked[b.id]=oldJourney.unlocked[b.id];
        }
        YY.Journey.syncCups(journey,save.profile.tournament.records);
      }
      const previousRun=previousCup?.run, run=save.profile.tournament.run;
      if(previousRun&&run?.format==='trial'&&!run.build.medal&&
         previousRun.format===run.format&&previousRun.seed===run.seed&&previousRun.series===run.series&&
         previousRun.hero===run.hero&&previousRun.entrants?.length===run.entrants.length&&
         run.entrants.every((id,i)=>id===previousRun.entrants[i])){
        if(previousRun.retryRound)run.retryRound=previousRun.retryRound;
        // A client that predates star purchases can omit both the payment and its gold card.
        if(previousRun.starBuys?.some(b=>!YY.CupTrial.hasStarBuy(run,b.round,b.kind))){
          const buys=previousRun.starBuys.concat((run.starBuys||[]).filter(b=>!YY.CupTrial.hasStarBuy(previousRun,b.round,b.kind)));
          const picks=Array.isArray(incomingCup.run.build.picks)?incomingCup.run.build.picks.slice():[];
          for(const pick of previousRun.build.picks){
            if(pick.gold&&YY.CupTrial.hasStarBuy(previousRun,pick.round,'vault')&&
               !picks.some(p=>p?.round===pick.round&&p.gold))picks.push(pick);
          }
          const restored=YY.Tournament.clean({...incomingCup,run:{...incomingCup.run,retryRound:run.retryRound,
            starBuys:buys,build:{...incomingCup.run.build,picks}}});
          const replay=restored.run;
          const intact=replay&&buys.every(b=>YY.CupTrial.hasStarBuy(replay,b.round,b.kind))&&
            replay.results.length===incomingCup.run.results.length&&previousRun.build.picks.every(p=>
              replay.build.picks.some(current=>current.round===p.round&&current.id===p.id&&!!current.gold===!!p.gold));
          save.profile.tournament=intact?restored:YY.Tournament.clean(previousCup);
        }
      }
      const digest=hash(JSON.stringify(save));
      // Retrying a committed write after a lost response is harmless.
      if(a.revision>0&&hash(JSON.stringify(a.save))===digest)return snapshot(a);
      if(a.revision!==d.baseRevision)throw fail(409,'SAVE_CONFLICT','另一台设备已保存其他进度',{current:snapshot(a)});
      if(a.save)a.history.unshift({revision:a.revision,updatedAt:a.updatedAt,save:a.save});a.history=a.history.slice(0,8);
      a.save=save;a.revision++;a.updatedAt=new Date().toISOString();return snapshot(a);
    });
  }
  verifyInfo(s,d) {
    if(typeof d.rawData!=='string'||Buffer.byteLength(d.rawData)>8192||typeof d.signature!=='string'||! /^[a-f0-9]{40}$/i.test(d.signature))throw fail(400,'INVALID_USERINFO','请通过微信授权按钮获取资料');
    const expected=crypto.createHash('sha1').update(d.rawData+s.key).digest();
    if(!crypto.timingSafeEqual(expected,Buffer.from(d.signature,'hex')))throw fail(401,'USERINFO_EXPIRED','微信资料凭证已过期，请重新授权');
    let info;try{info=JSON.parse(d.rawData);}catch(_){throw fail(400,'INVALID_USERINFO','微信资料格式错误');}
    const nickname=[...cleanNickname(info.nickName)].slice(0,24).join('');
    return {nickname,avatarUrl:avatarUrl(info.avatarUrl)};
  }
  async updateProfile(s,d) {
    const nickname=cleanNickname(d.nickname);
    if(!nickname||[...nickname].length>24)throw fail(400,'INVALID_NICKNAME','昵称需为 1–24 个字符');
    const defaultOnly=d.defaultOnly===true;
    const user=await this.store.update(s.openid,a=>{
      if(defaultOnly){
        if(!a.nicknameCustom&&!a.user.nickname)a.user.nickname=nickname;
      }else{
        a.user.nickname=nickname;a.nicknameCustom=true;
      }
      return publicUser(a);
    });
    this.rankedMatchChanged=true;
    return {user};
  }
  async body(req) {
    return readAccountBody(req);
  }
  pruneLinks(){for(const [code,entry]of this.links)if(entry.expires<Date.now())this.links.delete(code);}
  createLink(){
    this.pruneLinks();if(this.links.size>=1000)throw fail(503,'LINK_BUSY','关联请求已满，请稍后重试');
    const alphabet='ABCDEFGHJKMNPQRSTUVWXYZ23456789';let code;do{code=Array.from({length:8},()=>alphabet[crypto.randomInt(alphabet.length)]).join('');}while(this.links.has(code));
    const secret=crypto.randomBytes(32).toString('base64url'),expires=Date.now()+180000;
    this.links.set(code,{secretHash:hash(secret),expires});return {code,secret,expires};
  }
  async confirmLink(s,d){
    this.pruneLinks();const code=String(d.code||'').replace(/[ -]/g,'').toUpperCase(),entry=this.links.get(code);
    if(!entry||entry.token)throw fail(404,'LINK_EXPIRED','关联码已过期或已使用，请在浏览器重新生成');
    const token=crypto.randomBytes(32).toString('base64url'),expires=Date.now()+this.sessionTTL;
    await this.store.session(hash(token),{openid:s.openid,key:s.key,expires});Object.assign(entry,{token,sessionExpires:expires,openid:s.openid});return {ok:true};
  }
  async pollLink(d){
    this.pruneLinks();const entry=this.links.get(d.code);
    if(!entry||typeof d.secret!=='string'||!crypto.timingSafeEqual(Buffer.from(entry.secretHash,'hex'),Buffer.from(hash(d.secret),'hex')))throw fail(404,'LINK_EXPIRED','关联码已过期，请重新生成');
    if(!entry.token)return {pending:true};
    return {...snapshot(await this.store.read(entry.openid)),token:entry.token,expires:entry.sessionExpires};
  }
  async handle(req,res,pathname,clientAddress=req.socket.remoteAddress) {
    res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');
    const send=(status,d)=>{res.writeHead(status);res.end(JSON.stringify(d));};
    try {
      if(!this.enabled)throw fail(503,'NOT_CONFIGURED','云存档服务尚未配置');
      this.rate(clientAddress,['/api/account/login','/api/account/link','/api/account/link/confirm'].includes(pathname)?'login':'api');
      if(req.method==='POST'&&pathname==='/api/account/login'){const d=await this.body(req);return send(200,await this.login(d.code));}
      if(req.method==='POST'&&pathname==='/api/account/link'){await this.body(req);return send(200,this.createLink());}
      if(req.method==='POST'&&pathname==='/api/account/link/poll')return send(200,await this.pollLink(await this.body(req)));
      if(req.method==='GET'&&['/api/account/leaderboard/match','/api/account/leaderboard/cup'].includes(pathname)){
        const session=req.headers.authorization?await this.authenticate(/^Bearer (.+)$/.exec(req.headers.authorization)?.[1]):null;
        return send(200,await this.leaderboard(pathname.split('/').pop(),session?.user.id));
      }
      const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1],s=await this.authenticate(token);
      if(req.method==='POST'&&pathname==='/api/account/link/confirm')return send(200,await this.confirmLink(s,await this.body(req)));
      if(req.method==='GET'&&pathname==='/api/account/save')return send(200,snapshot(await this.store.read(s.openid)));
      if(req.method==='PUT'&&pathname==='/api/account/save')return send(200,await this.write(s,await this.body(req)));
      if(req.method==='POST'&&pathname==='/api/account/userinfo'){
        const info=this.verifyInfo(s,await this.body(req));const user=await this.store.update(s.openid,a=>{if(info.avatarUrl)a.user.avatarUrl=info.avatarUrl;if(!a.nicknameCustom&&info.nickname)a.user.nickname=info.nickname;return publicUser(a);});this.rankedMatchChanged=true;return send(200,{user});
      }
      if(req.method==='POST'&&pathname==='/api/account/profile')return send(200,await this.updateProfile(s,await this.body(req)));
      if(req.method==='GET'&&pathname==='/api/account/history'){const a=await this.store.read(s.openid);return send(200,{history:a.history});}
      if(req.method==='POST'&&pathname==='/api/account/logout'){await this.store.removeSession(hash(token));return send(200,{ok:true});}
      send(404,{code:'NOT_FOUND',message:'接口不存在'});
    } catch(e){if(!e.status)console.error('Account storage unavailable',e.code||e.name);send(e.status||503,{code:e.code&&e.status?e.code:'STORAGE_UNAVAILABLE',message:e.status?e.message:'云存档暂不可用，进度已保留在设备上',...(e.diagnostic?{diagnostic:e.diagnostic,requestId:e.requestId}:{}),...(e.current?{current:e.current}:{})});}
  }
  async close(){await this.store?.close();}
}
async function readAccountBody(req) {
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    throw fail(415, 'JSON_REQUIRED', '请求需使用 JSON');
  }
  let bytes = 0;
  const parts = [];
  for await (const chunk of req.iterator?.({ destroyOnReturn: false }) || req) {
    const part = Buffer.from(chunk);
    bytes += part.length;
    if (bytes > 128 * 1024) {
      req.resume?.();
      throw fail(413, 'BODY_TOO_LARGE', '请求超过限制');
    }
    parts.push(part);
  }
  try {
    const body = JSON.parse(Buffer.concat(parts).toString());
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch (_) {
    throw fail(400, 'INVALID_JSON', '请求格式错误');
  }
}
module.exports={Accounts,publicUser,avatarUrl,readAccountBody,validToken};
