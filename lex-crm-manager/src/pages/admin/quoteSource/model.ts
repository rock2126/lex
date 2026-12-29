import Big from 'big.js'

export const WIPE_VERIFY_CODE = 'XASD29SA' as const

export function verifyWipeCode(input: string | null | undefined): boolean {
  return typeof input === 'string' && input === WIPE_VERIFY_CODE
}

export type DefaultQuoteRange = {
  startTime: number
  endTime: number
  startDateStr: string
  endDateStr: string
}

/**
 * V2.1.0 quote query default range = today (00:00:00.000 ~ 23:59:59.999 local time).
 */
export function getDefaultQuoteRange(now: Date = new Date()): DefaultQuoteRange {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const ymd = `${start.getFullYear()}-${pad2(start.getMonth() + 1)}-${pad2(start.getDate())}`
  return {
    startTime: start.getTime(),
    endTime: end.getTime(),
    startDateStr: `${ymd} 00:00:00`,
    endDateStr: `${ymd} 23:59:59`
  }
}

function toBigStrict(value: string | number | null | undefined): Big | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  try {
    return new Big(text)
  } catch {
    return null
  }
}

/**
 * Gap percent formula per prototype:
 * (|A| - |B|) / |B| * 100%, where B is the price with smaller absolute value.
 */
export function calculatePriceGapPercent(price1: Big, price2: Big): Big | null {
  const abs1 = price1.abs()
  const abs2 = price2.abs()
  const a = abs1.gte(abs2) ? abs1 : abs2
  const b = abs1.gte(abs2) ? abs2 : abs1
  if (b.eq(0)) return null
  return a.minus(b).div(b).times(100)
}

export type TickRecord = {
  id?: string
  symbol: string
  timestamp: number
  bid: string | number
  ask: string | number
  last: string | number
  volume?: string | number
  turnover?: string | number
  direction?: 0 | 1 | 2 | number
  source?: string
}

export type ProofreadIssue<T> = {
  index: number
  ruleCode: 1 | 2 | 3 | 4 | 5 | 6
  reasonZh: string
  reasonEn: string
  record: T
}

export type TickProofreadOptions = {
  allowNegativePrice?: boolean
  gapThresholdPercent?: number | string
  mode?: 'scan' | 'edit'
}

/**
 * 6 Tick Proofread Rules (from `实时报价.html`):
 * 1) Current tick timestamp < previous tick timestamp
 * 2) !allowNegativePrice && any of (last, bid, ask) < 0
 * 3) !allowNegativePrice && any of (last, bid, ask) === 0
 * 4) volume < 0 || turnover < 0
 * 5) negative spread: ask (买价) < bid (卖价)
 * 6) Adjacent ticks' last price gap > N% (skipped in 'edit' mode)
 */
export function proofreadTicks(ticks: readonly TickRecord[], options: TickProofreadOptions = {}): ProofreadIssue<TickRecord>[] {
  const allowNegative = Boolean(options.allowNegativePrice)
  const mode = options.mode ?? 'scan'
  const gapThreshold = toBigStrict(options.gapThresholdPercent ?? 10)
  const issues: ProofreadIssue<TickRecord>[] = []

  for (let i = 0; i < ticks.length; i += 1) {
    const curr = ticks[i]
    const prev = i > 0 ? ticks[i - 1] : null
    const bid = toBigStrict(curr.bid)
    const ask = toBigStrict(curr.ask)
    const last = toBigStrict(curr.last)
    const volume = toBigStrict(curr.volume ?? 0)
    const turnover = toBigStrict(curr.turnover ?? 0)

    if (prev && curr.timestamp < prev.timestamp) {
      issues.push({
        index: i,
        ruleCode: 1,
        reasonZh: '错误 1：当前 Tick 时间小于上个 Tick 时间',
        reasonEn: 'Rule 1: Current tick timestamp is earlier than previous tick',
        record: curr
      })
    }

    if (!allowNegative && ((last && last.lt(0)) || (bid && bid.lt(0)) || (ask && ask.lt(0)))) {
      issues.push({
        index: i,
        ruleCode: 2,
        reasonZh: '错误 2：不支持负数价格的品种存在负数报价',
        reasonEn: 'Rule 2: Negative price detected on non-negative symbol',
        record: curr
      })
    }

    if (!allowNegative && ((last && last.eq(0)) || (bid && bid.eq(0)) || (ask && ask.eq(0)))) {
      issues.push({
        index: i,
        ruleCode: 3,
        reasonZh: '错误 3：不支持负数价格的品种存在零值报价',
        reasonEn: 'Rule 3: Zero price detected on non-negative symbol',
        record: curr
      })
    }

    if ((volume && volume.lt(0)) || (turnover && turnover.lt(0))) {
      issues.push({
        index: i,
        ruleCode: 4,
        reasonZh: '错误 4：成交量或成交额为负数',
        reasonEn: 'Rule 4: Negative volume or turnover',
        record: curr
      })
    }

    if (ask && bid && ask.lt(bid)) {
      issues.push({
        index: i,
        ruleCode: 5,
        reasonZh: '错误 5：买价小于卖价（点差为负数）',
        reasonEn: 'Rule 5: Ask is less than bid (negative spread)',
        record: curr
      })
    }

    if (mode === 'scan' && prev && last && gapThreshold && gapThreshold.gt(0)) {
      const prevLast = toBigStrict(prev.last)
      if (prevLast) {
        const gapPct = calculatePriceGapPercent(prevLast, last)
        if (gapPct && gapPct.gt(gapThreshold)) {
          issues.push({
            index: i,
            ruleCode: 6,
            reasonZh: `错误 6：相邻 Tick 最新价跳空超过 ${gapThreshold.toString()}%（实际 ${gapPct.toFixed(2)}%）`,
            reasonEn: `Rule 6: Adjacent tick last price gap exceeds ${gapThreshold.toString()}% (${gapPct.toFixed(2)}%)`,
            record: curr
          })
        }
      }
    }
  }

  return issues
}

