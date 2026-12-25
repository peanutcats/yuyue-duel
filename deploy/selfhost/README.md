# 羽跃对决 · 从腾讯云 PostgreSQL 迁到自建服务器

## 2026-12-23 的准备结果

**腾讯云继续服务。新服没有真实玩家数据，未启用公网入口。** 现有正式包使用 CloudBase 的 `yuyue-prod`。按已确认的线上架构，账号服务直接使用 PostgreSQL。没有使用旧版 MySQL 桥接方案。

新机为 Ubuntu 24.04，2 核、1.7 GiB 内存，准备完成时磁盘剩余约 34 GiB。采用一个 Node.js 24.24.0 进程同时处理账号、比赛和约球，交给 systemd 管理。Node 发行包经[官方发布签名和校验值验证](https://github.com/nodejs/node#verifying-binaries)。PostgreSQL 16.16 在本机运行。Caddy 2.6.2 和两个游戏服务均已停用，未设开机启动。未改 DNS、安全组、SSH、线上数据库及当前小游戏工程。

| 用途 | 体验环境 | 正式环境 |
| --- | --- | --- |
| 预留域名，尚未解析到新机 | `trial-api.yuyueduel.cn` | `api.yuyueduel.cn` |
| systemd 单元 | `yuyue@stage` | `yuyue@prod` |
| 本机监听地址 | `127.0.0.1:18080` | `127.0.0.1:8080` |
| 代码链接 | `/opt/yuyue/stage` | `/opt/yuyue/prod` |
| 仅 root 可读的配置 | `/etc/yuyue/stage.env` | `/etc/yuyue/prod.env` |
| 数据库与角色 | `yuyue_stage` / `yuyue_stage_app` | `yuyue` / `yuyue_app` |
| 排位赛果待写队列 | `/var/lib/yuyue-stage/ranks.sqlite` | `/var/lib/yuyue-prod/ranks.sqlite` |

两库各含 `yuyue` schema 和五张空表。两账号不能互连对方数据库。两服务使用各自的无登录权限系统用户。仅对本机回环连接使用 `PGSSLMODE=disable`。私密配置只留在服务器，微信 AppSecret 和订阅消息模板仍为空。

### 已验收的范围

- 按工作区实际文件构建 1.41.0，包含尚未提交的比赛和约球模块。新机核对了清单中的 34 个文件，依照锁文件安装生产依赖。两条代码链接均指向 `/opt/yuyue/releases/1.41.0-d20ccd8f176b`。
- 两个模拟身份经本机临时 TLS 代理验证存档隔离、读写、总榜、月榜、发布和应战。2D、3D 均完成双端 WSS 建房、加入、准备、开局、快照和心跳。服务重启后重新载入预约，赛果队列无积压。未调用真实微信登录或通知。
- 对 2 个模拟账号、1 场排位赛、1 个预约、2 个榜单快照试导入并回滚，正式执行演练后重新导出，四张表的校验值一致。文件损坏、行数不符、目标非空均被拒绝。另用 `pg_dump` 备份并在临时库完成恢复。临时库、演练行和临时证书已清理。
- 当前工作区的 `minigame/production-preview.js` 是 `"production"`，直接用它调试会访问正式服。已在临时副本验证常规构建和体验直连构建。常规构建启用本地 PostgreSQL 测试后，选取的 90 项中 86 项通过、3 项 MySQL 跳过、1 项失败。失败位置在 `tools/season-rewards.test.js:97`，找不到 `skin-card-classic`。上线前复查赛季皮肤切换。未做容量压测。

## 备案通过后先验收体验版

1. 先更换通过聊天传递的 root 密码。核对系统更新、备份空间及业务源 IP 限制。只把体验子域名的 A 记录指向新机。对公网仅为 Caddy 准备 TCP 80、443。保留受控管理通道，数据库和 Node 端口保持本机访问。
2. 在服务器上用受控编辑器填写 `/etc/yuyue/stage.env` 的 `WX_APP_SECRET`。沿用项目 AppID，按需配置 [约球提醒](../WECHAT_BOOKINGS.md) 的模板、字段和 `WX_BOOKING_STATE=trial`。不向演练副本发送真实玩家通知。不要在聊天、客户端、构建包或仓库里保存密钥。
3. 启动体验服务，等 `bookings.ready` 为真。确认 `accounts.enabled`、`accounts.required`、`ranks.onDisk` 为真，`ranks.storageError`、`draining` 为假。新机的 Caddy 配置已单独暂存，初始只含体验站点。替换前确认仍是随包安装的默认站点，若已有新站点则合并配置。

```sh
systemctl start yuyue@stage
curl -fsS http://127.0.0.1:18080/healthz
caddy validate --adapter caddyfile --config /etc/caddy/Caddyfile.yuyue
cp -n /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-yuyue
install -m 0644 /etc/caddy/Caddyfile.yuyue /etc/caddy/Caddyfile
systemctl start caddy
curl -fsS https://trial-api.yuyueduel.cn/api/announcement
```

4. 在微信小游戏后台核对 request 与 socket 的合法域名配置，分别使用 `https://trial-api.yuyueduel.cn`、`wss://trial-api.yuyueduel.cn`。客户端连接路径为 `/ws`。公网只转发游戏接口，`/healthz` 仅在服务器本机检查。当前 Caddy 配置没有公开服务器源码、健康详情或内部账号桥接。
5. 解压 `output/selfhost/yuyue-trial.zip` 到单独目录，导入微信开发者工具。已验证开发版和体验版走测试域名及独立缓存，正式版仍走腾讯云。保留合法域名检查。两个测试微信账号分别验证登录、保存和重进、好友对局、匹配、断线重连、双端预约、月榜和奖励。此包不用于生产切换。

需要重新生成时，在独立工程副本中执行，避免覆盖正在调试的小游戏产物。

```sh
bash deploy/selfhost/build.sh
npm run build:wechat -- --shared-only --direct-api=https://trial-api.yuyueduel.cn --direct-ws=wss://trial-api.yuyueduel.cn/ws
```

## PostgreSQL 迁移与切换

源库尚未连接。先核对腾讯云实际实例、应用版本、`PGACCOUNT_SCHEMA`、表结构及额外业务表。下面的迁移工具仅处理本项目四张持久表。账号 JSON 包含玩家 ID、历史和存档版本，排位表保留赛季，预约表保留已分配的房间码，榜单表保留快照。跳过包含会话密钥的 `yy_sessions`，玩家需重新登录。源库另做完整快照并验证恢复。

1. **先演练**。在可访问源库的受控机器设置 libpq 连接参数和只读凭据，使用可信的 TLS 连接，确认 `psql`、`shasum` 可用。导出目录必须不存在，放在仓库外。工具在单个只读事务中导出四张表，生成行数与校验文件。输出含玩家信息，只通过受控通道传输并限制访问。真实数据演练应使用单独的空库或空实例，避免和已产生体验数据的库混用。

```sh
PGACCOUNT_SCHEMA=yuyue bash deploy/selfhost/transfer.sh export /secure/yuyue-snapshot
```

2. **确认目标**。将导出目录完整传到新机的受控目录。新机以 root 运行 `/opt/yuyue/ops/transfer.sh`，它只读取对应环境的 PG 变量。目标服务须停止、五张表均为空。使用 `check-stage` 导入后回滚，`apply-stage` 才提交。脚本不清空已有数据。正式库不能用于提前试写。

```sh
/opt/yuyue/ops/transfer.sh check-stage /secure/yuyue-snapshot
# 仅在确认向独立空演练库导入时执行
/opt/yuyue/ops/transfer.sh apply-stage /secure/yuyue-snapshot
```

3. **备妥正式入口**。核对正式子域名、证书及微信后台的合法域名。配置 `prod.env` 及正式通知参数。按需启用 Caddy 配置中注释的正式站点，校验后重载。正式客户端需显式构建并审核，使用 `--direct-api=https://api.yuyueduel.cn --direct-ws=wss://api.yuyueduel.cn/ws --direct-release`。原包仍会访问腾讯云。先准备旧包的维护提示、升级路径和回退版本。
4. **维护窗口**。先停止接新局，等旧服 `rooms`、`matchmaking.queued`、`matchmaking.confirming`、`ranks.pending` 都归零，确认赛果无存储错误。暂停旧服写入与约球调度，防止双写、重复推送和旧包继续写旧库。房间和队列在内存中，不能随数据库迁走。重新执行只读导出，使用全新目录和最终行数。
5. **正式导入**。在新机先执行 `check-prod`，核对输出与最终导出一致，再执行 `apply-prod`。只在切换窗口使用最终快照。启用正式服务前再次核对数据，特别是账号、版本、活跃预约和排位记录。只让一个调度进程运行。

```sh
/opt/yuyue/ops/transfer.sh check-prod /secure/yuyue-final
# 确认旧库停止写入、导出校验和行数无误之后
/opt/yuyue/ops/transfer.sh apply-prod /secure/yuyue-final
systemctl start yuyue@prod
curl -fsS http://127.0.0.1:8080/healthz
```

6. **放量与回退**。正式冒烟和真机验证通过后，发布已审核客户端，再启用正式服务和 Caddy 的开机启动。保留腾讯云及最终快照。新库未写入时可停新服、恢复旧服入口和调度。已有新写入时先冻结两端、备份并核对新增数据，优先回退应用代码并沿用最新库。不可直接把流量切回过期旧库。已发布客户端的路由变更需要相应的微信发布或回退操作。

## 备份与排障

- `/opt/yuyue/ops/backup.sh prod` 在 `/var/backups/yuyue/` 创建受限目录，包含 `pg.dump`、目录清单和校验值。该备份排除登录会话行。恢复演练时在隔离空库使用 `pg_restore --single-transaction --exit-on-error --no-owner --no-acl`，指定正确的业务所有者。上线前另行设置定时备份、异机加密副本和保留周期。当前未启用定时任务。
- `journalctl -u yuyue@prod -n 60` 查看启动结果。健康检查仅用于本机。赛果队列保存在独立的 SQLite 文件里，数据库备份不包含它。切换前应确保旧队列已写完。
- 服务端归档和校验文件在 `output/selfhost/` 与新机 `/var/backups/yuyue/`。构建脚本复用项目服务端文件清单，重新生成归档后应重新核对哈希和实际部署版本。不要直接上传整个仓库。
