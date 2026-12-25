# 云托管上传包差异

2026-12-18 对照工作区现有 ZIP 和 15:10 快照的隔离重建包。两份清单均为 1.41.0，物理版本均为 82。各自的 36 个文件与各自清单一致，两者之间有 18 个文件不同。此处记录 SHA-256 前 12 位，便于快速核对。原 ZIP 整包 SHA-256 为 `38ca5e2057e888ca83c0a1cea66d0a5cca4db5fa8a413270752fb93225a56ca5`。重新打包的时间戳可能改变整包摘要，验收以清单和实际文件完整摘要为准。

| 包内路径 | 现有 ZIP | 当前源码重建 |
|---|---|---|
| `server/index.js` | `ea8821fc8f51` | `99873ce1f621` |
| `server/bookings.js` | `96faba7481e1` | `f7d3e8a3adec` |
| `server/booking-store.js` | `bf30dc3fe6be` | `bf82c567ad98` |
| `server/seasons.js` | `517e463bbf65` | `0cd4fb169c2b` |
| `server/accounts.js` | `65d363455ed9` | `b9e403348655` |
| `server/account-bridge.js` | `cab1e37871dc` | `9c9ad4d97e8d` |
| `server/account-store.js` | `c6a1c0654a15` | `bad3debcbf2b` |
| `js/cloud-save.js` | `bf1b66867ee5` | `2ae3aafee580` |
| `server/rooms.js` | `a7df6b6db125` | `d4fd39d0c097` |
| `server/matchmaking.js` | `c52b90a5052a` | `3c5f2dab2c54` |
| `js/core.js` | `24a1efe4eab9` | `e7bc8ea74711` |
| `js/tournament.js` | `b6c685388d8e` | `6fbafb4992ff` |
| `js/cup-trial.js` | `22df59bedc12` | `db56674f3a5d` |
| `js/cup-expedition.js` | `f5b776c236c4` | `3e5c72b2a54e` |
| `js/roster.js` | `8f4a4bd8fe9c` | `66ddf518449f` |
| `js/match.js` | `3aae70105012` | `3a7d412b8dd1` |
| `js/court3d.js` | `977184f4900f` | `f65cf6c39db6` |
| `js/emote.js` | `2d16b257bfc3` | `946cdbcdd25e` |
