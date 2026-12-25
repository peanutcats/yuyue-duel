# 微信云托管部署

本页记录微信云托管旧服务的基础配置。[保留旧 MySQL，使用 CloudBase 提供游戏服务](CLOUDBASE_MYSQL.md)记录新正式版的部署和切换步骤。实际运行版本以控制台和 `/healthz` 为准。

## 客户端与服务

`deploy/cloudrun.json` 记录旧云环境 `prod-d9g91zv98490ac83f`、服务 `express-gtlm` 和比赛路径 `/ws`。小游戏按版本选择后端，配置在 `minigame/config.js`。微信默认使用 `wx.cloud.connectContainer`，账号请求使用 `callContainer`。

账号、数据库和微信密钥的完整配置见 [账号与云存档](../CLOUD_SAVE_1_25.md)。客户端版本读取 `minigame/config.js`，物理规则版本读取 `js/core.js`，两端与服务端须一致。

## 空闲用量和上线策略

推荐先保留当前部署方式，更新服务和客户端后对照实际用量，再决定是否拆分。两个服务同时运行可能增加总成本。普通客户端构建将开发版、体验版指向 `yuyue-dev`，需要先部署该服务并使用独立测试库。正式版的登录、云存档、排行榜、公告和约球请求始终使用 `yuyue-prod`。旧客户端仍会按照原版规则发请求。

| GAME_ROLE | 用途 | 建议实例数 |
| --- | --- | --- |
| `combined`（默认） | 保留 HTTP、约球调度与 WebSocket，兼容原入口 | 可接受冷启动及提醒延迟时 0 至 1 |
| `api` | HTTP、预约写入、开赛提醒。拒绝 WebSocket | 按需 0 至 1，需要准时提醒时 1 |
| `match` | WebSocket、排队、对战、赛果提交。只读核验预约，按需建房，仅开放健康检查和 WebSocket | 0 至 1 |

这些角色与 `ACCOUNT_MODE` 独立。旧服务 `yuyue-accounts` 保留 `ACCOUNT_MODE=bridge`，游戏入口与比赛容器可分别设置 `ACCOUNT_MODE=remote` 指向同一账号桥接服务。直连 PostgreSQL 时均使用 `ACCOUNT_MODE=local` 和同一业务 schema。切勿跨机器共享本地 SQLite 文件。不要把内部账号桥接地址直接交给客户端。

### 阶段一，兼容发布

1. 在低峰时段确认房间和排队人数已清空，检查待写排名已结算。旧 MySQL 方案先更新账号桥接服务，再更新 `yuyue-prod`。保留原有环境变量，暂不设置 `GAME_ROLE`。直连 PostgreSQL 时只更新游戏服务。
2. 上传常规小游戏包。纯单机游客启动和自动公告均不访问云开发。已绑定账号在本机有待上传进度或有效预约时才自动恢复会话。登录和进入约球页会检查预约，普通首页切回前台不再重复检查空列表。详见[预约说明](WECHAT_BOOKINGS.md)。只上传容器无法改变已发布客户端的请求频率。
3. 使用控制台的实例个数和调用次数曲线核实实际缩容。查看一次 `/healthz` 即会发起一次请求，避免用公网定期探测来验证缩容。空房且无队列时 `simulationIntervalMs` 为 0。大厅和排队时为 100，倒计时和比赛时为 4。物理计算维持 120 Hz，比赛快照维持 30 Hz。`bookings.scheduled` 表示有下一个调度时刻，空列表时应为 false。
4. 需要定位访问来源时可短期开启 `USAGE_LOG=1`。查看服务日志中的 `[usage]`，每个有访问的五分钟窗口输出一条分类计数。统计排除健康检查，未知路径归入 other，WebSocket 记录握手尝试。外部健康探测、未到达容器的请求和连接时长需要结合网关日志核对。启动日志的 storage 字段标识本进程使用的存储，remote 表示需要继续查账号服务。
5. PostgreSQL 连接标记为 `yuyue-game`，迁移工具使用 `yuyue-migration`。仓库的 `tools/cloud-postgres-usage.sql` 只读取连接分组和表级累计计数。建议在业务观察窗口前后各取一次，核对统计重置时间和计数差异。查询本身也会访问数据库。短连接可能不出现在单次快照，表扫描次数与数据库计费量不可直接换算。

### 可选验证，HTTPS 和 WSS 直连

