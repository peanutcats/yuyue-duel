# 羽跃对决 · 微信小游戏音效

从仓库根目录运行 `npm run build:wechat` 生成微信音频资源、音量表和文件摘要。
`node tools/audio-demo.js` 使用 FFmpeg 解码成品，核对时长、峰值、直流偏移和触球起音，生成以下文件。

- `output/wechat-sfx/effort.html` 可对比单独人声和含挥拍、击球的混音。`effort-rally.wav` 为 17 拍回合示例，`effort-rally.json` 记录实际播放的音效与时间。
- `output/wechat-sfx/audition.html` 内嵌全套音效，可按球员、技能和事件检索。单独点播使用文件原始电平。
- `output/wechat-sfx/new-sound-demo.wav` 通过小游戏选音、音量和闪避逻辑混合，未加背景音乐。模拟器按播放速率取样，不包含真实设备解码延迟。
- `output/wechat-sfx/audio-audit.json` 记录每个文件的检测数据和串烧时间线。起音按绝对振幅首次超过 0.1 计算。

## 场内音效

[25 名球员的发力声](../../docs/CHARACTER_EFFORT_AUDIO.md)共 125 条，随同 19 条实录击球声打包。`effort-cast.json` 控制角色音色与发声倾向，`prepare_effort.py` 将真人发力声与 sound-effects 口型气声、earshot 呼吸片段混合。

其余场内音效使用 earshot 1.0.0 官方渲染器，配方在 `recipes.js`。观众声将 `crowd/cheer`、`applause/audience` 和随机分布的 `clap/hands` 分为精彩回球、普通得分和制胜分三档。部分声源是 earshot 从公有领域录音学习后重新合成的片段。技能声源随 `minigame/src/skill-materials.js` 的材质、调音和动作变化。游戏专属的技能与剧情动机由 `court.js` 混入。

### 触球与步法

19 条击球音效选自 5 份录音的 14 个触球片段，覆盖高远、甜区、重杀、轻触、扑球、失击、平抽和切搓。主包的 8 种球路各用不同的一拍。蒙特利尔球馆实录中的 4 拍按起音、频谱和背景声筛选，原作者未逐拍标注球路。每条只用一个声道的原速触球，未叠加合成拍线或鼓点。

离线剪辑先去除低频杂音，在起拍的前 5 毫秒强调 2350 至 7600 Hz 的拍线声，至第 40 毫秒撤去提升。保留录音中的自然反射，按需从第 15 毫秒起补入 `fs-379325` 击球后的扩散余响。轻触 120 毫秒，平抽 150 毫秒，重杀 280 毫秒。`court.js` 按各片段 200 毫秒内的 K 加权能量校准同一球路的响度。

运行时按球路、力度和击球质量选音。救球引起的低评分不触发拍框失击。连续两拍尽量避开同一次原始录音。触球后压低本次挥拍的剩余风声，避免快速挡网后风声再次盖住拍线。力量和跳跃影响音量，常规触球按原速播放。主包提供每种球路的首个音效，分包加载完成后再轮换。

网页版和微信版共用单声道 WAV。对手击球时，前 12 毫秒的直达声按近端的 78% 播放，之后随混音更新，在第 60 毫秒恢复至 97%，让远端余响占比稍高。同屏双人模式两侧等距。每次只播放一个击球文件。

11 条动作与 3 条触网、落球声沿用实录和 earshot 的分层混音。硬地脚步、球鞋摩擦与挥拍均使用实录。9 份 CC0 录音的作者和下载信息见 `recordings.json`。

`court-takes.flac` 保存处理后的声部，`court-takes.json` 记录长度、文件摘要，以及每个击球对应的录音 ID、起点和声道。普通构建可离线完成。重做实录剪辑时按 `recordings.json` 中的下载地址准备原始素材，以对应的 ID 为文件名前缀，放入忽略目录 `output/court-contact/audio/assets/`。脚本先验证 SHA-256，再处理音频。使用装有 numpy、scipy、soundfile 和 soxr 的 Python 环境。

```sh
python -I tools/sfx/prepare_court.py output/court-contact/audio/assets
npm run build:wechat
npm run build:web
node tools/audio-demo.js
```

### earshot 素材

`earshot.flac` 保留 269 个通过官方自动检查的单声道片段，其中 17 个历史击球配方不参与游戏混音。`earshot.json` 记录每段采样数和完整性摘要。两者只在制作端使用。全量构建会验证配方与素材是否匹配，玩家端不加载母带、Python 或模型。种子固定，不使用对局随机数。

修改配方后，从仓库根目录运行以下命令。仅导出配方时可省略 `--render`。

```sh
# 项目使用的 earshot 来自官方 GitHub 仓库。可在独立虚拟环境内安装。
python -m pip install "earshot @ git+https://github.com/Leonxlnx/earshot@613c86743cc912c1dbbbf7a8c54ac472184b5b05"
node tools/sfx/wechat.js --render
npm run build:wechat
node tools/audio-demo.js
```

`EARSHOT` 和 `FFMPEG` 可指定工具的完整路径。中间文件在 `output/wechat-sfx/`，包括 `earshot.json` 配方、`official/` 下的 WAV 和 `official-report.json` 渲染报告。每个配方至少包含一个 earshot 目录声源。自动检查只衡量信号特征，最终听感仍需在真机上确认。

混音器优先保留触球声，精彩救球与得分使用独立的观众声冷却。主包包含首击音，击球变体使用 court-foley 分包，技能分包尚未加载时先播对应的通用音色。

## 菜单

`menu.json` 是 sound-effects 工程，`menu/` 保存脚本渲染的 48 kHz、24 位单声道母带。常规构建只需 Node 与 FFmpeg。重做菜单时，使用 sound-effects 的 sfx.py，在新目录渲染、检查后把 master 里的 WAV 同步到 `tools/sfx/menu/`。引擎将其转换为 44.1 kHz，并仅将较长的领奖声压缩为 MP3。

```sh
python3 "$HOME/.codex/skills/sound-effects/scripts/sfx.py" validate tools/sfx/menu.json
python3 "$HOME/.codex/skills/sound-effects/scripts/sfx.py" render tools/sfx/menu.json --output output/wechat-sfx/menu-next
python3 "$HOME/.codex/skills/sound-effects/scripts/sfx.py" check output/wechat-sfx/menu-next --traits
```

菜单在有效抬手后选择反馈，显式领奖或确认会覆盖通用点按。声音开关关闭后立即静音。回归测试包括 `tools/wechat-sfx.test.js`、`tools/audio.test.js`、`tools/skill-materials.test.js` 和 `tools/wechat-package.test.js`。
