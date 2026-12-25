'use strict';
const fs=require('node:fs'),path=require('node:path');
const charts=require('./charts'), {TRACKS}=require('../../js/soundtrack');
const {counts}=require('./summer');
const groups={
  球馆:['menu','prep','team','online','practice','tournament','trial'],
  六座球场:['arena','sunset','neon','bamboo','harbor','aurora'],
  比赛时刻:['rally','clutch','pause','victory','defeat'],
  鹅湾故事:['map','story-day','story-night'],
  十六根羽毛:counts.map(n=>'summer-'+n),
};
module.exports=function album(output){
  const root=path.resolve(__dirname,'../../minigame');
  const bank=JSON.parse(fs.readFileSync(path.join(root,'build-manifest.json'))).audio.files;
  const tracks=[];
  for(const [group,ids] of Object.entries(groups))for(const id of ids){
    const tr=TRACKS[id], short=!tr, file=short?'summer-score/'+id+'.mp3':tr.src;
    const key=short?id:'bgm-'+id;
    const data=fs.readFileSync(path.join(root,file));
    if(require('node:crypto').createHash('sha256').update(data).digest('hex')!==bank[key])throw Error('Rebuild WeChat audio: '+key);
    const count=Number(id.slice(7));
    tracks.push({
      group, title:short?'十六拍 · '+count+' 音':tr.title,scene:short?count===16?'终章告白':'章节短主题':charts[id].scene,
      details:short?'钢琴主题随章节逐步展开，最后两个音留给终章。':charts[id].color,
      meter:short?'短主题':tr.meter+'　·　♩ '+tr.bpm,
      src:'data:audio/mpeg;base64,'+data.toString('base64'),
    });
  }
  const html=fs.readFileSync(path.join(__dirname,'album.html'),'utf8');
  fs.writeFileSync(path.join(output,'羽跃对决原声集.html'),html.replace('/*TRACKS*/[]',()=>JSON.stringify(tracks)));
};
if(require.main===module)module.exports(path.resolve(__dirname,'../../output/music-upgrade'));
