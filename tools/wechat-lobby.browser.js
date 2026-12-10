// Playwright CLI run-code --filename. Local preview only; separate in-memory profiles.
async page => {
  const origin = new URL(page.url()).origin, contexts = [], errors = [], results = [];
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const frame = p => p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const tap = async (p, id) => {
    await frame(p);
    const q = await p.evaluate(id => {
      const u = YuyueGame.ui, b = u.buttons.find(b => b.id === id && !b.disabled && b.h > 0);
      if (!b) throw Error('Unavailable ' + id);
      return {x:u.originX+(b.x+b.w/2)*u.scale, y:u.originY+(b.y+b.h/2)*u.scale};
    }, id);
    await p.mouse.click(q.x, q.y); await frame(p);
  };
  const shot = (p, name) => p.screenshot({path:'output/playwright/room-ui-'+name+'.png'});
  const make = async () => {
    const c = await page.context().browser().newContext({viewport:{width:844,height:390},hasTouch:true}); contexts.push(c);
    await c.addInitScript(() => {
      Object.defineProperty(document,'hidden',{get:()=>false});
      Object.defineProperty(document,'visibilityState',{get:()=>'visible'});
    });
    const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.goto(origin+'/?online=1&safe=1'); await p.waitForFunction(() => !!window.YuyueGame?.net);
    await p.evaluate(() => { YY.Audio.enabled=false; YuyueGame.settings.music=false; YuyueGame.settings.skills=true; });
    return p;
  };
  try {
    const a = await make(), b = await make();
    await a.evaluate(() => {YuyueGame.settings.venue='harbor';return YuyueGame.hostOnline();});
    const code = await a.evaluate(() => YuyueGame.net.code);
    await b.evaluate(code => YuyueGame.joinOnline(code), code);
    for (const p of [a,b]) await p.waitForFunction(() => YuyueGame.roomState?.players.every(Boolean));
    for(const p of [a,b])check(await p.evaluate(()=>YuyueGame.roomState.venueChoice==='random'),'friend room defaults to random');
    await tap(a,'room-ready'); await a.waitForFunction(() => YuyueGame.roomState.players[0].ready);
    await shot(a,'ready');
    await tap(a,'room-character'); await a.waitForFunction(() => !YuyueGame.roomState.players[0].ready);
    await tap(a,'roster-filter-控场'); await tap(a,'roster-canglan'); await shot(a,'character');
    check(await a.evaluate(() => YuyueGame.roomState.players[0].char !== 'canglan'),'preview must not submit');
    await tap(a,'roster-confirm');
    for (const p of [a,b]) await p.waitForFunction(() => YuyueGame.roomState.players[0].char === 'canglan');
    const before = await a.evaluate(() => YuyueGame.roomKit(0));
    const third = await a.evaluate(() => YY.char('canglan').acts.find(id => !YuyueGame.roomKit(0).includes(id)));
    await tap(a,'room-kit-1'); await tap(a,'pick-'+third);
    check(await a.evaluate(before=>YuyueGame.ui.picker.sel.every((v,i)=>v===before[i]),before),'inspect without changing slots');
    await tap(a,'kit-slot-1');await tap(a,'pick-'+third); await shot(a,'skill');
    check(await a.evaluate(first => YuyueGame.ui.picker.sel[0]===first, before[0]),'other slot preserved');
    await tap(a,'pick-info-'+third); await tap(a,'skill-info-close');
    check(await a.evaluate(() => YuyueGame.ui.picker.slot===1),'details return to same slot');
    await tap(a,'kit-ok');
    for (const p of [a,b]) await p.waitForFunction(id => YuyueGame.roomKit(0)[1]===id, third);
    await tap(b,'room-peek-1'); check(await b.evaluate(() => YuyueGame.ui.picker.readOnly),'peer is read-only'); await tap(b,'kit-ok');
    for (const [width,height] of [[667,375],[844,390],[932,430],[1024,768]]) {
      await a.setViewportSize({width,height}); await frame(a); await shot(a,width+'-lobby');
      for (const [id,close,name] of [['room-character','roster-cancel','roster'],['room-kit-1','kit-close','skills']]) {
        await tap(a,id); await shot(a,width+'-'+name);
        check(await a.evaluate(() => YuyueGame.ui.buttons.filter(b => !b.disabled && b.id!=='modal-block').every(b => b.x>=0 && b.y>=0 && b.x+b.w<=YuyueGame.ui.W+1 && b.y+b.h<=YuyueGame.ui.H+1)),'modal bounds '+width);
        await tap(a,close);
      }
      results.push({width,height,passed:true});
    }
    await tap(a,'room-kit');await tap(a,'kit-slot-0');await tap(a,'kit-slot-1');
    await tap(a,'pick-'+third);
    check(await a.evaluate(id=>YuyueGame.ui.picker.sel[0]===id,third),'tap fills first vacancy');
    await tap(a,'kit-slot-0');await tap(a,'kit-ok');
    for(const p of [a,b])await p.waitForFunction(()=>YuyueGame.roomKit(0).every(id=>id===null));
    await tap(b,'room-kit');await tap(b,'kit-slot-0');await tap(b,'kit-ok');
    for(const p of [a,b])await p.waitForFunction(()=>YuyueGame.roomKit(1)[0]===null && !!YuyueGame.roomKit(1)[1]);
    await tap(a,'room-ready'); await tap(b,'room-ready');
    for (const p of [a,b]) await p.waitForFunction(() => YuyueGame.mode==='online');
    for(const [client,count] of [[a,0],[b,1]]){
      check(await client.evaluate(n=>YuyueGame.onlineKit.filter(Boolean).length===n,count),'sparse online lineup');
    }
    check(!errors.length,errors.join('\n'));
    return {passed:true,results,roleSync:true,skillSync:true,readyToMatch:true,errors};
  } finally { for (const c of contexts) await c.close(); }
}
