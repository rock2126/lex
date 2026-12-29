import qs from 'qs'

import { request } from '@/utils/request'

import type {
  CheckedTreeResponse,
  GrantTreeResponse,
  RoleGrantPayload,
  RoleItem,
  RoleListParams,
  RoleSubmitPayload,
  RoleUserItem,
  SystemParamItem
} from './types'

export type {
  CheckedTreeResponse,
  GrantTreeResponse,
  MenuTreeNode,
  RoleDataMaskConfig,
  RoleGrantPayload,
  RoleItem,
  RoleListParams,
  RoleSubmitPayload,
  RoleTableRow,
  RoleUserItem,
  SystemParamItem
} from './types'

export async function getRoleList(params?: RoleListParams) {
  return request<API.Response<RoleItem[]>>('/api/blade-system/role/list', {
    method: 'GET',
    params
  })
}

export async function getRoleDetail(params: { id: string }) {
  return request<API.Response<RoleItem>>('/api/blade-system/role/detail', {
    method: 'GET',
    params
  })
}

export async function getRoleTree(params?: { tenantId?: string }) {
  return request<API.Response<RoleItem[]>>('/api/blade-system/role/tree', {
    method: 'GET',
    params
  })
}

export async function submitRole(body: RoleSubmitPayload) {
  return request<API.Response<boolean>>('/api/blade-system/role/submit', {
    method: 'POST',
    data: body
  })
}

export async function removeRole(ids: string | string[]) {
  const normalizedIds = Array.isArray(ids) ? ids.join(',') : ids
  return request<API.Response<boolean>>(`/api/blade-system/role/remove?${qs.stringify({ ids: normalizedIds })}`, {
    method: 'POST'
  })
}

export async function grantRolePermissions(body: RoleGrantPayload) {
  return request<API.Response<boolean>>('/api/blade-system/role/grant', {
    method: 'POST',
    data: {
      roleIds: body.roleIds,
      menuIds: body.menuIds,
      dataScopeIds: body.dataScopeIds ?? [],
      apiScopeIds: body.apiScopeIds ?? []
    }
  })
}

export async function getMenuGrantTree() {
  return request<API.Response<GrantTreeResponse>>('/api/blade-system/menu/grant-tree', {
    method: 'GET'
  })
}

export async function getRoleTreeKeys(roleIds: string) {
  return request<API.Response<CheckedTreeResponse>>('/api/blade-system/menu/role-tree-keys', {
    method: 'GET',
    params: { roleIds }
  })
}

export async function getSystemUserList(params: { current?: number; size?: number } = { current: 1, size: 1000 }) {
  return request<API.Response<API.PageResult<RoleUserItem>>>('/api/blade-system/user/list', {
    method: 'GET',
    params
  })
}

export async function getSystemParamList(params: { paramKey?: string; current?: number; size?: number }) {
  return request<API.Response<API.PageResult<SystemParamItem>>>('/api/blade-system/param/list', {
    method: 'GET',
    params: {
      current: params.current ?? 1,
      size: params.size ?? 20,
      ...(params.paramKey ? { paramKey: params.paramKey } : {})
    }
  })
}

export async function submitSystemParam(body: SystemParamItem) {
  return request<API.Response<boolean>>('/api/blade-system/param/submit', {
    method: 'POST',
    data: body
  })
}

export function saveRoleWithGrants(role: RoleSubmitPayload, grants: Required<Omit<RoleGrantPayload, 'roleIds'>>) {
  return request<API.Response<string>>('/api/blade-system/role/submit-with-grants', {
    method: 'POST',
    data: { role, ...grants }
  })
}