export type KlineRecord = {
  id?: string
  symbol?: string
  klineType?: string
  klineTime: number
  open: string | number
  high: string | number
  low: string | number
  close: string | number
  tickVolume?: string | number
  volume?: string | number
  turnover?: string | number
}

export type KlineProofreadOptions = {
  allowNegativePrice?: boolean
  gapThresholdPercent?: number | string
  mode?: 'scan' | 'edit'
}

/**
 * 6 Historical K-line Proofread Rules (from `历史报价.html`):
 * 1) Current klineTime <= previous klineTime
 * 2) high < any of (open, low, close) || low > any of (open, high, close)
 * 3) !allowNegativePrice && any of (open, high, low, close) < 0
 * 4) !allowNegativePrice && any of (open, high, low, close) === 0
 * 5) tickVolume < 0 || volume < 0 || turnover < 0
 * 6) Previous close vs current open gap > N% (skipped in 'edit' mode)
 */
export function proofreadKlines(klines: readonly KlineRecord[], options: KlineProofreadOptions = {}): ProofreadIssue<KlineRecord>[] {
  const allowNegative = Boolean(options.allowNegativePrice)
  const mode = options.mode ?? 'scan'
  const gapThreshold = toBigStrict(options.gapThresholdPercent ?? 10)
  const issues: ProofreadIssue<KlineRecord>[] = []

  for (let i = 0; i < klines.length; i += 1) {
    const curr = klines[i]
    const prev = i > 0 ? klines[i - 1] : null
    const open = toBigStrict(curr.open)
    const high = toBigStrict(curr.high)
    const low = toBigStrict(curr.low)
    const close = toBigStrict(curr.close)
    const tickVolume = toBigStrict(curr.tickVolume ?? 0)
    const volume = toBigStrict(curr.volume ?? 0)
    const turnover = toBigStrict(curr.turnover ?? 0)

    if (prev && curr.klineTime <= prev.klineTime) {
      issues.push({
        index: i,
        ruleCode: 1,
        reasonZh: '错误 1：当前 K 线开始时间小于等于上一根 K 线开始时间',
        reasonEn: 'Rule 1: Current bar start time <= previous bar start time',
        record: curr
      })
    }

    if (open && high && low && close) {
      const invalidHigh = high.lt(open) || high.lt(low) || high.lt(close)
      const invalidLow = low.gt(open) || low.gt(high) || low.gt(close)
      if (invalidHigh || invalidLow) {
        issues.push({
          index: i,
          ruleCode: 2,
          reasonZh: '错误 2：最高价小于其他价格或最低价大于其他价格',
          reasonEn: 'Rule 2: High is below another OHLC price or Low is above another OHLC price',
          record: curr
        })
      }
    }

    if (!allowNegative && ((open && open.lt(0)) || (high && high.lt(0)) || (low && low.lt(0)) || (close && close.lt(0)))) {
      issues.push({
        index: i,
        ruleCode: 3,
        reasonZh: '错误 3：不支持负数价格的品种存在负数开高低收',
        reasonEn: 'Rule 3: Negative OHLC price on non-negative symbol',
        record: curr
      })
    }

    if (!allowNegative && ((open && open.eq(0)) || (high && high.eq(0)) || (low && low.eq(0)) || (close && close.eq(0)))) {
      issues.push({
        index: i,
        ruleCode: 4,
        reasonZh: '错误 4：不支持负数价格的品种存在零值开高低收',
        reasonEn: 'Rule 4: Zero OHLC price on non-negative symbol',
        record: curr
      })
    }

    if ((tickVolume && tickVolume.lt(0)) || (volume && volume.lt(0)) || (turnover && turnover.lt(0))) {
      issues.push({
        index: i,
        ruleCode: 5,
        reasonZh: '错误 5：Tick 成交量、成交量或成交额为负数',
        reasonEn: 'Rule 5: Negative tick volume, volume, or turnover',
        record: curr
      })
    }

    if (mode === 'scan' && prev && open && gapThreshold && gapThreshold.gt(0)) {
      const prevClose = toBigStrict(prev.close)
      if (prevClose) {
        const gapPct = calculatePriceGapPercent(prevClose, open)
        if (gapPct && gapPct.gt(gapThreshold)) {
          issues.push({
            index: i,
            ruleCode: 6,
            reasonZh: `错误 6：相邻 K 线跳空超过 ${gapThreshold.toString()}%（实际 ${gapPct.toFixed(2)}%）`,
            reasonEn: `Rule 6: Adjacent K-line gap exceeds ${gapThreshold.toString()}% (${gapPct.toFixed(2)}%)`,
            record: curr
          })
        }
      }
    }
  }

  return issues
}

