# LEX 日志栈主机准备

本目录的 Compose 和脚本用于 Elasticsearch、Logstash、Kibana（ELK）相关服务。执行前先检查本目录 Compose 文件、环境文件、镜像版本、挂载卷和脚本内容，并确认主机及目标环境。不要把本地 ELK 部署命令用于生产主机。

## Elasticsearch 虚拟内存映射限制

如果日志明确报出 `vm.max_map_count` 低于要求，先确认主机内存和 Elasticsearch 部署方式，再按该主机发行版的运维规范将内核参数设为至少 `262144`。修改系统配置需要主机管理权限，执行后读取回值并检查 Elasticsearch 健康状态。示例检查命令如下：

```sh
sysctl vm.max_map_count
```

持久化方式与重启操作因 Linux 发行版和主机策略而异，应由该主机的配置管理流程处理。

## Docker Compose 操作

读取 Compose 服务和脚本后，在部署目录执行。这里的启动、卸载脚本可能影响容器和数据卷，使用前应查看其具体命令和卷配置，并按目标环境的变更流程执行。本文不建议直接执行卸载或清理操作。

Docker 命令补全属于可选的本机 shell 设置，与 LEX 服务启动无关。
