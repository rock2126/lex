import type { MenuTreeNode, RoleDataMaskConfig, RoleItem, RoleSubmitPayload, RoleTableRow } from '@/services/api/role/types'

export const ROLE_DATA_MASK_PREFIX = 'role.data_mask.'

export const PROTECTED_ROLE_ALIASES = new Set(['administrator', 'admin'])

export interface DeleteGuardResult {
  allowed: boolean
  reason?: string
}

export interface PermissionTreeNodeView {
  id: string
  key: string
  title: string
  alias?: string
  code?: string
  children?: PermissionTreeNodeView[]
}

export interface BranchSelectionCount {
  selected: number
  total: number
}

export interface SuperAdminIdentity {
  account?: string
  user_name?: string
  role_name?: string
}

export function roleDataMaskParamKey(roleId: string): string {
  return `${ROLE_DATA_MASK_PREFIX}${String(roleId).trim()}`
}

export function isSuperAdminUser(user?: SuperAdminIdentity | null): boolean {
  if (!user) return false
  const roleTokens = (user.role_name || '')
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean)
  if (roleTokens.some((role) => role === 'administrator' || role === 'admin')) {
    return true
  }
  const account = (user.account || user.user_name || '').trim().toLowerCase()
  return account === 'admin'
}

export function countUsersByRole(users: Array<{ roleId?: string | null }>): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const user of users) {
    const raw = user?.roleId
    if (!raw) continue
    const uniqueRoleIds = new Set(
      String(raw)
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    )
    for (const roleId of uniqueRoleIds) {
      counts[roleId] = (counts[roleId] || 0) + 1
    }
  }
  return counts
}

export function flattenRoleTree(roles: RoleItem[], userCounts: Record<string, number> = {}, depth = 0): RoleTableRow[] {
  const rows: RoleTableRow[] = []
  for (const role of roles) {
    if (!role || role.id === undefined || role.id === null) continue
    const id = String(role.id)
    const childList = Array.isArray(role.children) ? role.children : []
    const hasChildren = Boolean(role.hasChildren) || childList.length > 0
    const countFromUsers = userCounts[id]
    const userCount = typeof countFromUsers === 'number' ? countFromUsers : typeof role.userCount === 'number' ? role.userCount : 0

    rows.push({
      ...role,
      id,
      parentId: role.parentId !== undefined && role.parentId !== null ? String(role.parentId) : '0',
      userCount,
      hasChildren,
      depth
    })

    if (childList.length > 0) {
      rows.push(...flattenRoleTree(childList, userCounts, depth + 1))
    }
  }
  return rows
}

export function canDeleteRole(role: { id: string; roleAlias?: string; userCount?: number; hasChildren?: boolean }): DeleteGuardResult {
  const alias = (role.roleAlias || '').trim().toLowerCase()
  if (PROTECTED_ROLE_ALIASES.has(alias)) {
    return { allowed: false, reason: '系统内置管理员角色不可删除。' }
  }
  if ((role.userCount ?? 0) > 0) {
    return { allowed: false, reason: '该角色下已有用户，不可删除。' }
  }
  if (role.hasChildren) {
    return { allowed: false, reason: '该角色下存在子角色，请先删除子角色。' }
  }
  return { allowed: true }
}

export function normalizeMenuTree(nodes: MenuTreeNode[] = []): PermissionTreeNodeView[] {
  const normalized: PermissionTreeNodeView[] = []
  for (const node of nodes) {
    if (!node) continue
    const rawKey = node.id ?? node.key ?? node.value
    if (rawKey === undefined || rawKey === null || String(rawKey).trim() === '') continue
    const id = String(rawKey)
    const children = Array.isArray(node.children) && node.children.length > 0 ? normalizeMenuTree(node.children) : undefined
    normalized.push({
      id,
      key: id,
      title: node.title || id,
      alias: node.alias,
      code: node.code,
      ...(children ? { children } : {})
    })
  }
  return normalized
}

