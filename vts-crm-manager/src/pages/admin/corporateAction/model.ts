import Big from 'big.js'

export type CorporateActionEventType = 'CASH_DIVIDEND' | 'STOCK_SPLIT' | 'REVERSE_SPLIT' | 'DIVIDEND_AND_SPLIT'

export const CORPORATE_ACTION_EVENT_TYPE_META: Record<
  CorporateActionEventType,
  { labelZh: string; labelEn: string; csvLabel: string; color: string }
> = {
  CASH_DIVIDEND: { labelZh: '现金分红', labelEn: 'Cash Dividend', csvLabel: 'Cash Dividend', color: 'blue' },
  STOCK_SPLIT: { labelZh: '拆股', labelEn: 'Stock Split', csvLabel: 'Stock Split', color: 'purple' },
  REVERSE_SPLIT: { labelZh: '合股', labelEn: 'Reverse Split', csvLabel: 'Reverse Split', color: 'orange' },
  DIVIDEND_AND_SPLIT: {
    labelZh: '现金分红&拆合股',
    labelEn: 'Cash Dividend & Split',
    csvLabel: 'Cash Dividend & Split',
    color: 'geekblue'
  }
}

export function isDividendType(eventType: string): boolean {
  return eventType === 'CASH_DIVIDEND' || eventType === 'DIVIDEND_AND_SPLIT'
}

export function isSplitType(eventType: string): boolean {
  return eventType === 'STOCK_SPLIT' || eventType === 'REVERSE_SPLIT' || eventType === 'DIVIDEND_AND_SPLIT'
}

function toBigStrict(value: string | number | null | undefined): Big | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  try {
    if (text.includes('/')) {
      const parts = text.split('/').map((p) => p.trim())
      if (parts.length === 2 && parts[0] && parts[1]) {
        const num = new Big(parts[0])
        const den = new Big(parts[1])
        if (den.eq(0)) return null
        return num.div(den)
      }
      return null
    }
    return new Big(text)
  } catch {
    return null
  }
}

export function formatSplitRatioLabel(splitRatio: string | number | null | undefined, eventType?: string, zh = true): string {
  if (splitRatio === null || splitRatio === undefined || String(splitRatio).trim() === '') return '--'
  const raw = String(splitRatio).trim()
  if (raw.includes('/')) {
    const [numStr, denStr] = raw.split('/').map((p) => p.trim())
    const num = toBigStrict(numStr)
    const den = toBigStrict(denStr)
    if (num && den && num.gt(0) && den.gt(0)) {
      if (eventType === 'REVERSE_SPLIT' || num.lt(den)) {
        return zh ? `${den.toString()} 合 ${num.toString()}` : `${den.toString()}-for-${num.toString()} Reverse Split`
      }
      return zh ? `${den.toString()} 拆 ${num.toString()}` : `${num.toString()}-for-${den.toString()} Split`
    }
  }
  const ratio = toBigStrict(raw)
  if (!ratio || ratio.lte(0)) return raw
  if (eventType === 'REVERSE_SPLIT' || ratio.lt(1)) {
    const inv = new Big(1).div(ratio).round(4, Big.roundHalfUp)
    return zh ? `${inv.toString()} 合 1` : `${inv.toString()}-for-1 Reverse Split`
  }
  return zh ? `1 拆 ${ratio.toString()}` : `${ratio.toString()}-for-1 Split`
}

export type CorporateActionProofreadRecord = {
  id?: string
  symbol: string
  eventType: CorporateActionEventType | string
  exDividendDate?: string
  recordDate?: string
  paymentDate?: string
  dividendAmount?: string | number | null
  dividendCurrency?: string | null
  splitRatio?: string | number | null
  source?: string
  updateTime?: string
  updateUser?: string
}

export type CorporateActionProofreadIssue = {
  index: number
  ruleCode: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
  reasonZh: string
  reasonEn: string
  record: CorporateActionProofreadRecord
}

export type CorporateActionProofreadOptions = {
  mode?: 'scan' | 'edit'
  referenceDate?: Date | string
}

