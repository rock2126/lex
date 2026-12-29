# LEX 数据库部署入口

当前版本为 `20261228-lex-v15`。新库只加载 `baseline/` 中的建库、结构和种子 SQL。两个数据库共有 241 个对象（240 张表和 1 个视图）、3,007 个字段和 10 个 `trade-agent` 同步触发器；70 张配置表初始化 6,350 条记录，170 张运行时表初始化为空。

v15 从 v14 在隔离的 MySQL 8 中重放并迁移。新库使用 `lex_website` 和 `lex_deploy_migrations`，保留原有 47 个私密参数与行、列的映射。配置行的排序可能变化，按参数名注入。v15 不包含下方独立的 CRM 功能迁移。

### 从 v14 升级

1. 核对原版本回执与备份。若有未完成的初始化，先用原版本处理完毕。停止旧服务写入，检查目标表名与新客户端标识是否已被占用。
2. 审核并依次应用[服务商迁移](migrations/20261228-lex-provider.sql)和[内部标识迁移](migrations/20261228-lex-identifiers.sql)。前者更新默认记录的键并保留自定义内容。后者重命名网站表、版本表，更新默认名称、客户端 ID、MinIO 地址和任务作者。DDL 会单独提交。不要同时启动两套服务。
3. 先做结构检查，再登记 v15。仅有基线结构时可用下文的 `manage.py audit` 与 `adopt`。已加业务扩展列的库需先核对额外差异，按生产 Compose 的 `check`、`adopt` 顺序登记。验证旧回执仍在，新回执与 `baseline.checksum` 一致。不要向已有库重放种子 SQL。
4. 若需回退，停写后按备份恢复原库和对应配置，连同旧应用一起恢复。单独切回旧镜像无法识别已改名的表。

### v14 来源

v14 基于本地 OrbStack 快照整理，包含以下变更。

- 纳入 19 张 `agent_*` 表及 10 个同步触发器、14 张 `im_*` 表和 2 张 `trade_corporate_action_*` 表，以及 `xxl_job_log.I_alarm_status_handle` 索引；`follow_follower`、`follow_follower_record` 的 `stop_loss_ratio` 注释与 OrbStack 对齐。
- 合并原 `migrations/` 中的全部一次性增量 SQL（短信渠道 `Twilio`、`msg:im-desk` 与 `corporate-action` 菜单权限、24 条已发布默认 `im_faq`、下线 `binance` 行情源、5 个活跃账户组默认锁仓 `order_mode='20'` 且移除 `usc_mt4_real`、假期规则与 `holidayUpdate` 定时任务、`GER40` 图标路径），并移除 `deploy/` 下已不再使用的 SQL 文件。
- 清理基线中的脏/敏感状态：`admin` 的 `google_status` 重置为 `0`、`google_secret_key` 置空（不新增私密槽位，私密槽位保持 47 个）；排除 `im_faq` 未发布测试草稿；补回 `admin` 的 `blade_user_dept` 关联；移除 `agent_account_group` 中已软删的 `usc_mt4_real`；恢复此前清理 `usc_mt4_real` 时误删的 36 条非美股品种默认 `trade_symbol_conf`（`trade_symbols.symbol_conf_id` 悬空引用归零，合计 336 条）。

## 目录与执行顺序

| 文件 | 用途 |
|---|---|
| `baseline/00-databases.sql` | 两个数据库及字符集 |
| `baseline/10-schema.sql` | 全部表、字段、索引、外键、视图及触发器；不带业务记录 |
| `baseline/20-seed.sql` | 当前基础配置数据，显式列名；由入口在事务中加载 |
| `baseline/manifest.json` | 每个对象、配置表记录数、校验值和版本清单 |
| `reports/orbstack-replay-20261202.json` | v4 空库恢复与 OrbStack 逐表核对结果，包含私密参数核对数量和空表清单 |
| `baseline/private-slots.json` | 运行时私密字段与表、记录的映射，不含字段值 |
| `baseline/secrets.example.json` | 私密参数格式示例，只有占位符 |
| `policy.json` | 哪些表是基础配置，哪些是运行数据；字段脱敏及重置规则 |
| `check-schema.sql` / `schema-check.sha256` | 生产启动前检查必需表、字段约束、索引、外键、视图与触发器；仅查询元数据，允许额外生产字段 |
| `init.sh` / `docker-init.sh` | MySQL 容器首次启动的唯一入口 |
| `manage.py` / `bootstrap.sh` | 主机侧初始化、只读审计、既有库登记工具，仅依赖 Python 标准库与 Docker |

开发、测试和生产 Compose 已接入同一入口。`docs/sql/mysql/20-lex-seed.sh` 与原 `mysql-init/20-lex-seed.sh` 仅作兼容转发。生产使用外部 MySQL 8.0，由一次性 `database-init` 客户端任务先完成 SQL；20 个应用依赖该任务成功完成后才启动，不新增生产 MySQL 服务。

