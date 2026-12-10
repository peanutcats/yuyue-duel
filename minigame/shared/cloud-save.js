!function(){"use strict";const t=("undefined"!=typeof GameGlobal?GameGlobal:"undefined"!=typeof window?window:globalThis).YY,o={target:7,courtMode:"2d",music:!0,sound:!0,voice:!1,hint:!0,skills:!0,haptics:!0,venue:"random",moveCtrl:"pad",
shotControl:"tap"};function settings(e){const s=e&&"object"==typeof e?e:{},n={...o};for(const t of["music","sound","voice","hint","skills","haptics","emoteMute"])"boolean"==typeof s[t]&&(n[t]=s[t])
;if(n.matchFps=t.matchFrameRate(s.matchFps),[7,15,21].includes(s.target)&&(n.target=s.target),["2d","3d"].includes(s.courtMode)&&(n.courtMode=s.courtMode),["follow","wide"].includes(s.courtCamera)&&(n.courtCamera=s.courtCamera),
["tap","swipe"].includes(s.shotControl)&&(n.shotControl=s.shotControl),["pad","stick"].includes(s.moveCtrl)&&(n.moveCtrl=s.moveCtrl),("random"===s.venue||t.MATCH_VENUES.includes(s.venue))&&(n.venue=s.venue),
s.train&&"object"==typeof s.train){n.train={}
;for(const[t,o]of Object.entries(s.train))/^[a-zA-Z]{1,24}$/.test(t)&&!["constructor","prototype"].includes(t)&&["string","number","boolean"].includes(typeof o)&&(n.train[t]="string"==typeof o?o.slice(0,64):o)}
return s.quick&&"object"==typeof s.quick&&(n.quick={level:["easy","normal","hard","nightmare"].includes(s.quick.level)?s.quick.level:"normal",opp:t.CHARS.some(t=>t.id===s.quick.opp)?s.quick.opp:"random",
kit:Array.isArray(s.quick.kit)?t.skillSet(s.quick.opp,s.quick.kit).act:null}),n}function controls(t){const o={v:1,solo:{},duo:{}},e=["move","jump","clear","drop","smash","skill","skill2"]
;for(const s of["solo","duo"])for(const n of"solo"===s?e:[0,1].flatMap(t=>e.map(o=>`p${t}-${o}`))){const e=1===t?.v&&t[s]?.[n];e&&Number.isFinite(e.x)&&Number.isFinite(e.y)&&e.x>=0&&e.x<=1&&e.y>=0&&e.y<=1&&(o[s][n]={x:e.x,y:e.y})}return o}
t.CloudSave={settings:settings,controls:controls,clean:o=>({v:1,profile:t.Profile.clean(o?.profile),settings:settings(o?.settings),controls:controls(o?.controls)}),summary(t){const o=t?.profile;return{
stages:Object.keys(o?.stages||{}).length,stars:Object.values(o?.stages||{}).reduce((t,o)=>t+o,0),chars:o?.chars?.length||4}}}}();