function parseIsoDayUtc(dateStr: string | undefined | null): number | null {
  if (!dateStr) return null
  const normalized = String(dateStr).trim().slice(0, 10).replace(/\//g, '-')
  const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) return null
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

function normalizeDateKey(dateStr: string | undefined | null): string {
  if (!dateStr) return ''
  return String(dateStr).trim().slice(0, 10).replace(/\//g, '-')
}

/**
 * 9 Corporate Action Proofread Rules (from `权息数据.html`):
 * Split and Cash Dividend scans are performed separately (DIVIDEND_AND_SPLIT participates in both):
 * 1) Multiple split records (same symbol) share exDividendDate OR recordDate
 * 2) Multiple cash-dividend records (same symbol) share exDividendDate OR recordDate OR paymentDate
 * 3) dividendAmount <= 0 OR splitRatio <= 0 (when provided)
 * 4) Cash dividend or Dividend&Split record missing dividendAmount (or == 0)
 * 5) Cash dividend or Dividend&Split record missing paymentDate or dividendCurrency
 * 6) Split or Dividend&Split record missing splitRatio (or == 0)
 * 7) Dividend&Split record missing either dividendAmount or splitRatio (or == 0)
 * 8) Missing exDividendDate
 * 9) exDividendDate / recordDate / paymentDate is more than 360 days in the future (skipped in 'edit' mode)
 */
export function proofreadCorporateActions(
  records: readonly CorporateActionProofreadRecord[],
  options: CorporateActionProofreadOptions = {}
): CorporateActionProofreadIssue[] {
  const mode = options.mode ?? 'scan'
  const refMs =
    options.referenceDate instanceof Date
      ? Date.UTC(options.referenceDate.getUTCFullYear(), options.referenceDate.getUTCMonth(), options.referenceDate.getUTCDate())
      : typeof options.referenceDate === 'string'
      ? parseIsoDayUtc(options.referenceDate) ?? Date.now()
      : Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate())

  const maxFutureMs = refMs + 360 * 24 * 60 * 60 * 1000
  const issues: CorporateActionProofreadIssue[] = []

  // Pre-count duplicates separately for Split scan and Dividend scan (scoped per symbol)
  const splitExCounts = new Map<string, number>()
  const splitRecCounts = new Map<string, number>()
  const divExCounts = new Map<string, number>()
  const divRecCounts = new Map<string, number>()
  const divPayCounts = new Map<string, number>()

  const bump = (map: Map<string, number>, key: string) => {
    map.set(key, (map.get(key) ?? 0) + 1)
  }

  for (const rec of records) {
    const sym = (rec.symbol || '').trim().toUpperCase()
    const ex = normalizeDateKey(rec.exDividendDate)
    const rd = normalizeDateKey(rec.recordDate)
    const pd = normalizeDateKey(rec.paymentDate)

    if (isSplitType(rec.eventType)) {
      if (ex) bump(splitExCounts, `${sym}|${ex}`)
      if (rd) bump(splitRecCounts, `${sym}|${rd}`)
    }
    if (isDividendType(rec.eventType)) {
      if (ex) bump(divExCounts, `${sym}|${ex}`)
      if (rd) bump(divRecCounts, `${sym}|${rd}`)
      if (pd) bump(divPayCounts, `${sym}|${pd}`)
    }
  }

  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i]
    const sym = (rec.symbol || '').trim().toUpperCase()
    const ex = normalizeDateKey(rec.exDividendDate)
    const rd = normalizeDateKey(rec.recordDate)
    const pd = normalizeDateKey(rec.paymentDate)

    const divVal = toBigStrict(rec.dividendAmount)
    const splitVal = toBigStrict(rec.splitRatio)
    const isDiv = isDividendType(rec.eventType)
    const isSpl = isSplitType(rec.eventType)
    const isBoth = rec.eventType === 'DIVIDEND_AND_SPLIT'

    // Rule 1: duplicate ex-date or record-date among split records
    if (isSpl && ((ex && (splitExCounts.get(`${sym}|${ex}`) ?? 0) > 1) || (rd && (splitRecCounts.get(`${sym}|${rd}`) ?? 0) > 1))) {
      issues.push({
        index: i,
        ruleCode: 1,
        reasonZh: '错误 1：多条拆合股数据存在相同的除权除息日或股权登记日',
        reasonEn: 'Rule 1: Duplicate ex-dividend date or record date among split records',
        record: rec
      })
    }

    // Rule 2: duplicate ex-date, record-date, or payment-date among cash dividend records
    if (
      isDiv &&
      ((ex && (divExCounts.get(`${sym}|${ex}`) ?? 0) > 1) ||
        (rd && (divRecCounts.get(`${sym}|${rd}`) ?? 0) > 1) ||
        (pd && (divPayCounts.get(`${sym}|${pd}`) ?? 0) > 1))
    ) {
      issues.push({
        index: i,
        ruleCode: 2,
        reasonZh: '错误 2：多条现金分红数据存在相同的除权除息日、股权登记日或派息日',
        reasonEn: 'Rule 2: Duplicate ex-dividend, record, or payment date among cash dividend records',
        record: rec
      })
    }

    // Rule 3: dividendAmount <= 0 or splitRatio <= 0 when provided
    const hasDivInput = rec.dividendAmount !== null && rec.dividendAmount !== undefined && String(rec.dividendAmount).trim() !== ''
    const hasSplitInput = rec.splitRatio !== null && rec.splitRatio !== undefined && String(rec.splitRatio).trim() !== ''
    if ((hasDivInput && (!divVal || divVal.lte(0))) || (hasSplitInput && (!splitVal || splitVal.lte(0)))) {
      issues.push({
        index: i,
        ruleCode: 3,
        reasonZh: '错误 3：派息金额或拆合股比例小于等于零',
        reasonEn: 'Rule 3: Dividend amount or split ratio is <= 0',
        record: rec
      })
    }

    // Rule 4: Cash dividend or combined missing dividendAmount (or zero)
    if (isDiv && (!divVal || divVal.eq(0))) {
      issues.push({
        index: i,
        ruleCode: 4,
        reasonZh: '错误 4：现金分红记录缺少派息金额或为零值',
        reasonEn: 'Rule 4: Cash dividend record missing dividend amount or value is 0',
        record: rec
      })
    }

    // Rule 5: Cash dividend or combined missing paymentDate or dividendCurrency
    if (isDiv && (!pd || !rec.dividendCurrency?.trim())) {
      issues.push({
        index: i,
        ruleCode: 5,
        reasonZh: '错误 5：现金分红记录缺少派息日或货币单位',
        reasonEn: 'Rule 5: Cash dividend record missing payment date or currency',
        record: rec
      })
    }

    // Rule 6: Split or combined missing splitRatio (or zero)
    if (isSpl && (!splitVal || splitVal.eq(0))) {
      issues.push({
        index: i,
        ruleCode: 6,
        reasonZh: '错误 6：拆合股记录缺少拆合股比例或为零值',
        reasonEn: 'Rule 6: Split record missing split ratio or value is 0',
        record: rec
      })
    }

    // Rule 7: Combined record missing either dividendAmount or splitRatio (or zero)
    if (isBoth && (!divVal || divVal.eq(0) || !splitVal || splitVal.eq(0))) {
      issues.push({
        index: i,
        ruleCode: 7,
        reasonZh: '错误 7：现金分红&拆合股记录缺少派息金额或拆合股比例',
        reasonEn: 'Rule 7: Dividend & Split record missing dividend amount or split ratio',
        record: rec
      })
    }

    // Rule 8: Missing exDividendDate
    if (!ex) {
      issues.push({
        index: i,
        ruleCode: 8,
        reasonZh: '错误 8：缺少除权除息日',
        reasonEn: 'Rule 8: Missing ex-dividend date',
        record: rec
      })
    }

    // Rule 9: Any date > 360 days in future (skipped on edit/add)
    if (mode === 'scan') {
      const exMs = parseIsoDayUtc(ex)
      const rdMs = parseIsoDayUtc(rd)
      const pdMs = parseIsoDayUtc(pd)
      if ((exMs !== null && exMs > maxFutureMs) || (rdMs !== null && rdMs > maxFutureMs) || (pdMs !== null && pdMs > maxFutureMs)) {
        issues.push({
          index: i,
          ruleCode: 9,
          reasonZh: '错误 9：除权除息日、股权登记日或派息日在 360 天后',
          reasonEn: 'Rule 9: Ex-dividend, record, or payment date is more than 360 days in the future',
          record: rec
        })
      }
    }
  }

  return issues
}

function escapeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return ''
  const str = String(raw)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * CSV Export per `权息数据.html`:
 * Default filename: Dividend&Splits.csv
 * Headers: symbol,type,ex-dividend date,record date,dividend,currency,payment date,split,source,update time,update from
 * Type exported in English; dividend & split as raw numbers/ratios.
 */
export function exportCorporateActionsCsv(records: readonly CorporateActionProofreadRecord[]): string {
  const header = 'symbol,type,ex-dividend date,record date,dividend,currency,payment date,split,source,update time,update from'
  const lines = records.map((rec) => {
    const meta = CORPORATE_ACTION_EVENT_TYPE_META[rec.eventType as CorporateActionEventType]
    const typeEn = meta?.csvLabel || rec.eventType
    return [
      escapeCsvCell(rec.symbol),
      escapeCsvCell(typeEn),
      escapeCsvCell(rec.exDividendDate || ''),
      escapeCsvCell(rec.recordDate || ''),
      escapeCsvCell(rec.dividendAmount ?? ''),
      escapeCsvCell(rec.dividendCurrency || ''),
      escapeCsvCell(rec.paymentDate || ''),
      escapeCsvCell(rec.splitRatio ?? ''),
      escapeCsvCell(rec.source || 'MANUAL'),
      escapeCsvCell(rec.updateTime || ''),
      escapeCsvCell(rec.updateUser || '')
    ].join(',')
  })
  return [header, ...lines].join('\n')
}

