async (page) => {
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.setViewportSize({width:844,height:390});
  await page.goto('http://127.0.0.1:8766/?online=1');
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const click=async id=>{await frame();const b=await page.evaluate(id=>{const a=GameGlobal.YuyueGame,u=a.ui,b=u.buttons.find(b=>b.id===id&&!b.disabled&&b.h>0);if(!b)throw Error('Missing button '+id);return {x:u.originX+(b.x+b.w/2)*u.scale,y:u.originY+(b.y+b.h/2)*u.scale};},id);await page.mouse.click(b.x,b.y);await frame();};
  await click('battle');await click('ai');
  await page.screenshot({path:'output/playwright/selection-127-quick.png'});
  await click('me-choose');
  await page.screenshot({path:'output/playwright/selection-127-roster.png'});
  await click('roster-filter-灵动');await click('roster-miaomiao');
  await page.screenshot({path:'output/playwright/selection-127-filter.png'});
  await click('roster-confirm');await click('loadout');await click('pick-info-dianbu');
  await page.screenshot({path:'output/playwright/selection-127-skill.png'});
  await click('skill-info-mode-3d');
  await page.screenshot({path:'output/playwright/selection-127-skill-3d.png'});
  await click('skill-info-close');await click('kit-close');await click('match-format');
  await page.screenshot({path:'output/playwright/selection-127-venues.png'});
  await click('format-15');await click('map-sunset');await click('match-settings-confirm');
  await click('ai-controls');await page.screenshot({path:'output/playwright/selection-127-controls.png'});
  await page.evaluate(()=>GameGlobal.YuyueGame.show('matchmaking'));await frame();
  await page.screenshot({path:'output/playwright/selection-127-matching.png'});
  await page.evaluate(()=>GameGlobal.YuyueGame.show('friend'));await frame();
  await page.screenshot({path:'output/playwright/selection-127-friend.png'});
  const rendered=await page.evaluate(()=>{const a=GameGlobal.YuyueGame,Y=GameGlobal.YY;let n=0;a.show('team');for(const mode of ['2d','3d'])for(const id of Object.keys(Y.SKILLS)){a.ui.openSkillInfo(id);a.ui.info.mode=mode;for(const t of [.1,2.1,4.1]){a.ui.info.time=t;a.ui.draw();n++;}}a.ui.info=null;return n;});
  if(errors.length)throw Error(errors.join('\n'));
  console.log(JSON.stringify({rendered,errors,screenshots:9}));
}
