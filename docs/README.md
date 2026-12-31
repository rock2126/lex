# LEX 部署与运行指南

本文说明当前 LEX monorepo 的部署入口与常见操作。运行配置、基础容器与命名空间统一使用 LEX，现有域名保持不变。生产操作应先核对目标环境、备份和变更窗口。本文不提供可直接用于生产的凭据。

## 已有环境切换到 LEX

先确认目标环境的配置副本、数据库和对象存储备份可恢复。切换时禁止旧版与新版在同一个交易环境并行写入。两版选主锁与 MQTT 客户端前缀不同，并行启动可能导致重复执行。

| 范围 | 切换前核对 |
| --- | --- |
| 环境与 CI | 按 `.env.example` 和 [数据库模板](../deploy/docker-compose/.env.database.prod.example) 更新变量前缀为 `LEX_`。核对 GitHub Secrets、镜像仓库路径和 Sentry 项目，保留原凭据内容。Spring 自定义配置的根键为 `lex` |
| Compose | 基础服务以 `lex-` 开头，网络为 `lex_dev_net` 和 `lex_test_net`。沿用原项目的持久化卷或显式迁移后再启动。检查 MySQL、RabbitMQ、Redis、MinIO 与行情归档挂载，不能把空卷当作旧数据。复用 RabbitMQ 持久化目录时，将 `LEX_RABBITMQ_HOSTNAME` 设为原节点主机名并核对队列，再计划节点迁移 |
| 服务发现 | 核对 `lex-dev`、`lex-test`、`lex-prod` 的命名空间及配置。确认配置和注册指向同一环境，逐项回读路由、数据库和 MQ 地址 |
| 数据库 | 按 [v14 升级步骤](../deploy/database/README.md#从-v14-升级) 检查表名、版本回执和默认配置。独立 CRM 功能迁移另行核对 |
| 交易与身份 | 新客户端使用 `X-LEX-Platform`，代理平台枚举为 `LEX`，网站服务使用 `/lex/website`。核对客户端 ID 和注册来源。网关与刷新端继续检查旧的撤销时间，防止已注销的会话重新生效 |
| 消息与缓存 | 重新核对 MQTT 策略、监控指标和 Redis 键空间。检查推送设备重新绑定、访客会话和浏览器偏好。不要清空共享 Redis |
| 移动端 | 使用[新的应用 ID 与 Firebase 配置](../lex-app/README.md)，同时配置 `lexapp://kyc-result` 回跳。新应用安装、推送、签名和 KYC 各自验收 |
| 外部服务 | 核对 Worker、D1、Flagship、对象存储桶以及隧道和 SSH 密钥文件的引用。通过 `CLOUDFLARED_TOKEN_FILE` 和 `LEX_FIX_SSH_KEY` 指定已有文件，隧道默认沿用原令牌文件路径。资源名称变化不会自动迁移已有数据或权限。沿用原站点域名和供应商分配的会话标识 |

切换后确认旧实例已退出、选主唯一、行情时间连续，核对账户只读查询、推送和权限。回退时先停写，使用同一时点的数据库、卷、环境参数与原镜像。不要只替换镜像。

## 部署入口

| 场景 | 入口 | 说明 |
|---|---|---|
| 本地开发 | [`deploy/docker-compose/docker-compose_dev.yml`](../deploy/docker-compose/docker-compose_dev.yml) | OrbStack/Docker Compose，含本地依赖和服务 |
| 测试环境 | [`deploy/docker-compose/docker-compose_test.yml`](../deploy/docker-compose/docker-compose_test.yml) | Compose 配置及测试环境参数由部署环境提供 |
| 生产发布（外挂 JAR） | [`docker-compose/`](../docker-compose/README.md) | 20 个核心后端服务按服务拆分独立目录（外挂 JAR 模式），支持多机按需拷贝和单服务更新 |
| 生产应用（含数据库门禁） | [`deploy/docker-compose/docker-compose_prod.yml`](../deploy/docker-compose/docker-compose_prod.yml) | 继承各 `docker-compose/<service>/docker-compose.yml`，使用外部 MySQL，启动前运行 `database-init`，并核对[当前基线内容](../deploy/database/README.md#当前基线内容) |
| 数据库初始化与审计 | [`deploy/database/README.md`](../deploy/database/README.md) | 空库初始化、既有库审计和登记流程 |
| Nacos 配置 | [`docs/nacos/README.md`](nacos/README.md) | 开发、测试配置导入脚本及路由说明 |
| K 线维护说明 | [`docs/kline-upgrade-20261201.md`](kline-upgrade-20261201.md) | 结构、采集与验证背景，历史核对数据已标明日期 |
| MT5 K 线导入工具 | [`deploy/kline-tools/README.md`](../deploy/kline-tools/README.md) | CSV 导入 MySQL、S3 或 Cloudflare R2 |

## 准备环境

以下命令在仓库根目录执行。JDK 17 与 Maven 用于 Java 服务。`make all` 先安装框架依赖再构建根工程，跳过测试。`make quick` 仅适用于已有框架依赖的环境。完整服务及端口见[工程索引](../README.md)。

1. 用 `docker compose ls` 确认已有项目名。下面的新环境示例沿用 [Makefile](../Makefile) 的开发项目名 `lex`。如果已有项目名不同，请将变量改为原值。相同的固定容器名和网络不能靠换一个项目名来隔离。
2. 核对 `IMAGE_REGISTRY`、`IMAGE_VERSION` 和各服务的镜像。`make docker-build` 调用 Maven Docker 插件，使用 Makefile 的镜像命名空间和代理设置。Web 静态镜像另行准备。确认卷、挂载文件及开发机端口可用。
3. 按[数据库指南](../deploy/database/README.md)准备新库所需参数。已有库先审计并备份，核对目标库和迁移记录。不要对已有业务库重放空库基线。
4. 使用 `config --quiet` 校验 Compose。完整展开的配置可能含敏感值，避免贴到工单或日志中。

```sh
project=lex
compose=deploy/docker-compose/docker-compose_dev.yml
docker compose -p "$project" -f "$compose" config --quiet
docker compose -p "$project" -f "$compose" config --services
```

开发 Compose 使用 MySQL 8.0、Redis 7.4、Nacos 2.4.1 和 RabbitMQ 3.12 management。RabbitMQ 开启 MQTT 插件。XXL-Job Admin 镜像版本为 2.4.1。测试和生产配置分别查看对应 Compose 文件。

## 本地启动

以下操作会创建或更新开发容器，MySQL 首次启动还会初始化数据。若部署依赖单独的环境文件，每次调用都使用相同的 `--env-file`。

```sh
docker compose -p "$project" -f "$compose" up -d \
  lex-nacos lex-mysql lex-redis lex-rabbitmq lex-minio
docker compose -p "$project" -f "$compose" ps
```

确认基础服务健康后，按 [Nacos 导入说明](nacos/README.md) 核对 namespace、Data ID 和[网关路由](nacos/routes/README.md)。导入会覆盖目标配置。确认数据库版本、配置回读和镜像齐备后再启动应用。

```sh
docker compose -p "$project" -f "$compose" up -d
docker compose -p "$project" -f "$compose" ps
docker compose -p "$project" -f "$compose" logs --tail=100 blade-gateway trade-core
```

## 验证访问路径

| 检查对象 | 开发环境默认入口与检查方法 |
| --- | --- |
| 客户端、CRM、独立图表 | 分别访问 `localhost:8080`、`localhost:8090`、`localhost:8900`。检查静态资源与刷新后的深层路由 |
| 网关 | 客户端 [Nginx](../deploy/docker-compose/web-trade-system/nginx.conf) 移除 `/api/` 前缀，转发到 `blade-gateway:8000`。宿主机回环端口默认 18080，可用 `LEX_GATEWAY_PORT` 覆盖 |
| CRM 品牌 | `web-trade-crm-manager` 挂载 [LEX 素材](../lex-crm-manager/docs/platform-assets/lex/) 并单独覆盖 `platform/config.json`。核对展开和折叠图标、登录与客户开户链接 |
| 实时报价 | 检查 `/websocketServer` 升级、交易时段、行情源订阅、RabbitMQ 的 MQTT 监听和 WebSocket 推送。同一品种、账户组的报价时间应随上游更新 |
| 代理端 | `trade-agent` 是 Java 服务。独立[代理站点](../lex-agent-client/README.md)需要另行准备静态部署 |
| 客服 | 确认 `im-manager` 已注册，网关保留 Host。分别验证访客咨询、登录会话和 CRM 接单，见 [IM 指南](im-manager-design.md) |

### 本地图片和上传

[MinIO 图标脚本](../deploy/minio_upload_icons.py) 依赖 `boto3`。默认会上传图标并更新读取策略，重复上传会覆盖同名文件。确认目标为本地开发桶后再执行。`--configure-payment-channels` 还会写入支付渠道配置。`--configure-upload-storage` 会修改 OSS 记录、清缓存并重启 `blade-resource`。只处理图标时省略这两个选项。

```sh
python3 -m venv /tmp/lex-icons
/tmp/lex-icons/bin/python -m pip install boto3
/tmp/lex-icons/bin/python deploy/minio_upload_icons.py --help
```

确认品种图标可通过 `/trade/upload/symbol/XAGUSD.png` 读取。用户凭证和认证图片应通过登录校验的附件接口访问，不要开放整个上传目录。

### 排查失败

- 页面无法打开时先看容器健康、静态文件挂载与 Nginx 重写。网关 404 还需核对服务注册和路径是否重复剥离。
- 登录后某个操作失败时，区分会话失效、菜单或按钮缺权、API 权限和对象归属。核对目标角色的 `blade_role_menu`、`blade_role_scope` 和 `blade_scope_api`。避免给角色批量授予所有菜单或清空共享缓存。
- 行情不动时，依次检查来源连接、订阅映射、账户组点差、交易日历和快照时间。只检查容器状态无法确定行情是否新鲜。
- 更新镜像前记录原版本与配置。更新后核对健康、关键只读接口和日志。镜像回退前先确认数据库结构仍兼容。不要用删除卷的方式重建已有环境。

## 其他启动方式

在宿主机运行单个服务前先准备开发环境的服务发现和配置地址。容器内主机名通常不能在宿主机直接解析。使用 `make gateway` 和 `make list-jars` 确认打包结果，然后指定实际 JAR、开发 profile 和可达的 Nacos 地址。

```sh
java -jar "$GATEWAY_JAR" --spring.profiles.active=dev \
  --spring.cloud.nacos.config.server-addr=127.0.0.1:8848 \
  --spring.cloud.nacos.discovery.server-addr=127.0.0.1:8848
```

这里的 `GATEWAY_JAR` 由操作者设为实际文件路径。另行核对配置及发现命名空间。Linux 上通过 systemd 托管时，使用独立服务账号、受控环境文件和绝对 JAR 路径。核对进程、监听端口和注册状态后再切流。

## 安全与变更边界

- 不要把密码、API Token、密钥、客户数据或生产连接串写入 Markdown、命令历史或版本库。
- 命令行参数可能被进程列表或 shell 历史记录，不要用 `--password <真实密码>` 传递生产凭据。使用部署平台的 Secret 注入方式，并采用受控、最小权限账号。
- 生产 Nacos、数据库、Cloudflare、对象存储及交易服务的变更需要单独的授权、备份和回读验证。本文档不授予部署或数据修改权限。
- 交易、订单、余额和客户数据只应在隔离测试环境中用于验证。

## 相关架构与操作文档

产品、架构、客户端、交易和集成说明请从[仓库根目录的文档索引](../README.md)进入。具体服务行为应以当前代码、Compose 配置、迁移脚本和测试为准。带日期的报告记录的是报告时间点的检查结果，不代表当前运行状态。
