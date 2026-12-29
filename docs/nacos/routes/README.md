# LEX 动态网关路由

路由 JSON 由 Nacos 配置加载，具体 Data ID 和环境内容以 `routes/` 下当前配置文件及 `deploy/nacos_import.py` 为准。路由 `uri` 使用 Nacos 服务发现名称，例如 `lb://trade-activity`。添加或调整路由前应核对服务是否实际注册、路径是否由对应服务提供，并在目标环境回读配置、检查网关日志及接口结果。

## 路由格式

```json
{
  "id": "trade-example-route",
  "order": 0,
  "predicates": [{"name": "Path", "args": {"pattern": "/trade-example/**"}}],
  "filters": [],
  "uri": "lb://trade-example"
}
```

普通服务路由通常不设置额外过滤器。当前 `im-manager` 路由使用 `PreserveHostHeader`，以保留站点域名供访客租户和品牌识别。只有实现确实需要时才添加过滤器，并通过集成测试验证路径和 Host 行为。

仓库网关的 `RequestFilter` 会剥离 `/trade-example` 等服务前缀。因此不要再对同一路由添加 `StripPrefix=1`，否则会二次移除路径段并造成后端 404。该规则源于当前实现，代码变更后应同步检查过滤器和本说明。
