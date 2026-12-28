import qs from 'qs'

import {
  formatMultipleValueSubmit,
  formatSymbolConf,
  transformTradeFeeSubmit,
  transformTradeInventorySubmit,
  transformTradePrepaymentConfSubmit,
  transformTradeTimeSubmit
} from '@/utils/business'
import { deleteEmptyProperty } from '@/utils/helpers'
import { request } from '@/utils/request'

// 交易品种-新增
export async function addSymbol(body: Symbol.SubmitSymbolParams) {
  return request<API.Response>('/api/trade-core/coreApi/symbols/add', {
    method: 'POST',
    data: body
  })
}

// 交易品种-修改
export async function updateSymbol(body: Symbol.SubmitSymbolParams) {
  return request<API.Response>('/api/trade-core/coreApi/symbols/update', {
    method: 'POST',
    data: body
  })
}

function serializeDetailForSubmit(detail: Symbol.SymbolListItem, overrides: Partial<Symbol.SubmitSymbolParams>): Symbol.SubmitSymbolParams {
  const merged = {
    ...detail,
    ...overrides
  } as Record<string, unknown>

  const stringifyField = (val: unknown, transformer?: (input: never) => string): unknown => {
    if (val === undefined || val === null || typeof val === 'string') return val
    if (transformer) {
      return transformer(val as never)
    }
    return JSON.stringify(val)
  }

  return {
    ...(merged as unknown as Symbol.SubmitSymbolParams),
    orderType: formatMultipleValueSubmit(merged.orderType),
    spreadConf: stringifyField(merged.spreadConf) as Symbol.SubmitSymbolParams['spreadConf'],
    prepaymentConf: stringifyField(
      merged.prepaymentConf,
      transformTradePrepaymentConfSubmit as (input: never) => string
    ) as Symbol.SubmitSymbolParams['prepaymentConf'],
    tradeTimeConf: stringifyField(
      merged.tradeTimeConf,
      transformTradeTimeSubmit as (input: never) => string
    ) as Symbol.SubmitSymbolParams['tradeTimeConf'],
    transactionFeeConf: stringifyField(
      merged.transactionFeeConf,
      transformTradeFeeSubmit as (input: never) => string
    ) as Symbol.SubmitSymbolParams['transactionFeeConf'],
    quotationConf:
      typeof merged.quotationConf === 'string'
        ? (merged.quotationConf as unknown as Symbol.QuotationConf)
        : (JSON.stringify(deleteEmptyProperty((merged.quotationConf as Record<string, unknown>) || {})) as unknown as Symbol.QuotationConf),
    holdingCostConf: stringifyField(
      merged.holdingCostConf,
      transformTradeInventorySubmit as (input: never) => string
    ) as Symbol.SubmitSymbolParams['holdingCostConf']
  }
}

// 交易品种-批量修改（组合真实接口 getSymbolDetail + updateSymbol，仅覆写发生变更的字段）
export async function batchUpdateSymbols(body: Symbol.BatchUpdateSymbolParams): Promise<API.Response<Symbol.BatchUpdateResult>> {
  const failedIds: string[] = []
  let successCount = 0

  for (const id of body.ids) {
    try {
      const detailRes = await getSymbolDetail({ id })
      if (!detailRes?.success || !detailRes.data) {
        failedIds.push(id)
        continue
      }
      const payload = serializeDetailForSubmit(detailRes.data, { ...body.patch, id })
      const updateRes = await updateSymbol(payload)
      if (updateRes?.success) {
        successCount += 1
      } else {
        failedIds.push(id)
      }
    } catch {
      failedIds.push(id)
    }
  }

  const msg = failedIds.length > 0 ? `操作完成，有 ${failedIds.length} 个品种修改失败！` : '操作成功'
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

// 交易品种-复制（组合真实接口 getSymbolDetail + addSymbol）
export async function copySymbol(body: Symbol.CopySymbolParams): Promise<API.Response> {
  const detailRes = await getSymbolDetail({ id: body.id })
  if (!detailRes?.success || !detailRes.data) {
    const errMsg = detailRes?.msg || '获取源品种详情失败'
    return {
      success: false,
      code: 500,
      msg: errMsg,
      message: errMsg,
      data: undefined
    }
  }
  const payload = serializeDetailForSubmit(detailRes.data, {
    id: undefined,
    symbol: body.symbol,
    codeSuffix: body.codeSuffix
  })
  return addSymbol(payload)
}

// 交易品种-移动到目标目录（组合真实接口 getSymbolDetail + updateSymbol）
export async function moveSymbols(body: Symbol.MoveSymbolsParams): Promise<API.Response<Symbol.BatchUpdateResult>> {
  const numericGroupId = Number(body.targetSymbolGroupId)
  const targetGroupId = Number.isNaN(numericGroupId) ? body.targetSymbolGroupId : numericGroupId
  return batchUpdateSymbols({
    ids: body.ids,
    patch: { symbolGroupId: targetGroupId as number }
  })
}

// 交易品种-删除
export async function removeSymbol(body: API.IdParam) {
  return request<API.Response>(`/api/trade-core/coreApi/symbols/remove?${qs.stringify(body)}`, {
    method: 'POST'
  })
}

// 交易品种分页列表
export async function getSymbolPageList(params?: Symbol.SymbolPageParams) {
  return request<API.Response<API.PageResult<Symbol.SymbolListItem>>>('/api/trade-core/coreApi/symbols/page', {
    method: 'GET',
    params
  })
}

// 交易品种详情页
export async function getSymbolDetail(params: API.IdParam) {
  return request<API.Response<Symbol.SymbolListItem>>('/api/trade-core/coreApi/symbols/detail', {
    method: 'GET',
    params
  }).then((res) => {
    if (res.data?.symbolConf) {
      const symbolConf = formatSymbolConf(res.data?.symbolConf)
      res.data = {
        symbolConf,
        ...res.data,
        // 展开方便回显
        ...symbolConf
      }
    }
    return res
  })
}

// 获取后台配置的全部品种列表，用于验证汇率品种是否配置
export async function getAllSymbols(params?: API.PageParam) {
  return request<API.Response<Symbol.AllSymbolItem[]>>('/api/trade-core/coreApi/symbols/list', {
    method: 'GET',
    params
  })
}
