# LEX 生产环境 Docker Compose 发布目录（按服务独立部署，外挂 JAR 模式）

本目录按 `trade-standalone` 风格为 LEX **20 个核心后端服务**分别提供完全独立的部署目录。多台服务器部署时，哪台机器运行哪几个服务，只需拷贝对应的 `<service>/` 目录过去即可，互不干扰，支持任意单服务独立更新。

## 目录结构

```text
docker-compose/
├── .gitignore                        # 忽略各服务 .env、外挂 *.jar、logs/、files/、price/
├── sync-jars.sh                      # 从 Maven target 原子同步 JAR 到 <service>/<service>/<service>.jar
├── deploy-service.sh                 # 单服务 / 多服务发布脚本（支持本机或远程 SSH 原子传包+重建）
├── blade-gateway/                    # 每个服务都是完全独立的目录，可直接单独拷到目标服务器
│   ├── docker-compose.yml            # 仅编排当前服务
│   ├── .env.example                  # 仅包含当前服务需要的环境变量
│   ├── .gitignore                    # 防止单独拷贝后误提交 .env 和 JAR
│   └── blade-gateway/
│       ├── Dockerfile                # 当前服务 Java 17 运行镜像（含完整 --add-opens 与 JAVA_OPTS）
│       ├── blade-gateway.jar         # 外挂业务 JAR（不入库，挂载到容器 /data）
│       ├── logs/                     # 日志目录（不入库，挂载到 /logs）
│       └── files/                    # 运行文件目录（不入库，挂载到 /files）
├── trade-core/
│   ├── docker-compose.yml
│   ├── .env.example
│   ├── .gitignore
│   └── trade-core/
│       └── Dockerfile
...（共 20 个独立服务目录）
```

## 服务清单（20 个核心后端服务）

- **BladeX 基础服务（9）**：`blade-gateway`、`blade-admin`、`blade-auth`、`blade-log`、`blade-resource`、`blade-system`、`blade-email`、`blade-message`、`blade-swagger`
- **交易平台服务（11）**：`trade-core`、`trade-crm`、`trade-market`（额外挂载 `/price`）、`trade-websocket`、`trade-social`、`trade-operation`、`trade-payment`、`trade-listener`、`im-manager`（Dockerfile 内置 `ffmpeg`，并支持 `--profile im-ha` 启 `im-manager-replica`）、`trade-activity`、`trade-agent`

## 多台机器首次部署

以把 `trade-core` 和 `trade-market` 部署到服务器 B 为例：

1. 将 `docker-compose/trade-core/` 和 `docker-compose/trade-market/` 拷贝到服务器 B（例如 `/opt/lex/`）。
2. 在每个服务目录内准备 `.env`（已加入 `.gitignore`，切勿提交）：

```sh
cd /opt/lex/trade-core
cp .env.example .env
# 编辑 .env，填入 NACOS_ADDR、NACOS_NAMESPACE、SPRING_PROFILES_ACTIVE
# 国内服务器可将 JAVA_BASE_IMAGE 切为 registry.cn-hangzhou.aliyuncs.com/bladex-repo/alpine-java:openjdk17_cn_slim
# 多网卡服务器可填写 SPRING_CLOUD_NACOS_DISCOVERY_IP=<本机内网IP>
```

3. 放入业务 JAR 并构建启动（镜像只需首次构建，或 `Dockerfile` 改动时重建）：

```sh
# 将编译好的 trade-core.jar 放到 /opt/lex/trade-core/trade-core/trade-core.jar
cd /opt/lex/trade-core
docker compose up -d --build
docker compose logs -f --tail=100
```

## 单独更新某个服务

### 方式 1：使用 `deploy-service.sh`（推荐）

只编译并更新指定的 1 个或多个服务，原子替换 JAR，不影响同机及其他机器上的任何服务：

```sh
# 1. 在构建机编译单个服务
make trade-core

# 2. 远程原子更新目标服务器上的 trade-core（首次加 --sync-config --build）
./docker-compose/deploy-service.sh --host ops@10.0.1.12 --dir /opt/lex trade-core

# 本机测试/直接更新时可省略 --host 和 --dir
./docker-compose/deploy-service.sh trade-core

# 预演检查，不执行实际变更
./docker-compose/deploy-service.sh --dry-run --host ops@10.0.1.12 --dir /opt/lex trade-core
```

### 方式 2：手动 `scp` 上传替换 JAR（带防中断完整性校验）

`scp` 传输大 JAR 容易中断产生半截包，建议**先传临时文件 + 同传 `.sha256` 校验文件，校验通过后再原子覆盖**：

```sh
# 1. 构建机生成 JAR 与 .sha256
./docker-compose/sync-jars.sh trade-core

# 2. 上传到目标机临时路径（勿直接覆盖运行中的 trade-core.jar）
scp docker-compose/trade-core/trade-core/trade-core.jar \
  ops@10.0.1.12:/opt/lex/trade-core/trade-core/trade-core.jar.new
scp docker-compose/trade-core/trade-core/trade-core.jar.sha256 \
  ops@10.0.1.12:/opt/lex/trade-core/trade-core/trade-core.jar.sha256.new

# 3. 目标机校验 SHA-256 与 ZIP 结构完整性，通过后再原子覆盖并重启
cd /opt/lex/trade-core/trade-core
sed 's/trade-core\.jar$/trade-core.jar.new/' trade-core.jar.sha256.new | sha256sum -c -
unzip -tqq trade-core.jar.new
mv -f trade-core.jar.new trade-core.jar
mv -f trade-core.jar.sha256.new trade-core.jar.sha256

cd /opt/lex/trade-core
docker compose restart trade-core
docker compose logs -f --tail=100 trade-core
```

> 说明：每个服务的 `Dockerfile` 启动入口已内置校验逻辑——当 `/data/<service>.jar.sha256` 存在时，容器启动前会自动执行 `sha256sum -c`，若包被截断或校验不一致会直接拒绝启动并报错。

如修改了 `.env` 或 `docker-compose.yml`，使用重建使配置生效：

```sh
docker compose up -d --force-recreate
```

### 方式 3：通过 GitHub Actions CI/CD 多机/单服务发布

- 在 GitHub Secrets 配置 `DEPLOY_HOSTS`（逗号分隔的多台主机，如 `ops@10.0.1.11,ops@10.0.1.12`，向下兼容单机 `DEPLOY_HOST`）。
- 每台目标机只需提前在 `$DEPLOY_DIR/<service>/.env` 准备好本机负责的服务环境文件。
- 手动触发 `LEX CI/CD`（`workflow_dispatch`）时勾选 `deploy: true`，在 `services` 填 `trade-core` 或 `blade-gateway,trade-crm`（默认 `all`）；CI 会自动只在存在 `$DEPLOY_DIR/<service>/.env` 的主机上原子更新对应 JAR 并重建该服务，其他主机自动跳过。

## 常用辅助命令

```sh
# 一键从 Maven target 同步全部或指定 JAR 到本地 docker-compose/<service>/<service>/
./docker-compose/sync-jars.sh
./docker-compose/sync-jars.sh blade-gateway trade-core

# 校验本地 target JAR 与 docker-compose 目录是否一致
./docker-compose/sync-jars.sh --check
```
