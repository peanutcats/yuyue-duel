'use strict';
// 由 js/roster.js 的技能数据重新生成 SKILL_DESIGN.md 的角色技能表：node tools/gen-skill-doc.js
const fs = require('node:fs'), path = require('node:path');
globalThis.window = globalThis;
for (const f of ['core', 'char', 'roster', 'court3d-skill-info']) require(path.join(__dirname, '../js', f + '.js'));
const YY = globalThis.YY;
const clientVersion = require('../minigame/config').version;

const THEME = { pupil:'课间规则发明家', zhuzhu:'书法控球',sun:'篮球步法与流程连携',dong:'安全防御与资源调度', bobo:'骨翼腾空',miaomiao:'空地滑步与精准流转',mage:'折纸反击',nan:'回羽剪辑',
  lingfeng: '空中机动', canglan: '潮水', xiaohong: '几何', ranran: '蝶结穿花与控网', ruibao: '锅台火候与连携', xingxing: '星空与重力',
  dingding: '机械球拍与棘轮飞轮', houzi: '驾云、荡藤与小猴', lu: '程序指令', laochen: '数据推演', guoge: '投机与力量', tianchu: '心理欺骗', zhu: '长短布局与虚实调动',
};
const md = text => YY.richText(text).map(({t,k}) => k ? '**' + t + '**' : t).join('').replace(/(?=【)/g, '\n\n');

const K = YY.C;
const header = `# 角色技能图鉴

每位角色有一个常驻被动和三个主动技能，赛前可携带两个主动技能。亲手回球指自己按击球键接回对手的球，收拍指挥拍后恢复到能再次出拍的过程。2D 与 3D 有差别的招式可按对应模式阅读。

> 文案由 \`node tools/gen-skill-doc.js\` 从游戏数据生成，对应微信 ${clientVersion}、物理规则 ${YY.PHYSICS_VERSION}。

## 对局能量

启用技能的比赛开局有 ${K.ENERGY_START} 点能量。赢分 +${K.ENERGY_WIN}，失分 +${K.ENERGY_LOSS}，回球 +${K.ENERGY_RETURN}，完美额外 +${K.ENERGY_PERFECT}，救险额外 +${K.ENERGY_SAVE}。这三项每人每分合计最多 +${K.ENERGY_RETURN_CAP} 点，训练不受此限。

首拍回球后，羽毛球自由飞行时双方每满 ${1/K.ENERGY_RALLY_RATE} 秒各 +1 点，每分最多各 +${K.ENERGY_RALLY_CAP} 点。扣杀、点杀或扑球被对手接到或直接落在界内时，出球方额外 +${K.ENERGY_SMASH}。对手被迫救险或勉强接球后直接下网、未过网或出界，施压方额外 +${K.ENERGY_FORCED_ERROR}。

装置与分身直接代打时，回球能量折半并向上取整，一次有效回球也计入试炼拍数。只负责垫球的机关在后续补拍时结算。首次施放的能耗分为轻技能 10–16、核心技能 18–22、大招 26–30。

两个主动技能共用 ${K.ENERGY_MAX} 点能量。充满后，每多获得 ${K.ENERGY_PER_STAMINA} 点能量回复 1 点体力，单次结算最多回复 ${K.ENERGY_OVERFLOW_STAM_CAP} 点。

`;

const footer = `## 实现位置

| 部分 | 文件 |
|---|---|
| 技能数据（名称、消耗、描述、应对提示、音效） | \`js/roster.js\` |
| 2D／3D 招式演示与图鉴界面 | \`js/skill-guide.js\`、\`minigame/src/ui-selection.js\` |
| 技能引擎（施放条件、装置、受控球、规则改动、被动、跨回合保留） | \`js/match.js\`（\`Object.assign(Match.prototype, …)\` 一段，\`PERSIST\` / \`PERSIST_BUFF\`） |
| 物理环境（球网高度、局部重力、场上的风） | \`js/core.js\` \`stepShuttle\` / \`netContact\` 与 \`Match.physEnv()\` |
| 装置与特效绘制 | \`js/skillfx.js\`（地面 / 球网 / 空中 / 最上层 / 屏幕 / 特殊姿态） |
| AI 施放与应对 | \`js/ai.js\` \`thinkSkill\` / \`thinkPre\` / \`decideShot\` |
| 联机同步 | \`YY.skPack\` / \`YY.skUnpack\`（\`js/match.js\`），快照字段 \`k\` |
| 回归测试 | \`tools/skill-kit.test.js\`、\`tools/skill-rework.test.js\`、\`tools/story-skills.test.js\` |
`;

let body = '';
for (const char of YY.CHARS) {
  body += `\n## ${YY.charName(char.id)} · ${THEME[char.id] || char.title}\n\n`;
  const carried = YY.skillSet(char.id).act.map(id => YY.SKILLS[id].name).join('、');
  body += `默认携带 ${carried}\n`;
  for (const id of [char.passive, ...char.acts]) {
    const skill = YY.SKILLS[id];
    body += `\n### ${skill.name} · ${skill.passive ? '被动' : skill.cost3d ? '2D '+skill.cost+' 能量 / 3D '+skill.cost3d+' 能量' : skill.cost + ' 能量'}\n\n`;
    if (skill.prose3d && skill.prose3d !== skill.prose) {
      body += `**2D 横版**　${md(skill.prose)}\n\n**3D 纵深**　${md(skill.prose3d)}\n`;
    } else {
      body += md(skill.prose) + '\n';
    }
  }
}

const out = path.join(__dirname, '../SKILL_DESIGN.md');
fs.writeFileSync(out, header + body + '\n' + footer);
console.log('wrote', path.relative(process.cwd(), out));