export function hasDuplicateKlineTime(klines: readonly KlineRecord[], targetTime: number, excludeIndex?: number): boolean {
  return klines.some((item, idx) => idx !== excludeIndex && Number(item.klineTime) === Number(targetTime))
}

/**
 * S1 / M1 cascade recalculation rule per `历史报价.html`:
 * - S1 cascades only to S-level timeframes (e.g. S5/S15/S30), NOT M1 or above.
 * - M1 ('1min' / 'M1') cascades to higher standard timeframes.
 * - Other timeframes do not cascade.
 */
export function getCascadeTimeframes(sourceTimeframe: string): string[] {
  const tf = sourceTimeframe.trim().toLowerCase()
  if (tf === 's1' || tf === '1sec' || tf === '1s') {
    return ['s5', 's15', 's30']
  }
  if (tf === '1min' || tf === 'm1') {
    return ['5min', '15min', '30min', '60min', '4hour', '1day', '1week', '1mon']
  }
  return []
}

function formatUtcDateAndTime(ms: number, includeMs: boolean): { date: string; time: string } {
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return { date: '', time: '' }
  const pad2 = (n: number) => String(n).padStart(2, '0')
  const pad3 = (n: number) => String(n).padStart(3, '0')
  const date = `${d.getUTCFullYear()}.${pad2(d.getUTCMonth() + 1)}.${pad2(d.getUTCDate())}`
  const time = includeMs
    ? `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}.${pad3(d.getUTCMilliseconds())}`
    : `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}`
  return { date, time }
}

export function exportTicksCsv(ticks: readonly TickRecord[]): string {
  const header = 'symbol,timestamp,date,time,bid,ask,last,volume,turnover,direction,source'
  const lines = ticks.map((t) => {
    const { date, time } = formatUtcDateAndTime(t.timestamp, true)
    return [
      t.symbol,
      String(t.timestamp),
      date,
      time,
      String(t.bid ?? ''),
      String(t.ask ?? ''),
      String(t.last ?? ''),
      String(t.volume ?? '0'),
      String(t.turnover ?? '0'),
      String(t.direction ?? 2),
      String(t.source ?? '')
    ].join(',')
  })
  return [header, ...lines].join('\n')
}

export function decodeTickRow(line: string, index: number): QuoteSource.SymbolPriceItem {
  const fields = line.split(',')
  const [timestamp, bid, ask, quoteSourceCode, symbol, sourceTimestamp, status, last = bid, volume = '0', turnover = '0', direction = '2'] =
    fields
  if (![7, 11].includes(fields.length) || !/^\d{1,13}$/.test(timestamp) || !/^[012]$/.test(direction)) {
    throw new Error('Invalid Tick archive')
  }
  return {
    id: String(index),
    timestamp: Number(timestamp),
    bid,
    ask,
    quoteSourceCode,
    symbol,
    sourceTimestamp: Number(sourceTimestamp),
    status,
    last,
    volume,
    turnover,
    direction: Number(direction) as 0 | 1 | 2
  }
}

