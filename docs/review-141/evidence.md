# 1.41.0 验证记录

[返回排查报告](../WECHAT_141_REVIEW.md) · [云托管包文件差异](bundles.md) · [运行时检查脚本](check.cjs) · [跨版本检查脚本](versions.cjs)

## 范围与环境

2026 年 12 月 18 日，上海时间。以 wechat-minigame 分支上未提交的文件为准，Git 基线为 dd56a22（1.40）。隔离副本没有复制 .env、玩家数据库和生产配置凭据。Node v24.21.0，浏览器使用 Chromium 和项目提供的微信 Canvas 模拟层。云存档使用内存 SQLite、模拟微信账号和本地账号服务。只重建了临时副本中的客户端和云托管包。

14:57 的首份副本在允许本机监听后两次全量各有 28 项相同断言失败。不同轮次中出现过 Node 子进程 SIGSEGV，涉及 wechat-exit、lu-rework 和 cup-trial，单独复测可完成。这些现象不能证明微信真机会崩溃。期间工作区更新了锦标赛顶栏、旧档奖杯角色合并及四组测试，15:10 重新取样后全量运行正常结束，下面仅统计新快照。第一次沙箱不允许监听端口引起的失败未计入。

| 检查 | 结果 |
|---|---|
| 136 个测试文件 | 2,124 项，2,101 通过，19 失败，4 跳过。全量耗时 113.56 秒 |
| 未执行的数据库集成测试 | 真实 PostgreSQL 事务迁移 1 项，MySQL 排行、奖励重复领取与首月切换 3 项 |
| 微信完整构建 | 成功。主包 3,704,272 字节，按项目 4 MiB 预算剩余约 479 KiB。全部 22.89 MiB，13 个分包。重建目录与新快照 minigame 逐文件比较一致 |
| 浏览器 | 首次进入、教程和跳过、回访公告、福利、联机入口、快速对决、暂停、不同屏宽的八强赛。另运行项目 2D／3D 发球、回击、滑动和技能演示。浏览器日志出现预览站 favicon.ico 404 |
| 模拟器与本地服务 | 包含技能、触控、广告回调、断线重连、分享恢复、两端约球、消息模拟、月榜等。未连接正式服务。浏览器排队操作被自动审批拒绝，匹配结论来自本机测试及代码 |
| 不在结果中 | 真实设备帧率、后台内存峰值、生产房间、真实微信登录与订阅送达、真实广告收入或填充、真实用户行为数据、安全渗透和平台审核结论 |

## 全量失败明细

定位均相对 tools/，行号为测试定义。共 19 项，归类依据为当前实现、失败堆栈和独立对照。遇到第一个断言失败时，该用例后续行为仍需重跑。

| 位置 | 数量 | 失败及处理 |
|---|---:|---|
| cloud-account-native.test.js 5、118 | 2 | 旧测试预期点击前无登录且有资料按钮。当前首次启动会静默登录，登录中隐藏按钮。拆分静默登录、头像昵称授权和拒绝后手动路径 |
| cloud-account.test.js 111 | 1 | 用例尝试修改已经消费并删除的关联记录。用独立的未消费记录检查过期流程 |
| cup-circuit.test.js 264 | 1 | 小红未获资格，报名返回空，未运行到反射板断言。补齐资格后通过 |
| cup-expedition.test.js 43 | 2 | 两种球场都仍要求长拍得分解锁冉冉。现行解锁表走羽印，拆分得分统计和解锁条件 |
| cup-upgrade.test.js 7、74、232 | 3 | 默认使用小学生或小红，报名返回空。补齐资格后前两项通过，最后一项继续暴露 667 宽的文字截断 |
| mage-fast-rally.test.js 108、player-upgrade.test.js 5 | 2 | 前置选角未检查返回值，逐晨和苗苗均未解锁。补齐后通过 |
| skill-refresh-128.test.js 102、zhu-rework.test.js 90 | 2 | 未解锁静川导致测试在错误角色上找技能实体。补齐后通过 |
| story-expansion.test.js 21、140 | 2 | 预期原版 8 人开局，当前为 3 人。新建账号和老玩家升级需分开验收 |
| story-voice.test.js 22 | 1 | 旧测试匹配 summer-6.wav，当前音频表为 MP3。使用正确格式后通过 |
| wechat-navigation.test.js 24、52 | 2 | 前者补云衡资格后通过。后者是真实的未解锁成就跳转问题，见报告 F03 |
| wechat.test.js 50 | 1 | 59 关流程走完，用例在角色数 16 对 24 处失败。需按最终产品规则验证角色集合，并让重启断言独立执行 |