export function collectAllNodeIds(nodes: PermissionTreeNodeView[]): string[] {
  const ids: string[] = []
  const walk = (list: PermissionTreeNodeView[]) => {
    for (const node of list) {
      ids.push(node.id)
      if (node.children?.length) {
        walk(node.children)
      }
    }
  }
  walk(nodes)
  return ids
}

export function collectLeafNodeIds(nodes: PermissionTreeNodeView[]): string[] {
  const leaves: string[] = []
  const walk = (list: PermissionTreeNodeView[]) => {
    for (const node of list) {
      if (node.children && node.children.length > 0) {
        walk(node.children)
      } else {
        leaves.push(node.id)
      }
    }
  }
  walk(nodes)
  return leaves
}

/**
 * BladeX returns both parent and child menu IDs from /menu/role-tree-keys.
 * Passing parent IDs into Ant Design's checkable Tree would auto-check every child
 * under that parent, causing unintended permission escalation. Hydrate the Tree
 * using only leaf IDs (plus any checked node that has no children in the tree).
 */
export function filterLeafCheckedKeys(allKeys: string[], tree: PermissionTreeNodeView[]): string[] {
  const leafSet = new Set(collectLeafNodeIds(tree))
  const seen = new Set<string>()
  const result: string[] = []
  for (const rawKey of allKeys) {
    const key = String(rawKey).trim()
    if (key && leafSet.has(key) && !seen.has(key)) {
      seen.add(key)
      result.push(key)
    }
  }
  return result
}

export function collectGrantMenuIds(checkedKeys: string[], halfCheckedKeys: string[] = []): string[] {
  const merged = new Set<string>()
  for (const key of [...checkedKeys, ...halfCheckedKeys]) {
    const normalized = String(key).trim()
    if (normalized) {
      merged.add(normalized)
    }
  }
  return Array.from(merged)
}

export function countSelectedInBranch(node: PermissionTreeNodeView, checkedSet: Set<string>): BranchSelectionCount {
  if (!node.children || node.children.length === 0) {
    return { selected: checkedSet.has(node.id) ? 1 : 0, total: 1 }
  }
  let selected = 0
  let total = 0
  for (const child of node.children) {
    const childCounts = countSelectedInBranch(child, checkedSet)
    selected += childCounts.selected
    total += childCounts.total
  }
  return { selected, total }
}

export function countPermissionTree(nodes: PermissionTreeNodeView[], checkedKeys: string[]): BranchSelectionCount {
  const checkedSet = new Set(checkedKeys.map((k) => String(k)))
  let selected = 0
  let total = 0
  for (const node of nodes) {
    const counts = countSelectedInBranch(node, checkedSet)
    selected += counts.selected
    total += counts.total
  }
  return { selected, total }
}

export function filterPermissionTree(nodes: PermissionTreeNodeView[], keyword: string): PermissionTreeNodeView[] {
  const trimmed = keyword.trim().toLowerCase()
  if (!trimmed) return nodes
  const matched: PermissionTreeNodeView[] = []
  for (const node of nodes) {
    const titleMatches = node.title.toLowerCase().includes(trimmed)
    const filteredChildren = node.children ? filterPermissionTree(node.children, trimmed) : []
    if (titleMatches) {
      matched.push(node)
    } else if (filteredChildren.length > 0) {
      matched.push({ ...node, children: filteredChildren })
    }
  }
  return matched
}

export function parseDataMaskConfig(raw?: string | null): RoleDataMaskConfig {
  if (!raw) {
    return { unmaskPhone: false, unmaskEmail: false }
  }
  try {
    const parsed = JSON.parse(raw) as Partial<RoleDataMaskConfig>
    return {
      unmaskPhone: Boolean(parsed.unmaskPhone),
      unmaskEmail: Boolean(parsed.unmaskEmail)
    }
  } catch {
    return { unmaskPhone: false, unmaskEmail: false }
  }
}

