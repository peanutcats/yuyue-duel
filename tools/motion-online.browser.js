async page => {
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url='http://127.0.0.1:8768/?online=1';await page.setViewportSize({width:960,height:540});await page.goto(url);
  await page.waitForFunction(()=>!!window.YuyueGame?.net);
  const click=async(p,id)=>{const b=await p.evaluate(id=>{const u=YuyueGame.ui;u.draw();const b=u.buttons.find(b=>b.id===id&&!b.disabled);if(!b)throw Error('Missing '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale}},id);await p.mouse.click(b.x,b.y)};
  await click(page,'friend');await click(page,'host');await page.waitForFunction(()=>!!YuyueGame.net.code);
  const room=await page.evaluate(()=>YuyueGame.net.code),context=await page.context().browser().newContext({viewport:{width:960,height:540}}),peer=await context.newPage();peer.on('pageerror',e=>errors.push(e.message));
  try{
    await peer.goto(url+'&room='+room);await peer.waitForFunction(()=>YuyueGame.roomState?.players.length===2);
    await page.waitForFunction(()=>YuyueGame.roomState?.players.length===2);
    for(const p of [page,peer])await p.evaluate(()=>{YY.Audio.enabled=false;__wx.emit('show',{query:{}})});
    await click(page,'room-ready');await click(peer,'room-ready');
    for(const p of [page,peer])await p.waitForFunction(()=>YuyueGame.mode==='online'&&YuyueGame.view?.buf.length>1);
    await page.keyboard.press('KeyJ');
    await page.waitForFunction(()=>YuyueGame.view.phase==='rally');
    await peer.keyboard.down('ArrowLeft');
    await peer.waitForFunction(()=>Math.abs(YuyueGame.view.players[1].motion?.speed||0)>.5);
    await peer.keyboard.up('ArrowLeft');
    const states=await Promise.all([page,peer].map(p=>p.evaluate(()=>({player:YuyueGame.playerIndex,mirror:YuyueGame.R.mirror,match:YuyueGame.matchId,motion:YuyueGame.view.players.map(p=>p.motion),score:YuyueGame.view.score}))));
    if(states[0].match!==states[1].match||!states[1].mirror||states.some(s=>s.motion.some(m=>!m||!Number.isFinite(m.speed))))throw Error(JSON.stringify(states));
    await page.screenshot({path:'output/playwright/motion-online-host.png'});await peer.screenshot({path:'output/playwright/motion-online-peer.png'});
    if(errors.length)throw Error(errors.join('\n'));return {passed:true,states,errors};
  }finally{await peer.evaluate(()=>YuyueGame.quit()).catch(()=>{});await context.close();await page.goto('http://127.0.0.1:8766');}
}
