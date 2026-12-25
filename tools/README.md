# 开发与测试工具

## 自动回归

`npm test` 执行全部 `tools/*.test.js`。当前测试文件以 `tools/*.test.js` 为准；带版本号的文件仍包含有效机制和修复边界，不因名称较旧而删除。

| 范围 | 入口 |
| --- | --- |
| 小学生：网底球、串门抢拍、换座位与连携 | `node --test tools/pupil.test.js tools/wechat-online-skills.test.js` |
| 苗苗空地连携与流转 | `node --test tools/miaomiao-flow.test.js tools/wechat-online-skills.test.js` |
| 技能深浅方向统一 | `node --test tools/skill-depth-direction.test.js` |
| 田楚真球选线、轨迹识别与联机 | `node --test tools/tianchu-readability.test.js tools/wechat-online-skills.test.js` |
| 腾岳 / 田楚重做 | `node --test tools/sun-tianchu-rework.test.js tools/club-119.test.js tools/club-121.test.js tools/skill-kit.test.js` |
| 完整回归 | `npm test` |
| 独立 SVG 立绘、头像同步、角色体态与手部握持 | `node --test tools/character-art.test.js tools/character-gallery.test.js tools/fluid-motion.test.js` |
| 配乐、音效、剧情留白与包体 | `npm run test:music` |
| 静川隐身、幻象、长短布局与设局 | `node --test tools/zhu-rework.test.js tools/wechat-online-skills.test.js` |
| 匹配、规则分池、HTTP/WebSocket | `npm run test:matchmaking` |
| 赛前准备、对手战绩与 HUD | `node --test tools/match-prep-129.test.js` |
| 微信环境、输入、安全区、关闭/退出与包体 | `node --test tools/wechat*.test.js` |
| 账号与云存档 | `node --test tools/cloud-account*.test.js tools/player-upgrade.test.js` |
| 2D/3D 物理、触球与动作 | `node --test tools/physics.test.js tools/serve_regression.test.js tools/court3d*.test.js tools/fluid-motion.test.js` |
| 故事、小游戏和喂球 | `node --test tools/story*.test.js tools/ui-story-skills.test.js` |

集成测试需要监听本机端口。测试使用临时文件、内存存储或本机假微信身份，不以实际云环境作为自动测试依赖。

## 浏览器补充检查

这些文件导出供 Playwright CLI `run-code --filename` 使用的函数，不由 `npm test` 执行。运行前创建 `output/playwright/`，使用独立测试浏览器与本机测试存档。

| 脚本 | 使用条件与范围 |
| --- | --- |
| `tianchu-motion.browser.js` | 微信预览 8776；48 帧真实飞行，检查滞速追落和无身份标记 |
| `tianchu-readability.browser.js` | 微信预览 8776；真实触控选线、免费重选、对手视角滞速前后与技能讲解 |
| `sun-tianchu-rework.browser.js` | 微信预览 8776；两人 2D/3D 实战状态、48 个演示阶段与 9 张截图 |
| `music-upgrade.browser.js` | 打开本机微信预览，检查真实手势解锁及微信适配 / Web 两端各 21 首配乐的加载、播放、切换和静音 |
| `wechat-window-controls.browser.js` | 打开本机微信 Canvas 预览；模拟胶囊旁原生按钮，验证多尺寸弹窗关闭与退出 API 调用（替身） |
| `miaomiao-flow.browser.js` | 端口8771本机预览；2D/3D 流转、空滑、转体和技能演示截图 |
| `pupil.browser.js` | 端口 8770 的微信 Canvas 预览；检查小学生角色页、八组技能演示，以及 2D/3D 技能状态截图 |
| `pupil-online.browser.js` | 同一隔离预览；双端选择小学生、按槽换技能、查看对方被动并准备开赛，核验 2D/3D 权威属性 |
| `wechat-lobby.browser.js` | 本机微信 Canvas 联机预览；双端验证房间准备、点击头像/技能槽弹窗更换、草稿与同步，检查四种屏幕尺寸并截图 |
| `match-prep-129.browser.js` | 在隔离预览中检查微信与网页的赛前搭配、取消准备、重连、对手战绩和 2D/3D HUD。使用虚构身份 |
| `matchmaking.browser.js` | 启动 `preview:online`，检查新版 `/web` 和微信预览的 2D/3D 匹配、重连和结算 |
| `matchmaking-lifecycle.browser.js` | 同一预览中检查网页和微信的规则隔离、确认超时与取消 |
| `ai-challenges-wechat.browser.js` | 打开微信 Canvas 预览，使用新测试存档；检查挑战入口与称号 |
| `cloud-account-mobile.browser.js` | 同一隔离服务，注入虚构微信身份；检查 Canvas 登录与昵称 |
| `fluid-motion.browser.js` | 网页静态服务 8794、微信预览 8795；检查角色检视台和连续动作 |
| `skill-refresh-128.browser.js` | 微信 Canvas 预览 8766；检查八档装备、地面冰区、示范圈、折纸回球及 480 次技能页绘制 |
| `selection-upgrade.browser.js` | 打开微信 Canvas 预览 8766；检查角色网格、技能研习、场馆与赛前入口，遍历 80 项技能的 2D/3D 三阶段演示 |

云账号脚本要求调用 `createPreview` 注入专用测试账号服务；脚本不应对正式云服务运行。具体身份和页面前置条件见脚本。旧版固定技能、旧剧情页面和单次截图脚本已清理；视觉检查也可使用 `character-lab.html`、`motion-lab.html` 和各资源目录的美术册。

## 构建与诊断

- `build-wechat.js`：同步共享模块、故事、图稿、音效和微信包体清单。
- `compose-score.js`、`build-score.js`：原创乐谱、离线乐器合成与 MP3 编码；由 `build:wechat` 调用，重新制作配乐需要 FFmpeg（libmp3lame）。
- `score-audit.js`：解码实际交付的 21 首循环曲和 8 段钢琴主题，检查音量、声道和时长，生成 `output/music-upgrade/` 下的原声集、试听串烧与报告；入口 `npm run audit:music`。
- `build-story-v3.js`：从根目录 `STORY_SCRIPT_V3.md` 编排当前故事。
- `export-story-art.js`、`export-character-art.js`：导出当前角色与场景 SVG；`story-svg-context.js` 是资源导出的依赖，需保留。
- `gen-skill-doc.js`、`gen-skill-icons.js`：生成当前技能说明和图标。
- `build-cloudrun.js`、`check-cloudrun.js`：生成服务上传包与健康检查/临时双端验证。
- `preview-wechat.js`、`wechat-preview-wx.js`：本机 Canvas 适配预览；`serve.py` 为网页静态服务。
- `wechat-test-harness.js`：自动测试的微信环境，不是可删除的一次性测试数据。
- `physics-audit.js`、`sim.js`、`practice_sim.js`、`story_sim.js`、`skill_sim.js`：数值、AI 与训练模拟。

`output/` 是截图、音频实验、报告和上传包目录，不作为源码。当前功能说明和发布入口见根目录 README；生成命令不执行云端部署或微信发布。
