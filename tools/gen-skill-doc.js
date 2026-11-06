'use strict';
// 由 js/roster.js 的技能数据重新生成 SKILL_DESIGN.md 的角色技能表：node tools/gen-skill-doc.js
const fs = require('node:fs'), path = require('node:path');
globalThis.window = globalThis;
for (const f of ['core', 'char', 'roster']) require(path.join(__dirname, '../js', f + '.js'));
const YY = globalThis.YY;

const THEME = {
  lingfeng: '空中机动', canglan: '潮水', xiaohong: '几何', ranran: '球网机关', ruibao: '花式回球', xingxing: '星空与重力',
  dingding: '机械球拍', houzi: '驾云、荡藤与小猴', lu: '程序指令', laochen: '数据推演', guoge: '投机与力量', tianchu: '心理欺骗', zhu: '规则与示范',
};
const md = (s) => s.replace(/\{([^}]*)\}/g, '**$1**').replace(/<([^>]*)>/g, '*$1*').replace(/\|/g, '\\|');
const title = (s) => s.name + (s.pre ? '（发球前）' : '') + (s.recast ? '（可再按）' : '');

const header = `# 角色技能设计（v5）

> 角色技能表由 \`node tools/gen-skill-doc.js\` 从 \`js/roster.js\` 的技能数据生成，改了技能数据后重新运行一次即可。每名角色 1 个被动（常驻）+ 3 个主动，赛前选 2 个主动携带，对局里两个技能键各对应一个。

## 总规则

- **场上始终只有一只真实计分的羽毛球。** 分身、假球、投影都只是干扰：落地前会碎成水花，不计分，也不能被击打。田楚的镜像假球和真球一模一样（同样的拖尾、同样的落点圈），要靠读她的出手判断真假。
- **特殊回球必须过网。** 反射板、长拍、旋拍、悠悠拍头、毫毛小猴、预约投影、热备搭档、月亮、星门等装置替你回球时，以及地板开球弹起、回锅球再打、复制粘贴时，按正常球路求解并越过球网；没过网照常算失误。
- **场上装置跨回合保留。** 反射板、风口、月亮、毫毛小猴、香蕉皮、热备搭档、标志桶、预约投影、鱼跃留下的风、Bug，以及糖网、借网、星门、剪贴板、节拍这类持续状态，**一分打完不会消失**：死球期间倒计时暂停，下一分接着用完。一次性的控球状态（牵引、绕月、回潮、托球）仍随这一分结束。
- **技能装置都看得见、有应对方式。** 每个装置都有醒目的形状、名字和倒计时；每个主动技能都有一句「应对提示」（朱老师的被动会在对手第一次使用时把这句话告诉你）。
- **再按一次＝第二段。** 设计里写“再按”的技能，统一为再按一次同一个技能键：释放牵引、松开月亮、长拍击球、拉回悠悠、拆开肉包、收回锅球、借网弹射、放下托住的球等。
- **方向键决定朝向。** 释放瞬间按住朝网方向＝向前 / 朝网，按住后退＝向后场；不按方向时用默认方向。
- **受击状态。** 疾风击退、潮水浸湿（减速）、震地（短暂定身）、香蕉皮（滑倒不能挥拍）、Bug（卡顿）、谁接盘（套牢）都会在角色头顶标出，持续时间很短，可以读、可以躲。

## 能量

- 能量条 0~100，两个主动技能共用；能量 ≥ 技能消耗即可发动（消耗 20~35）。
- 每拍 +3，完美击球再 +2，接杀 / 救低球再 +3；丢分 +13，得分 +4。
- 条件不满足时技能不会发动、也不扣能量，并提示原因（例如“球不在己方半场”“发球前才能用”）。
- 在线房间由服务器结算；技能装置、场地改动（短场 / 平移 / 防火墙）、受控的球与状态都随快照同步给好友端。
`;

const footer = `## 实现位置

| 部分 | 文件 |
|---|---|
| 技能数据（名称、消耗、描述、应对提示、音效） | \`js/roster.js\` |
| 技能引擎（施放条件、装置、受控球、规则改动、被动、跨回合保留） | \`js/match.js\`（\`Object.assign(Match.prototype, …)\` 一段，\`PERSIST\` / \`PERSIST_BUFF\`） |
| 物理环境（球网高度、局部重力、场上的风） | \`js/core.js\` \`stepShuttle\` / \`netContact\` 与 \`Match.physEnv()\` |
| 装置与特效绘制 | \`js/skillfx.js\`（地面 / 球网 / 空中 / 最上层 / 屏幕 / 特殊姿态） |
| AI 施放与应对 | \`js/ai.js\` \`thinkSkill\` / \`thinkPre\` / \`decideShot\` |
| 联机同步 | \`YY.skPack\` / \`YY.skUnpack\`（\`js/match.js\`），快照字段 \`k\` |
| 回归测试 | \`tools/skill-kit.test.js\`、\`tools/skill-rework.test.js\`、\`tools/story-skills.test.js\` |
`;

let body = '';
for (const c of YY.CHARS) {
  const pas = YY.SKILLS[c.passive];
  body += `\n## ${YY.charName(c.id)} · ${THEME[c.id] || c.title}\n\n`;
  if (pas) body += `![${pas.name}](assets/skills/${c.passive}.svg) **被动「${pas.name}」**：${md(pas.desc)}\n\n`;
  body += '| 主动技能 | 能量 | 效果 | 应对 |\n|---|---|---|---|\n';
  for (const k of c.acts) { const s = YY.SKILLS[k]; body += `| ![${s.name}](assets/skills/${k}.svg) ${title(s)} | ${s.cost} | ${md(s.desc)} | ${s.tip || ''} |\n`; }
  body += `\n默认携带：${YY.skillSet(c.id).act.map((k) => YY.SKILLS[k].name).join('、')}\n`;
}

const out = path.join(__dirname, '../SKILL_DESIGN.md');
fs.writeFileSync(out, header + body + '\n' + footer);
console.log('wrote', path.relative(process.cwd(), out));
