'use strict';
const fs=require('node:fs'),path=require('node:path');
// Keep character art in on-demand packages. Full-resolution source art never ships.
module.exports=function({root,out,write}){
  const source=path.join(root,'assets/characters/painted');
  const data=JSON.parse(fs.readFileSync(path.join(source,'manifest.json'),'utf8'));
  const roots=[...new Set(Object.values(data.characters).map(c=>c.package))];
  for(const name of roots)write(name+'/game.js','// Painted character texture resource package.\n');
  for(const [id,entry]of Object.entries(data.characters))for(const kind of ['portrait','avatar','rig',...(entry.hair?['hair']:[]),...(entry.expression?['expression']:[]),...(entry.idle?['idle']:[])]){
    const file=path.join(source,id,kind+'.png');
    if(!fs.existsSync(file))throw Error('Missing painted character asset: '+id+'/'+kind);
    write(entry.package+'/'+id+'/'+kind+'.png',fs.readFileSync(file));
  }
  for(const [skin,hero] of [['forge','dingding'],['prism','xiaohong'],['tide','canglan'],['luna','xingxing'],['vibe','ranran'],['tempest','lingfeng']]){
    for(const kind of ['portrait','avatar','rig','hair','expression','idle']){
      const file=skin+'/'+kind+'.png';
      if(fs.existsSync(path.join(source,file)))write((data[skin]?.package||data.characters[hero].package)+'/'+file,fs.readFileSync(path.join(source,file)));
    }
  }
  const config=JSON.parse(fs.readFileSync(path.join(out,'game.json'),'utf8'));
  config.subpackages=[...(config.subpackages||[]).filter(p=>!p.name.startsWith('characters-')),...roots.map(name=>({name,root:name}))];
  write('game.json',JSON.stringify(config,null,2)+'\n');
  require('./export-painted-gallery')();
  return roots;
};
