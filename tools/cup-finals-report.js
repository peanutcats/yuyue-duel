'use strict';
// node tools/cup-finals-report.js v3.jsonl v4.jsonl > docs/cup-finals-4.json
const fs=require('node:fs'),assert=require('node:assert/strict');
const [oldFile,newFile]=process.argv.slice(2);
const read=path=>fs.readFileSync(path,'utf8').trim().split('\n').map(line=>JSON.parse(line));
const previous=read(oldFile),current=read(newFile);
const fixtures=rows=>rows.map(({hero,rival,seed,intent})=>[hero,rival,seed,intent]);
assert.ok(previous.length&&previous.every(r=>r.version===3)&&current.every(r=>r.version===4));
assert.deepEqual(fixtures(previous),fixtures(current));
const intents=[...new Set(current.map(r=>r.intent))];
const total=(rows,key)=>rows.reduce((n,r)=>n+r[key],0);
function report(rows){
  const points=total(rows,'points'),ticks=total(rows,'ticks');
  const percent=(key,base=ticks)=>Number((100*total(rows,key)/base).toFixed(2));
  return {matches:rows.length,wins:total(rows,'win'),tactics:rows.filter(r=>r.tactic).length,points,won:total(rows,'won'),
    pointsPct:percent('won',points),earlyZero:total(rows,'early'),earlyZeroPct:percent('early',points),
    lowStaminaPct:percent('low'),zeroStaminaPct:percent('zero'),energy80Pct:percent('hot'),fullEnergyPct:percent('full'),
    paidCastsPerPoint:Number((total(rows,'casts')/points).toFixed(2))};
}
function group(rows){
  return {all:report(rows),...Object.fromEntries(intents.map(t=>[t,report(rows.filter(r=>r.intent===t))]))};
}
console.log(JSON.stringify({series:'masters',format:'trial',court:'2d',seeds:current.map(r=>r.seed),previous:group(previous),current:group(current)},null,2));
