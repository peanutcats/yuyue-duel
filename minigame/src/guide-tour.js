'use strict';

// Screen and button IDs belong to the real menus. Taps here are rehearsals:
// a learner can explore matchmaking without starting a queue or making a room.
const steps = [
  ['menu','battle','自由对战','点「自由对战」。在这里选对手、练球或挑战成就。'],
  ['battle','ai','快速对决','点「快速对决」。选电脑对手和难度，练练刚学的发球和跳杀。'],
  ['battle','battle-challenges','挑战成就','点「挑战成就」，查看对战目标。完成指定挑战可解锁称号。'],
  ['battle','drills','羽球课堂','点「羽球课堂」。按课程练步法、击球时机和角色招式，没过的动作可以重练。'],
  ['battle','practice','训练场','点「训练场」。自己设定发球机的球速、间隔和落点，反复练一条球路。'],
  ['menu','tournament','锦标赛','点「锦标赛」。选赛制、报名抽签，逐轮挑战对手。两轮之间可离开，开赛后退出本轮判负。'],
  ['menu','friend','联机对决','点「联机对决」。这里能找真人对手，也能和身边的朋友同屏打球。'],
  ['friend','local','同屏对战','点左边的「选择角色」。两个人用同一部手机，各操作一侧的球员。'],
  ['friend','matchmaking','在线匹配','点「在线匹配」找对手。正式匹配后，选好角色和技能再准备开赛。'],
  ['friend','bookings','在线约球','点「在线约球」。定时间发起约球或应战，订阅开赛提醒，到点从「我的约球」进房。'],
  ['friend','host','创建房间','点「创建房间」。想马上和朋友打，就把房间码或邀请发给对方。'],
  ['friend','join','加入房间','点「加入房间」。收到好友的 4 位房间码后，从这里输入，双方准备好就能开打。'],
  ['menu','armory','器械库','点「器械库」。更换球拍、球线和球鞋，比较属性，再选适合自己打法的搭配。'],
  ['menu','leaderboard','排行','点「排行」，看看自己和其他球友的排名。'],
  ['menu','cloud-account','个人资料','点「个人资料」，查看战绩、成就和云存档。这是导览的最后一站，接下来就可以开赛了！'],
];

function install(a, write, cue, finish) {
  const state = a.guideState;
  a.resumeTour = function () {
    const step = steps[state.tour];
    if (!step) return finish();
    if (this.screen !== step[0]) this.show(step[0]);
    cue('tour');
  };
  a.tourNote = function () {
    const index = state.tour;
    const [,id,title,text] = steps[index];
    return { ids:[id], title, text, previewOnly:true, footer:'球馆导览  '+(index+1)+' / '+steps.length,
      after:()=>{
        if (this.guideCue !== 'tour' || state.tour !== index) return;
        state.tour++;
        if (state.tour < steps.length) write();
        this.resumeTour();
      } };
  };
}
module.exports = {steps, install};
