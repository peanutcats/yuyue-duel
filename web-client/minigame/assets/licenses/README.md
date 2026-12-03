# 当前音频与美术来源

当前故事为《十六根羽毛》。场景与角色图稿由本项目的 Canvas/SVG 绘图代码生成；旧世界的配音、语音清单与语音资源包已不再随游戏打包。

15 首背景配乐的旋律、编排与合成器见 `tools/compose-score.js`；本地音效及剧情章节主题由 `tools/sound-design.js` 生成。曲目、乐器与环境音不包含外购歌曲、第三方采样或真人录音。

背景音乐采用 44.1 kHz 双声道 MP3，位于 `court-score-0` 至 `court-score-4`，短音效采用 WAV；`summer-score` 保存章节主题与剧情环境音。音乐在构建时离线生成，无在线音乐 API、TTS 服务或运行时密钥。

构建、试听和解码验收见项目根目录 `MUSIC_UPGRADE.md`。FFmpeg / libmp3lame 仅用作开发机编码工具，不随小游戏分发。
