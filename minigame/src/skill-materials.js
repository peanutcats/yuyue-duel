'use strict';

// In each row the first material carries the action; the second is its release
// or contact accent. Gesture controls the timing of the sound and the path of
// the small marks around the hand. Tuning is relative to the material itself.
const skills = {};
function kit(root, passive, ...rows) {
  for (const [id, material, accent, gesture, tuning] of [passive, ...rows]) {
    skills[id] = { material, accent, gesture, tuning, root, passive:id===passive[0] };
  }
}
const a='skill-sounds-0', b='skill-sounds-1';
kit(a,['yihan','air','sole','rise',1.14], ['yuyue','sole','air','dash',.93], ['tafeng','air','quill','rise',1.19], ['fengkou','air','air','turn',.84]);
kit(a,['dishui','drop','surf','pulse',1.18], ['chaolai','surf','drop','spread',.84], ['tongyin','surf','surf','dash',1.08], ['huichao','undertow','drop','return',.95]);
kit(a,['biaochi','glass','pencil','stamp',1.22], ['fanshe','glass','glass','dash',.88], ['zipao','glass','wire','split',1.17], ['pingyi','glass','bell','spread',.96]);
kit(a,['hudie','silk','quill','pulse',1.13], ['tangqiu','sole','silk','dash',1.1], ['hongxian','silk','wire','return',.92], ['jiewang','silk','bell','spread',1.04]);
kit(a,['zheteng','pan','steam','pulse',1.05], ['diban','pan','wood','stamp',.8], ['huiguo','pan','pan','return',1.21], ['baozi','steam','leather','rise',.87]);
kit(a,['yekong','star','bell','pulse',1.25], ['yueliang','star','glass','orbit',.92], ['xingmen','star','air','split',1.04], ['zhongli','undertow','star','return',.73]);
kit(a,['jixie','gear','wire','return',.95], ['shensuo','gear','metal','dash',.85], ['xuanpai','metal','gear','orbit',1.16], ['youyou','wire','gear','return',1.11]);
kit(a,['liansha','wood','bell','pulse',1.15], ['jindou','steam','air','rise',1.16], ['dangteng','vine','wire','return',.83], ['haomao','quill','wood','split',1.21]);
kit(a,['rizhi','data','key','pulse',.86], ['fuzhi','data','data','split',1.04], ['jieli','relay','data','dash',1.13], ['zangshu','static','data','spread',.84]);
kit(a,['qiandao','key','paper','stamp',.92], ['yati','key','data','split',1.2], ['yueqiu','relay','key','stamp',1.08], ['shuangji','ice','glass','spread',.85]);
kit(a,['jihui','coin','key','pulse',1.04], ['ganggan','coin','wood','stamp',.85], ['jiepan','paper','coin','spread',1.2], ['qiquan','coin','metal','dash',1.12]);
kit(a,['canying','mirror','drop','return',1.21], ['jingxiang','mirror','glass','split',.95], ['meida','silk','mirror','return',.84], ['shuizhong','drop','mirror','orbit',1.10]);
kit(b,['kandong','wood','paper','pulse',.97], ['jiezou','silk','wood','return',.8], ['tingyixia','wood','wire','spread',.89], ['biaozhi','sole','wood','stamp',1.17]);
kit(b,['shihua','stone','wood','stamp',1.07], ['jibei','stone','bone','rise',.82], ['yimo','quill','bone','dash',.77], ['weichui','bone','stone','turn',1.13]);
kit(b,['dingzhou','quill','wire','orbit',1.02], ['dianbu','sole','quill','turn',1.21], ['bianpai','quill','silk','split',1.12], ['jieli_jump','air','quill','orbit',.94]);
kit(b,['gongxiu','paper','key','pulse',.93], ['tongqin','stamp','paper','return',.82], ['gongwei','fold','air','dash',1.24], ['jiaban','paper','fold','spread',.86]);
kit(b,['lvyue','shutter','film','pulse',1.14], ['sanbu','film','shutter','return',.76], ['yipai','shutter','film','split',.95], ['jingmo','film','gear','dash',1.26]);
kit(b,['moyun','ink','drop','pulse',.92], ['feibai','brush','ink','dash',1.22], ['liubai','silk','brush','turn',.91], ['luokuan','stamp','ink','stamp',1.06]);
kit(b,['qiuyou','leather','sole','pulse',1.11], ['ouzhou','sole','leather','split',.92], ['gongdan','leather','wood','rise',.81], ['kongjie','bell','leather','stamp',1.16]);
kit(b,['guance','relay','data','pulse',.97], ['lingxin','relay','static','dash',1.16], ['kuorong','steam','relay','spread',.82], ['rongzai','static','relay','return',.95]);
kit(b,['kejian','bell','chalk','pulse',1.24], ['dixia','chalk','sole','dash',.94], ['chuanmen','wood','bell','rise',1.09], ['huanzuo','wood','sole','split',.85]);
kit(b,['jiyao','clapper','paper','pulse',1.1], ['tianan','wood','fold','dash',.86], ['jiaoyan','fold','clapper','rise',1.14], ['fanlun','clapper','wood','turn',.93]);
kit(b,['wuhou','seed','vine','pulse',1.16], ['luchao','seed','vine','rise',.89], ['qianhua','vine','wood','stamp',1.03], ['xingyin','vine','seed','return',.82]);
kit(b,['suxieben','pencil','paper','pulse',1.04], ['nuoxiang','paper','pencil','split',.95], ['jiebi','pencil','brush','return',1.19], ['gaifeng','brush','pencil','turn',.89]);
kit(b,['hecai','bell','star','pulse',1.22], ['feisuo','wire','air','dash',1.08], ['caiqiu','leather','wood','rise',.94], ['huoquan','steam','bell','orbit',1.02]);
module.exports = skills;
