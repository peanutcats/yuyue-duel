# 羽跃对决 CloudBase 正式版迁移

本页适用于迁移到 PostgreSQL 的方案。继续用旧 MySQL 时，按 [保留旧 MySQL，使用 CloudBase 提供游戏服务](CLOUDBASE_MYSQL.md)部署。

在已购买的 CloudBase 环境里创建容器服务。微信小游戏沿用 AppID `wx4c24e883bac82367`。

| 小游戏版本 | 云环境 | 服务名 | 账号存储 |
| --- | --- | --- | --- |
| 正式版，以及指定 `--verify-production` 的开发版和体验版 | `useful-albatross-d6ejnj7ac8f66fb` | `yuyue-prod` | 环境自带 PostgreSQL，`yuyue` schema |
| 常规构建的开发版和体验版 | `prod-d9g91zv98490ac83f` | `yuyue-dev` | 现有 MySQL 实例里的新测试库 |
| 迁移演练体验版 | `useful-albatross-d6ejnj7ac8f66fb` | `yuyue-rehearsal` | 同一 PostgreSQL 实例的 `yuyue_rehearsal` schema |

旧正式包仍会访问 `express-gtlm`。正式版继续读取原有本机进度。常规构建的开发版和体验版使用独立测试服及测试缓存。正式验收和迁移演练各使用独立缓存。 [微信小游戏版本 API](https://developers.weixin.qq.com/minigame/dev/api/open-api/account-info/wx.getAccountInfoSync.html)

## 1. 创建服务

在腾讯云 CloudBase 控制台选择 `useful-albatross-d6ejnj7ac8f66fb`，确认购买套餐的腾讯云账号关联了小游戏 AppID。在「云托管 → 新建服务」选择容器，使用本地代码部署，先创建 `yuyue-rehearsal`，随后用同一个包创建 `yuyue-prod`。需要独立测试库时再在旧微信云托管控制台新建 `yuyue-dev`。 [绑定微信公众平台账号](https://docs.cloudbase.net/quick-start/create-env) · [容器部署](https://docs.cloudbase.net/run/deploy/deploy/introduce)

```sh
npm ci
npm run build:cloudrun
```

三个服务都可以上传 `output/yuyue-cloudrun.zip`。Dockerfile 和构建目录分别为 `Dockerfile` 和 `.`。容器端口 `8080`，HTTP 健康检查 `/healthz`，最大实例数设为 `1`，允许空闲回收时最小值用 `0`。需要准时推送时让约球调度进程保持运行。房间与匹配队列在单个进程维护，同一服务只让一个版本接收流量。

填写 `WX_APP_ID` 和服务端私密环境变量 `WX_APP_SECRET`。WebSocket 若返回 403，从网关日志或开发者工具核对新服务实际的请求 Origin，在 `ALLOWED_ORIGINS` 中填写 `https://servicewechat.com` 和实际 SDK Origin。网页联机若也在使用，另核对站点的 HTTPS/WSS 代理目标以及网页 Origin。仅微信使用时，可以在真机确认 `callContainer` 和 `connectContainer` 都能走通后关闭该服务的公网入口。

旧环境的 `yuyue-dev` 继续按 [MySQL 配置](WECHAT_CLOUDRUN.md#账号与持久存档)填写 `DB_*`，使用一个新测试库和仅有该库权限的账号，例如库名 `yuyue_dev`。

## 2. 配置 PostgreSQL

在新环境「数据库 → PostgreSQL」查连接信息，给正式与演练服务分别使用持有各自业务 schema 的数据库角色。由数据库管理员建 schema。假设角色已创建且名为 `yuyue_app`、`yuyue_rehearsal_app`，执行：

```sql
CREATE SCHEMA yuyue AUTHORIZATION yuyue_app;
CREATE SCHEMA yuyue_rehearsal AUTHORIZATION yuyue_rehearsal_app;
```

容器以该业务账号自动建表，无需向小游戏客户端开放数据库表。CloudBase 是否支持内网或连接池入口，以你当前环境的控制台信息为准。 [PostgreSQL 服务端连接](https://docs.cloudbase.net/database/postgresql/connecting-to-postgresql)

| 环境变量 | 填法 |
| --- | --- |
| `ACCOUNT_DB` | `postgres` |
| `PGHOST`、`PGPORT`、`PGDATABASE` | 控制台提供的 PostgreSQL 连接地址、端口、数据库名 |
| `PGUSER`、`PGPASSWORD` | 对应服务的业务账号和私密密码 |
| `PGACCOUNT_SCHEMA` | 正式填 `yuyue`，演练填 `yuyue_rehearsal` |
| `PGSSLMODE` | 默认 `verify-full`。控制台明确要求不使用 TLS 的内网连接才设 `disable` |
| `PGSSLROOTCERT` | 控制台要求自带 CA 时，填写容器内 CA 文件的路径 |

启用 `ACCOUNT_DB=postgres` 后，服务确认数据库 schema 可用并且配置了微信 AppSecret，才开始监听。检查 `/healthz` 的 `accounts.enabled` 和 `accounts.required` 都为 `true`，再用真机登录验证 `code2Session` 和账号数据读写。

## 3. 导出旧档并演练

在微信云托管的旧 MySQL 数据库管理（DMC）里，选当前正式服务 `DB_NAME` 对应的库。先记录账号数，然后在数据导出里选「导出 SQL 语句 → CSV → 包含列名」，导出第二条查询的完整结果。 [DMC 导出方法](https://cloud.tencent.com/document/product/1222/105181)

```sql
SELECT COUNT(*) AS expected_rows FROM yy_accounts;

SELECT HEX(CONVERT(openid USING utf8mb4)) AS openid_hex,
       HEX(CONVERT(data USING utf8mb4)) AS data_hex,
       SHA2(CAST(CONVERT(data USING utf8mb4) AS BINARY), 256) AS data_sha256
FROM yy_accounts;
```

CSV 含玩家数据，存在权限受控的目录。演练可以只用你明确选中的测试账号，此时两条查询使用相同筛选条件。正式切换导出全表。账号快照保留 OpenID、玩家 ID、战绩、进度、存档版本和历史。旧登录会话由同一 AppID 下的重新登录生成。

在能够访问目标 PostgreSQL 连接地址的受控终端，从项目根目录运行工具。将 `PGHOST` 至 `PGSSLMODE` 按上表通过私密方式设置，并把示例行数和文件名换成实际值。数据库如果只有内网入口，在获准访问该入口的运维终端运行。

```sh
# 演练，账号写入会回滚
PGACCOUNT_SCHEMA=yuyue_rehearsal node tools/migrate-mysql-accounts.js --csv /安全目录/accounts.csv --expect-rows 12

# 确认演练目标后导入
PGACCOUNT_SCHEMA=yuyue_rehearsal node tools/migrate-mysql-accounts.js --csv /安全目录/accounts.csv --expect-rows 12 --apply
```

导入工具验证行数、每行校验值和账号身份，重复执行同一份导出不会新增重复账号。目标表已有不同内容时整批回滚。演练测试阶段如有真实玩家样本，验收后按管理权限处理演练副本。

```sh
npm run build:wechat -- --rehearse-migration
```

用微信开发者工具上传并设为「体验版」，用两台手机打开。核对旧玩家 ID、进度和战绩，试写一份新进度，退出重进确认能读取，再测试建房、匹配、一场完整比赛和断线重连。然后恢复普通构建，在微信开发者工具用高于当前线上版的版本号上传，提交审核并选择手动发布。普通构建后，开发版和体验版连接 `yuyue-dev`，正式版连接 `yuyue-prod`。

```sh
npm run build:wechat
```

## 4. 正式切换

1. 准备好可手动发布的微信审核版本、能启动的 `yuyue-prod` 和原库备份。验收前保持正式 PG 表空白，由演练服务提供测试。
2. 在维护窗口让旧正式服务 `express-gtlm` 停止接受流量，确认正在写入的请求已结束。旧正式客户端此后需要重进并更新才能重新联机和同步进度。
3. 在旧 MySQL 重新执行上面的两条查询。用正式 PG 账号和 `PGACCOUNT_SCHEMA=yuyue` 对**最后的导出**先干跑，再加 `--apply`。确认写入数量和源库一致。测试服 `yuyue-dev` 用独立库，可以继续运行。
4. 发布已审核的小游戏。用微信正式版真机复查原玩家 ID、旧档、写回、联机和重连。确认新环境「套餐用量」里实际出现容器和数据库用量，并观察公网出流量。
5. 保留 MySQL 的切换快照。如果正式 PG 已接受新写入，回退客户端或容器时也要继续使用 PG，或先明确同步这些新增进度再恢复旧库写入。验证稳定后将旧环境只用于开发与测试。

账号写入会进行 PostgreSQL 事务。最终数据库验收应在你的目标 CloudBase 环境完成，包含一次实际登录和两台真机对局。
