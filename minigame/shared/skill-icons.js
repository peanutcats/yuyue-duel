/* 技能 SVG 图标：32×32 原创路径。SVG 文件与微信 Canvas 共用同一组几何，避免 SVG 解码兼容差异。 */
(function(G){
  'use strict';
  const YY=G.YY;
  // 每个技能都有独立轮廓；不依赖文字、emoji 或网络字体。
  const paths={
    yihan:['M10 5 C5 6 5 13 8 17 C11 20 14 15 13 11 C13 7 12 5 10 5 Z','M8 21 L13 21 L13 26 L8 26 Z','M24 13 C19 14 19 21 22 25 C25 28 28 23 27 19 C27 15 26 13 24 13 Z','M22 6 L27 6 L27 10 L22 10 Z'],
    yuyue:['M5 25 Q12 14 26 13 M7 29 Q17 20 29 20','M13 13 L20 9 L25 10 M15 15 L10 19 L5 18','M22 5 L25 5 L25 8 L22 8 Z'],
    tafeng:['M4 23 Q10 18 17 23 Q23 27 29 21 M7 28 L17 28','M12 18 L18 8 L17 14 L24 14 L19 20','M5 12 L9 8 M25 6 L27 3'],
    fengkou:['M5 10 L18 10 Q25 10 25 5 Q25 2 22 3 M3 16 L26 16 M20 11 L27 16 L20 21','M6 23 L14 23 Q20 23 20 27 Q20 30 16 29'],
    dishui:['M16 3 C13 9 7 14 7 20 C7 31 25 31 25 20 C25 14 19 9 16 3 Z','M11 20 Q11 25 16 25 M4 9 L7 6 M26 10 L28 7'],
    chaolai:['M3 23 Q10 24 12 16 C17 2 30 5 27 16 C23 8 18 14 20 20 Q23 25 29 23','M3 28 Q9 25 15 28 Q22 31 29 27'],
    tongyin:['M5 7 L13 7 L12 24 L6 24 Z M19 7 L27 7 L26 24 L20 24 Z','M6 16 L12 16 M20 16 L26 16 M13 4 L19 4 M16 2 L19 4 L16 6','M19 28 L13 28 M16 26 L13 28 L16 30'],
    huichao:['M8 9 C21 -1 34 16 23 26 C17 31 9 28 6 23 M8 3 L8 10 L15 10','M5 18 Q10 13 15 18 Q20 23 26 17 M8 23 Q13 19 17 23'],
    biaochi:['M5 27 L5 5 M5 27 L28 27 M6 26 L26 7','M10 27 L10 23 M15 27 L15 24 M20 27 L20 23 M25 27 L25 24','M7 17 Q14 17 15 26 M22 4 L27 4 L27 9'],
    fanshe:['M15 4 L19 4 L19 28 L15 28 Z','M3 24 L14 16 L4 8 M4 8 L5 14 M4 8 L10 8','M23 10 L28 6 M23 16 L29 16 M23 22 L28 26'],
    zipao:['M7 26 Q3 12 14 6 M10 4 L15 5 L14 10','M18 4 L25 4 L22 11 Z M20 11 L23 11 M22 15 L28 26 M23 25 L28 26 L29 20','M4 29 L29 29'],
    pingyi:['M16 4 L16 28 M12 8 L20 8 M12 13 L20 13 M12 18 L20 18 M12 23 L20 23','M3 16 L10 16 M6 12 L10 16 L6 20 M22 16 L29 16 M25 12 L29 16 L25 20'],
    hudie:['M14 15 C3 1 1 26 14 19 M18 15 C29 1 31 26 18 19','M14 14 L18 14 L18 20 L14 20 Z M14 20 L10 29 M18 20 L23 28','M3 6 L29 6'],
    tangqiu:['M4 8 L28 8 M7 8 L7 28 M13 8 L13 28 M19 8 L19 28 M25 8 L25 28 M4 16 L28 16 M4 24 L28 24','M16 3 C10 3 10 12 16 12 C22 12 22 3 16 3 Z'],
    hongxian:['M5 25 C28 31 2 8 16 8 C31 8 29 24 19 24','M21 3 L29 5 L25 12 Z M23 12 L26 13','M3 23 L7 23 L7 28 L3 28 Z'],
    jiewang:['M4 7 L28 7 M8 7 L8 19 M14 7 L14 19 M20 7 L20 19 M26 7 L26 19 M4 13 L28 13','M5 27 Q15 26 17 19 L27 25 M22 25 L27 25 L26 20','M3 20 L7 20'],
    zheteng:['M7 9 L13 9 L13 3 M8 8 C23 -2 34 18 23 26 M25 22 L23 27 L29 27','M25 11 L19 11 L19 5 M24 12 C10 32 2 23 5 16','M12 21 L16 15 L15 20 L20 20 L15 26'],
    diban:['M5 4 L15 24 L26 7 M21 8 L26 6 L28 12','M3 28 L29 28 M10 28 L7 23 M22 28 L26 24','M11 4 L5 4 L4 10'],
    huiguo:['M6 18 Q16 33 26 18 Z M25 20 L30 15','M7 13 C5 4 25 0 25 10 M20 7 L25 11 L29 6','M14 11 L20 11 L17 16 Z'],
    baozi:['M5 18 C5 12 12 8 16 5 C20 8 27 12 27 18 C31 31 1 31 5 18 Z','M16 6 Q12 12 13 17 M17 7 Q21 12 20 17 M8 20 Q16 23 24 20','M9 3 L10 1 M24 5 L26 3'],
    yekong:['M9 4 L11 10 L17 12 L11 14 L9 20 L7 14 L1 12 L7 10 Z','M24 12 L26 18 L31 20 L26 22 L24 29 L22 22 L17 20 L22 18 Z','M14 23 L18 27 M18 6 L22 4'],
    yueliang:['M22 3 C5 1 0 24 18 29 C24 30 28 26 29 23 C13 28 9 10 22 3 Z','M23 11 L29 11 L26 17 Z M25 18 L27 18'],
    xingmen:['M9 3 C1 3 1 29 9 29 C17 29 17 3 9 3 Z','M24 5 C19 5 19 27 24 27 C29 27 29 5 24 5 Z','M8 16 L25 16 M20 12 L25 16 L20 20'],
    zhongli:['M8 27 L8 5 M3 10 L8 5 L13 10 M24 5 L24 27 M19 22 L24 27 L29 22','M13 16 C13 12 19 12 19 16 C19 20 13 20 13 16 Z'],
    jixie:['M9 7 L5 12 L2 7 M5 12 C3 2 27 0 28 14 M28 20 C25 30 9 31 5 22','M11 14 L15 14 L15 10 L20 10 L20 14 L24 14 L24 19 L20 19 L20 23 L15 23 L15 19 L11 19 Z'],
    shensuo:['M3 29 L9 23 M7 23 L12 18 M12 18 L16 14 M10 16 L14 20','M20 3 C11 4 12 17 19 17 C28 17 31 2 20 3 Z M19 5 L19 15 M15 10 L26 10'],
    xuanpai:['M5 26 L27 4 M3 23 C-1 15 9 11 13 17 C17 23 8 30 3 23 Z M20 6 C24 -1 33 4 29 12 C25 19 16 13 20 6 Z','M4 9 Q8 2 16 3 M11 1 L16 3 L12 7 M28 23 Q23 30 16 29'],
    youyou:['M5 6 L8 9 L6 12 L3 9 Z M7 10 C22 3 4 30 21 24','M24 12 C15 12 15 28 24 28 C33 28 33 12 24 12 Z M24 16 L24 24 M20 20 L28 20'],
    liansha:['M4 26 L28 26 L26 11 L20 17 L16 5 L12 17 L6 11 Z','M8 30 L24 30 M13 22 L16 17 L19 22'],
    jindou:['M6 22 C-1 16 5 10 11 14 C12 3 26 7 24 15 C33 14 32 26 25 26 L7 26','M3 30 L15 30 M17 18 L22 13 M18 13 L22 13 L22 17'],
    dangteng:['M19 1 Q4 16 19 29 M19 1 L19 14 M19 14 L24 18 L29 17 M23 18 L19 24 M23 18 L27 25','M22 9 L25 9 L25 12 L22 12 Z M4 25 L7 29 L10 25'],
    haomao:['M9 11 C1 4 -1 21 7 21 M23 11 C31 4 33 21 25 21','M8 10 Q16 3 24 10 L25 23 Q16 32 7 23 Z','M11 17 L13 17 M19 17 L21 17 M13 23 Q16 25 19 23 M16 5 L19 1'],
    rizhi:['M7 3 L22 3 L27 8 L27 29 L7 29 Z M22 3 L22 8 L27 8','M12 13 L22 13 M12 18 L17 18 M20 20 L25 25 M25 20 L20 25','M3 9 L3 22'],
    fuzhi:['M4 3 L20 3 L20 8 M4 3 L4 22 L9 22','M11 10 L28 10 L28 29 L11 29 Z','M16 19 L19 22 L24 16'],
    fanghuo:['M4 13 L28 13 L28 28 L4 28 Z M4 20 L28 20 M12 13 L12 20 M21 13 L21 20 M8 20 L8 28 M17 20 L17 28 M25 20 L25 28','M11 10 Q7 6 13 3 L16 7 L20 1 Q27 7 22 10'],
    bug:['M10 11 Q16 6 22 11 L22 22 Q16 29 10 22 Z M16 11 L16 26 M11 9 L8 4 M21 9 L24 4','M10 14 L4 11 M10 19 L3 19 M10 23 L5 28 M22 14 L28 11 M22 19 L29 19 M22 23 L27 28'],
    qiandao:['M7 5 L25 5 L25 29 L7 29 Z M12 2 L20 2 L20 8 L12 8 Z','M10 14 L12 16 L15 12 M18 14 L22 14 M10 22 L12 24 L15 20 M18 22 L22 22'],
    yati:['M5 5 L27 5 L27 27 L5 27 Z M5 12 L27 12 M12 5 L12 27 M5 20 L27 20','M17 16 L20 19 L25 13 M18 24 L24 24'],
    yueqiu:['M5 6 L27 6 L27 28 L5 28 Z M5 12 L27 12 M10 3 L10 8 M22 3 L22 8','M17 15 C10 15 10 25 17 25 C24 25 24 15 17 15 Z M17 17 L17 20 L20 20'],
    shuangji:['M7 8 C7 2 15 2 15 8 C15 14 7 14 7 8 Z M3 27 L3 21 Q11 12 19 21 L19 27','M21 9 C21 3 29 3 29 9 C29 15 21 15 21 9 Z M23 18 Q29 18 30 23 L30 28 M19 26 L25 26 M22 23 L25 26 L22 29'],
    jihui:['M15 7 C1 7 1 29 15 29 C29 29 29 7 15 7 Z M11 13 L19 13 M11 19 L19 19 M15 11 L15 24','M24 2 L26 6 L30 7 L26 9 L24 13 L22 9 L19 7 L22 6 Z'],
    ganggan:['M3 26 L29 26 M7 26 L7 19 L12 19 L12 26 M16 26 L16 13 L21 13 L21 26','M4 15 L13 9 L19 11 L28 3 M22 3 L28 3 L28 9'],
    jiepan:['M5 25 Q3 20 7 18 L13 21 L21 17 Q27 15 28 19 L20 27 L9 29','M16 3 C9 3 9 14 16 14 C23 14 23 3 16 3 Z M16 5 L16 11 M13 8 L19 8'],
    qiquan:['M5 3 L22 3 L27 8 L27 29 L5 29 Z M22 3 L22 8 L27 8','M9 23 L13 17 L18 19 L23 12 M18 12 L23 12 L23 17 M9 8 L15 8'],
    canying:['M4 6 L8 6 L8 10 L4 10 Z M11 5 L15 5 L15 9 L11 9 Z M20 3 L24 3 L24 7 L20 7 Z','M5 14 L8 18 L4 26 M12 13 L16 18 L11 28 M21 11 L18 18 L25 21 L28 28 M21 11 L25 15 L29 14 M18 18 L15 25 L19 29'],
    jingxiang:['M16 4 L12 10 L20 10 Z M16 10 L16 17 M16 17 L6 25 M16 17 L16 25 M16 17 L26 25','M3 26 L9 26 L6 31 Z M13 26 L19 26 L16 31 Z M23 26 L29 26 L26 31 Z'],
    meida:['M8 10 C5 2 18 0 18 9 C18 17 6 18 8 10 Z M9 16 L4 27','M24 13 L30 13 L27 20 Z M24 26 L29 26','M18 23 L21 23 M13 22 L15 22 M20 7 L24 4'],
    shuizhong:['M4 7 L17 7 Q27 7 24 16 Q21 22 11 22 M15 18 L10 22 L15 26','M3 29 Q10 25 17 29 Q24 32 30 28 M26 3 L30 3 L28 8 Z'],
    kandong:['M2 17 Q16 2 30 17 Q16 32 2 17 Z','M16 11 C8 11 8 23 16 23 C24 23 24 11 16 11 Z','M13 17 L16 20 L21 14 M8 3 L10 7 M24 3 L22 7'],
    jiezou:['M4 23 L4 18 L10 18 L10 29 L4 29 Z M13 12 L19 12 L19 29 L13 29 Z M22 5 L28 5 L28 29 L22 29 Z','M3 10 L9 4 M4 4 L9 4 L9 9 M13 5 L16 2 L19 5'],
    biaozhi:['M16 3 L26 26 L6 26 Z M11 14 L21 14 M8 21 L24 21 M3 29 L29 29','M3 6 L6 9 M26 9 L29 6'],
    tingyixia:['M9 9 C9 1 23 1 23 9 C23 17 9 17 9 9 Z M16 16 L16 28','M13 6 L13 12 M19 6 L19 12 M6 21 L10 21 M22 21 L27 21 M4 27 L9 27 M23 27 L29 27'],
  };
  const commands={M:['moveTo',2],L:['lineTo',2],Q:['quadraticCurveTo',4],C:['bezierCurveTo',6],Z:['closePath',0]};
  const cache={};
  function compile(d){const tokens=d.match(/[MLQCZ]|-?\d*\.?\d+/g),out=[];let i=0;while(i<tokens.length){const key=tokens[i++],def=commands[key];if(!def)throw Error('Invalid icon command '+key);out.push([def[0],tokens.slice(i,i+def[1]).map(Number)]);i+=def[1];}return out;}
  function svg(id,color){const ds=paths[id];if(!ds)return '';const c=/^#[0-9a-f]{6}$/i.test(color||'')?color:(YY.SKILLS?.[id]?.color||'#ffd23f');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="'+c+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="'+(YY.SKILLS?.[id]?.name||id)+'">'+ds.map(d=>'<path d="'+d+'"/>').join('')+'</svg>';}
  function draw(ctx,id,x,y,size,color){const ds=paths[id];if(!ds)return false;const cs=cache[id]||(cache[id]=ds.map(compile));ctx.save();ctx.translate(x-size/2,y-size/2);ctx.scale(size/32,size/32);ctx.strokeStyle=color||YY.SKILLS?.[id]?.color||'#ffd23f';ctx.lineWidth=2;ctx.lineCap='round';ctx.lineJoin='round';for(const ps of cs){ctx.beginPath();for(const [fn,args]of ps)ctx[fn](...args);ctx.stroke();}ctx.restore();return true;}
  YY.SkillIcons={paths,svg,draw};
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