export type ParsedCorporateActionCsv = {
  records: CorporateActionProofreadRecord[]
  skipped: number
}

function parseEventTypeFromCsv(
  rawType: string | undefined,
  hasDividend: boolean,
  hasSplit: boolean,
  splitVal: Big | null
): CorporateActionEventType {
  const normalized = (rawType || '').trim().toLowerCase()
  if (normalized.includes('dividend') && normalized.includes('split')) return 'DIVIDEND_AND_SPLIT'
  if (normalized.includes('reverse') || normalized.includes('合股')) return 'REVERSE_SPLIT'
  if (normalized.includes('split') || normalized.includes('拆股')) return 'STOCK_SPLIT'
  if (normalized.includes('dividend') || normalized.includes('分红')) return 'CASH_DIVIDEND'
  if (hasDividend && hasSplit) return 'DIVIDEND_AND_SPLIT'
  if (hasSplit) {
    return splitVal && splitVal.lt(1) ? 'REVERSE_SPLIT' : 'STOCK_SPLIT'
  }
  return 'CASH_DIVIDEND'
}

/**
 * Parse Corporate Action CSV (order-independent headers, requires symbol, ex-dividend date, and dividend or split).
 */
export function parseCorporateActionsCsv(csvText: string): ParsedCorporateActionCsv {
  const rawLines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (rawLines.length < 2) return { records: [], skipped: 0 }

  const headers = rawLines[0].split(',').map((h) => h.trim().toLowerCase())
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h))

  const iSymbol = idx(['symbol'])
  const iType = idx(['type', 'eventtype', 'event_type'])
  const iExDate = idx(['ex-dividend date', 'ex_dividend_date', 'exdividenddate'])
  const iRecDate = idx(['record date', 'record_date', 'recorddate'])
  const iDiv = idx(['dividend', 'dividendamount', 'dividend_amount'])
  const iCurrency = idx(['currency', 'dividendcurrency', 'dividend_currency'])
  const iPayDate = idx(['payment date', 'payment_date', 'paymentdate'])
  const iSplit = idx(['split', 'splitratio', 'split_ratio'])
  const iSource = idx(['source'])

  if (iSymbol < 0 || iExDate < 0 || (iDiv < 0 && iSplit < 0)) {
    return { records: [], skipped: rawLines.length - 1 }
  }

  const records: CorporateActionProofreadRecord[] = []
  let skipped = 0

  for (let r = 1; r < rawLines.length; r += 1) {
    const cols = rawLines[r].split(',').map((c) => c.trim())
    const symbol = cols[iSymbol]
    const exDate = normalizeDateKey(cols[iExDate])
    const rawDiv = iDiv >= 0 ? cols[iDiv] : ''
    const rawSplit = iSplit >= 0 ? cols[iSplit] : ''

    if (!symbol || !exDate || (!rawDiv && !rawSplit)) {
      skipped += 1
      continue
    }

    const divVal = rawDiv ? toBigStrict(rawDiv) : null
    const splitVal = rawSplit ? toBigStrict(rawSplit) : null
    if ((rawDiv && !divVal) || (rawSplit && !splitVal)) {
      skipped += 1
      continue
    }

    const eventType = parseEventTypeFromCsv(iType >= 0 ? cols[iType] : undefined, Boolean(rawDiv), Boolean(rawSplit), splitVal)

    records.push({
      symbol,
      eventType,
      exDividendDate: exDate,
      recordDate: iRecDate >= 0 ? normalizeDateKey(cols[iRecDate]) || undefined : undefined,
      paymentDate: iPayDate >= 0 ? normalizeDateKey(cols[iPayDate]) || undefined : undefined,
      dividendAmount: rawDiv ? divVal!.toString() : undefined,
      dividendCurrency: iCurrency >= 0 && cols[iCurrency] ? cols[iCurrency].toUpperCase() : 'USD',
      splitRatio: rawSplit || undefined,
      source: iSource >= 0 && cols[iSource] ? cols[iSource] : 'CSV_IMPORT'
    })
  }

  return { records, skipped }
}
