# 保留旧 MySQL，使用 CloudBase 提供游戏服务

在线约球需要先更新账号服务，再更新比赛服务。微信模板配置和真机验收步骤见 [在线约球上线与验收](WECHAT_BOOKINGS.md)。

正式版小游戏连接 CloudBase 的 `yuyue-prod`。这个服务处理 HTTP 和实时对战 WebSocket，并通过 HTTPS 向旧环境的 `yuyue-accounts` 处理登录、云存档和进入联机时的会话校验。`yuyue-accounts` 用旧环境的内网地址访问现有 MySQL。两版游戏在过渡期共享原账号、存档和历史记录，玩家可以沿用同一个微信账号。

| 云环境 | 服务 | 用途 |
| --- | --- | --- |
| 微信云托管 `prod-d9g91zv98490ac83f` | `yuyue-accounts` | 账号、云存档和会话校验，连接原 MySQL 业务库 |
| CloudBase `useful-albatross-d6ejnj7ac8f66fb` | `yuyue-prod` | 正式版的全部游戏请求，包括 `/ws` |
| 微信云托管 `prod-d9g91zv98490ac83f` | `express-gtlm` | 过渡期继续接收已发布的旧客户端 |

CloudBase 个人版的云托管不提供连接自定义 VPC 的能力。方案只为账号服务开启 HTTPS 入口，MySQL 继续通过旧环境的内网访问。 [套餐能力与计费](https://cloud.tencent.com/document/product/876/127357) · [环境网络](https://docs.cloudbase.net/run/related)

## 2026 年 12 月首赛季历史成绩修复

已经部署 1.41 月榜接口时，本次只需把修复包发布到旧环境的 `yuyue-accounts` 服务并切换流量，保留现有 MySQL、桥接和微信配置。比赛服务 `yuyue-prod` 继续透传原接口，不需要为这次修复重启房间。无需导入数据或手工执行 SQL。

- 月份为空的匹配记录与 12 月记录合并后按比赛 ID 计数。锦标赛以云存档累计成绩和已确认的最高计数为准，已有的 12 月增量不再叠加。没有重新登录的账号同样参与排名。
- 12 月内分别读取比赛服务的 `/api/account/season/match`、`/api/account/season/cup`，检查响应为 200、`season` 为 `2026-12`，核对 `total` 和前列名次。对照接口为 `/api/account/leaderboard/match`、`/api/account/leaderboard/cup`。每页最多返回 50 名玩家，`rows.length` 不代表总人数。若刷新超时，检查账号服务日志中的 `[season]` 和版本流量。
- 自北京时间 2027 年 1 月 1 日零点起按月记录新增成绩。已结束的 12 月用于领奖，重新发布服务不改变归属月份。客户端的「总榜」切换需要单独更新小游戏。

## 1. 在旧微信云托管创建账号服务

在 `prod-d9g91zv98490ac83f` 的服务列表选择「新建服务」，服务名填 `yuyue-accounts`。选择本地代码或 ZIP 部署，上传 `output/yuyue-cloudrun.zip`。两个环境都用这份包。若选择器要求文件夹，解压后选择直接包含 `Dockerfile` 的目录。Dockerfile 填 `Dockerfile`，构建目录填 `.`，端口填 `8080`，HTTP 健康检查填 `/healthz`，启动命令用 Dockerfile 默认值。 [代码包部署](https://docs.cloudbase.net/quick-start/env-transfer#云托管服务迁移)

| 环境变量 | 填法 |
| --- | --- |
| `ACCOUNT_MODE` | `bridge` |
| `ACCOUNT_BRIDGE_KEY` | 在本机运行 `openssl rand -hex 32` 生成，用同一个值配置这一对服务 |
| `WX_APP_ID` | `wx4c24e883bac82367` |
| `WX_APP_SECRET` | 当前小游戏对应的 AppSecret |
| `DB_HOST`、`DB_PORT`、`DB_NAME` | 使用 `express-gtlm` 当前正在使用的内网地址、端口和业务库名 |
| `DB_USER`、`DB_PASSWORD` | 对上述业务库有权限的 MySQL 用户和密码 |
| `DB_SSL` | 沿用 `express-gtlm` 连接同一内网地址时的设置。原服务未配置此项时留空或填 `0`。MySQL 入口支持并要求 TLS 时填 `1` |

账号服务使用 `DB_*` 连接业务库。旧服务中 `MYSQL_*` 模板变量和 `COS_*` 变量无需复制。`ALLOWED_ORIGINS` 与 `MAX_ROOMS` 由游戏服务读取。

如果启动日志是 `HANDSHAKE_NO_SSL_SUPPORT`，先比对新旧两个服务的 `DB_HOST` 和 `DB_PORT`。这个错误表示容器打开了 MySQL TLS，但收到的握手没有声明 SSL 支持。如果确认使用的是运行中 `express-gtlm` 所用的内网入口，且旧服务走非 TLS 连接，在 `yuyue-accounts` 删除 `DB_SSL` 或设为 `0`，用保存后的环境变量重新部署。若旧服务用 TLS，则继续保留 `DB_SSL=1`，核对当前版本填的数据库入口。跨环境的 HTTPS 仍在账号服务的公网入口处理。 [MySQL2 握手逻辑](https://raw.githubusercontent.com/sidorares/node-mysql2/v3.24.6/lib/commands/client_handshake.js)

在服务设置开启 `yuyue-accounts` 的公网访问，复制它的实际 HTTPS 域名。密钥和密码只填云托管的服务端环境变量。正式开通前，确认 `yuyue-accounts` 的 `/healthz` 返回 `mode: "account-bridge"`，直接访问它的账号接口会收到 `403`。有浏览器关联功能时，账号服务也先使用单实例，关联码保存在内存里。 [公网域名设置](https://docs.cloudbase.net/run/deploy/networking/public)

## 2. 在新 CloudBase 部署游戏服务

打开 `useful-albatross-d6ejnj7ac8f66fb`，确认已关联同一个小游戏 AppID。在「云函数 / 托管 → 服务管理」新建 `yuyue-prod`，选择容器和现有代码包部署。使用同一个 ZIP 和 `8080`／`/healthz`。已有同名服务时，为它发布新版本。房间和匹配队列存于内存中，最大实例数设为 `1`，可接受冷启动和约球提醒延迟时最小值用 `0`。 [微信调用云托管](https://docs.cloudbase.net/run/develop/access/mini) · [容器 WebSocket](https://docs.cloudbase.net/run/develop/access/websocket)

| 环境变量 | 填法 |
| --- | --- |
| `ACCOUNT_MODE` | `remote` |
| `ACCOUNT_BRIDGE_ORIGIN` | 第 1 步得到的 `yuyue-accounts` HTTPS 根地址，填域名到端口为止 |
| `ACCOUNT_BRIDGE_KEY` | 第 1 步生成的同一个值 |
| `ALLOWED_ORIGINS` | 使用下方的微信来源配置。网页若使用此服务，再追加网页的准确 Origin |
| `MAX_ROOMS` | 可选。留空时每个游戏实例最多 20 个房间 |

当前 `yuyue-prod` 的 `ALLOWED_ORIGINS` 填以下一整行。Origin 使用 `https://`，结尾无需加 `/` 或 `/ws`。

```text
https://servicewechat.com,https://yuyue-prod-useful-albatross-d6ejnj7ac8f66fb-1525027827.ap-shanghai.run.wxcloudrun.com
```

如果开发者工具报 WebSocket 连接失败，可在「调试器 → Network → WS」查看 `/ws` 的握手状态与请求 `Origin`。实测 `/healthz` 返回 `200`，使用 `https://servicewechat.com` 作为 `Origin` 时握手返回 `101`，使用 SDK 域名作为 `Origin` 时容器返回 `403`。修改 `yuyue-prod` 的环境变量后，发布新版本并让它接收流量，再重试匹配。 [云托管环境变量](https://docs.cloudbase.net/run/deploy/configuring/environment/envs)

新服务只使用上述账号服务地址和密钥。数据库地址、密码和 AppSecret 都在旧环境。新服务启动会先做 HTTPS 鉴权检查。启动成功后，`/healthz` 应显示 `mode: "authoritative"`、`accounts.enabled: true` 和 `accounts.required: true`。纯微信 SDK 接入可在真机验证 `callContainer` 和 `connectContainer` 后关闭新游戏服务的公网域名，旧账号服务供新环境访问的 HTTPS 入口需保留。

## 3. 真机验证并发布

`npm run build:wechat` 和 `npm run build:wechat -- --shared-only` 默认让开发版和体验版使用旧环境的 `yuyue-dev` 及独立缓存。部署测试服务并配置独立测试库后才能进行联网验收。正式版仍连接 `yuyue-prod`，通过 `yuyue-accounts` 访问正式 MySQL。

在开发者工具重新编译即可验证开发版。手机体验版需重新上传小游戏客户端并将该版本设为体验版。开发版和体验版的设置页显示当前服务名，常规构建清单的 `buildInfo.preview` 为 `development`。`--verify-production` 让开发版和体验版访问正式服并使用单独的验收缓存，云端会写入正式数据。下一次常规构建会恢复测试服。

在微信开发者工具的小游戏控制台运行 `GameGlobal.YuyueGame.net.config.cloud`，常规调试应看到 `yuyue-dev`。指定 `--verify-production` 后应看到环境 `useful-albatross-d6ejnj7ac8f66fb` 和服务 `yuyue-prod`。如果服务已对公网开放，先用其实际 HTTPS 域名访问 `/healthz` 确认游戏版本在运行。SDK 仍返回 `INVALID_HOST` 时，从购买该环境的腾讯云账号确认是否关联了小游戏 AppID。 [CloudBase 错误说明](https://docs.cloudbase.net/error-code/INVALID_HOST) · [绑定腾讯云账号](https://docs.cloudbase.net/quick-start/create-env#在微信小程序中使用已有腾讯云账号的云开发环境)

1. 在旧环境部署 `yuyue-dev` 并连接测试库。`--use-test-server` 与常规打包相同。也可在旧环境建 `yuyue-accounts-rehearsal` 指向测试库，在新环境建 `yuyue-rehearsal` 与之配对，运行 `npm run build:wechat -- --rehearse-migration` 后上传演练体验版。
2. 两台手机验证微信登录、拉取和保存进度、建房或匹配、完整比赛及断线重连。正式发布前，用现有账号确认账号编号、昵称和进度。正式版固定访问 `yuyue-prod`。
3. 发布新版后同时查看两个环境的服务监控。旧客户端仍指向 `express-gtlm`，两边的实时房间各自独立。等旧版流量降下来、真实用户登录和联机稳定后，再停用旧比赛服务 `express-gtlm`，继续保留 `yuyue-accounts` 和原 MySQL。

旧环境仍承担 MySQL、账号容器和跨环境 HTTPS 回包的费用。新环境的游戏容器与流量消耗个人版资源点。旧微信云托管的计费说明中，单纯经 `callContainer` 的请求没有公网流量用量。比较切换前后各环境的实际用量时，分开看公网出流量、容器计算和数据库费用。腾讯云已公告 2026 年 12 月 21 日起新增网关下行计费，计费域名范围包含云托管和小程序 SDK 通道。 [旧微信云托管计费](https://cloud.tencent.com/document/product/876/113602) · [CloudBase 网关计费公告](https://docs.cloudbase.net/changelog/announcement/http-gateway-traffic-billing)