export function serializeDataMaskConfig(config: RoleDataMaskConfig): string {
  return JSON.stringify({
    unmaskPhone: Boolean(config.unmaskPhone),
    unmaskEmail: Boolean(config.unmaskEmail)
  })
}

export function resolveUnmaskDataScopeIds(
  dataScopes: MenuTreeNode[],
  config: RoleDataMaskConfig,
  existingScopeIds: string[] = []
): string[] {
  const phoneKeywords = ['phone', 'mobile', '手机', 'unmask_phone']
  const emailKeywords = ['email', 'mail', '邮箱', 'unmask_email']
  const flatScopes = normalizeMenuTree(dataScopes)
  const allScopeNodes: PermissionTreeNodeView[] = []
  const collect = (list: PermissionTreeNodeView[]) => {
    for (const item of list) {
      allScopeNodes.push(item)
      if (item.children?.length) collect(item.children)
    }
  }
  collect(flatScopes)

  const phoneScopeIds = new Set<string>()
  const emailScopeIds = new Set<string>()

  for (const scope of allScopeNodes) {
    const text = `${scope.title} ${scope.alias || ''} ${scope.code || ''}`.toLowerCase()
    if (phoneKeywords.some((kw) => text.includes(kw))) {
      phoneScopeIds.add(scope.id)
    }
    if (emailKeywords.some((kw) => text.includes(kw))) {
      emailScopeIds.add(scope.id)
    }
  }

  const next = new Set(existingScopeIds.map((id) => String(id)))
  for (const id of phoneScopeIds) {
    if (config.unmaskPhone) next.add(id)
    else next.delete(id)
  }
  for (const id of emailScopeIds) {
    if (config.unmaskEmail) next.add(id)
    else next.delete(id)
  }
  return Array.from(next)
}

export function maskPhone(phone?: string | null, unmask = false): string {
  const value = (phone || '').trim()
  if (!value) return '—'
  if (unmask) return value
  const digitsOnly = value.replace(/\s+/g, '')
  if (digitsOnly.length <= 4) {
    return `${digitsOnly.slice(0, 1)}***`
  }
  if (digitsOnly.length === 7) {
    return `${digitsOnly.slice(0, 2)}***${digitsOnly.slice(-2)}`
  }
  if (digitsOnly.length <= 10) {
    return `${digitsOnly.slice(0, 3)}****${digitsOnly.slice(-2)}`
  }
  return `${digitsOnly.slice(0, 3)}****${digitsOnly.slice(-4)}`
}

export function maskEmail(email?: string | null, unmask = false): string {
  const value = (email || '').trim()
  if (!value) return '—'
  if (unmask) return value
  const atIndex = value.indexOf('@')
  if (atIndex <= 0) return '***'
  const local = value.slice(0, atIndex)
  const domain = value.slice(atIndex)
  if (local.length <= 2) {
    return `${local.slice(0, 1)}***${domain}`
  }
  return `${local.slice(0, 2)}***${domain}`
}

export function buildRoleSubmitPayload(
  values: {
    roleName?: string
    roleAlias?: string
    remark?: string
    sort?: number
    parentId?: string
  },
  editingRole?: Pick<RoleItem, 'id' | 'parentId' | 'roleAlias' | 'sort'>
): RoleSubmitPayload | undefined {
  const roleName = (values.roleName || '').trim()
  if (!roleName) return undefined

  const rawAlias = (values.roleAlias || editingRole?.roleAlias || '').trim()
  const fallbackAlias = roleName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  const roleAlias = rawAlias || fallbackAlias || `role_${Date.now()}`

  const payload: RoleSubmitPayload = {
    roleName,
    roleAlias,
    sort: typeof values.sort === 'number' && Number.isFinite(values.sort) ? values.sort : editingRole?.sort ?? 1,
    parentId: values.parentId ? String(values.parentId) : editingRole?.parentId ? String(editingRole.parentId) : '0',
    ...(values.remark !== undefined ? { remark: values.remark.trim() } : {})
  }

  if (editingRole?.id) {
    payload.id = String(editingRole.id)
  }

  return payload
}
