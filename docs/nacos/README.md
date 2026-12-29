# LEX Nacos 配置

此目录存放当前仓库的 Nacos 配置样例。`blade.yaml` 提供共享配置，`*-dev.yaml` 和 `*-test.yaml` 对应开发、测试环境，`routes/` 存放动态网关路由。生产配置应使用受控的生产配置源，不能将本地样例直接导入生产。

从仓库根目录选择目标环境对应的一条命令。写入前先备份现有配置。

```sh
# 仅开发环境
python3 deploy/nacos_import_dev.py

# 仅测试环境
python3 deploy/nacos_import_test.py
```

脚本默认连接 `http://127.0.0.1:8848`，也可传入 `--nacos` 覆盖地址。它写入 `lex-dev` 或 `lex-test` namespace 下的 `DEFAULT_GROUP`，逐项读取回写内容进行校验。同名 Data ID 会被覆盖，执行前应确认连接目标。导入器仅支持开发和测试。

导入范围见 [read_configs](../../deploy/nacos_import.py)。两种环境都会读取共享配置、对应服务的环境文件和路由 JSON。开发环境额外读取 `blade-admin-dev.yaml` 与 `blade-gateway-dev.yaml`。`blade-prod.yaml` 不在此导入范围内。

路由过滤规则见[动态网关路由说明](routes/README.md)。配置内容及其默认值可能包含环境专属信息，提交前检查敏感值并通过部署 Secret 管理凭据。
