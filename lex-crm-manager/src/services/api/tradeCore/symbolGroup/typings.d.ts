declare namespace SymbolGroup {
  type SymbolGroupTreeParams = {
    keyword?: string
    status?: API.Status
  }

  type SubmitSymbolGroupParams = {
    /**
     * 组名称
     */
    groupName: string
    /**
     * 主键
     */
    id?: string | undefined
    /**
     * 父级ID
     */
    parentId?: number | string
    /**
     * 备注
     */
    remark?: string
    /**
     * 13 语言名称映射（en-US 必填）
     */
    localeNames?: Record<string, string>
    /**
     * 类别图标
     */
    iconUrl?: string
    /**
     * 状态：ENABLE | DISABLED
     */
    status?: API.Status
    /**
     * 排序权重
     */
    sortOrder?: number
  }

  type SortSymbolGroupParams = {
    items: Array<{
      id: string
      parentId: string
      sortOrder: number
    }>
  }

  type UpdateSymbolGroupStatusParams = {
    id: string
    status: API.Status
  }

  // 交易品种组-树形结构
  type SymbolGroupTreeItem = {
    children?: SymbolGroupTreeItem[]
    /**
     * 组名称
     */
    title: string
    hasChildren?: boolean
    id?: number | string
    parentId?: number | string
    parentName?: string
    /**
     * 备注
     */
    remark?: string
    localeNames?: Record<string, string>
    iconUrl?: string
    status?: API.Status
    sortOrder?: number
    symbolCount?: number
    openPositionCount?: number
  }
}