export function tradeRecordTimestamp(createTime?: string): number | undefined {
  if (!createTime) return undefined
  const date = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(createTime) ? createTime.replace(' ', 'T') + '+08:00' : createTime
  const timestamp = Date.parse(date)
  return Number.isFinite(timestamp) ? timestamp : undefined
}

export function tradeSecondTicks(rows: string[], queryTime: number): QuoteSource.SymbolPriceItem[] {
  const start = Math.floor(queryTime / 1000) * 1000
  const ticks: QuoteSource.SymbolPriceItem[] = []
  rows.forEach((row, index) => {
    const time = Number(row.slice(0, row.indexOf(',')))
    if (time >= start && time < start + 1000) ticks.push(decodeTickRow(row, index))
  })
  return ticks.sort((a, b) => Number(a.timestamp) - Number(b.timestamp))
}

const tickDecimal = /^\d{1,20}(?:\.\d{1,18})?$/

export function toTickInput(record: TickRecord, startTime: number): QuoteSource.TickInput | null {
  const { timestamp, bid, ask, last, volume = '0', turnover = '0', direction = 2 } = record
  if (
    !Number.isSafeInteger(timestamp) ||
    timestamp < startTime ||
    timestamp >= startTime + 3600000 ||
    timestamp > Date.now() ||
    ![bid, ask, last, volume, turnover].every((value) => tickDecimal.test(String(value))) ||
    ![0, 1, 2].includes(direction) ||
    proofreadTicks([record], { mode: 'edit' }).length
  )
    return null
  return {
    timestamp: String(timestamp),
    bid: String(bid),
    ask: String(ask),
    last: String(last),
    volume: String(volume),
    turnover: String(turnover),
    direction: String(direction)
  }
}

export type TickCsvParseResult = {
  records: TickRecord[]
  skipped: number
}

/**
 * Parse Tick CSV (append-only) per `实时报价.html`:
 * - Order-independent headers; requires symbol, timestamp, and at least one of bid/ask/last.
 * - Ignores date/time/extra columns.
 * - Fills missing bid/ask from last, or last from bid (fallback ask).
 */
export function parseTicksCsv(csvText: string, knownSymbols?: ReadonlySet<string>): TickCsvParseResult {
  const rawLines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (rawLines.length < 2) return { records: [], skipped: 0 }

  const headers = rawLines[0].split(',').map((h) => h.trim().toLowerCase())
  const idx = (name: string) => headers.indexOf(name)

  const iSymbol = idx('symbol')
  const iTs = idx('timestamp')
  const iBid = idx('bid')
  const iAsk = idx('ask')
  const iLast = idx('last')
  const iVol = idx('volume')
  const iTurn = idx('turnover')
  const iDir = idx('direction')
  const iSrc = idx('source')

  if (iSymbol < 0 || iTs < 0 || (iBid < 0 && iAsk < 0 && iLast < 0)) {
    return { records: [], skipped: rawLines.length - 1 }
  }

  const records: TickRecord[] = []
  let skipped = 0

  for (let r = 1; r < rawLines.length; r += 1) {
    const cols = rawLines[r].split(',').map((c) => c.trim())
    const symbol = cols[iSymbol]
    const ts = Number(cols[iTs])
    if (
      !symbol ||
      !/^\d{1,13}$/.test(cols[iTs] || '') ||
      (knownSymbols && knownSymbols.size > 0 && !knownSymbols.has(symbol)) ||
      [iBid, iAsk, iLast, iVol, iTurn].some((i) => i >= 0 && cols[i] && !tickDecimal.test(cols[i])) ||
      (iDir >= 0 && cols[iDir] && !/^[012]$/.test(cols[iDir]))
    ) {
      skipped += 1
      continue
    }

    const last = cols[iLast] || cols[iBid] || cols[iAsk]
    if (!last) {
      skipped += 1
      continue
    }

    records.push({
      symbol,
      timestamp: ts,
      bid: cols[iBid] || last,
      ask: cols[iAsk] || last,
      last,
      volume: cols[iVol] || '0',
      turnover: cols[iTurn] || '0',
      direction: Number(cols[iDir] || '2'),
      source: iSrc >= 0 && cols[iSrc] ? cols[iSrc] : 'EXTERNAL_IMPORT'
    })
  }

  return { records, skipped }
}

export function exportKlinesCsv(symbol: string, klines: readonly KlineRecord[]): string {
  const header = 'symbol,timestamp,date,time,open,high,low,close,tick volume,volume,turnover'
  const lines = klines.map((k) => {
    const { date, time } = formatUtcDateAndTime(k.klineTime, false)
    return [
      k.symbol || symbol,
      String(k.klineTime),
      date,
      time,
      String(k.open ?? ''),
      String(k.high ?? ''),
      String(k.low ?? ''),
      String(k.close ?? ''),
      String(k.tickVolume ?? '0'),
      String(k.volume ?? '0'),
      String(k.turnover ?? '0')
    ].join(',')
  })
  return [header, ...lines].join('\n')
}