IM 表、客服工作台菜单、默认知识条目、`trade-agent` 表与同步触发器已直接包含在基线中。

> `reports/` 中历史文件的容器和表名已统一为 LEX，时间、数据量与结果沿用原记录。旧备份路径仅供追溯，当前环境需另行核验。运行环境状态需现场检查。

## 基线后的迁移

`baseline/` 固定在 v15。初始化和既有库登记都不会自动执行以下脚本。部署对应版本前，先查目标库实际结构和变更记录。保留数据备份，按缺失项安排迁移。

| 功能 | 迁移和验证点 |
| --- | --- |
| CRM 角色说明 | 新库和既有库均在启动新版 `blade-system` 前执行[角色说明迁移](migrations/20261229-role-remark.sql)。核对 `bladex.blade_role.remark` 为可空的 `VARCHAR(255)`。脚本可重复执行，回退应用时保留此列。 |
| 交易规则和行情 | 在启动新版 trade-core 和 trade-market 前，对 bladex 执行 [交易与行情表](../sql/V20261228_02__trade_crm_parity.sql)。核对路由、账户自动化、持仓费、分层杠杆、网关与同步表。已有启用规则在下次匹配时直接执行，不补跑历史事件。 |
| 每周工作时段 | 在启动新版 trade-core 之前，对新库与已升级库的 bladex 执行 [每周时段迁移](migrations/20261229-weekly-trade-schedule.sql)。脚本不写入默认时段。未迁移时保留原交易时段校验并拒绝保存新周计划，迁移后重启服务。 |
| CRM 客户资料 | [crm-profile](migrations/20261228-crm-profile.sql) 给 `crm_client` 增加 `tags`、`registration_source`、`client_type`、`preferred_contact`、`wechat`。这是一次性 `ALTER TABLE`，执行前检查全部五列，避免重复执行 |
| 客户注销 | [crm-closure](migrations/20261228-crm-closure.sql) 创建 `crm_client_closure`。升级 `trade-crm` 和 `trade-core` 前核对租户内待处理申请的唯一键与截止时间索引。回退应用时保留审批记录和已关闭身份 |
| CRM 邮件 | [crm-message](migrations/20261228-crm-message.sql) 新建 `blade_email_channel`、`blade_email_template_language`，按需补充 `blade_email_template.title` 和 `type`。核对字段、索引与实际渠道配置 |

字段级查询见 [LEX 数据库字段参考](../../docs/sql/db/database-ddl.md)。对照基线做审计时应区分预期迁移差异和未解释的结构变化。


## 生产 Compose

数据库地址必须与生产 Nacos 数据源指向同一实例。通过部署环境注入 `LEX_DB_HOST`、`LEX_DB_USER`、`LEX_DB_PASSWORD`；可选参数和私密种子参数见 `../docker-compose/.env.database.prod.example`。密码不写进 Compose。TCP 默认要求 TLS，可通过 `LEX_DB_SSL_MODE` 配置目标服务器支持的模式。

数据库部署账号需要完成建库、建表和种子写入的权限。应用继续使用各自 Nacos 配置的数据库账号，不会自动使用部署账号。

新空库或已登记当前基线的库，设置好参数后执行：

```sh
docker compose --env-file deploy/docker-compose/.env.prod -p lex-prod \
  -f deploy/docker-compose/docker-compose_prod.yml up -d --wait
```

`LEX_DATABASE_ACTION` 默认 `init`：空库加载完整基线（须提供 `LEX_SEED_SECRETS_JSON`），已登记当前版本的库校验回执和结构。非空库缺少当前基线回执时，初始化会退出，不覆盖其数据，应用也不会提前启动。

已有生产库先进行只读兼容性检查：

```sh
docker compose --env-file deploy/docker-compose/.env.prod -p lex-prod \
  -f deploy/docker-compose/docker-compose_prod.yml run --rm --no-deps \
  -e LEX_DATABASE_ACTION=check database-init
```

确认备份和检查结果后，使用 `-e LEX_DATABASE_ACTION=adopt` 执行相同命令，将结构已对齐的库登记到版本管理，保留全部现有配置和业务数据。之后使用正常 `up` 命令即可。不兼容结构、错误校验值或未完成的种子导入会阻止登记，需要先解决对应问题；不能通过 `adopt` 跳过它们。

`check` 不写入持久化表，只校验元数据；`adopt` 仅登记已对齐的当前基线；三种模式复用同一套基线。启动检查工具独立校验，不改变此前结构/数据基线的版本指纹。

如果使用额外的 `.env.database.prod.local` 参数文件，可以增加第二个 `--env-file`；该文件已忽略提交。实际生产参数和私密 JSON 不进入仓库。以上命令假定应用镜像与其他基础设施已就绪。

## 新建数据库：一条命令加载全部 SQL

