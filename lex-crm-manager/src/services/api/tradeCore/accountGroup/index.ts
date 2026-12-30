import qs from 'qs'

import { parseJsonFields } from '@/utils'
import {
  formatSymbolConf,
  transformTradeFeeShow,
  transformTradeInventoryShow,
  transformTradePrepaymentConfShow,
  transformTradeTimeShow
} from '@/utils/business'
import { request } from '@/utils/request'

// 交易账户组-分页
export async function getAccountGroupPageList(params?: AccountGroup.AccountGroupPageListParams) {
  return request<API.Response<API.PageResult<AccountGroup.AccountGroupPageListItem>>>('/api/trade-core/coreApi/accountGroup/list', {
    method: 'GET',
    params
  })
}

// 交易账户组-详情
export async function getAccountGroupDetail(params?: API.IdParam) {
  return request<API.Response<AccountGroup.AccountGroupPageListItem>>('/api/trade-core/coreApi/accountGroup/detail', {
    method: 'GET',
    params
  }).then((res) => {
    if (res.success && res.data) {
      const synopsis = res.data.synopsis
      if (synopsis && typeof synopsis === 'string') {
        // 解析账户介绍内容回显
        try {
          res.data.synopsis = JSON.parse(synopsis)
        } catch {
          res.data.synopsis = []
        }
        if (!Array.isArray(res.data.synopsis)) {
          // 默认创建一条
          res.data.synopsis = [
            {
              language: 'zh-TW', // 语言编码
              name: '', // 账户名称
              abbr: '', // 账户属性缩写标签
              tag: '', // 标签
              remark: '', // 简介
              list: [
                {
                  title: '', // 标题
                  content: '' // 内容
                }
              ]
            }
          ]
        }
      }
    }
    return res
  })
}

// 交易账户组-新增
export async function addAccountGroup(body: AccountGroup.SubmitAccountGroupParams) {
  return request<API.Response>('/api/trade-core/coreApi/accountGroup/add', {
    method: 'POST',
    data: body
  })
}

// 交易账户组-修改
export async function updateAccountGroup(body: AccountGroup.SubmitAccountGroupParams) {
  return request<API.Response>('/api/trade-core/coreApi/accountGroup/update', {
    method: 'POST',
    data: body
  })
}

// 交易账户组-克隆
export async function cloneAccountGroup(body: AccountGroup.CloneAccountGroupParams) {
  return request<API.Response>('/api/trade-core/coreApi/accountGroup/clone', {
    method: 'POST',
    data: body
  })
}

// 交易账户组-删除
export async function removeAccountGroup(body: API.IdParam) {
  return request<API.Response>(`/api/trade-core/coreApi/accountGroup/remove?${qs.stringify(body)}`, {
    method: 'POST'
  })
}

// ================================

// 交易账户组关联产品-分页
export async function getAccountGroupSymbolList(params?: AccountGroup.AccountGroupSymbolPageListParam) {
  return request<API.Response<API.PageResult<AccountGroup.AccountGroupSymbolPageListItem>>>(
    '/api/trade-core/coreApi/accountGroup/symbol/list',
    {
      method: 'GET',
      params
    }
  ).then((res) => {
    if (res.data?.records?.length) {
      res.data.records = res.data.records.map((item: any) => {
        if (item.symbolConf) {
          parseJsonFields(item, ['symbolConf'])
          item.symbolConf = formatSymbolConf(item.symbolConf)
        }
        return item
      })
    }

    return res
  })
}

// 交易账户组关联产品配置-详情
export async function getAccountGroupConfigDetail(params?: API.IdParam) {
  return request<API.Response<Symbol.SymbolConf>>('/api/trade-core/coreApi/accountGroup/conf/detail', {
    method: 'GET',
    params
  }).then((res) => {
    let data: any = res?.data || {}

    if (res.success) {
      // 字符串对象转对象
      data = parseJsonFields(data, [
        'prepaymentConf', // 预付款配置
        'spreadConf', // 点差配置
        'tradeTimeConf', // 交易时间配置
        'quotationConf', // 报价配置
        'transactionFeeConf', // 手续费配置
        'holdingCostConf' // 库存费配置
      ])

      // 预付款配置回显处理
      if (data?.prepaymentConf) {
        // @ts-ignore
        data.prepaymentConf = transformTradePrepaymentConfShow(data.prepaymentConf)
      }

      // 库存费配置回显处理
      if (data?.holdingCostConf) {
        // @ts-ignore
        data.holdingCostConf = transformTradeInventoryShow(data.holdingCostConf)
      }

      // 交易时间配置回显处理
      if (data?.tradeTimeConf) {
        // @ts-ignore
        data.tradeTimeConf = transformTradeTimeShow(data.tradeTimeConf)
      }

      // 手续费配置回显处理
      if (data?.transactionFeeConf) {
        // @ts-ignore
        data.transactionFeeConf = transformTradeFeeShow(data.transactionFeeConf)
      }

      // 重新赋值
      res.data = data
    }

    return res
  })
}

