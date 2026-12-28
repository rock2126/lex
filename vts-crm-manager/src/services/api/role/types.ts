export interface RoleItem {
  id: string
  tenantId?: string
  parentId?: string
  parentName?: string
  roleName: string
  roleAlias?: string
  sort?: number
  remark?: string
  isDeleted?: number
  createTime?: string
  createUser?: string
  createUserName?: string
  updateTime?: string
  userCount?: number
  hasChildren?: boolean
  children?: RoleItem[]
}

export interface RoleTableRow extends RoleItem {
  userCount: number
  hasChildren: boolean
  depth: number
}

export interface RoleListParams {
  roleName?: string
  roleAlias?: string
}

export interface RoleSubmitPayload {
  id?: string
  parentId?: string
  roleName: string
  roleAlias?: string
  sort?: number
  remark?: string
}

export interface RoleGrantPayload {
  roleIds: string[]
  menuIds: string[]
  dataScopeIds?: string[]
  apiScopeIds?: string[]
}

export interface MenuTreeNode {
  id: string
  parentId?: string
  title: string
  key?: string
  value?: string
  alias?: string
  code?: string
  hasChildren?: boolean
  children?: MenuTreeNode[]
}

export interface GrantTreeResponse {
  menu: MenuTreeNode[]
  dataScope: MenuTreeNode[]
  apiScope: MenuTreeNode[]
}

export interface CheckedTreeResponse {
  menu: string[]
  dataScope: string[]
  apiScope: string[]
}

export interface RoleUserItem {
  id: string
  account?: string
  name?: string
  realName?: string
  roleId?: string
  roleName?: string
  status?: number
}

export interface RoleDataMaskConfig {
  unmaskPhone: boolean
  unmaskEmail: boolean
}

export interface SystemParamItem {
  id?: string
  paramName: string
  paramKey: string
  paramValue: string
  remark?: string
}
