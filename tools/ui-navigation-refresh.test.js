'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');

test('nested pages return to their actual entry, including profile, journal, equipment and challenge routes',()=>{
  const h=loadGame(),a=h.app;
  try{
    h.click('settings');h.click('data');h.click('back');assert.equal(a.screen,'settings');h.click('back');assert.equal(a.screen,'menu');
    h.click('cloud-account');h.click('back');assert.equal(a.screen,'menu');
    h.click('battle');h.click('story');h.click('story-journal');assert.equal(a.screen,'journal');h.click('back');assert.equal(a.screen,'story');h.click('back');assert.equal(a.screen,'battle');h.click('back');assert.equal(a.screen,'menu');
    h.click('settings');h.click('data');h.click('profile-tabs-achievements');h.click('account-challenges');h.click('back');assert.equal(a.screen,'account');assert.equal(a.ui.accountTab,'achievements');h.click('back');assert.equal(a.screen,'settings');h.click('back');
    h.click('profile-card');h.click('tab-gear');h.click('slot-shoe');assert.equal(a.screen,'gear');h.click('back');assert.equal(a.screen,'team');h.click('back');assert.equal(a.screen,'menu');
    h.click('battle');h.click('ai');assert.ok(!a.ui.buttons.some(b=>b.id==='ai-controls'));h.click('match-format');h.click('back');assert.equal(a.screen,'ai');h.click('back');assert.equal(a.screen,'battle');
  }finally{a.destroy();}
});

test('profile titles equip and unequip persistently; locked achievements cannot be worn',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;
  try{
    Y.AIChallenge.data.unlocked['first-win']=1;Y.AIChallenge.data.equipped=null;Y.Profile.save();
    h.click('cloud-account');h.click('account-title');h.click('account-equip-first-win');assert.equal(Y.AIChallenge.equipped().id,'first-win');
    assert.equal(Y.AIChallenge.equip('nightmare-10'),false);
    const restored=loadGame({storage:h.storage});try{assert.equal(restored.YY.AIChallenge.equipped().id,'first-win');}finally{restored.app.destroy();}
    h.click('account-equip-first-win');assert.equal(Y.AIChallenge.equipped(),null);
  }finally{a.destroy();}
});

test('phone profile shows at least five complete history rows and each opens the right detail',()=>{
  for(const [width,height] of [[667,375],[844,390],[932,430]]){
    const h=loadGame({width,height,safe:true}),a=h.app,Y=h.YY;
    try{
      Y.Profile.d.battles={total:20,wins:12,characters:{},history:Array.from({length:20},(_,i)=>({won:i%2===0,score:[7,3],opponent:'球友'+i,opponentChar:'nan',char:'lingfeng',court:'2d',mode:'ai',seconds:93,at:Date.now()-i*60000}))};
      a.show('account');h.click('profile-tabs-history');
      assert.ok(a.ui.buttons.filter(b=>/^battle-\d+$/.test(b.id)&&b.h>=43).length>=5);
      h.click('battle-3');assert.equal(a.ui.battleDetail.opponent,'球友3');h.click('back');assert.equal(a.ui.battleDetail,null);assert.equal(a.ui.accountTab,'history');
    }finally{a.destroy();}
  }
});

test('journal memories open a readable detail without starting a story match',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;
  try{
    const [id]=Y.FEATHER_PEOPLE.find(([id])=>id!=='dingding');Y.Profile.d.campaign.feathers.push(id);
    h.click('battle');h.click('story');h.click('story-journal');h.click('feather-'+id);
    assert.equal(a.screen,'message');assert.equal(a.story,null);
    h.click('back');assert.equal(a.screen,'journal');h.click('back');assert.equal(a.screen,'story');h.click('back');assert.equal(a.screen,'battle');h.click('back');assert.equal(a.screen,'menu');
  }finally{a.destroy();}
});

test('online entry has no pre-match character controls; training uses direct roster selection',()=>{
  const h=loadGame(),a=h.app,Y=h.YY;
  try{
    h.click('friend');assert.ok(!a.ui.buttons.some(b=>b.id==='friend-character'));
    a.show('practice');h.click('train-char-canglan');assert.equal(a.trainDraft.char,'canglan');h.click('train-start');assert.equal(a.practice.cfg.char,'canglan');
  }finally{a.destroy();}
});
