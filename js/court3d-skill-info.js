/* 玩家可独立浏览两套规则；切换说明不改变出战模式或技能搭配。 */
(function(G){
  'use strict';const Y=G.YY;
  Y.skillDescription=function(id,mode){
    const base=Y.SKILLS[id];if(!base)return null;if(mode!=='3d')return base;
    return {...base,desc:base.desc3d||base.desc,prose:base.prose3d||base.prose,
      aim:Y.spatialSkillDrag(id)?base.aim:null,moveAim:!base.passive&&!['tianan','jiaoyan','fanlun','nuoxiang','gaifeng','jiebi','luchao','qianhua','xingyin','xingmen'].includes(id),mode:'3d'};
  };
})(typeof GameGlobal!=='undefined'?GameGlobal:typeof window!=='undefined'?window:globalThis);
