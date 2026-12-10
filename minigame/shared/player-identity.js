!function(e){"use strict";const n=e.YY,t=new Map;n.PlayerIdentity={image(l){if("string"!=typeof l||!/^https:\/\/(?:[a-z0-9-]+\.)*(?:qlogo\.cn|qpic\.cn)\//i.test(l))return null;let a=t.get(l);if(!a){
const r=n.platform.wx?.createImage?.()||("function"==typeof e.Image?new e.Image:null);if(!r)return null;a={img:r,ready:!1},t.set(l,a),t.size>64&&t.delete(t.keys().next().value),r.onload=()=>{a.ready=!0},r.onerror=()=>{a.ready=!1},r.src=l}
return a.ready?a.img:null},clear(){t.clear()}}}("undefined"!=typeof GameGlobal?GameGlobal:"undefined"!=typeof window?window:globalThis);
