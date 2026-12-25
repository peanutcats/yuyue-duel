'use strict';

// Only for the designated tester using a signed-in WeChat development/trial
// build before the account service is upgraded. Never changes cloud data.
function tester(id) {
  if (!/^YY[0-9A-F]{16}$/.test(id)) return false;
  let a=2166136261,b=5381;
  for(const ch of id){
    const c=ch.charCodeAt(0);
    a=Math.imul(a^c,16777619);
    b=Math.imul(b,33)^c;
  }
  return (a>>>0)===3342508675 && (b>>>0)===4056883767;
}
module.exports=function install(a){
  const ac=a.account,P=a.P;
  let build;
  try{ build=P.wx.getAccountInfoSync?.()?.miniProgram?.envVersion; }catch(_){}
  const preview=!P.web&&['develop','trial'].includes(build);
  const key='yuyue.forge.testOutfit.v1';
  let selected=P.read(key,'on')==='off'?'off':'on';
  a.forgeTest=()=>preview && !!ac.token && !ac.user?.forge && tester(ac.user?.id);
  a.forgeOutfit=()=>a.forgeTest()?selected:ac.user?.forge;
  a.setForgeTestOutfit=on=>{
    if(!a.forgeTest())return;
    selected=on?'on':'off';
    P.write(key,selected);
    a.requestDraw();
  };
  a.forgeIdentity=(user,seat)=>{
    if(!user||!a.forgeTest()||user.id!==ac.user.id||seat!==(a.isOnline()?a.playerIndex:0))return user;
    return {...user,forge:selected};
  };
};
