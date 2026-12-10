'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {loadGame}=require('./wechat-test-harness');

test('reset and invite use canvas decisions; cancelling preserves the story or the current point',t=>{
  const h=loadGame({wxOverrides:{showModal(){assert.fail('native modal opened');}}}),{app:a,YY:Y}=h;
  t.after(()=>a.destroy());Y.Profile.setStars('0-1',2);
  a.show('settings');h.click('reset-save');h.click('dialog-cancel');assert.equal(Y.Profile.d.stages['0-1'],2);
  h.click('reset-save');h.click('dialog-submit');assert.ok(!Y.Profile.d.stages['0-1']);assert.match(a.ui.feedback.text,/已重置/);
  assert.equal(typeof a.ui.dialog,'function','story dialogue keeps its own renderer');
  a.startAI('normal');const match=a.match,joined=[];a.joinOnline=room=>joined.push(room);
  a.invite('QXRX');const ticks=a.tickN;h.frames(25);assert.equal(a.tickN,ticks);
  h.click('dialog-cancel');assert.equal(a.match,match);assert.deepEqual(joined,[]);h.frames(8);assert.ok(a.tickN>ticks);
  a.invite('QXRX');h.click('dialog-submit');assert.deepEqual(joined,['QXRX']);assert.equal(a.ui.activeDialog,null);
});

test('pairing field detaches old keyboard events, validates the draft and submits the formatted code once',async t=>{
  let input,done;const h=loadGame({wxOverrides:{
    showKeyboard(){},hideKeyboard(){},onKeyboardInput(fn){input=fn;},offKeyboardInput(){input=null;},
    onKeyboardComplete(fn){done=fn;},offKeyboardComplete(){done=null;},
  }}),{app:a}=h;t.after(()=>a.destroy());
  const account=a.account,calls=[];account.token='local-session';account.user={id:'YY1',nickname:'羽友'};
  account.request=async(path,method,body)=>calls.push([path,method,body.code]);a.show('account');
  h.click('account-link');const oldDone=done;
  input({value:'X'});done({value:'X'});h.click('dialog-submit');assert.match(a.ui.activeDialog.error,/8 位/);
  h.click('dialog-field');input({value:'abcd-2345'});oldDone({value:'stale event'});
  assert.equal(a.ui.activeDialog.value,'abcd-2345');assert.equal(typeof input,'function');
  h.events.Hide();assert.equal(input,null);h.events.Show({query:{}});assert.equal(a.ui.activeDialog.value,'abcd-2345');
  const previous=a.ui.activeDialog;h.click('dialog-submit');a.ui.submitDialog(previous);await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[['/api/account/link/confirm','POST','ABCD2345']]);assert.equal(a.ui.activeDialog,null);
});