// 交易账户组关联产品配置 修改
export async function updateAccountGroupConfig(body: AccountGroup.UpdateAccountGroupConfig) {
  return request<API.Response>('/api/trade-core/coreApi/accountGroup/conf/edit', {
    method: 'POST',
    data: body
  })
}

// 交易账户组关联产品-新增/修改
export async function saveAccountGroupSymbol(body: AccountGroup.AddOrUpdateAccountGroupSymbol) {
  return request<API.Response>('/api/trade-core/coreApi/accountGroup/symbol/save', {
    method: 'POST',
    data: body
  })
}

// 交易账户组关联产品 默认/自定义开关
export async function switchAccountGroupSymbolDefault(params?: AccountGroup.SwitchAccountGroupSymbol) {
  return request<API.Response>('/api/trade-core/coreApi/accountGroup/symbol/switch', {
    method: 'GET',
    params
  })
}

// 交易账户组-批量修改（组合真实接口 getAccountGroupDetail + updateAccountGroup，仅覆写修改字段）
export async function batchUpdateAccountGroups(
  body: AccountGroup.BatchUpdateAccountGroupParams
): Promise<API.Response<{ totalCount: number; successCount: number; failedCount: number; failedIds: string[] }>> {
  const failedIds: string[] = []
  let successCount = 0

  for (const id of body.ids) {
    try {
      const detailRes = await getAccountGroupDetail({ id })
      if (!detailRes?.success || !detailRes.data) {
        failedIds.push(id)
        continue
      }
      const detail = detailRes.data
      const synopsisStr = typeof detail.synopsis === 'string' ? detail.synopsis : detail.synopsis ? JSON.stringify(detail.synopsis) : ''
      const payload: AccountGroup.SubmitAccountGroupParams = {
        ...detail,
        ...body.patch,
        id: detail.id ?? id,
        isSimulate: body.patch.isSimulate !== undefined ? body.patch.isSimulate : Boolean(detail.isSimulate),
        synopsis: body.patch.synopsis !== undefined ? body.patch.synopsis : synopsisStr
      }
      const updateRes = await updateAccountGroup(payload)
      if (updateRes?.success) {
        successCount += 1
      } else {
        failedIds.push(id)
      }
    } catch {
      failedIds.push(id)
    }
  }

  const msg = failedIds.length > 0 ? `批量更新完成，成功 ${successCount} 条，失败 ${failedIds.length} 条` : '操作成功'
  return {
    success: successCount > 0,
    code: successCount > 0 ? 200 : 500,
    msg,
    message: msg,
    data: {
      totalCount: body.ids.length,
      successCount,
      failedCount: failedIds.length,
      failedIds
    }
  }
}

// 交易账户组-导入 JSON（组合真实接口 addAccountGroup 逐条创建）
export async function importAccountGroupsJson(
  body: AccountGroup.SubmitAccountGroupParams[]
): Promise<API.Response<{ totalCount: number; successCount: number; failedCount: number }>> {
  let successCount = 0
  let failedCount = 0

  for (const item of body) {
    try {
      const res = await addAccountGroup(item)
      if (res?.success) {
        successCount += 1
      } else {
        failedCount += 1
      }
    } catch {
      failedCount += 1
    }
  }

  const msg = failedCount > 0 ? `导入完成：成功 ${successCount} 条，失败 ${failedCount} 条` : '导入成功'
  return {
    success: successCount > 0,
    code: successCount > 0 ? 200 : 500,
    msg,
    message: msg,
    data: {
      totalCount: body.length,
      successCount,
      failedCount
    }
  }
}

// 交易账户组关联产品-删除
export async function deleteAccountGroupSymbol(body: API.IdParam) {
  return request<API.Response>(`/api/trade-core/coreApi/accountGroup/symbol/delete?${qs.stringify(body)}`, {
    method: 'GET'
  })
}
