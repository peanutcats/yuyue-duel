'use strict';

// Each selectable look supplies its own art, replay identity and account state.
// "off" is still owned. Browsing a skin never modifies the match identity.
const collection = {
  dingding: [{
    id:'forge', name:'齿轮之心', art:'forge', accent:'#5ce5d5',
    identity:{forge:'on'}, state:app=>app.forgeOutfit(),
    reward:'season',
  }],
  xiaohong: [{
    id:'prism', name:'星轨棱镜', art:'prism', accent:'#6ef7ee',
    identity:{prism:'on'}, state:app=>app.prismOutfit(),
    reward:'masters', hero:'xiaohong',
    requirement:{icon:'trophy',source:'锦标赛·大师难度',goal:()=>'使用小红通关'},
    qualified:app=>app.prismQualified(), setOutfit:(app,value)=>app.setPrismOutfit(value),
  }],
  canglan: [{
    id:'tide', name:'月澜汐影', art:'tide', accent:'#6ceff6',
    identity:{tide:'on'}, state:app=>app.tideOutfit(),
    reward:'checkin7', hero:'canglan',
    requirement:{icon:'star',source:'七日签到',goal:profile=>`累计签到 ${profile.retention?.checkInDays||0}/7 天`},
    qualified:app=>app.tideQualified(), setOutfit:(app,value)=>app.setTideOutfit(value),
  }],
  xingxing: [{
    id:'luna', name:'月下美少女', art:'luna', accent:'#b9a6ff',
    identity:{luna:'on'}, state:app=>app.lunaOutfit(),
    reward:'masters', hero:'xingxing',
    requirement:{icon:'trophy',source:'锦标赛·大师难度',goal:()=>'使用星星通关'},
    qualified:app=>app.lunaQualified(), setOutfit:(app,value)=>app.setLunaOutfit(value),
  }],
  ranran: [{
    id:'vibe', name:'酷甜电波', art:'vibe', accent:'#ff4fd8',
    identity:{vibe:'on'}, state:app=>app.vibeOutfit(),
    reward:'masters', hero:'ranran',
    requirement:{icon:'trophy',source:'锦标赛·大师难度',goal:()=>'使用冉冉通关'},
    qualified:app=>app.vibeQualified(), setOutfit:(app,value)=>app.setVibeOutfit(value),
  }],
  lingfeng: [{
    id:'tempest', name:'飓风之子', art:'tempest', accent:'#38f3ea',
    identity:{tempest:'on'}, state:app=>app.tempestOutfit(),
    reward:'masters', hero:'lingfeng',
    requirement:{icon:'trophy',source:'锦标赛·大师难度',goal:()=>'使用凌风通关'},
    qualified:app=>app.tempestQualified(), setOutfit:(app,value)=>app.setTempestOutfit(value),
  }],
};

function skinsFor(hero) {
  return [
    {id:'classic',name:'经典',art:hero,accent:'#91c8ef'},
    ...(collection[hero]||[]),
  ];
}
function worn(skins,app) {
  return skins.find(s=>s.state?.(app)==='on')||skins[0];
}
function status(skin,skins,app) {
  // The tournament list and wardrobe can hold different copies of the same skin.
  if(skin.id==='classic')return worn(skins,app).id==='classic'?'worn':'owned';
  const state=skin.state(app);
  return state==='on'?'worn':state==='off'?'owned':'locked';
}
function canClaim(skin,app,award) {
  return !!skin.reward&&!skin.state(app)&&!!(skin.reward==='season'?award:skin.qualified?.(app));
}
function allSpecialSkins() {
  const list = [];
  for (const [hero, skins] of Object.entries(collection)) {
    for (const skin of skins) list.push({ ...skin, hero: skin.hero || hero });
  }
  return list;
}
function tournamentSkins() {
  return allSpecialSkins().filter(s => s.reward === 'masters');
}
function tournamentRewards(app) {
  const skins=tournamentSkins();
  const ownedCount=skins.filter(s=>s.state(app)).length;
  const ready=skins.filter(s=>canClaim(s,app));
  return {skins,ownedCount,ready};
}
function findSkin(hero, id) {
  return skinsFor(hero).find(s => s.id === id) || null;
}
module.exports={skinsFor,worn,status,canClaim,allSpecialSkins,tournamentSkins,tournamentRewards,findSkin};