export type KlineUpsertResult = {
  merged: KlineRecord[]
  inserted: number
  updated: number
  skipped: number
}

/**
 * K-line CSV Upsert per `历史报价.html`:
 * - Keyed by timestamp.
 * - Updates existing bar fields (partial updates allowed).
 * - Inserts new bar ONLY if required fields (symbol, timestamp, open, high, low, close) are all present and valid numbers.
 * - Skips rows containing invalid numbers.
 */
export function upsertKlinesFromCsv(existing: readonly KlineRecord[], csvText: string, defaultSymbol: string): KlineUpsertResult {
  const rawLines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (rawLines.length < 2) {
    return { merged: [...existing], inserted: 0, updated: 0, skipped: 0 }
  }

  const headers = rawLines[0].split(',').map((h) => h.trim().toLowerCase())
  const idx = (name: string) => headers.indexOf(name)

  const iSymbol = idx('symbol')
  const iTs = idx('timestamp')
  const iOpen = idx('open')
  const iHigh = idx('high')
  const iLow = idx('low')
  const iClose = idx('close')
  const iTickVol = idx('tick volume') >= 0 ? idx('tick volume') : idx('tickvolume')
  const iVol = idx('volume')
  const iTurn = idx('turnover')

  if (iTs < 0) {
    return { merged: [...existing], inserted: 0, updated: 0, skipped: rawLines.length - 1 }
  }

  const byTs = new Map<number, KlineRecord>()
  for (const row of existing) {
    byTs.set(Number(row.klineTime), { ...row })
  }

  let inserted = 0
  let updated = 0
  let skipped = 0

  for (let r = 1; r < rawLines.length; r += 1) {
    const cols = rawLines[r].split(',').map((c) => c.trim())
    const ts = Number(cols[iTs])
    if (!Number.isFinite(ts) || cols[iTs] === '') {
      skipped += 1
      continue
    }

    const parseOptionalNum = (colIdx: number): { present: boolean; valid: boolean; value?: string } => {
      if (colIdx < 0 || cols[colIdx] === undefined || cols[colIdx] === '') {
        return { present: false, valid: true }
      }
      const b = toBigStrict(cols[colIdx])
      if (!b) return { present: true, valid: false }
      return { present: true, valid: true, value: b.toString() }
    }

    const openRes = parseOptionalNum(iOpen)
    const highRes = parseOptionalNum(iHigh)
    const lowRes = parseOptionalNum(iLow)
    const closeRes = parseOptionalNum(iClose)
    const tickVolRes = parseOptionalNum(iTickVol)
    const volRes = parseOptionalNum(iVol)
    const turnRes = parseOptionalNum(iTurn)

    if (!openRes.valid || !highRes.valid || !lowRes.valid || !closeRes.valid || !tickVolRes.valid || !volRes.valid || !turnRes.valid) {
      skipped += 1
      continue
    }

    const current = byTs.get(ts)
    const symbol = (iSymbol >= 0 && cols[iSymbol]) || defaultSymbol

    if (current) {
      const next: KlineRecord = {
        ...current,
        symbol: symbol || current.symbol,
        open: openRes.present ? openRes.value! : current.open,
        high: highRes.present ? highRes.value! : current.high,
        low: lowRes.present ? lowRes.value! : current.low,
        close: closeRes.present ? closeRes.value! : current.close,
        tickVolume: tickVolRes.present ? tickVolRes.value! : current.tickVolume ?? '0',
        volume: volRes.present ? volRes.value! : current.volume ?? '0',
        turnover: turnRes.present ? turnRes.value! : current.turnover ?? '0'
      }
      byTs.set(ts, next)
      updated += 1
    } else {
      if (!symbol || !openRes.present || !highRes.present || !lowRes.present || !closeRes.present) {
        skipped += 1
        continue
      }
      byTs.set(ts, {
        symbol,
        klineTime: ts,
        open: openRes.value!,
        high: highRes.value!,
        low: lowRes.value!,
        close: closeRes.value!,
        tickVolume: tickVolRes.present ? tickVolRes.value! : '0',
        volume: volRes.present ? volRes.value! : '0',
        turnover: turnRes.present ? turnRes.value! : '0'
      })
      inserted += 1
    }
  }

  const merged = Array.from(byTs.values()).sort((a, b) => a.klineTime - b.klineTime)
  return { merged, inserted, updated, skipped }
}
