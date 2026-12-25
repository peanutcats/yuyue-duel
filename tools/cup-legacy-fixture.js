'use strict';
// Reproduce an in-progress draw created before the capacity and directional-tag rules.
module.exports=function legacy(run){
  run.rulesVersion=3;delete run.relics;
  if(run.format!=='trial')delete run.starPlans;
  delete run.build.equipped;
  delete run.build.tactic;
  return run;
};
