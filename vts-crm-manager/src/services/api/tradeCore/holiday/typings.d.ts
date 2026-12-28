declare namespace Holiday {
  // 假期日历-新增或修改
  type SubmitHolidayParams = {
    /**
     * 描述
     */
    describeInfo?: string
    /**
     * 结束时间
     */
    endTime: string
    /**
     * 主键
     */
    id?: string | number
    /**
     * 每年重复
     */
    repeatYear: boolean
    /**
     * 开始时间
     */
    startTime: string
    /**
     * 状态
     */
    status: API.Status
    /**
     * 交易品种
     */
    symbols: string
    /**
     * 优先级排序（可选，兼容后端扩展）
     */
    sortOrder?: number
  }
  // 分页
  type HolidayPageListItem = {
    /**
     * 描述
     */
    describeInfo?: string
    /**
     * 结束时间
     */
    endTime: string
    /**
     * 主键
     */
    id?: string | number
    /**
     * 每年重复
     */
    repeatYear: boolean
    /**
     * 开始时间
     */
    startTime: string
    /**
     * 状态
     */
    status: API.Status
    /**
     * 交易品种
     */
    symbols: string
    /**
     * 优先级排序（可选）
     */
    sortOrder?: number
  }
  type HolidayWindow = {
    startTime: number
    endTime: number
  }
  type SymbolHolidayStatus = {
    /**
     * true=当前处于假期中（休市），false=非假期
     */
    isHoliday: boolean
    /**
     * 合并重叠/相邻假期后的当前假期结束时间（UTC epoch ms）
     */
    endTime: number | null
    /**
     * 未来 35 天内已投影并合并的生效假期区间
     */
    windows: HolidayWindow[]
  }
}
