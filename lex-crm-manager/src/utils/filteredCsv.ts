export const CSV_ROW_LIMIT = 50000

export type CsvExport<T> = { filename: string } & ({ fields: (keyof T & string)[] } | { serialize: (rows: T[]) => string })

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined || typeof value === 'object') return ''
  const text = String(value)
  const protect = /^\s*[=+@-]/.test(text) && !/^-\d+(\.\d+)?$/.test(text)
  const cell = protect || /^[\t\r\n]|^0\d+$|^\d{16,}$/.test(text) ? "'" + text : text
  return /[",\r\n]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell
}

export function buildFilteredCsv<T>(rows: T[], config: CsvExport<T>, title: (field: string) => string): string {
  if ('serialize' in config) return config.serialize(rows)
  const { fields } = config
  const header = fields.map((field) => escapeCsvCell(title(field))).join(',')
  return [header, ...rows.map((row) => fields.map((field) => escapeCsvCell(row[field])).join(','))].join('\r\n')
}

export async function collectCsvRows<T>(
  fetchPage: (page: Required<API.PageParams>) => Promise<API.Response<API.PageResult<T>>>,
  adapter?: (rows: T[]) => T[]
): Promise<T[]> {
  const rows: T[] = []
  let total: number | undefined
  let loaded = 0
  for (let current = 1; ; current++) {
    const { success, data } = await fetchPage({ current, pageSize: 200 })
    if (!success || !data || !Array.isArray(data.records)) throw new Error('CSV query failed')
    const count = Number(data.total)
    if (!Number.isSafeInteger(count) || count < 0 || (total !== undefined && count !== total)) throw new Error('Invalid CSV total')
    if (count > CSV_ROW_LIMIT) throw new RangeError('CSV row limit exceeded')
    total = count
    loaded += data.records.length
    if ((data.current !== undefined && Number(data.current) !== current) || loaded > total || (!data.records.length && loaded < total)) {
      throw new Error('Incomplete CSV page')
    }
    rows.push(...(adapter ? adapter(data.records) : data.records))
    if (loaded === total) return rows
  }
}
