import type { MenuDataItem } from '@ant-design/pro-components'

import { supportTeams, teamLabel } from '../../../packages/im/teams'
import type { Folder, Overview } from '../pages/admin/message/imDesk/service'

export const supportPath = '/msg/im-desk'
export const folders = ['all', 'mine', 'waiting', 'unanswered', 'mentions', 'snoozed', 'history'] as const
const tools = ['contacts', 'monitor', 'knowledge', 'settings'] as const
export type DeskView = Folder | (typeof tools)[number]
type Row = DeskView | 'preview' | 'inbox' | 'teams' | 'team'
export type SupportLink = { kind: Row; color?: string; count?: number }
export type SupportCounts = Pick<Overview, 'teams' | 'supervisor' | (typeof folders)[number]>
export type DeskTarget = { view: DeskView; team?: string; preview?: boolean }

const labels = {
  inbox: ['收件箱', '收件匣', 'Inbox'],
  all: ['全部会话', '全部會話', 'All conversations'],
  mine: ['我的会话', '我的會話', 'My conversations'],
  waiting: ['待分配', '待分配', 'Unassigned'],
  unanswered: ['待回复', '待回覆', 'Awaiting reply'],
  mentions: ['提及我的', '提及我的', 'Mentions'],
  snoozed: ['已暂缓', '已暫緩', 'Snoozed'],
  history: ['已解决', '已解決', 'Resolved'],
  teams: ['团队收件箱', '團隊收件匣', 'Team inboxes'],
  contacts: ['客户联系人', '客戶聯絡人', 'Contacts'],
  monitor: ['实时监控', '即時監控', 'Live overview'],
  knowledge: ['AI 与知识库', 'AI 與知識庫', 'AI & knowledge'],
  settings: ['团队与设置', '團隊與設定', 'Team & settings'],
  preview: ['客户视角', '客戶視角', 'Customer view'],
  overdue: ['待回复超时', '待回覆逾時', 'Overdue'],
  rated: ['已评价', '已評價', 'Rated']
}

export function deskLabel(view: keyof typeof labels, locale: string) {
  return labels[view][locale === 'zh-TW' ? 1 : locale.startsWith('zh') ? 0 : 2]
}

export function isFolder(view: DeskView): view is Folder {
  return !tools.some((item) => view === item)
}

function allowed(view: string, supervisor: boolean): view is DeskView {
  if (view === 'monitor' || view === 'settings' || view === 'overdue' || view === 'rated') return supervisor
  return view === 'contacts' || view === 'knowledge' || folders.some((item) => item === view)
}

export function readDeskTarget(search: string, supervisor: boolean): DeskTarget {
  const params = new URLSearchParams(search)
  const name = params.get('view') || 'all'
  const view = allowed(name, supervisor) ? name : 'all'
  const team = params.get('team')?.trim()
  return {
    view,
    team: view === 'all' && team && team.length <= 32 && !Array.from(team).some((c) => c.charCodeAt(0) < 32) ? team : undefined,
    preview: params.get('preview') === '1'
  }
}

export function deskUrl(path: string, { view, team, preview }: DeskTarget) {
  const params = new URLSearchParams()
  if (view !== 'all') params.set('view', view)
  else if (team) params.set('team', team)
  if (preview) params.set('preview', '1')
  return params.toString() ? path + '?' + params : path
}

export function selectedDeskKey(path: string, target: DeskTarget) {
  if (target.preview) return deskUrl(path, { view: 'all', preview: true })
  if (target.view === 'overdue' || target.view === 'rated') return deskUrl(path, { view: 'monitor' })
  return deskUrl(path, target)
}

export function supportTabUrl(search: string) {
  const { view, team } = readDeskTarget(search, true)
  return deskUrl(supportPath, { view, team })
}

export function supportMenu(
  menus: MenuDataItem[],
  locale: string,
  supervisor: boolean,
  counts?: SupportCounts,
  active?: DeskTarget
): MenuDataItem[] {
  return menus.map((group) => {
    const desk = group.children?.find((child) => child.code === 'msg:im-desk')
    if (!desk?.path || group.path !== '/' + locale + '/workspace/support') return group
    const path = desk.path
    const children: (MenuDataItem & { supportLink: SupportLink })[] = []
    function section(kind: 'inbox' | 'teams') {
      children.push({ name: deskLabel(kind, locale), key: path + '#' + kind, disabled: true, supportLink: { kind } })
    }
    function link(target: DeskTarget, name: string, supportLink: SupportLink) {
      const url = deskUrl(path, target)
      children.push({ name, key: selectedDeskKey(path, target), path: url, supportLink })
    }
    section('inbox')
    for (const view of folders) link({ view }, deskLabel(view, locale), { kind: view, count: counts?.[view] })
    section('teams')
    const teams = new Map<string, number | undefined>(supportTeams.map(({ id }) => [id, counts ? 0 : undefined]))
    for (const team of counts?.teams || []) teams.set(team.name, team.active)
    if (active?.team && !teams.has(active.team)) teams.set(active.team, counts ? 0 : undefined)
    teams.forEach((count, team) => {
      link({ view: 'all', team }, teamLabel(team, locale), {
        kind: 'team',
        count,
        color: supportTeams.find((item) => item.id === team)?.color || 'gray'
      })
    })
    for (const view of tools) {
      if (allowed(view, supervisor)) link({ view }, deskLabel(view, locale), { kind: view })
    }
    link({ view: 'all', ...active, preview: true }, deskLabel('preview', locale), { kind: 'preview' })
    return { ...group, children }
  })
}
