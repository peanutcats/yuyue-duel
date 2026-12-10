# 微信云托管部署

本页记录微信云托管旧服务的基础配置。[保留旧 MySQL，使用 CloudBase 提供游戏服务](CLOUDBASE_MYSQL.md)记录新正式版的部署和切换步骤。实际运行版本以控制台和 `/healthz` 为准。

## 客户端与服务

`deploy/cloudrun.json` 记录旧云环境 `prod-d9g91zv98490ac83f`、服务 `express-gtlm` 和比赛路径 `/ws`。小游戏按版本选择后端，配置在 `minigame/config.js`。微信默认使用 `wx.cloud.connectContainer`，账号请求使用 `callContainer`。

账号、数据库和微信密钥的完整配置见 [账号与云存档](../CLOUD_SAVE_1_25.md)。客户端版本读取 `minigame/config.js`，物理规则版本读取 `js/core.js`，两端与服务端须一致。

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
| 实例数 | 当前房间与匹配在内存中，最小和最大均为 1 |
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

## 验证版本与联机

```sh
npm run check:cloudrun -- --cloud-origin
# 或使用明确的服务 HTTPS 地址：
npm run check:cloudrun -- https://你的实际域名
```

检查脚本先验证健康检查，再建立自己的临时房间，检查两个 WebSocket 的快照与心跳，结束后回收。健康结果中的 `physicsVersion` 应等于本机 `YY.PHYSICS_VERSION`，`roomProtocol` 为 2；匹配还需 `matchmaking-v1` 特性。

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
