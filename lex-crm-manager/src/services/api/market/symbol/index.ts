import { request } from '@/utils/request'

// 产品K线数据-分页
export async function getSymbolKlineList(params?: API.PageParam) {
  return request<API.Response<API.PageResult<MarketSymbol.SymbolKlineListItem>>>('/api/trade-market/marketApi/symbol/klineList', {
    method: 'GET',
    params
  })
}