**对照实验**只在另一份临时副本中给涉及的角色准备已有资格，将一个旧音频断言改成 MP3。上述涉及的 8 个测试文件共 124 项，122 项通过，成就跳转和试炼文字检查仍失败。对照不计入原始通过数，未改项目测试或游戏实现。

## 复测步骤

从工程根目录执行以下命令。完整构建会更新生成物，建议和本次一样在隔离副本运行。下面没有启动线上排队、部署或发送通知的命令。

```sh
node --test --test-concurrency=4 --test-reporter=tap tools/*.test.js
node docs/review-141/check.cjs
node tools/wechat-2d-skill-balance-audit.js
node tools/wechat-2d-difficulty-audit.js
node tools/cup-balance-audit.js 12 normal
```

[运行时检查](check.cjs)调用原有微信测试环境，输出观察结果，不把已知缺陷写成应永久保持的断言。技能任务用固定种子和两侧 AI 跑至比赛结束，统计成功技能事件，再走客户端结算。同屏、时长、广告和更新验证使用模拟比分、时钟或回调，广告日志只代表客户端调用顺序。

[跨版本检查](versions.cjs)仅加载本地受信任的工程代码。以下命令把已提交的 1.40 客户端取到临时目录，用当前账号服务跑一遍，再用已核对的旧服务端快照单独跑一遍。旧 ZIP 如已替换，请跳过后半段，使用 [摘要记录](bundles.md) 对比归档。

```sh
review_dir="$(mktemp -d)"
mkdir -p "$review_dir/client140"
git archive dd56a22 -- minigame/src minigame/config.js minigame/production-preview.js minigame/game.js minigame/shared tools/wechat-test-harness.js | tar -xf - -C "$review_dir/client140"
node docs/review-141/versions.cjs "$review_dir/client140"
if [ "$(shasum -a 256 output/yuyue-cloudrun.zip | cut -d ' ' -f1)" = 38ca5e2057e888ca83c0a1cea66d0a5cca4db5fa8a413270752fb93225a56ca5 ]; then
  unzip -q output/yuyue-cloudrun.zip -d "$review_dir/old-service"
  NODE_PATH="$PWD/node_modules" node docs/review-141/versions.cjs "$review_dir/client140" "$review_dir/old-service"
fi
```

### 平衡样本说明

- 2D 技能脚本按当前角色表运行，输出中的 1.37.0 是遗留硬编码，实测物理版本 82。24 人 × 3 套主动组合 × 2 个座位 × 2 个种子，加两场老南镜像，共 290 例。72 个主动技能 ID 都出现过施放，不能据此推断每一种组合效果都正确。
- 从本次结果筛选 limited 样本，临时副本中把扩展脚本读取的历史 JSON 改为本轮结果，保留对手、随机种子、技能和座位，延长至 600 模拟秒。原工具默认扩展的是旧版样本。
- 原难度脚本只跑前 21 人。临时副本将循环上限与 games 字段改为 Y.CHARS.length，其余参数保持不变。前 21 人结果为简单 21 胜、普通 17 胜、困难和噩梦均 0 胜。正文用 24 人结果。
- 试炼各关用独立比赛测胜负，再以固定比分推进后续构筑。每级每关 12 次，均走普通岔路。三档关卡胜场依次为 12/12/11/12/12/12/12/11/12、12/12/12/12/11/11/11/9/9、12/8/8/10/6/7/8/6/6。每行分母 108。另有 500 条固定路线用于检查换牌与存档。
