declare namespace AccountGroup {
  // 交易账户组-新增
  type SubmitAccountGroupParams = {
    id?: number | string
    /**
     * 账户组根类型（Demo / Real / Contest / Prop）
     */
    rootType?: 'Demo' | 'Real' | 'Contest' | 'Prop'
    /**
     * 所属组目录 ID
     */
    directoryId?: string
    /**
     * 所属组目录路径
     */
    directoryPath?: string
    /**
     * 组别名多语言
     */
    aliasLocales?: Record<string, string>
    /**
     * 追加预付款比例
     */
    addAdvanceCharge?: number | string
    /**
     * 强制平仓比例
     */
    compelCloseRatio?: number | string
    /**
     * 保证金比例设置方式：% | $
     */
    marginLevelMode?: 'PERCENT' | 'EQUITY'
    /**
     * 强平完全锁仓的账户
     */
    stopOutFullLocked?: boolean
    /**
     * 触发负余额保护后扣除全部信用金
     */
    deductCreditOnNegBalance?: boolean
    /**
     * 浮动杠杆开关与模板
     */
    enableFloatingLeverage?: boolean
    floatingLeverageTemplate?: string
    /**
     * 费用模式：SWAP（隔夜利息）| HOLDING（持仓费）| NONE（都不收）
     */
    feeMode?: 'SWAP' | 'HOLDING' | 'NONE'
    enableHoldingFee?: boolean
    /**
     * 自动考虑假期
     */
    autoConsiderHoliday?: boolean
    /**
     * 连接后展示风险警告窗口
     */
    riskWarningOnConnect?: boolean
    /**
     * 默认杠杆（如 500 表示 1:500）
     */
    defaultLeverage?: number
    /**
     * 最大持仓数量 / 最大挂单数量
     */
    maxPositionCount?: number
    maxPendingCount?: number
    /**
     * 闲置期（天）
     */
    idleDays?: number
    /**
     * 账户有效期（0 表示不限，正整数表示天数，支持 Demo/Real/Contest/Prop）
     */
    expiryDays?: number
    /**
     * 有效期判断基准
     */
    expiryBasis?: 'LAST_ACCESS' | 'REGISTER' | 'LAST_TRADE'
    /**
     * Contest 比赛开始/结束时间
     */
    contestStartTime?: string
    contestEndTime?: string
    /**
     * 手续费规则（多配置加总）
     */
    commissionRules?: CommissionRuleItem[]
    /**
     * 货币小数位
     */
    currencyDecimal?: number
    /**
     * 货币单位
     */
    currencyUnit?: string
    /**
     * 默认入金
     */
    defaultDeposit?: number
    /**
     * 启用链接
     */
    enableConnect?: boolean
    /**
     * 启用逐仓
     */
    enableIsolated?: boolean
    /**
     * 强平后补偿后结余
     */
    enableQphbcfjy?: boolean
    /**
     * 启用交易
     */
    enableTrade?: boolean
    /**
     * 资金划转
     */
    fundTransfer?: API.FundTransfer
    /**
     * 组别
     */
    groupCode?: string
    /**
     * 组名称
     */
    groupName?: string
    /**
     * 订单模式
     */
    orderMode?: API.OrderMode
    /**
     * 备注
     */
    remark?: string
    /**
     * 状态
     */
    status?: API.Status
    /**
     * 可用预付款
     */
    usableAdvanceCharge?: API.UsableAdvanceCharge
    /**
     * 可用历史
     */
    usableHistory?: string
    /**是否是模拟账户 */
    isSimulate: boolean
    /**简介配置 */
    synopsis?: string
    /**
     * 账本类型
     */
    bookType?: string
    /**
     * 对冲数据源
     */
    hedgeSourceCode?: string
  }
  // 交易账户组关联产品配置 修改
  type UpdateAccountGroupConfig = {
    /**
     * 交易账户组关联产品主键
     */
    accountGroupSymbolsId: number
    /**
     * 货币-基础货币
     */
    baseCurrency?: string
    /**
     * 货币-基础货币小数位
     */
    baseCurrencyDecimal?: number
    /**
     * 交易-计算类型
     */
    calculationType?: Symbol.CalculationType
    /**
     * 交易-合约大小
     */
    contractSize?: number
    /**
     * 常规-市场深度
     */
    depthOfMarket?: string
    /**
     * 启用库存费
     */
    enableHoldingCost?: boolean
    /**
     * 交易-到期
     */
    expire?: API.Expire
    /**
     * 交易-GTC
     */
    gtc?: API.GTC
    /**
     * 库存费配置（JSON）
     */
    holdingCostConf?: Symbol.HoldingCostConf
    /**
     * 品种配置主键
     */
    id?: number
    /**
     * 交易-限价和停损级别
     */
    limitStopLevel?: number
    /**
     * 交易量-最大单量
     */
    maxTrade?: number
    /**
     * 交易量-最小单量
     */
    minTrade?: number
    /**
     * 交易量-最大名义价值
     */
    nominalValue?: number
    /**
     * 预付款配置（JSON）
     */
    prepaymentConf?: string
    /**
     * 货币-预付款货币
     */
    prepaymentCurrency?: string
    /**
     * 货币-预付款货币小数位
     */
    prepaymentCurrencyDecimal?: number
    /**
     * 货币-盈利货币
     */
    profitCurrency?: string
    /**
     * 货币-盈利货币小数位
     */
    profitCurrencyDecimal?: number
    /**
     * 报价配置（JSON）
     */
    quotationConf?: Symbol.quotationConf
    /**
     * 交易-最高报价延迟
     */
    quotationDelay?: number
    /**
     * 常规-点差配置（JSON）
     */
    spreadConf?: Symbol.SpreadConf
    /**
     * 交易-交易方向
     */
    tradeBuySell?: API.TradeBuySell
    /**
     * 交易-交易许可
     */
    tradeLicense?: API.TradeLicense
    /**
     * 交易量-限制
     */
    tradeLimit?: number
    /**
     * 交易量-步长
     */
    tradeStep?: number
    /**
     * 交易时间（JSON）
     */
    tradeTimeConf?: Symbol.TradeTimeConf
    /**
     * 手续费配置（JSON）
     */
    transactionFeeConf?: Symbol.TransactionFeeConf
  }
  // 克隆
  type CloneAccountGroupParams = {
    /**
     * 组别
     */
    groupCode: string
    /**
     * 组名称
     */
    groupName: string
    /**
     * 主键
     */
    id: number
    /**
     * 是否模拟
     */
    isSimulate: boolean
    /**
     * 备注
     */
    remark: string
  }
  // 交易账户组关联产品-分页-参数
  type AccountGroupSymbolPageListParam = {
    /**
     * 账户组id
     */
    accountGroupId: string | number | undefined
  } & API.PageParam
  // 交易账户组关联产品-分页-列表
  type AccountGroupSymbolPageListItem = {
    /** 交易品种配置详情 */
    symbolConf?: Symbol.SymbolConf
    /**
     * 关联交易账户组
     */
    accountGroupId?: number
    /**
     * 主键
     */
    id?: number
    /**
     * 是否默认配置
     */
    isDefault?: boolean
    /**
     * 排序
     */
    sort?: number
    /**
     * 状态
     */
    status?: API.Status
    /**
     * 关联交易品种配置
     */
    symbolConfId?: number
    /**
     * 交易品种
     */
    symbols?: string
  }
  // 交易账户组-分页-参数
  type AccountGroupPageListParams = {
    /**
     * 追加预付款比例
     */
    addAdvanceCharge?: number
    /**
     * 强制平仓比例
     */
    compelCloseRatio?: number
    /**
     * 货币小数位
     */
    currencyDecimal?: number
    /**
     * 货币单位
     */
    currencyUnit?: string
    /**
     * 当前页
     */
    current?: number
    /**
     * 默认入金
     */
    defaultDeposit?: number
    /**
     * 启用链接
     */
    enableConnect?: string
    /**
     * 启用逐仓
     */
    enableIsolated?: string
    /**
     * 强平后补偿后结余
     */
    enableQphbcfjy?: string
    /**
     * 启用交易
     */
    enableTrade?: string
    /**
     * 资金划转
     */
    fundTransfer?: string
    /**
     * 组别
     */
    groupCode?: string
    /**
     * 组名称
     */
    groupName?: string
    /**
     * 主键
     */
    id?: number
    /**
     * 订单模式
     */
    orderMode?: string
    /**
     * 备注
     */
    remark?: string
    /**
     * 每页的数量
     */
    size?: number
    /**
     * 状态
     */
    status?: string
    /**
     * 可用预付款
     */
    usableAdvanceCharge?: string
    /**
     * 可用历史
     */
    usableHistory?: string
    /**区分真实和模拟账户 */
    isSimulate?: boolean
    rootType?: 'Demo' | 'Real' | 'Contest' | 'Prop'
    directoryId?: string
  }
  // 交易账户组-分页-列表
  type AccountGroupPageListItem = {
    /**
     * 主键
     */
    id?: number
    rootType?: 'Demo' | 'Real' | 'Contest' | 'Prop'
    directoryId?: string
    directoryPath?: string
    aliasLocales?: Record<string, string>
    marginLevelMode?: 'PERCENT' | 'EQUITY'
    stopOutFullLocked?: boolean
    deductCreditOnNegBalance?: boolean
    enableFloatingLeverage?: boolean
    floatingLeverageTemplate?: string
    feeMode?: 'SWAP' | 'HOLDING' | 'NONE'
    enableHoldingFee?: boolean
    autoConsiderHoliday?: boolean
    riskWarningOnConnect?: boolean
    defaultLeverage?: number
    maxPositionCount?: number
    maxPendingCount?: number
    idleDays?: number
    expiryDays?: number
    expiryBasis?: 'LAST_ACCESS' | 'REGISTER' | 'LAST_TRADE'
    contestStartTime?: string
    contestEndTime?: string
    accountCount?: number
    openPositionCount?: number
    sortOrder?: number
    commissionRules?: CommissionRuleItem[]
    /**
     * 追加预付款比例
     */
    addAdvanceCharge?: number | string
    /**
     * 强制平仓比例
     */
    compelCloseRatio?: number | string
    /**
     * 货币小数位
     */
    currencyDecimal?: number
    /**
     * 货币单位
     */
    currencyUnit?: string
    /**
     * 默认入金
     */
    defaultDeposit?: number
    /**
     * 启用链接
     */
    enableConnect?: boolean
    /**
     * 启用逐仓
     */
    enableIsolated?: boolean
    /**
     * 强平后补偿后结余
     */
    enableQphbcfjy?: boolean
    /**
     * 启用交易
     */
    enableTrade?: boolean
    /**
     * 资金划转
     */
    fundTransfer?: API.FundTransfer
    /**
     * 组别
     */
    groupCode?: string
    /**
     * 组名称
     */
    groupName?: string
    /**
     * 订单模式
     */
    orderMode?: API.OrderMode
    /**
     * 备注
     */
    remark?: string
    /**
     * 状态
     */
    status?: API.Status
    /**
     * 可用预付款
     */
    usableAdvanceCharge?: API.UsableAdvanceCharge
    /**
     * 可用历史
     */
    usableHistory?: string
    isSimulate?: boolean
    /**简介配置 */
    synopsis?: SynopsisConf[]
    /**
     * 账本类型
     */
    bookType?: string
    /**
     * 对冲数据源
     */
    hedgeSourceCode?: string
  }
  // 这里的字段前端自己定义的，以字符串存储在synopsis字段中
  type SynopsisConf = {
    /**zh-TW/en-US/vi-VN语言key */
    language: string
    /**自定义展示的账户名称 */
    name: string
    /**简介 */
    remark: string
    /**标签 */
    tag?: string
    /**账户属性缩写便签 */
    abbr?: string
    /**动态描述列表 */
    list?: Array<{ title: string; content: string }>
  }
  // 交易账户组关联产品-新增/修改
  type AddOrUpdateAccountGroupSymbol = {
    /**
     * 关联交易账户组
     */
    accountGroupId?: any
    /**
     * 主键
     */
    id?: number
    /**
     * 是否默认配置
     */
    isDefault?: boolean
    /**
     * 排序
     */
    sort?: number
    /**
     * 状态
     */
    status?: API.Status
    /**
     * 关联交易品种配置
     */
    symbolConfId?: number
    /**
     * 交易品种
     */
    symbols?: string
  }
  //
  type SwitchAccountGroupSymbol = {
    /**
     * 主键id
     */
    id: number | string
    /**
     * 是否默认配置
     */
    isDefault: boolean
  }

  type CommissionRuleItem = {
    id: string
    name: string
    symbolPattern: string
    calcType: 'FIXED_AMOUNT' | 'FIXED_POINTS' | 'NOTIONAL_PCT'
    payTiming: 'OPEN' | 'CLOSE' | 'BOTH'
    feeValue: string
    minFee?: string
    remark?: string
  }

  type GroupDirectoryItem = {
    id: string
    parentId?: string
    name: string
    rootType: 'Demo' | 'Real' | 'Contest' | 'Prop'
    isRoot?: boolean
    groupCount?: number
    accountCount?: number
    sortOrder?: number
    children?: GroupDirectoryItem[]
  }

  type SubmitGroupDirectoryParams = {
    id?: string
    parentId: string
    name: string
    rootType: 'Demo' | 'Real' | 'Contest' | 'Prop'
  }

  type BatchUpdateAccountGroupParams = {
    ids: string[]
    patch: Partial<SubmitAccountGroupParams>
  }

  type SortAccountGroupSymbolsParams = {
    accountGroupId: string
    orderedIds: string[]
  }
}
