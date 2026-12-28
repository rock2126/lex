import { type Wave3ApiResult, wave3Get, wave3Mutate } from '@/services/api/security/http'

export interface Target {
  id: string
  revision: number
}

export interface Saved<T> extends Target {
  value: T
  updatedAt: string
}

export interface ManagerKey {
  id: string
  name: string
  maskedKey: string
  allowTradeRequest: boolean
}

export interface Broker {
  name: string
  managerKeyId: string
  enabled: boolean
  trading: boolean
  copyTrading: boolean
  logoUrl?: string
  websiteUrl?: string
  openAccountUrl?: string
  clientCenterUrl?: string
  depositUrl?: string
  withdrawalUrl?: string
  helpUrl?: string
}

export interface Cluster {
  name: string
  region: string
  enabled: boolean
  nodes: { name: string; url: string; weight: number; enabled: boolean }[]
}

export const periods = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1', 'MN1'] as const

export interface Personalization {
  name: string
  themeColor: string
  logoUrl?: string
  iconUrl?: string
  companyName?: string
  companyEmail?: string
  companyPhone?: string
  companyAddress?: string
  websiteUrl?: string
  copyright?: string
  defaultGroupId?: string
  defaultSymbols: string[]
  charts: Record<'pc' | 'app' | 'web', { symbol: string; period: (typeof periods)[number] }[]>
  documents: { risk?: string; privacy?: string; disclaimer?: string }
}

export interface Editions {
  draft?: Saved<Personalization>
  published?: Saved<Personalization>
}

const base = '/api/blade-system/integrations'

function result<T>(response: Wave3ApiResult<T>): T {
  if (response.status === 409 || response.code === 409) throw new Error('配置已变更，请刷新后重试')
  if (!response.success || response.data === undefined || response.data === null || response.data === false) {
    throw new Error(response.message || '操作失败，请刷新后重试')
  }
  return response.data
}

function target({ id, revision }: Target) {
  return { id, revision }
}

function save<T>(path: string, value: T, previous?: Target) {
  const version = previous ? target(previous) : { revision: 0 }
  return wave3Mutate<Saved<T>>(base + path + '/save', 'POST', { ...version, value }).then(result)
}

function collection<T>(path: string) {
  return {
    list: () => wave3Get<Saved<T>[]>(base + path).then(result),
    save: (value: T, previous?: Target) => save(path, value, previous),
    remove: (record: Target) => wave3Mutate<boolean>(base + path + '/remove', 'POST', target(record)).then(result)
  }
}

export type Collection<T> = ReturnType<typeof collection<T>>
export const brokers = collection<Broker>('/brokers')
export const clusters = collection<Cluster>('/clusters')
export const getManagerKeys = () => wave3Get<ManagerKey[]>(base + '/manager-keys').then(result)
export async function getPersonalization(): Promise<Editions> {
  const { draft, published } = result(await wave3Get<Editions>(base + '/personalization'))
  return {
    draft: draft?.id && draft.revision > 0 ? draft : undefined,
    published: published?.id && published.revision > 0 ? published : undefined
  }
}
export const saveDraft = (value: Personalization, previous?: Target) =>
  save('/personalization', { ...value, defaultGroupId: value.defaultGroupId || undefined }, previous)
export const publishDraft = (draft: Target) =>
  wave3Mutate<Saved<Personalization>>(base + '/personalization/publish', 'POST', target(draft)).then(result)

export function validUrl(value: string, node = false) {
  if (value.length > 1024 || /[\\\s]/.test(value) || !/^(https|wss):\/\/[^/?#@]+(?:[/?#]|$)/i.test(value)) return false
  try {
    const url = new URL(value)
    return url.port !== '0' && (node ? !/[?#]/.test(value) : url.protocol === 'https:')
  } catch {
    return false
  }
}

export function clusterError({ nodes, enabled }: Cluster) {
  if (nodes.length < 1 || nodes.length > 32) return '请配置 1 至 32 个节点'
  if (enabled && !nodes.some((node) => node.enabled)) return '启用集群前，请至少启用一个节点'
  if (nodes.some((node) => !node.url || !validUrl(node.url, true))) return '请检查节点地址'
  const names = new Set(nodes.map((node) => node.name.trim().toLowerCase()))
  const urls = new Set(nodes.map((node) => new URL(node.url).href))
  if (names.size !== nodes.length || urls.size !== nodes.length) return '同一集群内的节点名称和地址不能重复'
}

export function brokerError(broker: Broker, keys: ManagerKey[]) {
  const key = keys.find((item) => item.id === broker.managerKeyId)
  if (!key) return '请选择已启用的 Manager 密钥'
  if (broker.trading && !key.allowTradeRequest) return '该密钥没有交易权限，请关闭交易或更换密钥'
  if (broker.copyTrading && !broker.trading) return '开启跟单前请先开启交易'
}
