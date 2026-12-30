import { api, type Session } from '../../../../../../packages/im/client'

export type Presence = 'online' | 'busy' | 'away' | 'offline'
export type Agent = { id: string; name: string; supervisor: boolean; status: Presence }
export type Policy = {
  brand: string
  title: string
  greeting: string
  hours: string
  autoAssign: boolean
  csat: boolean
  slaMinutes: number
}
export type Mention = { id: string; name: string; team: string }
export type Staff = Mention & { publicName?: string; status: Presence; capacity: number; active: number }
export type Audit = { id: string; actor: string; action: string; brand: string; target: string; createdAt: number }
export type Contact = {
  region: string
  preview: string
  agentName: string
  id: string
  name: string
  brand: string
  sessions: number
  last: Session
}
export type Deposit = { id: string; orderNo: string; amount: string; currency: string; status: string; createdAt: number }
export type Origin = {
  ip: string
  region: string
  device: string
  os: string
  browser: string
  language: string
  zone: string
  screen: string
  identifier: string
  fingerprint: string
  visits: number
  seenAt: number
}
export type CustomerContext = {
  origin?: Origin | null
  phone?: string
  country: string
  email: string
  kyc: string
  accounts: string[]
  orders: Deposit[]
}
export type Faq = { brand: string; id?: string; language: string; question: string; answer: string; revision: number; published: boolean }
export type Folder = 'all' | 'mine' | 'waiting' | 'unanswered' | 'snoozed' | 'mentions' | 'history' | 'overdue' | 'rated'
export type Priority = 'urgent' | 'high' | 'normal' | 'low'
export type Traffic = { day: string; received: number; closed: number }
export type Overview = Record<Exclude<Folder, 'rated'>, number> & {
  supervisor: boolean
  ratings: number
  satisfied: number
  teams: { name: string; active: number }[]
  trend: Traffic[]
  hourly: Traffic[]
  agents: (Staff & { brand: string; unanswered: number; solved: number })[]
}
export type Metadata = { priority: Priority; labels: string[]; snoozedUntil: number; team: string }
export type InboxItem = Metadata & {
  session: Session
  preview: string
  unread: number
  waitingSince: number
  slaMinutes: number
  customerName: string
  agentName: string
}
export type Detail = {
  previousResolutions: {
    version: number
    agent: string | null
    resolution: string
    closedAt: number
    rating: { score: number; solved: 'yes' | 'no' | 'soon'; comment: string } | null
  }[]
  teams: string[]
  item: InboxItem
  resolution: string
  notes: { id: string; author: string; body: string; createdAt: number }[]
  rating: { score: number; solved: 'yes' | 'no' | 'soon'; comment: string } | null
  history: Session[]
}

async function loadPages<T>(path: string, query: URLSearchParams, pages: number, cursorOf: (row: T) => Session) {
  const rows = new Map<string, T>()
  let more = false
  for (let page = 0; page < pages; page++) {
    const batch = await api<T[]>('desk', path + '?' + query)
    for (const row of batch) {
      const { id } = cursorOf(row)
      if (!rows.has(id)) rows.set(id, row)
    }
    more = batch.length === 50
    if (!more) break
    const { updatedAt, id } = cursorOf(batch[batch.length - 1])
    query.set('before', String(updatedAt))
    query.set('cursor', id)
  }
  return { rows: Array.from(rows.values()), more }
}

export function loadInbox(tab: Folder, keyword: string, priority: Priority | undefined, pages: number, team?: string) {
  const query = new URLSearchParams({ tab })
  if (team) query.set('team', team)
  if (keyword) query.set('keyword', keyword)
  if (priority) query.set('priority', priority)
  return loadPages<InboxItem>('inbox', query, pages, (row) => row.session)
}
export const loadContacts = (keyword: string, pages: number) =>
  loadPages<Contact>('contacts', new URLSearchParams({ keyword }), pages, (row) => row.last)
export const getContext = (id: string) => api<CustomerContext>('desk', `sessions/${encodeURIComponent(id)}/context`)
export const getMentions = (brand: string, sessionId: string) =>
  api<Mention[]>('desk', 'mentions?' + new URLSearchParams({ brand, sessionId }))
export const getPolicy = (brand: string) => api<Policy>('desk', 'policy?brand=' + encodeURIComponent(brand))
export const setPolicy = (policy: Policy) => api<boolean>('desk', 'policy', 'POST', policy)
export const getStaff = (brand: string) => api<Staff[]>('desk', 'staff?brand=' + encodeURIComponent(brand))
export const setStaff = (staff: Pick<Staff, 'id' | 'capacity' | 'team' | 'publicName'> & { brand: string }) =>
  api<boolean>('desk', 'staff', 'POST', staff)
export const setPresence = (status: Presence) => api<boolean>('desk', 'presence', 'POST', { status })
export const getAudit = () => api<Audit[]>('desk', 'audit')
export const getAgent = () => api<Agent>('desk', 'me')
export const getOverview = () => api<Overview>('desk', 'overview')
export const getDetail = (id: string) => api<Detail>('desk', `sessions/${encodeURIComponent(id)}/detail`)
export const addNote = (id: string, body: string, clientId: string) =>
  api<boolean>('desk', `sessions/${encodeURIComponent(id)}/notes`, 'POST', { body, clientId })
export const saveMetadata = (id: string, metadata: Partial<Metadata>) =>
  api<boolean>('desk', `sessions/${encodeURIComponent(id)}/metadata`, 'POST', metadata)
export const getFaqs = () => api<Faq[]>('desk', 'faq')
export const saveFaq = (faq: Faq) => api<boolean>('desk', 'faq', 'POST', faq)
export const aiEnabled = (brand: string) => api<boolean>('desk', 'brand?brand=' + encodeURIComponent(brand))
export const setAiEnabled = (brand: string, enabled: boolean) => api<boolean>('desk', 'brand', 'POST', { brand, enabled })
export const setQueueMember = (brand: string, userId: string, grant: boolean) =>
  api<boolean>('desk', 'queue', 'POST', { brand, userId, grant })
export type TransferTarget = Staff & { available: boolean }
export const getTransferTargets = (id: string, keyword: string) =>
  api<TransferTarget[]>('desk', `sessions/${encodeURIComponent(id)}/transfer-targets?keyword=${encodeURIComponent(keyword.trim())}`)
export const getMonitor = () =>
  api<{
    ratings: { sessionId: string; customerName: string; score: number; solved: 'yes' | 'no' | 'soon'; comment: string }[]
    alerts: { sessionId: string; customerName: string; waitingSince: number; priority: Priority }[]
  }>('desk', 'monitor')
export const assist = (id: string) =>
  api<{ summary: string; reply: string; source: 'faq' | 'model' | 'template' }>('desk', `sessions/${encodeURIComponent(id)}/assist`, 'POST')
