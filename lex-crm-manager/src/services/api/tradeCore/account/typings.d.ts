declare namespace Account {
  // 账号交易品种及配置-集合-参数
  type TradeSymbolListParams = {
    /**
     * 交易账户ID
     */
    accountId?: string | number
    /**
     * 交易品种
     */
    symbol?: string
    /**
     * 交易品种路径 例如 /test2/1/*
     */
    symbolPath?: string
    /**品种分类参数 */
    classify?: string
  }
  // 账号交易品种及配置-集合-列表
  type TradeSymbolListItem = {
    /**
     * 别名
     */
    alias?: string
    /**
     * 行情源代码
     */
    quoteSourceCode?: string
    /**
     * 行情源品种
     */
    quoteSourceSymbol?: string
    /**
     * 主键
     */
    id: number
    /**
     * 图标
     */
    imgUrl?: string
    /**
     * 备注
     */
    remark?: string
    /**
     * 状态
     */
    status?: API.Status
    /**
     * 品种名称
     */
    symbol: string
    symbolConf?: Symbol.SymbolConf
    /**
     * 品种组配置ID
     */
    symbolConfId?: number
    /**
     * 品种小数位
     */
    symbolDecimal?: number
    /**
     * 品种组ID
     */
    symbolGroupId?: number
    /**
     * 自定义添加的是否选中
     */
    checked?: boolean
    /**品种高开低收 */
    symbolNewTicker?: SymbolNewTicker
    /**第一口报价信息 */
    symbolNewPrice?: SymbolNewPrice
    /**账户组ID */
    accountGroupId?: string
    /**分类id */
    classify?: any
  }
  // 资金变更记录-分页-参数
  type MoneyRecordsPageListParams = API.PageParam & {
    /**账户id 必需 */
    accountId: any
  }
  // 资金变更记录-分页-列表
  type MoneyRecordsPageListItem = {
    /**
     * 账户ID
     */
    accountId?: number
    /**
     * 创建时间
     */
    createTime?: string
    /**
     * 主键
     */
    id?: number
    /**
     * 金额
     */
    money?: number
    /**
     * 旧余额
     */
    oldBalance?: number
    /**
     * 备注
     */
    remark?: string
    /**
     * 类型
     */
    type?: API.MoneyRecordsType
  }
  // 交易账户-分页-参数
  type AccountStatus = API.Status | 'FOLLOW' | 'EXPIRED' | 'CLOSED'
  type AccountType = 'REAL' | 'DEMO' | 'CONTEST' | 'PROP'
  type BalanceAdjustmentCode =
    | 'DEPOSIT'
    | 'WITHDRAWAL'
    | 'CREDIT_IN'
    | 'CREDIT_OUT'
    | 'COMMISSION'
    | 'INTEREST'
    | 'TAX'
    | 'DIVIDEND'
    | 'BONUS'
    | 'CHARGE'
    | 'CORRECTION'
  type AccountPageListParams = API.PageParam &
    API.SearchTimeParams & {
      name?: string
      clientId?: string
      clientAccount?: string
      keyword?: string
      accountIds?: string
      groupIds?: string[]
      statuses?: AccountStatus[]
      currencies?: string[]
      isTrade?: boolean
      isSimulate?: boolean
      noPositions?: boolean
      stoppedOut?: boolean
      online?: boolean
      marginCall?: boolean
      minBalance?: string
      maxBalance?: string
      orderByField?: string
      orderBy?: 'ASC' | 'DESC'
    }
  // 交易账户-分页-列表
  type AccountPageListItem = {
    /**
     * 账户组ID
     */
    accountGroupId: string
    /**
     * 客户ID
     */
    clientId: string
    /**
     * 创建时间
     */
    createTime?: string
    /**
     * 货币单位
     */
    currencyUnit?: string
    /**
     * 启用逐仓
     */
    enableIsolated?: boolean
    /**
     * 强平后补偿负结余
     */
    enableQphbcfjy?: boolean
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
     * 主键
     */
    id: string
    /**
     * 逐仓保证金
     */
    isolatedMargin?: number
    /**
     * 是否模拟
     */
    isSimulate?: boolean
    /**
     * 最近访问
     */
    lastVisitedTime?: string
    /**
     * 最近登录
     */
    lastLoginTime?: string
    /**
     * 保证金
     */
    margin?: number
    /**
     * 余额
     */
    money?: string
    /**
     * 历史总盈亏
     */
    totalProfit?: number
    /**
     * 名称
     */
    name?: string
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
    status: AccountStatus
    isTrade: boolean
    lastTradeTime?: string
    lastStopOutTime?: string
    /**
     * 用户账号 654321@163.com
     */
    userAccount: string
    /**用户名 */
    userName: string
    /**手机号 */
    userPhone: string
    /**区号 */
    userPhoneAreaCode?: string
    /**邮箱 */
    userEmail: string
    /**追加保证金比例 */
    addAdvanceCharge?: number
    /**强平比例 */
    compelCloseRatio?: number
    /**持仓总盈亏 */
    totalProfitLoss?: string
    /**小数位 */
    currencyDecimal?: number
    /**账户类型 (REAL/DEMO/CONTEST/PROP) */
    accountType?: AccountType
    /**杠杆倍数 */
    leverage?: number
    /**信用金 */
    credit?: string
    /**净值 */
    equity?: string
    /**可用保证金 */
    freeMargin?: string
    /**保证金水平 % */
    marginLevel?: string
    /**当日已平仓盈亏 */
    todayClosedProfit?: string
    /**隔夜利息 */
    swap?: string
    /**手续费 */
    commission?: string
    /**最近访问 IP */
    lastLoginIp?: string
    /**客户最近登录 IP 所在国家或地区 */
    lastLoginCountry?: string
    /**客户注册国家或地区 */
    country?: string
    /**所属券商 */
    brokerName?: string
    /**是否在线 */
    online?: boolean
    /**创建时间人 */
    createBy?: string
    /**过期时间 */
    expiredTime?: string
    /**注销时间 */
    closedTime?: string
    /**注销原因 */
    closeReason?: string
    /**账户有效期（天） */
    validityDays?: number
    /**有效期判断基准 */
    validityBasis?: 'LAST_VISIT' | 'REGISTERED' | 'LAST_TRADE'
    /**最大持仓数 */
    maxPositions?: number
    /**最大挂单数 */
    maxOrders?: number
    /**下次连接修改密码 */
    mustChangePassword?: boolean
    /**禁止修改密码 */
    forbidChangePassword?: boolean
    /**OTP 绑定状态 */
    otpBound?: boolean
    /**总入金 */
    totalDeposit?: string
    /**总出金 */
    totalWithdrawal?: string
  }
  // 交易账户-充值参数
  type RechargeParams = {
    accountId: string
    money: string
    remark: string
    type: 'DEPOSIT' | 'WITHDRAWAL'
    adjustmentType?: BalanceAdjustmentCode
    skipMarginCheck?: boolean
  }
  type CreateAccount = {
    accountGroupId: string
    clientId: string
    name: string
    remark?: string
    leverage?: number
    masterPassword?: string
    investorPassword?: string
  }
  type UpdateAccount = {
    id: string
    isTrade?: boolean
    name?: string
    remark?: string
    status?: API.Status
    accountGroupId?: string
    leverage?: number
    maxPositions?: number
    maxOrders?: number
    closeReason?: string
    mustChangePassword?: boolean
    forbidChangePassword?: boolean
    masterPassword?: string
    investorPassword?: string
  }
  type AccountCountSummary = {
    accountId?: string
    totalDeposit?: string
    totalWithdrawal?: string
    totalProfit?: string
    equity?: string
    balance?: string
  }
  // 高开低收，初始值
  type SymbolNewTicker = {
    quoteSourceCode: string
    symbol: string
    /**开盘价 */
    open: string
    /**收盘价 */
    close: string
    /**最低 */
    low: string
    /**最高 */
    high: string
  }
  type SymbolNewPrice = {
    /**卖交易量 */
    sellSize: string
    /**卖价 */
    sell: number
    /**买价 */
    buy: number
    /**时间戳 */
    id: number
    /**买交易量 */
    buySize: string
  }
}