常规构建继续走云开发 SDK。只有在新版覆盖稳定后 PostgreSQL 计算量仍高、且微信身份日志与游戏访问时间吻合时，才建议另做直连实验。先通过 [CloudBase 自定义域名](https://docs.cloudbase.net/run/deploy/networking/custom-domains) 配置游戏入口和证书，在小游戏后台配置 request、socket 合法域名。核对 [SDK 与普通网络请求的差异](https://docs.cloudbase.net/run/develop/access/mini)。仅公开游戏接口，保留服务端微信登录校验和业务会话校验。内部账号桥接服务不作为小游戏入口。

设置好测试域名后，在独立测试环境运行以下命令。两个变量分别为完整 HTTPS 地址和以 `/ws` 结尾的 WSS 地址，不带凭据、端口或查询参数。

```sh
npm run build:wechat -- --shared-only --direct-api="$TEST_API" --direct-ws="$TEST_WS"
```

该构建只改变开发版与体验版，在本机使用独立测试缓存。验证登录、读写存档、约球、两台真机联机和断线恢复。同时比较身份认证次数、PG 核时、容器和网关流量。直连仍有网络与容器成本。请求失败时不会自动换环境。

仅明确添加 `--direct-release` 才会将正式版改为直连，此时开发版和体验版默认仍走测试服务。不要混用 `--split-match` 或 `--rehearse-migration`。重新执行无直连参数的 `npm run build:wechat -- --shared-only` 可恢复原路由，已发布版本需重新发布才能变更。

### 阶段二，可选的独立比赛服务

1. 先在独立环境确认新账号服务支持预约核验。新建同环境 `yuyue-match`，设置 `GAME_ROLE=match`，沿用同一套已配置的账号后端、来源白名单和独立的持久化赛果队列。核对新服务实际的 SDK Origin。确认 `/healthz` 返回 `role=match`。
2. 运行 `npm run build:wechat -- --shared-only --split-match --verify-production` 可在体验版验证正式路由，测试会写入正式库。要让开发和体验版恢复测试服，同时保留正式版分流，用 `npm run build:wechat -- --shared-only --split-match`。分流参数仅对本次构建生效。网页端相应配置 `serverUrl` 和 `accountApiUrl`。
3. 在维护窗口协调小游戏版本和服务切换。旧客户端的 WebSocket 仍连接原地址，切换到 API 专用模式后必须更新客户端才能联机。确认可以完成版本切换后，将 `yuyue-prod` 设置为 `GAME_ROLE=api`，同一库仅保留一个预约调度进程。重启 `yuyue-match` 以恢复切换前的预约码。先前在内存中的房间和排队不会随之迁移。
4. 验证只登录、单机和读榜不唤醒比赛容器。用两名玩家检查约球、双方入场、断线重连、排名及手动房间码。独立 API 模式下预约到点即显示入场码，首位参与者进入时才创建房间，满员时需稍后重试。若需要无人访问时也准时发微信提醒，须单独保障调度进程运行。缩容至零后进程内计时器不能执行。
5. 回退时先排空并停止独立比赛服务，恢复 `yuyue-prod` 为 `combined`，同步恢复未使用 `--split-match` 的客户端和网页路由。无需更换账号数据库。保留新账号桥接版本，避免新客户端向旧入口写入不同格式的数据。

## 生成和上传

```sh
npm ci
npm test
npm run build:cloudrun
```

上传 `output/yuyue-cloudrun.zip`。包根目录直接包含 Dockerfile、依赖清单、服务端、必要共享模块、部署说明及校验清单；不包含小游戏客户端、本机 `.env` 或数据库文件。若控制台只接受目录，解压后选择直接含 Dockerfile 的那层。

| 配置项 | 设置 |
| --- | --- |
| 构建目录 | 上传包根目录 `.` |
| Dockerfile | `Dockerfile` |
| 容器与健康检查端口 | `8080` |
| 启动命令 | 使用 Dockerfile 默认命令 |
| HTTP 健康检查 | `GET /healthz` |
| 实例数 | 房间和匹配在内存中，最大值 1。允许空闲回收时最小值 0，准时推送见下文 |
| 版本流量 | 验证后将流量切到同一个新版本 |

基础环境变量：

```text
NODE_ENV=production
HOST=0.0.0.0
PORT=8080
MAX_ROOMS=10
TRUST_PROXY=0
ALLOWED_ORIGINS=https://servicewechat.com,https://express-gtlm-prod-d9g91zv98490ac83f-1525027827.ap-shanghai.run.wxcloudrun.com
```

部署其他云环境时，以实际 SDK Origin 替换第二项；网页跨域连接需额外允许准确的网站 Origin。`deploy/cloudrun.json` 只用于核对，控制台不会自动应用其中参数。更新容器会中断内存中的旧房间，部署后需重新建房。

## 账号与持久存档

正式启用云存档需要在私密环境变量配置 `WX_APP_ID`、`WX_APP_SECRET` 以及 `DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME`。数据库应持久保存并可从服务网络访问，首次访问会自动建表。

服务端存在账号存储时，默认要求有效身份才能进入联机房间、匹配或恢复席位。未配置存储时，账号接口返回未配置状态；客户端的离线缓存仍保留。查看 `/healthz` 的 `accounts.enabled` 与 `accounts.required` 判断实际配置。

模板的 `/api/count` 与游戏无关。AppSecret、数据库密码、业务 token 和数据库文件不能放入客户端或上传到仓库。

### 微信开放接口证书

云托管开启「开放接口服务」后，会在容器内注入 `api.weixin.qq.com` 的平台证书。镜像已安装 `ca-certificates` 并设置：

```text
NODE_EXTRA_CA_CERTS=/app/cert/certificate.crt
```

若日志出现 `WX_TLS / DEPTH_ZERO_SELF_SIGNED_CERT`，确认新镜像已发布且运行变量未覆盖该设置。证书来自平台运行时，不随 ZIP 打包。详细诊断码和已确认问题见账号文档的连接诊断部分。

## 战绩补记与维护

已启用账号的比赛服务在提交排名之前，会先将赛果写到本机 SQLite 队列。设置 `RANK_OUTBOX_FILE` 指向比赛进程独占且可写的持久化文件，所在文件系统须支持 SQLite 锁。默认位置在本地账号库旁或服务用户主目录的 `.yuyue` 下。只使用容器临时磁盘时，实例替换可能丢失尚未确认的记录。账号服务按比赛 ID 去重，跨月补记仍使用比赛结束时的北京时间月份。

查看 `/healthz` 的 `ranks.pending`、`ranks.oldestMs` 和 `ranks.storageError`。持续积压时检查账号服务与磁盘。收到退出信号后，`draining` 变为真并停止接新局。等待时间由 `MATCH_DRAIN_MS` 设置，默认 5000 毫秒。请结合平台退出宽限期安排低峰发布。未结束的房间仍依赖当前实例。

比赛服务上的 `ANNOUNCEMENT_JSON` 可更新公告和群码。群码需要同时配置 `invite.image` 的 HTTPS 地址和 `invite.validBefore` 的失效日期，按北京时间当日零点失效。启动弹窗只使用本地公告或最近 24 小时缓存。主动打开公告时才检查更新，成功后 30 分钟内复用。紧急公告需考虑旧客户端和只打开自动弹窗的玩家。

## 验证版本与联机

```sh
npm run check:cloudrun -- --cloud-origin
# 或使用明确的服务 HTTPS 地址：
npm run check:cloudrun -- https://你的实际域名
```

检查脚本先读取健康检查结果。确认 `physicsVersion` 等于本机 `YY.PHYSICS_VERSION`，`roomProtocol` 为 2，且 `roster` 包含滕总的角色 ID `tengzong`。随后脚本创建临时好友房，验证访客选用滕总后两端的开局角色、技能、快照和心跳，并在结束后回收房间。匹配还需 `matchmaking-v1` 特性。

```sh
npm run build:wechat
```

两端都使用重新编译的客户端，验证登录、建房/加入或匹配、双方准备、角色技能、完整比赛、前后台恢复、20 秒席位重连及再战。技能事件中数字 `id` 用于去重，`skillId` 是技能标识；更新服务端不能修复仍使用旧代码的客户端。

## 常见问题

| 现象 | 排查方向 |
| --- | --- |
| `/healthz` 返回 404 | 仍在运行模板，或新版本没有接收流量 |
| 502、健康检查失败 | `HOST`、8080 端口、启动命令与依赖安装 |
| WSS 返回 404 | 地址是否含 `/ws`，是否连到正确服务 |
| SDK 握手失败或 403 | SDK 的实际 Origin、云环境/AppID 关联和网关访问权限 |
| 微信登录失败 | 账号文档中的 `WX_*` 诊断码，数据库和微信 API 出站连接 |
| 版本不兼容 | 更新双方客户端及权威服务，比较健康检查的物理版本 |
| 房间突然不存在 | 服务重启、实例/版本分流或席位恢复已超时 |
| 503、房间已满 | 容量限制、服务指标及未回收连接 |

本机传输检查不替代微信云 SDK 身份通道、手机网络和真机性能验收。

## 参考

- [云托管 WebSocket](https://docs.cloudbase.net/run/develop/access/websocket)
- [云托管开放接口证书](https://developers.weixin.qq.com/miniprogram/dev/wxcloudservice/wxcloudrun/src/guide/weixin/open.html#1-证书与-https)
- [模板配置范围](https://github.com/WeixinCloud/wxcloudrun-express/blob/main/container.config.json)
