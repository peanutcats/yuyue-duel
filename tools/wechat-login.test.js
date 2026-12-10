'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Accounts}=require('../server/accounts');
const secret='PRIVATE_APP_SECRET_DO_NOT_LOG',code='PRIVATE_LOGIN_CODE_DO_NOT_LOG';
function fixture(fetchWechat){const logs=[],a=new Accounts({appId:' wx4c24e883bac82367 ',secret:' '+secret+'\n',fetchWechat,logger:{error(...args){logs.push(args);}}});return {a,logs};}
function safeLogs(logs){const text=JSON.stringify(logs);for(const value of [secret,code,'PRIVATE_OPENID','PRIVATE_SESSION_KEY','PRIVATE_RAW_ERROR'])assert.ok(!text.includes(value),value);assert.ok(!text.includes('https://api.weixin.qq.com'));return JSON.parse(logs.at(-1)[1]);}
test('WeChat exchange uses the exact official endpoint, trimmed configuration and one-use code without logging success secrets',async()=>{
  let calls=0;const {a,logs}=fixture(async(url,options)=>{calls++;assert.equal(url.origin,'https://api.weixin.qq.com');assert.equal(url.pathname,'/sns/jscode2session');assert.equal(url.searchParams.get('appid'),'wx4c24e883bac82367');assert.equal(url.searchParams.get('secret'),secret);assert.equal(url.searchParams.get('js_code'),code);assert.equal(options.redirect,'error');assert.ok(options.signal instanceof AbortSignal);return {ok:true,json:async()=>({openid:'PRIVATE_OPENID',session_key:'PRIVATE_SESSION_KEY'})};});
  assert.deepEqual(await a.exchangeWechat(code),{openid:'PRIVATE_OPENID',key:'PRIVATE_SESSION_KEY'});assert.equal(calls,1);assert.deepEqual(logs,[]);
});
test('immediate DNS, TLS and nested aggregate transport errors are distinguishable without logging raw exception data',async()=>{
  for(const [transport,diagnostic]of [['ENOTFOUND','WX_DNS'],['EAI_AGAIN','WX_DNS'],['CERT_HAS_EXPIRED','WX_TLS'],['UNABLE_TO_VERIFY_LEAF_SIGNATURE','WX_TLS'],['ECONNREFUSED','WX_NETWORK'],['ENETUNREACH','WX_NETWORK'],['UND_ERR_CONNECT_TIMEOUT','WX_TIMEOUT']]){
    const {a,logs}=fixture(async()=>{throw new TypeError('PRIVATE_RAW_ERROR '+secret,{cause:new AggregateError([Object.assign(Error(secret),{code:transport})])});});
    await assert.rejects(a.exchangeWechat(code),e=>e.status===503&&e.diagnostic===diagnostic&&/^[a-f0-9]{12}$/.test(e.requestId));const logged=safeLogs(logs);assert.equal(logged.diagnostic,diagnostic);assert.deepEqual(logged.transportCodes,[transport]);
  }
});
test('timeout, unsupported runtime and unexpected raw errors all fail closed with safe diagnostics',async()=>{
  for(const [fetchWechat,diagnostic]of [[null,'WX_RUNTIME'],[async()=>{throw new DOMException(secret,'TimeoutError');},'WX_TIMEOUT'],[async()=>{throw Object.assign(Error('PRIVATE_RAW_ERROR '+code),{code:secret});},'WX_NETWORK']]){
    const {a,logs}=fixture(fetchWechat);await assert.rejects(a.exchangeWechat(code),e=>e.diagnostic===diagnostic);assert.equal(safeLogs(logs).diagnostic,diagnostic);
  }
});
test('HTTP upstream failures cancel rather than parse or log the raw response body',async()=>{
  let cancelled=false;const {a,logs}=fixture(async()=>({ok:false,status:403,body:{async cancel(){cancelled=true;}},json(){throw Error('must not parse upstream error');}}));
  await assert.rejects(a.exchangeWechat(code),e=>e.diagnostic==='WX_HTTP_403');assert.equal(cancelled,true);assert.equal(safeLogs(logs).httpStatus,403);
});
test('non-JSON and structurally invalid WeChat replies cannot create an account or leak response content',async()=>{
  for(const response of [{ok:true,json:async()=>{throw new SyntaxError(secret);}},{ok:true,json:async()=>null},{ok:true,json:async()=>({errcode:0,openid:'PRIVATE_OPENID'})}]){
    const {a,logs}=fixture(async()=>response);await assert.rejects(a.exchangeWechat(code),e=>e.diagnostic==='WX_RESPONSE');safeLogs(logs);
  }
});
test('WeChat business errors distinguish configuration, expired code, frequency and platform unavailability',async()=>{
  for(const [errcode,status,diagnostic]of [[40013,503,'WX_CONFIG'],[40125,503,'WX_CONFIG'],[40029,401,'WX_CODE'],[40163,401,'WX_CODE'],[45011,429,'WX_RATE_LIMIT'],[-1,503,'WX_BUSY']]){
    const {a,logs}=fixture(async()=>({ok:true,json:async()=>({errcode,errmsg:'PRIVATE_RAW_ERROR '+secret,session_key:'PRIVATE_SESSION_KEY'})}));
    await assert.rejects(a.exchangeWechat(code),e=>e.status===status&&e.diagnostic===diagnostic);assert.equal(safeLogs(logs).wechatErrcode,errcode);
  }
});
