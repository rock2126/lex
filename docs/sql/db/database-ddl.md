# LEX 数据库字段参考

以下各节列出 `bladex` 的常用业务表和平台表。字段顺序、类型和可空性来自 [v16 结构清单](../../../deploy/database/baseline/manifest.json)。完整索引、默认值、视图及触发器见[基线 DDL](../../../deploy/database/baseline/10-schema.sql)。本文不列出种子数据或运行环境的值。

新库直接使用[当前基线](../../../deploy/database/README.md#当前基线内容)初始化。使用已有库时，先核对实际结构。

## 查表入口

| 范围 | 数据表 |
| --- | --- |
| 客户与账户 | [`crm_client`](#crm_client)、[`crm_client_group`](#crm_client_group)、[`trade_account`](#trade_account)、[`trade_account_group`](#trade_account_group)、[`trade_account_group_symbols`](#trade_account_group_symbols) |
| 交易与资金 | [`trade_orders`](#trade_orders)、[`trade_bag_order`](#trade_bag_order)、[`trade_records`](#trade_records)、[`trade_money_records`](#trade_money_records)、[`trade_payment_posting`](#trade_payment_posting)、[`trade_inventory_fee_settlement`](#trade_inventory_fee_settlement) |
| LP 对冲 | [`trade_hedge_fill`](#trade_hedge_fill)、[`trade_hedge_lot`](#trade_hedge_lot)、[`trade_hedge_allocation`](#trade_hedge_allocation)、[`trade_hedge_leg`](#trade_hedge_leg)、[`trade_lp_report_delivery`](#trade_lp_report_delivery) |
| 报价与历史 | [`market_quote_provider`](#market_quote_provider)、[`market_quote_source`](#market_quote_source)、[`market_quote_source_sub_alias`](#market_quote_source_sub_alias)、[`market_symbol`](#market_symbol)、[`market_symbol_price`](#market_symbol_price)、[`market_symbol_kline`](#market_symbol_kline)、[`trade_symbols`](#trade_symbols)、[`trade_symbol_conf`](#trade_symbol_conf) |
| 支付 | [`payment_channel_config`](#payment_channel_config)、[`payment_deposit_order`](#payment_deposit_order)、[`payment_withdrawal_order`](#payment_withdrawal_order)、[`payment_callback_log`](#payment_callback_log)、[`payment_recharge_address`](#payment_recharge_address) |
| 跟单与返佣 | [`follow_lead`](#follow_lead)、[`follow_follower`](#follow_follower)、[`follow_follower_orders`](#follow_follower_orders)、[`agent_trade_records`](#agent_trade_records)、[`agent_commission_records`](#agent_commission_records)、[`agent_withdrawal_record`](#agent_withdrawal_record) |
| 客服 | [`im_session`](#im_session)、[`im_message`](#im_message)、[`im_queue_agent`](#im_queue_agent)、[`im_faq`](#im_faq)、[`im_work`](#im_work) |
| 平台管理 | [`blade_attach`](#blade_attach)、[`blade_client`](#blade_client)、[`blade_code`](#blade_code)、[`blade_datasource`](#blade_datasource)、[`blade_dept`](#blade_dept)、[`blade_dict`](#blade_dict)、[`blade_dict_biz`](#blade_dict_biz)、[`blade_log_api`](#blade_log_api)、[`blade_log_error`](#blade_log_error)、[`blade_log_usual`](#blade_log_usual)、[`blade_menu`](#blade_menu)、[`blade_model`](#blade_model)、[`blade_model_prototype`](#blade_model_prototype)、[`blade_notice`](#blade_notice)、[`blade_oss`](#blade_oss)、[`blade_param`](#blade_param)、[`blade_post`](#blade_post)、[`blade_process_leave`](#blade_process_leave)、[`blade_region`](#blade_region)、[`blade_report_file`](#blade_report_file)、[`blade_role`](#blade_role)、[`blade_role_menu`](#blade_role_menu)、[`blade_role_scope`](#blade_role_scope)、[`blade_scope_api`](#blade_scope_api)、[`blade_scope_data`](#blade_scope_data)、[`blade_sms`](#blade_sms)、[`blade_tenant`](#blade_tenant)、[`blade_top_menu`](#blade_top_menu)、[`blade_top_menu_setting`](#blade_top_menu_setting)、[`blade_user`](#blade_user)、[`blade_user_dept`](#blade_user_dept)、[`blade_user_oauth`](#blade_user_oauth)、[`blade_user_web`](#blade_user_web)、[`blade_user_app`](#blade_user_app)、[`blade_user_other`](#blade_user_other) |
| 客户与交易配置 | [`crm_client_closure`](#crm_client_closure)、[`trade_quote_sync_task`](#trade_quote_sync_task)、[`trade_quote_sync_log`](#trade_quote_sync_log)、[`trade_weekly_schedule`](#trade_weekly_schedule)、[`trade_hot_symbol`](#trade_hot_symbol)、[`blade_email_template`](#blade_email_template) |

## 客户与账户

### crm_client

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `client_group_id` | `bigint` | 否 |  | 客户组ID |
| `country` | `varchar(255)` | 是 |  | 国家 |
| `address` | `varchar(512)` | 是 |  | 地址 |
| `identification_type` | `varchar(32)` | 是 |  | 证件类型 |
| `identification_code` | `varchar(64)` | 是 |  | 证件类型 |
| `last_name` | `varchar(64)` | 是 |  | 姓(姓氏) |
| `first_name` | `varchar(64)` | 是 |  | 名(名字) |
| `is_bankcard_bind` | `int` | 是 |  | 是否绑定银行卡 |
| `is_base_auth` | `int` | 是 |  | 是否基础认证 |
| `is_kyc_auth` | `int` | 是 |  | 是否KYC认证 |
| `kyc_auth_id` | `bigint` | 是 |  | KYC身份认证ID |
| `remark` | `varchar(255)` | 是 |  | 备注 |
| `biz_token` | `varchar(256)` | 是 |  | bizToken |
| `tags` | `json` | 是 |  | Manual CRM labels |
| `registration_source` | `varchar(24)` | 否 |  |  |
| `client_type` | `varchar(16)` | 否 |  |  |
| `preferred_contact` | `varchar(16)` | 是 |  |  |
| `wechat` | `varchar(64)` | 是 |  |  |

### crm_client_group

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `group_name` | `varchar(255)` | 否 |  | 组名称 |
| `code` | `varchar(32)` | 否 |  | 识别码 |
| `account_group_id` | `varchar(1024)` | 是 |  | 账户组ID |
| `kyc_auth` | `varchar(32)` | 否 |  | KYC认证 |
| `register_way` | `varchar(32)` | 否 |  | 注册方式 |
| `pay_way` | `varchar(255)` | 否 |  | 支付方式 |
| `withdrawal_way` | `varchar(255)` | 是 |  | 出金方式 |
| `withdrawal_limit_count` | `int` | 是 |  | 出金申请次数 |
| `withdrawal_limit_money` | `decimal(24,8)` | 是 |  | 出金金额（累计） |
| `withdrawal_limit_cycle` | `int` | 是 |  | 出金判断周期 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `create_user` | `bigint` | 是 |  | 创建用户 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `timestamp` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 更新用户 |
| `update_time` | `timestamp` | 是 |  | 更新时间 |
| `is_deleted` | `int` | 否 |  | 是否删除 |

### trade_account

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 账号UID |
| `client_id` | `bigint` | 否 |  | 客户ID |
| `account_group_id` | `bigint` | 否 |  | 账户组ID |
| `name` | `varchar(255)` | 否 |  | 名称 |
| `money` | `decimal(24,8)` | 否 |  | 余额 |
| `currency_unit` | `varchar(32)` | 否 |  | 货币单位 |
| `margin` | `decimal(24,8)` | 否 |  | 保证金 |
| `isolated_margin` | `decimal(24,8)` | 否 |  | 逐仓保证金 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `is_trade` | `int` | 否 |  | 启用交易 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `last_visited_time` | `timestamp` | 否 |  | 最近访问 |
| `create_time` | `timestamp` | 否 |  | 创建时间 |
| `is_deleted` | `int` | 否 |  | 是否删除 |

### trade_account_group

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `group_code` | `varchar(64)` | 否 |  | 组别 |
| `group_name` | `varchar(128)` | 否 |  | 组名称 |
| `currency_unit` | `varchar(32)` | 是 |  | 货币单位 |
| `currency_decimal` | `int` | 是 |  | 货币小数位 |
| `fund_transfer` | `varchar(32)` | 是 |  | 资金划转 |
| `order_mode` | `varchar(32)` | 是 |  | 订单模式 |
| `default_deposit` | `decimal(24,8)` | 是 |  | 默认入金 |
| `usable_history` | `int` | 是 |  | 可用历史 |
| `usable_advance_charge` | `varchar(32)` | 是 |  | 可用预付款 |
| `add_advance_charge` | `int` | 是 |  | 追加预付款比例 |
| `compel_close_ratio` | `int` | 是 |  | 强制平仓比例 |
| `enable_connect` | `int` | 是 |  | 启用链接 |
| `enable_trade` | `int` | 是 |  | 启用交易 |
| `enable_isolated` | `int` | 是 |  | 启用逐仓 |
| `enable_qphbcfjy` | `int` | 是 |  | 强平后补偿后结余 |
| `is_simulate` | `int` | 否 |  | 是否模拟 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `synopsis` | `varchar(1024)` | 是 |  | 简介 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `is_deleted` | `int` | 否 |  | 是否删除 |
| `book_type` | `varchar(1)` | 是 |  | A/B-Book 类型: B=内部成交 A=飞单对冲 |
| `hedge_source_code` | `varchar(32)` | 是 |  | 对冲接入代码 |

### trade_account_group_symbols

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `account_group_id` | `bigint` | 否 |  | 关联交易账户组 |
| `symbols` | `varchar(255)` | 是 |  | 交易品种 |
| `symbol_conf_id` | `bigint` | 是 |  | 关联交易品种配置 |
| `is_default` | `int` | 否 |  | 是否默认配置 |
| `sort` | `int` | 是 |  | 排序 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `is_deleted` | `tinyint` | 是 |  | 是否删除 |

## 交易与资金

### trade_orders

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 订单ID |
| `trade_account_id` | `bigint` | 否 |  | 交易账户ID |
| `bag_order_ids` | `varchar(512)` | 是 |  | 持仓ID |
| `execute_order_id` | `bigint` | 是 |  | 执行订单ID |
| `symbol` | `varchar(32)` | 否 |  | 交易品种 |
| `mode` | `varchar(32)` | 否 |  | 订单模式 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `buy_sell` | `varchar(32)` | 否 |  | 订单方向 |
| `type` | `varchar(32)` | 否 |  | 订单类型 |
| `margin_type` | `varchar(32)` | 否 |  | 保证金类型 |
| `order_margin` | `decimal(24,8)` | 是 |  | 订单保证金 |
| `order_volume` | `decimal(24,8)` | 否 |  | 订单数量 |
| `trading_volume` | `decimal(24,8)` | 是 |  | 成交量 |
| `trade_amount` | `decimal(24,8)` | 是 |  | 交易额 |
| `take_profit` | `decimal(24,8)` | 是 |  | 止盈 |
| `stop_loss` | `decimal(24,8)` | 是 |  | 止损 |
| `leverage_multiple` | `int` | 是 |  | 杠杆倍数 |
| `trade_price` | `decimal(24,8)` | 是 |  | 成交价格 |
| `limit_price` | `decimal(24,8)` | 是 |  | 限价价格 |
| `handling_fees` | `decimal(24,8)` | 是 |  | 手续费 |
| `profit` | `decimal(24,8)` | 是 |  | 盈亏 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `in_out` | `varchar(32)` | 是 |  | 成交方向 |
| `expiration_time` | `timestamp` | 是 |  | 过期时间 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `conf` | `varchar(4096)` | 是 |  | 配置 |
| `create_reason` | `varchar(32)` | 是 |  | 创建原因 |
| `operator_id` | `bigint` | 是 |  | 操作人ID |
| `create_time` | `timestamp` | 否 |  | 创建时间 |
| `update_time` | `timestamp` | 是 |  | 更新时间 |
| `finish_time` | `timestamp` | 是 |  | 完成时间 |
| `lp_order_id` | `varchar(64)` | 是 |  | LP 分配订单 ID（FIX Tag 37） |
| `lp_name` | `varchar(32)` | 是 |  | LP 名称（如 ONEZERO） |
| `hedge_status` | `tinyint` | 是 |  | 对冲状态: 0=未对冲 1=已发送 2=成交 3=拒绝 4=部分成交 |
| `lp_exec_price` | `decimal(20,6)` | 是 |  | LP 成交价格（FIX Tag 31） |
| `lp_response` | `text` | 是 |  | LP 原始回报 JSON |
| `request_price` | `decimal(26,10)` | 是 |  | 市价单提交时客户端报价，仅供展示 |

### trade_bag_order

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 订单号 |
| `trade_account_id` | `bigint` | 否 |  | 交易账户ID |
| `account_group_id` | `bigint` | 是 |  | 账户组ID |
| `symbol` | `varchar(64)` | 否 |  | 交易品种 |
| `mode` | `varchar(32)` | 否 |  | 订单模式 |
| `buy_sell` | `varchar(32)` | 否 |  | 订单方向 |
| `margin_type` | `varchar(32)` | 否 |  | 保证金类型 |
| `order_margin` | `decimal(24,8)` | 是 |  | 订单保证金 |
| `order_base_margin` | `decimal(24,8)` | 是 |  | 基础保证金 |
| `margin_exchange_rate` | `varchar(255)` | 是 |  | 保证金汇率 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `exchange_rate` | `varchar(255)` | 是 |  | 汇率 |
| `order_volume` | `decimal(24,8)` | 否 |  | 订单数量 |
| `trade_amount` | `decimal(24,8)` | 是 |  | 交易额 |
| `start_price` | `decimal(24,8)` | 否 |  | 开仓价格 |
| `close_price` | `decimal(24,8)` | 是 |  | 平仓价格 |
| `take_profit` | `decimal(24,8)` | 是 |  | 止盈 |
| `stop_loss` | `decimal(24,8)` | 是 |  | 止损 |
| `leverage_multiple` | `int` | 是 |  | 杠杆倍数 |
| `handling_fees` | `decimal(24,8)` | 是 |  | 手续费 |
| `interest_fees` | `decimal(24,8)` | 是 |  | 库存费 |
| `profit` | `decimal(24,8)` | 是 |  | 盈亏 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `conf` | `varchar(4096)` | 是 |  | 配置 |
| `create_time` | `timestamp` | 否 |  | 创建时间 |
| `update_time` | `timestamp` | 是 |  | 更新时间 |
| `finish_time` | `timestamp` | 是 |  | 完成时间 |
| `paid_handling_fees` | `decimal(24,8)` | 否 |  | Already debited opening commission remaining on position |

### trade_records

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 订单ID |
| `trade_account_id` | `bigint` | 否 |  | 交易账户ID |
| `order_id` | `bigint` | 否 |  | 订单ID |
| `bag_order_id` | `bigint` | 否 |  | 持仓订单ID |
| `symbol` | `varchar(32)` | 否 |  | 交易品种 |
| `mode` | `varchar(32)` | 是 |  | 订单模式 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `buy_sell` | `varchar(32)` | 否 |  | 订单方向 |
| `trading_volume` | `decimal(24,8)` | 否 |  | 成交量 |
| `trade_amount` | `decimal(24,8)` | 是 |  | 交易额 |
| `start_price` | `decimal(24,8)` | 是 |  | 开仓价格 |
| `trade_price` | `decimal(24,8)` | 是 |  | 成交价格 |
| `price_value_id` | `varchar(128)` | 是 |  | 价格id |
| `in_out` | `varchar(32)` | 否 |  | 成交方向 |
| `leverage_multiple` | `int` | 是 |  | 杠杆倍数 |
| `profit` | `decimal(24,8)` | 是 |  | 盈亏 |
| `exchange_rate` | `varchar(255)` | 是 |  | 汇率 |
| `handling_fees` | `decimal(24,8)` | 是 |  | 手续费 |
| `interest_fees` | `decimal(24,8)` | 是 |  | 库存费 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `create_time` | `timestamp` | 否 |  | 创建时间 |

### trade_money_records

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `account_id` | `bigint` | 否 |  | 账户ID |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `type` | `varchar(32)` | 否 |  | 类型 |
| `money` | `decimal(24,8)` | 否 |  | 金额 |
| `new_balance` | `decimal(24,8)` | 否 |  | 新余额 |
| `order_no` | `varchar(255)` | 是 |  | 订单号 |
| `old_balance` | `decimal(24,8)` | 否 |  | 旧余额 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `operation_user` | `varchar(255)` | 是 |  | 操作人 |
| `create_time` | `timestamp` | 否 |  | 创建时间 |

### trade_payment_posting

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `order_no` | `varchar(128)` | 否 | 是 |  |
| `operation_type` | `varchar(16)` | 否 | 是 |  |
| `account_id` | `bigint` | 否 |  |  |
| `amount` | `decimal(24,8)` | 否 |  |  |
| `completed` | `tinyint` | 否 |  |  |
| `create_time` | `timestamp` | 否 |  |  |

### trade_inventory_fee_settlement

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `bag_order_id` | `bigint` | 否 | 是 |  |
| `settlement_date` | `date` | 否 | 是 |  |
| `currency` | `varchar(32)` | 否 |  |  |
| `native_fees` | `decimal(24,8)` | 否 |  |  |
| `usd_fees` | `decimal(24,8)` | 否 |  |  |
| `created_at` | `timestamp(3)` | 否 |  |  |

## LP 对冲

### trade_hedge_fill

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `fill_id` | `bigint` | 否 | 是 |  |
| `position_id` | `bigint` | 否 |  |  |
| `order_id` | `bigint` | 否 |  |  |

### trade_hedge_lot

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `fill_id` | `bigint` | 否 | 是 |  |
| `position_id` | `bigint` | 否 |  |  |
| `open_side` | `varchar(4)` | 否 |  |  |
| `source_code` | `varchar(100)` | 是 |  |  |
| `contract_size` | `int` | 是 |  |  |
| `lots` | `decimal(30,10)` | 否 |  |  |
| `closed_internal` | `decimal(30,10)` | 否 |  |  |

### trade_hedge_allocation

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `lot_id` | `bigint` | 否 | 是 |  |
| `close_fill_id` | `bigint` | 否 | 是 |  |
| `close_order_id` | `bigint` | 否 |  |  |
| `lots` | `decimal(30,10)` | 否 |  |  |
| `price` | `decimal(30,10)` | 否 |  |  |

### trade_hedge_leg

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 |  |
| `lot_id` | `bigint` | 否 |  |  |
| `fill_id` | `bigint` | 否 |  |  |
| `order_id` | `bigint` | 否 |  |  |
| `opening` | `tinyint` | 否 |  |  |
| `symbol` | `varchar(64)` | 否 |  |  |
| `side` | `varchar(4)` | 否 |  |  |
| `source_code` | `varchar(100)` | 否 |  |  |
| `contract_size` | `int` | 是 |  |  |
| `price` | `decimal(30,10)` | 否 |  |  |
| `lots` | `decimal(30,10)` | 否 |  |  |
| `filled` | `decimal(30,10)` | 否 |  |  |
| `state` | `tinyint` | 否 |  |  |
| `lp_order_id` | `varchar(64)` | 是 |  |  |
| `exec_price` | `decimal(30,10)` | 是 |  |  |
| `raw_report` | `text` | 是 |  |  |

### trade_lp_report_delivery

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 |  |
| `dedupe_key` | `char(64)` | 否 |  |  |
| `stream_key` | `varchar(320)` | 否 |  |  |
| `order_id` | `bigint` | 是 |  |  |
| `lp_order_id` | `varchar(128)` | 是 |  |  |
| `cl_ord_id` | `varchar(128)` | 是 |  |  |
| `exec_price` | `decimal(30,10)` | 是 |  |  |
| `lp_status` | `int` | 否 |  |  |
| `reject_reason` | `varchar(1024)` | 是 |  |  |
| `raw_report` | `text` | 是 |  |  |
| `quote_source_code` | `varchar(100)` | 是 |  |  |
| `cumulative_qty` | `decimal(30,10)` | 是 |  |  |
| `base_units` | `tinyint` | 否 |  |  |
| `state` | `tinyint` | 否 |  |  |
| `attempts` | `int` | 否 |  |  |
| `next_attempt_at` | `datetime(6)` | 否 |  |  |
| `locked_by` | `varchar(128)` | 是 |  |  |
| `locked_until` | `datetime(6)` | 是 |  |  |
| `last_error` | `varchar(512)` | 是 |  |  |
| `created_at` | `datetime(6)` | 否 |  |  |
| `updated_at` | `datetime(6)` | 否 |  |  |

## 报价与历史

### market_quote_provider

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `name` | `varchar(255)` | 否 |  | 行情源名称 |
| `code` | `varchar(64)` | 否 |  | 行情源代码 |
| `img_url` | `varchar(255)` | 是 |  | 图标 |
| `sync_symbol_url` | `varchar(255)` | 是 |  | 同步品种数据URL |
| `sync_kline_url` | `varchar(255)` | 是 |  | 同步K线数据URL |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `create_time` | `timestamp` | 否 |  | 创建时间 |

### market_quote_source

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `name` | `varchar(255)` | 否 |  | 行情源名称 |
| `code` | `varchar(64)` | 否 |  | 行情源代码 |
| `quote_source_type` | `varchar(64)` | 否 |  | 行情源类型 |
| `connect_status` | `varchar(32)` | 是 |  | 连接状态 |
| `symbols` | `varchar(255)` | 是 |  | 应用品种 |
| `last_connect_time` | `timestamp` | 是 |  | 上次连接时间 |
| `sort` | `int` | 是 |  | 优先级排序 |
| `conf_info` | `varchar(1024)` | 是 |  | 配置信息 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `is_deleted` | `tinyint` | 否 |  | deleted flag |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `symbol_source` | `varchar(64)` | 是 |  | symbol source |
| `create_time` | `timestamp` | 否 |  | 创建时间 |

### market_quote_source_sub_alias

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `quote_source_id` | `bigint` | 否 |  | 行情源ID |
| `subscribe` | `varchar(64)` | 否 |  | 订阅symbol |
| `alias` | `varchar(64)` | 否 |  | 别名 |
| `create_time` | `timestamp` | 否 |  | 创建时间 |

### market_symbol

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `quote_source_code` | `varchar(64)` | 否 |  | 行情源代码 |
| `symbol` | `varchar(64)` | 否 |  | 品种代码 |
| `name` | `varchar(64)` | 否 |  | 品种名称 |
| `base_currency` | `varchar(32)` | 是 |  | 基础货币 |
| `quote_currency` | `varchar(32)` | 是 |  | 报价货币 |
| `price_precision` | `int` | 否 |  | 价格精度 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `create_time` | `timestamp` | 否 |  | 创建时间 |
| `update_time` | `timestamp` | 否 |  | 更新时间 |

### market_symbol_price

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `quote_source_code` | `varchar(64)` | 否 |  | 行情源代码 |
| `symbol` | `varchar(64)` | 否 |  | 交易品种 |
| `buy` | `decimal(24,8)` | 是 |  | 买一价 |
| `buy_size` | `decimal(24,8)` | 是 |  | 买一量 |
| `sell` | `decimal(24,8)` | 是 |  | 卖一价 |
| `sell_size` | `decimal(24,8)` | 是 |  | 卖一量 |
| `is_clear` | `int` | 否 |  | 是否定期清理 |

### market_symbol_kline

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `symbol` | `varchar(64)` | 否 |  | 交易品种 |
| `kline_time` | `bigint` | 否 |  | K线时间 |
| `kline_type` | `varchar(32)` | 否 |  | K线类型 |
| `open` | `decimal(24,8)` | 是 |  | 本阶段开盘价 |
| `high` | `decimal(24,8)` | 是 |  | 本阶段最高价 |
| `low` | `decimal(24,8)` | 是 |  | 本阶段最低价 |
| `close` | `decimal(24,8)` | 是 |  | 本阶段收盘价 |
| `history_source_identity` | `char(64)` | 是 |  |  |
| `history_covered_until` | `bigint` | 是 |  | 派生柱已确认的来源范围右边界，UTC毫秒 |
| `first_tick_ms` | `bigint` | 是 |  |  |
| `last_tick_ms` | `bigint` | 是 |  |  |
| `local_derived` | `tinyint` | 否 |  |  |

### trade_symbols

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `symbol` | `varchar(64)` | 否 |  | 品种名称 |
| `alias` | `varchar(128)` | 是 |  | 别名 |
| `symbol_group_id` | `bigint` | 是 |  | 品种组ID |
| `symbol_conf_id` | `bigint` | 是 |  | 配置ID |
| `sub_symbol` | `varchar(64)` | 是 |  | 子品种 |
| `quote_source_code` | `varchar(64)` | 是 |  | 行情源代码 |
| `quote_source_symbol` | `varchar(64)` | 是 |  | 行情源品种名称 |
| `symbol_decimal` | `int` | 是 |  | 品种小数位 |
| `classify` | `varchar(32)` | 否 |  | 分类 |
| `img_url` | `varchar(255)` | 是 |  | 图标 |
| `status` | `varchar(32)` | 否 |  | 状态 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `is_deleted` | `int` | 否 |  | 是否删除 |
| `book_type` | `varchar(20)` | 是 |  | Book类型 A_BOOK/B_BOOK（null=继承账户组） |
| `hedge_source_code` | `varchar(100)` | 是 |  | 对冲接入代码 |
| `sort_num` | `int` | 是 |  |  |

### trade_symbol_conf

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `depth_of_market` | `int` | 是 |  | 常规-市场深度 |
| `spread_conf` | `varchar(512)` | 是 |  | 常规-点差配置（JSON） |
| `base_currency` | `varchar(32)` | 是 |  | 货币-基础货币 |
| `base_currency_decimal` | `int` | 是 |  | 货币-基础货币小数位 |
| `profit_currency` | `varchar(32)` | 是 |  | 货币-盈利货币 |
| `profit_currency_decimal` | `int` | 是 |  | 货币-盈利货币小数位 |
| `prepayment_currency` | `varchar(32)` | 是 |  | 货币-预付款货币 |
| `prepayment_currency_decimal` | `int` | 是 |  | 货币-预付款货币小数位 |
| `contract_size` | `int` | 是 |  | 交易-合约大小 |
| `calculation_type` | `varchar(32)` | 是 |  | 交易-计算类型 |
| `quotation_size` | `decimal(24,8)` | 是 |  | 交易-报价大小 |
| `trade_license` | `varchar(32)` | 是 |  | 交易-交易许可 |
| `order_type` | `varchar(255)` | 是 |  | 交易-订单类型 |
| `gtc` | `varchar(32)` | 是 |  | 交易-GTC |
| `limit_stop_level` | `int` | 是 |  | 交易-限价和停损级别 |
| `quotation_delay` | `int` | 是 |  | 交易-最高报价延迟 |
| `min_trade` | `decimal(24,8)` | 是 |  | 交易量-最小单量 |
| `max_trade` | `decimal(24,8)` | 是 |  | 交易量-最大单量 |
| `trade_step` | `decimal(24,8)` | 是 |  | 交易量-步长 |
| `trade_limit` | `decimal(24,8)` | 是 |  | 交易量-限制 |
| `nominal_value` | `decimal(24,8)` | 是 |  | 交易量-最大名义价值 |
| `prepayment_conf` | `varchar(1024)` | 是 |  | 预付款配置（JSON） |
| `enable_holding_cost` | `int` | 是 |  | 启用库存费 |
| `holding_cost_conf` | `varchar(2048)` | 是 |  | 库存费配置（JSON） |
| `trade_time_conf` | `varchar(2048)` | 是 |  | 交易时间（JSON） |
| `quotation_conf` | `varchar(2048)` | 是 |  | 报价配置（JSON） |
| `transaction_fee_conf` | `varchar(2048)` | 是 |  | 手续费配置（JSON） |

## 支付

### payment_channel_config

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `funds_type` | `int` | 是 |  | 资金类型(1入金2出金) |
| `exchange_rate_id` | `bigint` | 是 |  | 平台汇率ID |
| `channel_no_value` | `varchar(255)` | 是 |  | 支付通号编号值，用于和渠道接口交互参数 |
| `channel_reveal_name` | `varchar(255)` | 是 |  |  |
| `channel_no` | `varchar(128)` | 是 |  | 支付通道编号 |
| `payment_type` | `int` | 是 |  | 1为OTC支付，2为链支付 |
| `channel_type` | `varchar(255)` | 是 |  |  |
| `channel_name` | `varchar(128)` | 否 |  | 渠道名称 |
| `collection_type` | `int` | 是 |  | 收款类型（1表示充提币模式，2表示订单模式） |
| `symbol` | `varchar(100)` | 否 |  | 出入金币种 |
| `base_currency` | `varchar(64)` | 否 |  | 基准货币 |
| `channel_sort` | `smallint` | 是 |  | 渠道排序 |
| `user_single_least_fee` | `decimal(20,6)` | 是 |  | 客户单笔最低手续费 |
| `user_single_fixed_fee` | `decimal(20,6)` | 是 |  | 客户单笔固定费用 |
| `user_trade_percentage_fee` | `decimal(20,6)` | 是 |  | 客户交易百分比手续费 |
| `user_exchange_difference_percentage` | `decimal(20,2)` | 是 |  | 汇差百分比 |
| `channel_single_fixed_fee` | `decimal(20,6)` | 是 |  | 渠道单笔固定手续费 |
| `channel_trade_percentage_fee` | `decimal(20,6)` | 是 |  | 渠道交易百分比手续费 |
| `channel_single_least_fee` | `decimal(20,6)` | 是 |  | 渠道交易单笔最低手续费 |
| `channel_settlement_currency` | `varchar(20)` | 是 |  | 渠道结算货币(基准） |
| `channel_exchange_rate` | `decimal(20,4)` | 是 |  | 渠道汇率 |
| `single_amount_min` | `decimal(24,8)` | 是 |  | 单笔入金限制起始金额 |
| `single_amount_max` | `decimal(24,8)` | 是 |  | 单笔入金限制最大金额 |
| `status` | `int` | 否 |  | 开关状态，1打开，0关闭 |
| `notice` | `varchar(500)` | 是 |  | 出入金须知 |
| `explanation` | `varchar(500)` | 是 |  | 出入金说明 |
| `channel_menchant_no` | `varchar(255)` | 是 |  | 商户号 |
| `channel_api_key` | `varchar(255)` | 是 |  | 商户秘钥 |
| `channel_api_url` | `varchar(255)` | 是 |  | 渠道网关URL |
| `channel_icon` | `varchar(500)` | 是 |  | 渠道图标 |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `create_time` | `timestamp` | 是 |  | 创建时间 |
| `update_time` | `timestamp` | 否 |  | 更新时间 |
| `is_deleted` | `int` | 否 |  | 是否删除 |
| `channel_token_id` | `varchar(255)` | 是 |  | Cregis Token ID from project coins API; payout currency is chain_id@token_id |

### payment_deposit_order

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `order_no` | `varchar(255)` | 是 |  | 订单编号 |
| `channel_order_no` | `varchar(128)` | 是 |  | 渠头订单编号 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `account` | `varchar(128)` | 是 |  | 客户账户 |
| `trade_account_id` | `bigint` | 是 |  | 交易账户ID |
| `group_code` | `varchar(128)` | 是 |  | 账户组code |
| `group_name` | `varchar(255)` | 是 |  | 交易账户组名称 |
| `symbol` | `varchar(255)` | 是 |  | 交易品种 |
| `user_name` | `varchar(255)` | 是 |  |  |
| `bank_name` | `varchar(255)` | 是 |  |  |
| `base_currency` | `varchar(255)` | 是 |  | 基准货币单位 |
| `address` | `varchar(255)` | 是 |  | 充值地址 |
| `channel_no` | `varchar(255)` | 是 |  | 支付通道编号 |
| `channel_name` | `varchar(255)` | 是 |  |  |
| `channel_no_value` | `varchar(255)` | 是 |  | 支付通道字典值 |
| `qr_code` | `text` | 是 |  | 充值二维码地址 |
| `handling_fee` | `decimal(20,8)` | 是 |  | 手续费法币 |
| `base_handling_fee` | `decimal(20,8)` | 是 |  | 手续费（基准货币） |
| `channel_id` | `bigint` | 是 |  | 渠道ID |
| `payment_type` | `int` | 是 |  |  |
| `channel_type` | `varchar(20)` | 是 |  | 支付渠道类型（Apay,Cpay) |
| `base_order_amount` | `decimal(20,8)` | 是 |  | 出金金额，基谁货币单位 |
| `channel_handling_fee` | `decimal(20,8)` | 是 |  |  |
| `order_amount` | `decimal(24,8)` | 是 |  | 订单金额（出金法币） |
| `exchange_difference_percentage` | `decimal(20,8)` | 是 |  | 汇差收取百分比 |
| `exchange_difference_fee` | `decimal(24,8)` | 是 |  | 汇差收费费用 |
| `base_receipt_amount` | `decimal(24,8)` | 是 |  |  |
| `receipt_amount` | `decimal(24,8)` | 是 |  | 到账金额 |
| `exchange_rate` | `decimal(20,8)` | 是 |  | 平台汇率 |
| `channel_account_amount` | `decimal(24,8)` | 是 |  | 渠道入账金额 |
| `channel_settlement_currency` | `varchar(255)` | 是 |  | 渠道结算货币基准 |
| `user_single_least_fee` | `decimal(20,6)` | 是 |  |  |
| `user_single_fixed_fee` | `decimal(20,6)` | 是 |  |  |
| `user_trade_percentage_fee` | `decimal(20,6)` | 是 |  |  |
| `channel_single_least_fee` | `decimal(10,0)` | 是 |  |  |
| `channel_single_fixed_fee` | `decimal(20,8)` | 是 |  |  |
| `channel_trade_percentage_fee` | `decimal(20,8)` | 是 |  |  |
| `certificate_url` | `varchar(500)` | 是 |  |  |
| `certificate_status` | `int` | 是 |  |  |
| `channel_exchange_rate` | `decimal(20,8)` | 是 |  | 渠道结算汇率 |
| `txid` | `varchar(255)` | 是 |  | 交易哈希 |
| `balance` | `decimal(24,8)` | 是 |  | 入金后余额 |
| `release_status` | `int` | 是 |  | 1占用，2释放 |
| `status` | `int` | 是 |  | 订单状态（1待支付 2支付成功3支付失败） |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `receipt_time` | `timestamp` | 是 |  | 到账时间 |
| `create_time` | `timestamp` | 是 |  | 创建时间 |
| `update_time` | `timestamp` | 是 |  | 更新时间 |
| `is_deleted` | `int` | 是 |  | 是否删除 |
| `channel_reveal_name` | `varchar(255)` | 是 |  |  |

### payment_withdrawal_order

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `order_no` | `varchar(64)` | 是 |  | 订单编号 |
| `channel_order_no` | `varchar(128)` | 是 |  | 渠道订单编号 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `trade_account_id` | `bigint` | 是 |  | 交易账户ID |
| `account` | `varchar(128)` | 是 |  | 客户账户 |
| `channel_no_value` | `varchar(255)` | 是 |  |  |
| `channel_no` | `varchar(255)` | 是 |  |  |
| `group_code` | `varchar(128)` | 是 |  | 账户组code |
| `group_name` | `varchar(128)` | 是 |  | 账号组名称 |
| `symbol` | `varchar(255)` | 是 |  | 交易品种 |
| `base_currency` | `varchar(255)` | 是 |  | 基准货币单位 |
| `channel_type` | `varchar(20)` | 是 |  | 支付渠道类型（Apay,Cpay) |
| `channel_name` | `varchar(255)` | 是 |  |  |
| `channel_id` | `bigint` | 是 |  | 渠道ID |
| `handling_fee` | `decimal(24,8)` | 是 |  | 手续费法币 |
| `base_handling_fee` | `decimal(24,8)` | 是 |  | 平台手续费基准货币 |
| `base_order_amount` | `decimal(24,8)` | 是 |  | 订单金额基准货币 |
| `order_amount` | `decimal(24,8)` | 是 |  | 订单金额法币 |
| `base_receipt_amount` | `decimal(24,8)` | 是 |  | 实际到账金额，基准货币 |
| `receipt_amount` | `decimal(24,8)` | 是 |  | 到账金额法币 |
| `channel_base_handling_fee` | `decimal(24,8)` | 是 |  |  |
| `exchange_difference_percentage` | `decimal(20,8)` | 是 |  | 汇率收取百分比 |
| `exchange_difference_fee` | `decimal(20,8)` | 是 |  | 汇差收费基准货币 |
| `payment_type` | `int` | 是 |  |  |
| `bank_name` | `varchar(255)` | 是 |  |  |
| `user_name` | `varchar(255)` | 是 |  |  |
| `channel_exchange_rate` | `decimal(20,8)` | 是 |  | 渠道汇率 |
| `exchange_rate` | `decimal(20,8)` | 是 |  | 兑换汇率 |
| `txid` | `varchar(255)` | 是 |  | 交易哈希 |
| `address` | `varchar(200)` | 是 |  | 转账地址 |
| `balance` | `decimal(24,8)` | 是 |  | 出金后余额 |
| `approver` | `varchar(200)` | 是 |  | 审批人 |
| `approver_time` | `timestamp` | 是 |  | 审批时间 |
| `status` | `int` | 是 |  | 订单状态（0待审核，1审核通过 2拒绝 3已到账 4失败） |
| `remark` | `varchar(1024)` | 是 |  | 备注 |
| `receipt_time` | `timestamp` | 是 |  | 到账时间 |
| `create_time` | `timestamp` | 是 |  | 创建时间 |
| `update_time` | `timestamp` | 是 |  | 更新时间 |
| `is_deleted` | `int` | 是 |  | 是否删除 |
| `funds_status` | `tinyint` | 否 |  | 0扣款待核对，1扣款已确认 |

### payment_callback_log

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `callback_type` | `tinyint` | 是 |  | 1为充值回调，2为提币回调,3为订单回调 |
| `channel_no` | `varchar(64)` | 是 |  | 渠道编号 |
| `order_no` | `varchar(128)` | 是 |  | 订单号标识 |
| `symbol` | `varchar(128)` | 是 |  | 币种标识 |
| `address` | `varchar(128)` | 是 |  | 充值地址 |
| `amount` | `decimal(24,8) unsigned` | 是 |  | 充值金额 |
| `status` | `int` | 是 |  | 1初始化状态2已处理，3处理失败 |
| `txid` | `varchar(32)` | 是 |  | 交易哈希值 |
| `memo` | `varchar(255)` | 是 |  |  |
| `block_height` | `varchar(1024)` | 是 |  | 区块高度 |
| `block_time` | `int` | 是 |  |  |
| `data_body` | `longtext` | 是 |  | 原始数据报文体 |
| `create_time` | `timestamp` | 是 |  | 创建时间 |
| `update_time` | `timestamp` | 否 |  | 更新时间 |
| `is_deleted` | `int` | 否 |  | 是否删除 |
| `event_key` | `char(64)` | 是 |  |  |
| `retry_count` | `int` | 否 |  |  |

### payment_recharge_address

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主健ID |
| `symbol` | `varchar(255)` | 是 |  | 币种标识 |
| `channel_no` | `varchar(255)` | 是 |  | 支付通道编号（用于区分是哪个链的钱包地址) |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `qr_code` | `varchar(1024)` | 是 |  | 二维码base64 |
| `address` | `varchar(500)` | 是 |  | 钱包充值地址 |
| `status` | `int` | 是 |  | 1表示钱包地址占用，0表示钱包地址释放 |
| `create_time` | `timestamp` | 是 |  | 创建时间 |
| `update_time` | `timestamp` | 是 |  | 更新时间 |
| `is_deleted` | `int` | 是 |  | 是否删除 |
| `wallet_id` | `varchar(255)` | 是 |  | Cregis项目和链标识，不存储API Key |
| `trade_account_id` | `bigint` | 是 |  | 地址永久绑定的交易账户 |

## 跟单与返佣

### follow_lead

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 跟单人Id |
| `client_id` | `bigint` | 否 |  | 客户端id |
| `account_group_id` | `bigint` | 是 |  | 交易账户组Id |
| `account_group_name` | `varchar(255)` | 是 |  | 交易账户组名称 |
| `trade_account_id` | `bigint` | 是 |  | 交易账户Id |
| `project_name` | `varchar(255)` | 是 |  | 项目名称 |
| `project_desc` | `varchar(255)` | 是 |  | 描述 |
| `contract_proof` | `varchar(1024)` | 是 |  | 合约证明 |
| `image_url` | `varchar(255)` | 是 |  | 头像 |
| `audit_status` | `int` | 是 |  | 审核状态：0待审核 1=已审核 2=审核拒绝 |
| `audit_reason` | `varchar(255)` | 是 |  | 审核原因 |
| `profit_sharing_ratio` | `decimal(24,2)` | 是 |  | 利润分成比例 |
| `tags` | `varchar(255)` | 是 |  | 标签 |
| `asset_requirement` | `decimal(12,0)` | 是 |  | 资产要求 |
| `max_support_count` | `int` | 是 |  | 最大支持人数 |
| `asset_scale` | `decimal(12,0)` | 是 |  | 资产规模 |
| `open_flag` | `int` | 是 |  | 是否开启带单：1=开启 0=关闭 |
| `profit_sharing_ratio_limit` | `decimal(24,2)` | 是 |  | 利润分成比例限制 |
| `max_support_count_limit` | `int` | 是 |  | 最大支持人数限制 |
| `asset_requirement_limit` | `decimal(12,0)` | 是 |  | 资产要求限制 |
| `asset_scale_limit` | `decimal(12,0)` | 是 |  | 资产规模限制 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_time` | `datetime` | 是 |  | 更新时间 |
| `enabled_flag` | `int` | 是 |  | 是否禁用 1=是 0=否 |

### follow_follower

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `client_id` | `bigint` | 否 |  | 客户端id |
| `lead_id` | `bigint` | 否 |  | 带单人Id |
| `trade_account_id` | `bigint` | 否 |  | 跟单人账户Id |
| `account_group_id` | `bigint` | 是 |  | 交易分组Id |
| `account_amount` | `decimal(24,2)` | 否 |  | 账户金额 |
| `status` | `varchar(10)` | 否 |  | 状态：10=进行中 20=已结束 |
| `start_time` | `datetime` | 否 |  | 开始跟单时间 |
| `update_time` | `datetime` | 否 |  | 更新时间 |
| `guaranteed_amount` | `decimal(24,2)` | 是 |  | 保证金额 |
| `guaranteed_amount_ratio` | `decimal(10,2)` | 是 |  | 保证金比例 |
| `profit_ratio` | `decimal(10,2)` | 是 |  | 止盈比例 |
| `stop_loss_ratio` | `decimal(10,2)` | 是 |  | 止损比例 |
| `type` | `varchar(20)` | 否 |  | 类型：10 表示固定金额，20 表示固定比例 |
| `create_time` | `datetime` | 否 |  | 创建时间 |
| `end_time` | `datetime` | 是 |  | 结束跟单时间 |

### follow_follower_orders

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `lead_order_id` | `bigint` | 否 |  | 带单人订单Id |
| `follower_id` | `bigint` | 否 |  | 跟单人Id |
| `trade_account_id` | `bigint` | 否 |  | 交易账户Id |
| `lead_id` | `bigint` | 否 |  | 带单人Id |
| `trade_orders_id` | `bigint` | 否 |  | 交易订单Id |
| `bag_order_id` | `bigint` | 是 |  | 持仓单id |
| `in_out` | `varchar(32)` | 否 |  | 成交方向 |
| `order_margin` | `decimal(24,8)` | 是 |  | 订单保证金 |
| `buy_sell` | `varchar(32)` | 是 |  | 订单方向 |
| `trading_volume` | `decimal(24,8)` | 是 |  | 成交量 |
| `profit_sharing_amount` | `varchar(255)` | 是 |  | 分润金额 |
| `profit_sharing_time` | `datetime` | 是 |  | 分润时间 |
| `profit` | `decimal(24,2)` | 是 |  | 盈亏 |
| `create_time` | `datetime` | 否 |  | 创建时间 |
| `update_time` | `datetime` | 否 |  | 更新时间 |
| `status` | `varchar(255)` | 是 |  | 状态 ：10=进行中 20=已完成 30=跟单失败 |
| `completed_flag` | `int` | 是 |  | 是否完结 |

### agent_trade_records

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 |  |
| `user_id` | `bigint` | 否 |  |  |
| `trade_account_id` | `bigint` | 是 |  |  |
| `trade_group_name` | `varchar(128)` | 是 |  |  |
| `trade_direction` | `int` | 是 |  | 1=BUY, 2=SELL |
| `trade_volume` | `decimal(20,6)` | 是 |  |  |
| `realized_profit_loss` | `decimal(20,6)` | 是 |  |  |
| `handling_fees` | `decimal(20,6)` | 是 |  |  |
| `status` | `int` | 否 |  | 0=待算佣, 1=已处理 |
| `order_no` | `varchar(128)` | 是 |  |  |
| `symbol` | `varchar(64)` | 是 |  |  |
| `open_time` | `datetime` | 是 |  |  |
| `create_time` | `datetime` | 是 |  |  |
| `is_deleted` | `tinyint` | 否 |  |  |

### agent_commission_records

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 |  |
| `user_id` | `bigint` | 否 |  |  |
| `agent_id` | `bigint` | 否 |  |  |
| `user_name` | `varchar(128)` | 是 |  |  |
| `user_uid` | `varchar(64)` | 是 |  |  |
| `order_no` | `varchar(128)` | 否 |  |  |
| `trade_account_id` | `bigint` | 是 |  |  |
| `symbol` | `varchar(64)` | 是 |  |  |
| `trade_direction` | `int` | 是 |  | 1=BUY, 2=SELL |
| `trade_volume` | `decimal(20,6)` | 是 |  |  |
| `handling_fee` | `decimal(20,6)` | 是 |  |  |
| `realized_profit_loss` | `decimal(20,6)` | 是 |  |  |
| `net_deposit` | `decimal(20,6)` | 是 |  |  |
| `rebate_customer` | `varchar(128)` | 是 |  |  |
| `rebate_commission` | `decimal(20,6)` | 否 |  |  |
| `rebate_type` | `int` | 否 |  |  |
| `open_time` | `datetime` | 是 |  |  |
| `create_time` | `datetime` | 是 |  |  |
| `close_time` | `datetime` | 是 |  |  |
| `settlement_time` | `datetime` | 是 |  |  |
| `level_mode` | `varchar(32)` | 是 |  |  |
| `settlement_status` | `int` | 否 |  | 0=未结算, 1=已结算 |
| `order_time` | `datetime` | 是 |  |  |
| `statistic_period` | `int` | 是 |  | StatisticPeriodEnum: 0=DAY, 1=WEEK, 2=MONTH, 3=QUARTER, 4=REAL_TIME |
| `rebate_value` | `decimal(20,6)` | 是 |  |  |
| `account_group_name` | `varchar(128)` | 是 |  |  |
| `is_deleted` | `tinyint` | 否 |  |  |

### agent_withdrawal_record

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 |  |
| `user_uid` | `varchar(64)` | 是 |  |  |
| `agent_id` | `bigint` | 否 |  |  |
| `user_name` | `varchar(128)` | 是 |  |  |
| `trade_account_id` | `bigint` | 是 |  |  |
| `amount` | `decimal(20,6)` | 否 |  |  |
| `withdrawal_time` | `datetime` | 是 |  |  |
| `remaining_balance` | `decimal(20,6)` | 是 |  |  |
| `review_method` | `int` | 是 |  |  |
| `status` | `int` | 否 |  | 0=待处理, 1=成功, 2=拒绝 |
| `transaction_type` | `int` | 否 |  | 1=转入, 2=提现 |
| `remark` | `varchar(1024)` | 是 |  |  |
| `create_time` | `datetime` | 是 |  |  |
| `update_time` | `datetime` | 是 |  |  |
| `is_deleted` | `tinyint` | 否 |  |  |

## 客服

### im_session

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `char(36)` | 否 | 是 |  |
| `tenant` | `varchar(32)` | 否 |  |  |
| `brand` | `varchar(32)` | 否 |  |  |
| `kind` | `varchar(12)` | 否 |  |  |
| `customer` | `varchar(96)` | 否 |  |  |
| `peer` | `varchar(96)` | 是 |  |  |
| `active_key` | `varchar(196)` | 是 |  |  |
| `state` | `varchar(16)` | 否 |  |  |
| `agent` | `varchar(96)` | 是 |  |  |
| `language` | `varchar(12)` | 否 |  |  |
| `version` | `int` | 否 |  |  |
| `seq` | `bigint` | 否 |  |  |
| `reason` | `varchar(64)` | 是 |  |  |
| `agent_seen_at` | `bigint` | 是 |  |  |
| `updated_at` | `bigint` | 否 |  |  |

### im_message

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `session_id` | `char(36)` | 否 | 是 |  |
| `seq` | `bigint` | 否 | 是 |  |
| `author` | `varchar(96)` | 否 |  |  |
| `kind` | `varchar(16)` | 否 |  |  |
| `client_id` | `varchar(64)` | 否 |  |  |
| `body` | `text` | 否 |  |  |
| `created_at` | `bigint` | 否 |  |  |

### im_queue_agent

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `tenant` | `varchar(32)` | 否 | 是 |  |
| `brand` | `varchar(32)` | 否 | 是 |  |
| `actor` | `varchar(96)` | 否 | 是 |  |

### im_faq

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `char(36)` | 否 | 是 |  |
| `tenant` | `varchar(32)` | 否 |  |  |
| `brand` | `varchar(32)` | 否 |  |  |
| `language` | `varchar(12)` | 否 |  |  |
| `question` | `varchar(255)` | 否 |  |  |
| `answer` | `text` | 否 |  |  |
| `revision` | `int` | 否 |  |  |
| `published` | `tinyint(1)` | 否 |  |  |

### im_work

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `char(36)` | 否 | 是 |  |
| `session_id` | `char(36)` | 否 |  |  |
| `kind` | `varchar(12)` | 否 |  |  |
| `seq` | `bigint` | 否 |  |  |
| `version` | `int` | 否 |  |  |
| `available_at` | `bigint` | 否 |  |  |
| `lease` | `char(36)` | 是 |  |  |

## 平台管理

### blade_attach

附件表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `link` | `varchar(1000)` | 是 |  | 附件地址 |
| `domain_url` | `varchar(500)` | 是 |  | 附件域名 |
| `name` | `varchar(500)` | 是 |  | 附件名称 |
| `original_name` | `varchar(500)` | 是 |  | 附件原名 |
| `extension` | `varchar(12)` | 是 |  | 附件拓展名 |
| `attach_size` | `bigint` | 是 |  | 附件大小 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_client

客户端表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `client_id` | `varchar(48)` | 否 |  | 客户端id |
| `client_secret` | `varchar(256)` | 否 |  | 客户端密钥 |
| `resource_ids` | `varchar(256)` | 是 |  | 资源集合 |
| `scope` | `varchar(256)` | 否 |  | 授权范围 |
| `authorized_grant_types` | `varchar(256)` | 否 |  | 授权类型 |
| `web_server_redirect_uri` | `varchar(256)` | 是 |  | 回调地址 |
| `authorities` | `varchar(256)` | 是 |  | 权限 |
| `access_token_validity` | `int` | 否 |  | 令牌过期秒数 |
| `refresh_token_validity` | `int` | 否 |  | 刷新令牌过期秒数 |
| `additional_information` | `varchar(4096)` | 是 |  | 附加说明 |
| `autoapprove` | `varchar(256)` | 是 |  | 自动授权 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 否 |  | 状态 |
| `is_deleted` | `int` | 否 |  | 是否已删除 |

### blade_code

代码生成表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `model_id` | `bigint` | 是 |  | 数据模型主键 |
| `service_name` | `varchar(64)` | 是 |  | 服务名称 |
| `code_name` | `varchar(64)` | 是 |  | 模块名称 |
| `table_name` | `varchar(64)` | 是 |  | 表名 |
| `table_prefix` | `varchar(64)` | 是 |  | 表前缀 |
| `pk_name` | `varchar(32)` | 是 |  | 主键名 |
| `package_name` | `varchar(500)` | 是 |  | 后端包名 |
| `template_type` | `varchar(32)` | 是 |  | 模版类型 |
| `author` | `varchar(32)` | 是 |  | 作者信息 |
| `sub_model_id` | `varchar(32)` | 是 |  | 子表模型主键 |
| `sub_fk_id` | `varchar(32)` | 是 |  | 子表绑定外键 |
| `tree_id` | `varchar(32)` | 是 |  | 树主键字段 |
| `tree_pid` | `varchar(32)` | 是 |  | 树父主键字段 |
| `tree_name` | `varchar(64)` | 是 |  | 树名称字段 |
| `base_mode` | `int` | 是 |  | 基础业务模式 |
| `wrap_mode` | `int` | 是 |  | 包装器模式 |
| `feign_mode` | `int` | 是 |  | 远程调用模式 |
| `code_style` | `varchar(32)` | 是 |  | 代码风格 |
| `api_path` | `varchar(2000)` | 是 |  | 后端路径 |
| `web_path` | `varchar(2000)` | 是 |  | 前端路径 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_datasource

数据源配置表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `category` | `int` | 是 |  | 数据源类型 |
| `name` | `varchar(100)` | 是 |  | 名称 |
| `driver_class` | `varchar(100)` | 是 |  | 驱动类 |
| `url` | `varchar(500)` | 是 |  | 连接地址 |
| `username` | `varchar(50)` | 是 |  | 用户名 |
| `password` | `varchar(50)` | 是 |  | 密码 |
| `sharding_config` | `longtext` | 是 |  | 分库分表配置 |
| `remark` | `varchar(255)` | 是 |  | 备注 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_dept

机构表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `parent_id` | `bigint` | 是 |  | 父主键 |
| `ancestors` | `varchar(2000)` | 是 |  | 祖级列表 |
| `dept_category` | `int` | 是 |  | 部门类型 |
| `dept_name` | `varchar(45)` | 是 |  | 部门名 |
| `full_name` | `varchar(45)` | 是 |  | 部门全称 |
| `sort` | `int` | 是 |  | 排序 |
| `remark` | `varchar(255)` | 是 |  | 备注 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_dict

字典表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `parent_id` | `bigint` | 是 |  | 父主键 |
| `code` | `varchar(255)` | 是 |  | 字典码 |
| `dict_key` | `varchar(255)` | 是 |  | 字典值 |
| `dict_value` | `varchar(255)` | 是 |  | 字典名称 |
| `sort` | `int` | 是 |  | 排序 |
| `remark` | `varchar(255)` | 是 |  | 字典备注 |
| `is_sealed` | `int` | 是 |  | 是否已封存 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_dict_biz

业务字典表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `parent_id` | `bigint` | 是 |  | 父主键 |
| `code` | `varchar(255)` | 是 |  | 字典码 |
| `dict_key` | `varchar(255)` | 是 |  | 字典值 |
| `dict_value` | `varchar(255)` | 是 |  | 字典名称 |
| `sort` | `int` | 是 |  | 排序 |
| `remark` | `varchar(255)` | 是 |  | 字典备注 |
| `is_sealed` | `int` | 是 |  | 是否已封存 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_log_api

接口日志表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 编号 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `service_id` | `varchar(32)` | 是 |  | 服务ID |
| `server_host` | `varchar(255)` | 是 |  | 服务器名 |
| `server_ip` | `varchar(255)` | 是 |  | 服务器IP地址 |
| `env` | `varchar(255)` | 是 |  | 服务器环境 |
| `type` | `char(1)` | 是 |  | 日志类型 |
| `title` | `varchar(255)` | 是 |  | 日志标题 |
| `method` | `varchar(10)` | 是 |  | 操作方式 |
| `request_uri` | `varchar(255)` | 是 |  | 请求URI |
| `user_agent` | `varchar(1000)` | 是 |  | 用户代理 |
| `remote_ip` | `varchar(255)` | 是 |  | 操作IP地址 |
| `method_class` | `varchar(255)` | 是 |  | 方法类 |
| `method_name` | `varchar(255)` | 是 |  | 方法名 |
| `params` | `text` | 是 |  | 操作提交的数据 |
| `client` | `varchar(64)` | 是 |  | 客户端 |
| `time` | `varchar(64)` | 是 |  | 执行时间 |
| `create_by` | `varchar(64)` | 是 |  | 创建者 |
| `create_time` | `datetime` | 是 |  | 创建时间 |

### blade_log_error

错误日志表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 编号 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `service_id` | `varchar(32)` | 是 |  | 服务ID |
| `server_host` | `varchar(255)` | 是 |  | 服务器名 |
| `server_ip` | `varchar(255)` | 是 |  | 服务器IP地址 |
| `env` | `varchar(255)` | 是 |  | 系统环境 |
| `method` | `varchar(10)` | 是 |  | 操作方式 |
| `request_uri` | `varchar(255)` | 是 |  | 请求URI |
| `user_agent` | `varchar(1000)` | 是 |  | 用户代理 |
| `stack_trace` | `text` | 是 |  | 堆栈 |
| `exception_name` | `varchar(255)` | 是 |  | 异常名 |
| `message` | `text` | 是 |  | 异常信息 |
| `line_number` | `int` | 是 |  | 错误行数 |
| `remote_ip` | `varchar(255)` | 是 |  | 操作IP地址 |
| `method_class` | `varchar(255)` | 是 |  | 方法类 |
| `file_name` | `varchar(1000)` | 是 |  | 文件名 |
| `method_name` | `varchar(255)` | 是 |  | 方法名 |
| `params` | `text` | 是 |  | 操作提交的数据 |
| `client` | `varchar(64)` | 是 |  | 客户端 |
| `create_by` | `varchar(64)` | 是 |  | 创建者 |
| `create_time` | `datetime` | 是 |  | 创建时间 |

### blade_log_usual

通用日志表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 编号 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `service_id` | `varchar(32)` | 是 |  | 服务ID |
| `server_host` | `varchar(255)` | 是 |  | 服务器名 |
| `server_ip` | `varchar(255)` | 是 |  | 服务器IP地址 |
| `env` | `varchar(255)` | 是 |  | 系统环境 |
| `log_level` | `varchar(10)` | 是 |  | 日志级别 |
| `log_id` | `varchar(100)` | 是 |  | 日志业务id |
| `log_data` | `text` | 是 |  | 日志数据 |
| `method` | `varchar(10)` | 是 |  | 操作方式 |
| `request_uri` | `varchar(255)` | 是 |  | 请求URI |
| `remote_ip` | `varchar(255)` | 是 |  | 操作IP地址 |
| `method_class` | `varchar(255)` | 是 |  | 方法类 |
| `method_name` | `varchar(255)` | 是 |  | 方法名 |
| `user_agent` | `varchar(1000)` | 是 |  | 用户代理 |
| `params` | `text` | 是 |  | 操作提交的数据 |
| `client` | `varchar(64)` | 是 |  | 客户端 |
| `create_by` | `varchar(64)` | 是 |  | 创建者 |
| `create_time` | `datetime` | 是 |  | 创建时间 |

### blade_menu

菜单表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `parent_id` | `bigint` | 是 |  | 父级菜单 |
| `code` | `varchar(255)` | 是 |  | 菜单编号 |
| `name` | `varchar(255)` | 是 |  | 菜单名称 |
| `alias` | `varchar(255)` | 是 |  | 菜单别名 |
| `path` | `varchar(255)` | 是 |  | 请求地址 |
| `source` | `varchar(255)` | 是 |  | 菜单资源 |
| `sort` | `int` | 是 |  | 排序 |
| `category` | `int` | 是 |  | 菜单类型 |
| `action` | `int` | 是 |  | 操作按钮类型 |
| `is_open` | `int` | 是 |  | 是否打开新页面 |
| `component` | `varchar(255)` | 是 |  | 组件地址 |
| `remark` | `varchar(255)` | 是 |  | 备注 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_model

数据模型表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `datasource_id` | `bigint` | 是 |  | 数据源主键 |
| `model_name` | `varchar(50)` | 是 |  | 模型名称 |
| `model_code` | `varchar(50)` | 是 |  | 模型编号 |
| `model_table` | `varchar(100)` | 是 |  | 物理表名 |
| `model_class` | `varchar(100)` | 是 |  | 模型类名 |
| `model_remark` | `varchar(500)` | 是 |  | 模型备注 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_model_prototype

数据原型表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `model_id` | `bigint` | 是 |  | 模型主键 |
| `jdbc_name` | `varchar(50)` | 是 |  | 物理列名 |
| `jdbc_type` | `varchar(20)` | 是 |  | 物理类型 |
| `jdbc_comment` | `varchar(500)` | 是 |  | 注释说明 |
| `property_type` | `varchar(20)` | 是 |  | 实体类型 |
| `property_entity` | `varchar(500)` | 是 |  | 实体类型引用 |
| `property_name` | `varchar(50)` | 是 |  | 实体列名 |
| `is_list` | `int` | 是 |  | 列表显示 |
| `is_form` | `int` | 是 |  | 表单显示 |
| `is_row` | `int` | 是 |  | 独占一行 |
| `component_type` | `varchar(50)` | 是 |  | 组件类型 |
| `dict_code` | `varchar(50)` | 是 |  | 字典编码 |
| `is_required` | `int` | 是 |  | 是否必填 |
| `is_query` | `int` | 是 |  | 查询配置 |
| `query_type` | `varchar(50)` | 是 |  | 查询类型 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_notice

通知公告表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `title` | `varchar(255)` | 是 |  | 标题 |
| `category` | `int` | 是 |  | 类型 |
| `release_time` | `datetime` | 是 |  | 发布时间 |
| `content` | `varchar(2000)` | 是 |  | 内容 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_oss

对象存储表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `category` | `int` | 是 |  | 分类 |
| `oss_code` | `varchar(32)` | 是 |  | 资源编号 |
| `endpoint` | `varchar(255)` | 是 |  | 资源地址 |
| `transform_endpoint` | `varchar(255)` | 是 |  | 外网资源地址 |
| `access_key` | `varchar(255)` | 是 |  | accessKey |
| `secret_key` | `varchar(255)` | 是 |  | secretKey |
| `bucket_name` | `varchar(255)` | 是 |  | 空间名 |
| `app_id` | `varchar(255)` | 是 |  | 应用ID |
| `region` | `varchar(255)` | 是 |  | 地域简称 |
| `remark` | `varchar(255)` | 是 |  | 备注 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_param

参数表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `param_name` | `varchar(255)` | 是 |  | 参数名 |
| `param_key` | `varchar(255)` | 是 |  | 参数键 |
| `param_value` | `varchar(255)` | 是 |  | 参数值 |
| `remark` | `varchar(255)` | 是 |  | 备注 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_post

岗位表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `category` | `int` | 是 |  | 岗位类型 |
| `post_code` | `varchar(12)` | 是 |  | 岗位编号 |
| `post_name` | `varchar(64)` | 是 |  | 岗位名称 |
| `sort` | `int` | 是 |  | 岗位排序 |
| `remark` | `varchar(255)` | 是 |  | 岗位描述 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_process_leave

流程请假业务表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 编号 |
| `process_definition_id` | `varchar(64)` | 是 |  | 流程定义主键 |
| `process_instance_id` | `varchar(64)` | 是 |  | 流程实例主键 |
| `start_time` | `datetime` | 是 |  | 开始时间 |
| `end_time` | `datetime` | 是 |  | 结束时间 |
| `reason` | `varchar(255)` | 是 |  | 请假理由 |
| `task_user` | `varchar(255)` | 是 |  | 第一级审批人 |
| `apply_time` | `datetime` | 是 |  | 申请时间 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_region

行政区划表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `code` | `varchar(12)` | 否 | 是 | 区划编号 |
| `parent_code` | `varchar(12)` | 是 |  | 父区划编号 |
| `ancestors` | `varchar(255)` | 是 |  | 祖区划编号 |
| `name` | `varchar(32)` | 是 |  | 区划名称 |
| `province_code` | `varchar(12)` | 是 |  | 省级区划编号 |
| `province_name` | `varchar(32)` | 是 |  | 省级名称 |
| `city_code` | `varchar(12)` | 是 |  | 市级区划编号 |
| `city_name` | `varchar(32)` | 是 |  | 市级名称 |
| `district_code` | `varchar(12)` | 是 |  | 区级区划编号 |
| `district_name` | `varchar(32)` | 是 |  | 区级名称 |
| `town_code` | `varchar(12)` | 是 |  | 镇级区划编号 |
| `town_name` | `varchar(32)` | 是 |  | 镇级名称 |
| `village_code` | `varchar(12)` | 是 |  | 村级区划编号 |
| `village_name` | `varchar(32)` | 是 |  | 村级名称 |
| `region_level` | `int` | 是 |  | 层级 |
| `sort` | `int` | 是 |  | 排序 |
| `remark` | `varchar(255)` | 是 |  | 备注 |

### blade_report_file

报表文件表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `name` | `varchar(100)` | 否 |  | 文件名 |
| `content` | `mediumblob` | 是 |  | 文件内容 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_time` | `datetime` | 是 |  | 更新时间 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_role

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `parent_id` | `bigint` | 是 |  | 父主键 |
| `role_name` | `varchar(255)` | 是 |  | 角色名 |
| `sort` | `int` | 是 |  | 排序 |
| `role_alias` | `varchar(255)` | 是 |  | 角色别名 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |
| `remark` | `varchar(255)` | 是 |  | 角色说明 |

### blade_role_menu

角色菜单关联表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `menu_id` | `bigint` | 是 |  | 菜单id |
| `role_id` | `bigint` | 是 |  | 角色id |

### blade_role_scope

角色数据权限关联表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `scope_category` | `int` | 是 |  | 权限类型(1:数据权限、2:接口权限) |
| `scope_id` | `bigint` | 是 |  | 权限id |
| `role_id` | `bigint` | 是 |  | 角色id |

### blade_scope_api

接口权限表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `menu_id` | `bigint` | 是 |  | 菜单主键 |
| `resource_code` | `varchar(255)` | 是 |  | 资源编号 |
| `scope_name` | `varchar(255)` | 是 |  | 接口权限名 |
| `scope_path` | `varchar(255)` | 是 |  | 接口权限地址 |
| `scope_type` | `int` | 是 |  | 接口权限类型 |
| `remark` | `varchar(255)` | 是 |  | 接口权限备注 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_scope_data

数据权限表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `menu_id` | `bigint` | 是 |  | 菜单主键 |
| `resource_code` | `varchar(255)` | 是 |  | 资源编号 |
| `scope_name` | `varchar(255)` | 是 |  | 数据权限名称 |
| `scope_field` | `varchar(255)` | 是 |  | 数据权限字段 |
| `scope_class` | `varchar(500)` | 是 |  | 数据权限类名 |
| `scope_column` | `varchar(255)` | 是 |  | 数据权限字段 |
| `scope_type` | `int` | 是 |  | 数据权限类型 |
| `scope_value` | `varchar(2000)` | 是 |  | 数据权限值域 |
| `remark` | `varchar(255)` | 是 |  | 数据权限备注 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_sms

短信配置表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `category` | `int` | 是 |  | 分类 |
| `sms_code` | `varchar(32)` | 是 |  | 资源编号 |
| `template_id` | `varchar(64)` | 是 |  | 模板ID |
| `access_key` | `varchar(255)` | 是 |  | accessKey |
| `secret_key` | `varchar(255)` | 是 |  | secretKey |
| `region_id` | `varchar(255)` | 是 |  | regionId |
| `sign_name` | `varchar(64)` | 是 |  | 短信签名 |
| `remark` | `varchar(255)` | 是 |  | 备注 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_tenant

租户表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `tenant_name` | `varchar(50)` | 否 |  | 租户名称 |
| `domain_url` | `varchar(255)` | 是 |  | 域名地址 |
| `background_url` | `varchar(1000)` | 是 |  | 系统背景 |
| `linkman` | `varchar(20)` | 是 |  | 联系人 |
| `contact_number` | `varchar(20)` | 是 |  | 联系电话 |
| `address` | `varchar(255)` | 是 |  | 联系地址 |
| `account_number` | `int` | 是 |  | 账号额度 |
| `expire_time` | `datetime` | 是 |  | 过期时间 |
| `package_id` | `bigint` | 是 |  | 产品包ID |
| `datasource_id` | `bigint` | 是 |  | 数据源ID |
| `license_key` | `varchar(1000)` | 是 |  | 授权码 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_top_menu

顶部菜单表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户id |
| `code` | `varchar(255)` | 是 |  | 顶部菜单编号 |
| `name` | `varchar(255)` | 是 |  | 顶部菜单名 |
| `source` | `varchar(255)` | 是 |  | 顶部菜单资源 |
| `sort` | `int` | 是 |  | 顶部菜单排序 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_top_menu_setting

顶部菜单配置表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `top_menu_id` | `bigint` | 是 |  | 顶部菜单主键 |
| `menu_id` | `bigint` | 是 |  | 菜单主键 |

### blade_user

用户表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `code` | `varchar(12)` | 是 |  | 用户编号 |
| `user_type` | `int` | 是 |  | 用户平台 |
| `account` | `varchar(45)` | 是 |  | 账号 |
| `password` | `varchar(45)` | 是 |  | 密码 |
| `name` | `varchar(20)` | 是 |  | 昵称 |
| `real_name` | `varchar(128)` | 是 |  | 真名 |
| `avatar` | `varchar(500)` | 是 |  | 头像 |
| `email` | `varchar(45)` | 是 |  | 邮箱 |
| `phone_area_code` | `varchar(45)` | 是 |  | 手机号码区域代码 |
| `phone` | `varchar(45)` | 是 |  | 手机 |
| `birthday` | `datetime` | 是 |  | 生日 |
| `sex` | `int` | 是 |  | 性别 |
| `role_id` | `varchar(4096)` | 是 |  | 角色id |
| `dept_id` | `varchar(1000)` | 是 |  | 部门id |
| `post_id` | `varchar(1000)` | 是 |  | 岗位id |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `last_login_time` | `datetime` | 是 |  | 最后登录时间 |
| `last_login_ip` | `varchar(32)` | 是 |  | 最后登录IP |
| `last_login_address` | `varchar(255)` | 是 |  | 最后登录地址 |
| `language` | `varchar(128)` | 是 |  | 语言 |
| `google_secret_key` | `varchar(255)` | 是 |  | 谷歌验证秘钥 |
| `google_status` | `int` | 是 |  | 谷歌验证状态（0-未绑定；1-已绑定) |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否已删除 |

### blade_user_dept

用户部门表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `dept_id` | `bigint` | 是 |  | 部门ID |

### blade_user_google_auth

用户多谷歌验证器绑定表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(64)` | 否 |  | 租户ID |
| `user_id` | `bigint` | 否 |  | 用户ID |
| `label` | `varchar(64)` | 否 |  | 验证器备注名 |
| `secret_key` | `varchar(255)` | 否 |  | 谷歌验证秘钥 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_time` | `datetime` | 否 |  | 绑定时间 |
| `last_used_time` | `datetime` | 是 |  | 最近使用时间 |
| `is_deleted` | `tinyint` | 否 |  | 是否已删除（0-正常；1-已解绑） |

### blade_user_oauth

用户第三方认证表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `uuid` | `varchar(64)` | 是 |  | 第三方系统用户ID |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `username` | `varchar(32)` | 是 |  | 账号 |
| `nickname` | `varchar(64)` | 是 |  | 用户名 |
| `avatar` | `varchar(1000)` | 是 |  | 头像 |
| `blog` | `varchar(50)` | 是 |  | 应用主页 |
| `company` | `varchar(255)` | 是 |  | 公司名 |
| `location` | `varchar(255)` | 是 |  | 地址 |
| `email` | `varchar(255)` | 是 |  | 邮件 |
| `remark` | `varchar(255)` | 是 |  | 备注 |
| `gender` | `varchar(16)` | 是 |  | 性别 |
| `source` | `varchar(16)` | 是 |  | 来源 |

### blade_user_web

用户平台拓展表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `user_ext` | `varchar(255)` | 是 |  | 用户拓展信息 |

### blade_user_app

用户平台拓展表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `user_ext` | `varchar(255)` | 是 |  | 用户拓展信息 |

### blade_user_other

用户平台拓展表

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | 主键 |
| `user_id` | `bigint` | 是 |  | 用户ID |
| `user_ext` | `varchar(255)` | 是 |  | 用户拓展信息 |

## 客户与交易配置

### crm_client_closure

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 |  |
| `tenant_id` | `varchar(64)` | 否 |  |  |
| `client_id` | `bigint` | 否 |  |  |
| `requested_by` | `bigint` | 否 |  |  |
| `requested_at` | `datetime(3)` | 否 |  |  |
| `deadline` | `datetime(3)` | 否 |  |  |
| `state` | `varchar(12)` | 否 |  |  |
| `resolved_by` | `bigint` | 是 |  |  |
| `resolved_at` | `datetime(3)` | 是 |  |  |
| `active_client` | `bigint` | 是 |  |  |

### trade_quote_sync_task

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | Primary key |
| `tenant_id` | `varchar(12)` | 否 |  | Tenant ID |
| `config_id` | `varchar(64)` | 是 |  |  |
| `start_time` | `datetime` | 否 |  |  |
| `end_time` | `datetime` | 是 |  |  |
| `status` | `varchar(32)` | 否 |  | WAITING 、 SYNCING 、 SUCCESS 、 PARTIAL_SUCCESS 、 FAILED |
| `server` | `varchar(255)` | 否 |  |  |
| `account` | `varchar(128)` | 否 |  |  |
| `data_type` | `varchar(16)` | 否 |  | M1 、 TICKS |
| `mode` | `varchar(16)` | 否 |  | REPLACE 、 MERGE |
| `from_time` | `varchar(64)` | 是 |  |  |
| `to_time` | `varchar(64)` | 是 |  |  |
| `only_quote_session` | `tinyint` | 否 |  |  |
| `symbol_summary` | `varchar(512)` | 是 |  |  |
| `symbols_json` | `longtext` | 是 |  | QuoteSyncSymbolRow[] JSON |
| `total_symbols` | `int` | 否 |  |  |
| `success_symbols` | `int` | 否 |  |  |
| `failed_symbols` | `int` | 否 |  |  |
| `progress_percent` | `int` | 否 |  |  |
| `operator` | `varchar(64)` | 是 |  |  |
| `error_summary` | `varchar(512)` | 是 |  |  |
| `create_user` | `bigint` | 是 |  |  |
| `create_time` | `datetime` | 否 |  |  |
| `update_user` | `bigint` | 是 |  |  |
| `update_time` | `datetime` | 否 |  |  |
| `is_deleted` | `tinyint` | 否 |  |  |

### trade_quote_sync_log

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | Primary key |
| `tenant_id` | `varchar(12)` | 否 |  | Tenant ID |
| `task_id` | `varchar(64)` | 否 |  |  |
| `log_time` | `datetime` | 否 |  |  |
| `level` | `varchar(16)` | 否 |  | INFO 、 WARN 、 ERROR |
| `tag` | `varchar(64)` | 否 |  |  |
| `message` | `varchar(1024)` | 否 |  |  |
| `is_anomaly` | `tinyint` | 否 |  |  |
| `create_user` | `bigint` | 是 |  |  |
| `create_time` | `datetime` | 否 |  |  |
| `update_user` | `bigint` | 是 |  |  |
| `update_time` | `datetime` | 否 |  |  |
| `is_deleted` | `tinyint` | 否 |  |  |

### trade_weekly_schedule

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `tenant_id` | `varchar(12)` | 否 | 是 |  |
| `time_zone` | `varchar(16)` | 否 |  |  |
| `sessions` | `json` | 否 |  |  |
| `updated_at` | `timestamp` | 否 |  |  |

### trade_hot_symbol

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | Primary key |
| `tenant_id` | `varchar(12)` | 否 |  | Tenant ID |
| `symbol` | `varchar(64)` | 否 |  | Symbol code |
| `alias` | `varchar(128)` | 是 |  | Display alias |
| `symbol_group_name` | `varchar(128)` | 是 |  | Symbol group name |
| `sort_order` | `int` | 否 |  | Display order |
| `create_user` | `bigint` | 是 |  |  |
| `create_time` | `datetime` | 否 |  |  |
| `update_user` | `bigint` | 是 |  |  |
| `update_time` | `datetime` | 否 |  |  |
| `is_deleted` | `tinyint` | 否 |  |  |

### blade_email_template

| 字段 | 类型 | 可空 | 主键 | 备注 |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | 否 | 是 | ID |
| `tenant_id` | `varchar(12)` | 是 |  | 租户ID |
| `code` | `varchar(64)` | 否 |  | 模版Code |
| `name` | `varchar(64)` | 是 |  | 模版名称 |
| `remark` | `varchar(128)` | 是 |  | 模版描述 |
| `content` | `varchar(5000)` | 是 |  | 模版内容 |
| `language` | `varchar(128)` | 是 |  | 语言 |
| `send_switch` | `int` | 否 |  | 发送开关 |
| `create_user` | `bigint` | 是 |  | 创建人 |
| `create_dept` | `bigint` | 是 |  | 创建部门 |
| `create_time` | `datetime` | 是 |  | 创建时间 |
| `update_time` | `datetime` | 是 |  | 修改时间 |
| `update_user` | `bigint` | 是 |  | 修改人 |
| `status` | `int` | 是 |  | 状态 |
| `is_deleted` | `int` | 是 |  | 是否删除：关联字典yes_no |
| `title` | `varchar(512)` | 是 |  |  |
| `type` | `int` | 是 |  |  |
