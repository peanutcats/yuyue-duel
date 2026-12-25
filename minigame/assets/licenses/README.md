# 当前音频与美术来源

当前故事为《十六根羽毛》。场景与角色图稿由本项目的 Canvas/SVG 绘图代码生成；旧世界的配音、语音清单与语音资源包已不再随游戏打包。

21 首原创场景配乐和 8 段章节主题由 `tools/score/` 与 `tools/compose-score.js` 离线编曲、渲染。乐器和打击乐包含 earshot 1.0.0 生成的音色与项目合成声部。earshot 的部分音色模型来自 CC0 录音分析，原始来源见该工具的 `data/notes/CREDITS.md` 和 `data/drums/CREDITS.md`。场内音效使用 earshot 与项目自制声部，菜单音效由 sound-effects 合成。制作脚本与素材索引位于 `tools/sfx/`。

角色发力声使用 [Soundza 发力声合集](https://soundza.com/packs/grunts-oofs-and-hurt-sounds) 中标注 CC0 来源的 10 份非语言录音。球员气声由 sound-effects 的声道模型和 earshot 的 `breath/pant` 生成。该呼吸模型来自 BigSoundBank 的 [Breathless Man](https://bigsoundbank.com/breathless-man-s1103.html) 与 [Breathless Woman](https://bigsoundbank.com/breathless-woman-s1345.html) 两份 CC0 录音。原始来源和文件摘要见 `tools/sfx/effort-sources.json`，使用条件见 [Soundza 授权说明](https://soundza.com/license)。

击球、挥拍和步法使用下列 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 录音。击球用原速剪辑，调整频段、电平和球馆余响。挥拍和步法另做变速与分层混音。原始文件信息见 `tools/sfx/recordings.json`。

- Joseph SARDIN 的 [Badminton: racket shuttlecock](https://bigsoundbank.com/badminton-racket-shuttlecock-s0537.html)
- kyles 的 [蒙特利尔学校羽毛球馆实录](https://freesound.org/people/kyles/sounds/455778/)
- PerMagnusLindborg 的 [Badminton.wav](https://freesound.org/people/PerMagnusLindborg/sounds/324244/)、13FPanska_Marval_Lukas 的 [Badminton.wav](https://freesound.org/people/13FPanska_Marval_Lukas/sounds/379325/) 和 14FPanskaBubik_Lukas 的 [Badminton hit.WAV](https://freesound.org/people/14FPanskaBubik_Lukas/sounds/418533/)
- Blodeson 的 [BADMINTON SWISH.WAV](https://freesound.org/people/Blodeson/sounds/651857/) 和 JW_Audio 的 [SWSH_Badminton Racquet_Recording_03_JW Audio](https://freesound.org/people/JW_Audio/sounds/838769/)
- RutgerMuller 的 [Footsteps on Tiles.wav](https://freesound.org/people/RutgerMuller/sounds/50725/) 和 conradts 的 [basketball shoes.wav](https://freesound.org/people/conradts/sounds/190558/)

背景音乐采用 44.1 kHz 双声道 MP3，位于 `court-score-0` 至 `court-score-4`，击球、步法等即时音效采用 WAV，主包内较长的技能、欢呼和提示音采用单声道 MP3。`summer-score` 保存章节主题与剧情环境音。音乐在构建时离线生成，无在线音乐 API、TTS 服务或运行时密钥。

构建、试听和解码验收见项目根目录 `MUSIC_UPGRADE.md`。FFmpeg / libmp3lame 仅用作开发机编码工具，不随小游戏分发。