目标是已经启动的**空 MySQL 8.0 容器**，其 `MYSQL_ROOT_PASSWORD` 环境变量须与实际 root 密码一致。当前 OrbStack 可以作为私密参数来源：

```sh
./deploy/database/bootstrap.sh --container NEW_MYSQL --runtime-source-container lex-mysql
```

结构和公开配置来自已经固定的基线。凭据按 `private-slots.json` 从源库对应记录读取，仅通过内存和标准输入传入目标库，不输出、不另存 SQL 或配置文件。不会复制源库订单、余额、客户资料或日志。源容器不能与目标容器相同。

无法连接原 OrbStack 的环境，应由部署系统通过 `LEX_SEED_SECRETS_JSON` 注入私密参数，然后执行：

```sh
./deploy/database/bootstrap.sh --container NEW_MYSQL
```

JSON 格式见示例；每个槽位的表、主键和列在 `private-slots.json` 中。内容采用数据库存储格式，例如管理员 `password` 槽位需要现有密码摘要，不是明文密码；`conf_info` 槽位为原完整 JSON 字符串。参数不完整时在建表前退出，避免部署到一半才发现缺配置。不要把真实私密参数写进可提交文件。

全新开发/测试 Compose 首次启动也使用这个环境变量自动初始化：

```sh
docker compose --env-file deploy/docker-compose/.env.dev -p lex \
  -f deploy/docker-compose/docker-compose_dev.yml up -d --wait
```

该命令假定应用镜像和其他环境配置已准备好。已有持久化 MySQL 数据卷不会重新运行首次启动脚本。

## 已有数据库：比对后登记，禁止覆盖

只读检查结构和基础配置：

```sh
python3 deploy/database/manage.py audit --container lex-mysql --output /tmp/lex-database-audit.json
```

报告比较字段类型、默认值、可空性、字符序、注释、索引、外键、视图定义和基础数据校验值。退出码 `2` 表示发现差异。私密字段和明确列出的运行状态不参与公开数据校验。

已有库不能直接灌入基线。备份并确认结构比对一致后，可登记为当前版本：

```sh
python3 deploy/database/manage.py adopt --container lex-mysql
```

`adopt` 只登记版本，不重灌基础数据，保留运维后来修改的配置。结构不一致则拒绝登记，可通过审计报告定位差异。完成登记后，后续只需：

```sh
python3 deploy/database/manage.py init --container lex-mysql
```

首次种子数据及版本回执同事务提交。重复执行跳过已完成版本，不覆盖配置；中断后可以恢复。已执行版本的校验值发生变化会退出，不能通过修改旧文件暗中更换基线。版本记录位于 `bladex.lex_deploy_migrations`。

## 数据范围

基础配置使用当前库的实际 ID 和值，包括国家/地区、字典、菜单与权限、OAuth 客户端、系统参数、账户组、品种及费用/交易时间配置、行情源映射、消息模板、支付渠道和任务定义。收款账号、收款人、银行、收款码及备注的非空值通过私密槽位注入。使用 v2/v3 参数文件部署新库时，需要按新版私密槽位清单补齐支付相关参数；原有槽位仍指向原记录。

管理账户初始化 `admin`、`manager` 两条现有记录及各自的部门关联，保留原角色关系；两个账户的密码摘要及非空二次验证密钥分别通过运行时私密参数注入。客户、交易账户、订单、资金流水、日志、行情历史、附件、其他用户、令牌、在线会话、历史补齐游标和任务执行记录均不作为初始记录导入，但保留完整表结构。连接状态、调度时间、自动发现地址及引擎锁状态重置；两个管理账户的个人联系方式、登录轨迹及随登录刷新的修改时间清空。具体范围见 `policy.json` 和清单中的 `inventory`。

视图移除环境相关 `DEFINER`，使用 `SQL SECURITY INVOKER`；业务定义保持一致。自增计数不复制运行期水位，种子主键导入后由 MySQL 继续递增。

## 后续维护

结构或初始配置调整后，从包含全部基线对象的数据库生成新版本。请使用隔离容器作为快照源，并确认它包含完整结构和所需基础配置，同时记录实际基线版本。不要使用运行中的生产数据库作为快照源。缺少带单评级表的原 OrbStack 库仍可作为私密参数来源。

`snapshot` 可重新从授权源库生成候选基线，源数据中的私密值会转为运行时参数。新增表必须先在 `policy.json` 明确归类，新增敏感列必须配置保护规则，否则导出中止。快照期间结构变化同样会中止，避免混合两个版本。

```sh
python3 deploy/database/manage.py snapshot --container UPDATED_MYSQL --baseline-version NEW_EXPLICIT_VERSION
python3 deploy/tests/test_database_bootstrap.py
```

回归使用隔离网络、临时数据卷的 MySQL 8.0，覆盖真实首次启动入口、全结构和配置比对、重复执行、事务失败恢复、非空库保护及既有库登记。不会重建运行中的 OrbStack 数据库。
