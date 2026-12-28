import { useModel } from '@umijs/max'
import { Alert, Button, Checkbox, Empty, Form, Input, InputNumber, message, Modal, Spin, Tabs, Tag, Tree } from 'antd'
import type { DataNode, TreeProps } from 'antd/es/tree'
import React, { useEffect, useMemo, useState } from 'react'

import type { MenuTreeNode, RoleDataMaskConfig, RoleTableRow } from '@/services/api/role'
import {
  getMenuGrantTree,
  getRoleList,
  getRoleTreeKeys,
  getSystemParamList,
  grantRolePermissions,
  submitRole,
  submitSystemParam
} from '@/services/api/role'

import type { PermissionTreeNodeView } from '../roleHelpers'
import {
  buildRoleSubmitPayload,
  collectAllNodeIds,
  collectGrantMenuIds,
  collectLeafNodeIds,
  countPermissionTree,
  countSelectedInBranch,
  filterLeafCheckedKeys,
  filterPermissionTree,
  flattenRoleTree,
  isSuperAdminUser,
  maskEmail,
  maskPhone,
  normalizeMenuTree,
  parseDataMaskConfig,
  resolveUnmaskDataScopeIds,
  roleDataMaskParamKey,
  serializeDataMaskConfig
} from '../roleHelpers'

interface RoleFormValues {
  roleName: string
  roleAlias?: string
  sort?: number
  remark?: string
}

interface RoleModalFormProps {
  open: boolean
  editingRole?: RoleTableRow | null
  onCancel: () => void
  onSuccess: () => void
}

function buildAntdTreeNodes(nodes: PermissionTreeNodeView[], checkedSet: Set<string>): DataNode[] {
  return nodes.map((node) => {
    const counts = countSelectedInBranch(node, checkedSet)
    const hasBranch = Boolean(node.children && node.children.length > 0)
    return {
      key: node.key,
      title: (
        <span className="inline-flex items-center gap-2">
          <span>{node.title}</span>
          {hasBranch && (
            <span className="text-xs text-secondary">
              ({counts.selected}/{counts.total})
            </span>
          )}
        </span>
      ),
      ...(hasBranch ? { children: buildAntdTreeNodes(node.children || [], checkedSet) } : {})
    }
  })
}

export default function RoleModalForm({ open, editingRole, onCancel, onSuccess }: RoleModalFormProps) {
  const { initialState } = useModel('@@initialState')
  const [form] = Form.useForm<RoleFormValues>()
  const [activeTab, setActiveTab] = useState<'permission' | 'masking'>('permission')
  const [loadingTree, setLoadingTree] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [menuTree, setMenuTree] = useState<PermissionTreeNodeView[]>([])
  const [dataScopeNodes, setDataScopeNodes] = useState<MenuTreeNode[]>([])
  const [existingDataScopeIds, setExistingDataScopeIds] = useState<string[]>([])
  const [existingApiScopeIds, setExistingApiScopeIds] = useState<string[]>([])

  const [checkedMenuKeys, setCheckedMenuKeys] = useState<string[]>([])
  const [halfCheckedMenuKeys, setHalfCheckedMenuKeys] = useState<string[]>([])
  const [expandedKeys, setExpandedKeys] = useState<string[]>([])
  const [searchKeyword, setSearchKeyword] = useState('')

  const [maskConfig, setMaskConfig] = useState<RoleDataMaskConfig>({ unmaskPhone: false, unmaskEmail: false })
  const [maskParamId, setMaskParamId] = useState<string | undefined>(undefined)

  const canManageMasking = useMemo(() => isSuperAdminUser(initialState?.currentUser), [initialState?.currentUser])

  const isEdit = Boolean(editingRole?.id)

  useEffect(() => {
    if (!open) return

    let active = true
    setActiveTab('permission')
    setSearchKeyword('')
    setMaskParamId(undefined)
    setMaskConfig({ unmaskPhone: false, unmaskEmail: false })
    setExistingDataScopeIds([])
    setExistingApiScopeIds([])

    form.setFieldsValue({
      roleName: editingRole?.roleName || '',
      roleAlias: editingRole?.roleAlias || '',
      sort: editingRole?.sort ?? 1,
      remark: editingRole?.remark || ''
    })

    const loadGrantState = async () => {
      setLoadingTree(true)
      try {
        const treeRes = await getMenuGrantTree()
        if (!active) return
        const normalizedMenu = normalizeMenuTree(treeRes?.data?.menu || [])
        setMenuTree(normalizedMenu)
        setDataScopeNodes(treeRes?.data?.dataScope || [])
        setExpandedKeys(collectAllNodeIds(normalizedMenu))

        if (editingRole?.id) {
          const roleId = String(editingRole.id)
          const [keysRes, paramRes] = await Promise.all([
            getRoleTreeKeys(roleId),
            canManageMasking
              ? getSystemParamList({ paramKey: roleDataMaskParamKey(roleId), current: 1, size: 10 })
              : Promise.resolve(undefined)
          ])
          if (!active) return

          const rawMenuKeys = (keysRes?.data?.menu || []).map((item) => String(item))
          const leafKeys = filterLeafCheckedKeys(rawMenuKeys, normalizedMenu)
          setCheckedMenuKeys(leafKeys)
          setHalfCheckedMenuKeys(rawMenuKeys.filter((item) => !leafKeys.includes(item)))
          setExistingDataScopeIds((keysRes?.data?.dataScope || []).map((item) => String(item)))
          setExistingApiScopeIds((keysRes?.data?.apiScope || []).map((item) => String(item)))

          if (canManageMasking && paramRes?.data?.records) {
            const matchedParam = paramRes.data.records.find((item) => item.paramKey === roleDataMaskParamKey(roleId))
            if (matchedParam) {
              setMaskParamId(matchedParam.id ? String(matchedParam.id) : undefined)
              setMaskConfig(parseDataMaskConfig(matchedParam.paramValue))
            }
          }
        } else {
          setCheckedMenuKeys([])
          setHalfCheckedMenuKeys([])
        }
      } finally {
        if (active) setLoadingTree(false)
      }
    }

    void loadGrantState()
    return () => {
      active = false
    }
  }, [open, editingRole, canManageMasking, form])

  const filteredTree = useMemo(() => filterPermissionTree(menuTree, searchKeyword), [menuTree, searchKeyword])

  const checkedSet = useMemo(() => new Set(checkedMenuKeys), [checkedMenuKeys])

  const treeData = useMemo(() => buildAntdTreeNodes(filteredTree, checkedSet), [filteredTree, checkedSet])

  const totalCounts = useMemo(() => countPermissionTree(menuTree, checkedMenuKeys), [menuTree, checkedMenuKeys])

  const handleTreeCheck: TreeProps['onCheck'] = (checked, info) => {
    const nextChecked = Array.isArray(checked) ? checked.map((k) => String(k)) : checked.checked.map((k) => String(k))
    const nextHalf = (info.halfCheckedKeys || []).map((k) => String(k))
    setCheckedMenuKeys(nextChecked)
    setHalfCheckedMenuKeys(nextHalf)
  }

  const handleSelectAll = () => {
    setCheckedMenuKeys(collectLeafNodeIds(menuTree))
    setHalfCheckedMenuKeys([])
  }

  const handleClearAll = () => {
    setCheckedMenuKeys([])
    setHalfCheckedMenuKeys([])
  }

  const handleExpandAll = () => {
    setExpandedKeys(collectAllNodeIds(menuTree))
  }

  const handleCollapseAll = () => {
    setExpandedKeys([])
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      const payload = buildRoleSubmitPayload(values, editingRole || undefined)
      if (!payload) {
        message.error('请输入角色名称')
        return
      }

      setSubmitting(true)
      const saveRes = await submitRole(payload)
      if (!saveRes?.success) {
        message.error(saveRes?.message || saveRes?.msg || '保存角色失败')
        return
      }

      let targetRoleId = editingRole?.id ? String(editingRole.id) : ''
      if (!targetRoleId) {
        const listRes = await getRoleList({ roleName: payload.roleName })
        const flatRoles = flattenRoleTree(listRes?.data || [])
        const matched =
          flatRoles.find((item) => item.roleName === payload.roleName && item.roleAlias === payload.roleAlias) ||
          flatRoles.find((item) => item.roleName === payload.roleName)
        if (matched?.id) {
          targetRoleId = String(matched.id)
        }
      }

      if (targetRoleId) {
        const grantMenuIds = collectGrantMenuIds(checkedMenuKeys, halfCheckedMenuKeys)
        const nextDataScopeIds = canManageMasking
          ? resolveUnmaskDataScopeIds(dataScopeNodes, maskConfig, existingDataScopeIds)
          : existingDataScopeIds

        const grantRes = await grantRolePermissions({
          roleIds: [targetRoleId],
          menuIds: grantMenuIds,
          dataScopeIds: nextDataScopeIds,
          apiScopeIds: existingApiScopeIds
        })
        if (!grantRes?.success) {
          message.warning(grantRes?.message || grantRes?.msg || '角色已保存，但权限分配未完全生效')
        }

        if (canManageMasking) {
          const paramRes = await submitSystemParam({
            ...(maskParamId ? { id: maskParamId } : {}),
            paramName: `角色数据脱敏配置(${payload.roleName})`,
            paramKey: roleDataMaskParamKey(targetRoleId),
            paramValue: serializeDataMaskConfig(maskConfig),
            remark: '角色手机/邮箱不脱敏权限配置'
          })
          if (!paramRes?.success) {
            message.warning('角色与菜单权限已保存，但数据脱敏参数同步失败，请稍后重试')
          }
        }
      }

      message.success(isEdit ? '角色更新成功' : '角色创建成功')
      onSuccess()
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) {
        return
      }
      message.error('保存角色失败，请检查网络或权限后重试')
    } finally {
      setSubmitting(false)
    }
  }

  const tabItems = [
    {
      key: 'permission',
      label: (
        <span className="inline-flex items-center gap-2">
          <span>角色权限</span>
          <Tag color="blue" className="!m-0">
            {totalCounts.selected}/{totalCounts.total}
          </Tag>
        </span>
      ),
      children: (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Input.Search
              allowClear
              placeholder="搜索菜单或操作权限"
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              style={{ width: 260 }}
            />
            <div className="flex items-center gap-2">
              <Button size="small" onClick={handleSelectAll} disabled={loadingTree || menuTree.length === 0}>
                全选
              </Button>
              <Button size="small" onClick={handleClearAll} disabled={loadingTree}>
                清空
              </Button>
              <Button size="small" onClick={handleExpandAll} disabled={loadingTree}>
                展开全部
              </Button>
              <Button size="small" onClick={handleCollapseAll} disabled={loadingTree}>
                收起全部
              </Button>
            </div>
          </div>

          <div className="border border-gray-200 rounded-md p-3 max-h-[340px] overflow-y-auto bg-white">
            {loadingTree ? (
              <div className="py-10 flex justify-center">
                <Spin />
              </div>
            ) : treeData.length === 0 ? (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无可分配的菜单权限" />
            ) : (
              <Tree
                checkable
                selectable={false}
                treeData={treeData}
                checkedKeys={checkedMenuKeys}
                expandedKeys={expandedKeys}
                onExpand={(keys) => setExpandedKeys(keys.map((k) => String(k)))}
                onCheck={handleTreeCheck}
              />
            )}
          </div>
        </div>
      )
    },
    ...(canManageMasking
      ? [
          {
            key: 'masking',
            label: '数据脱敏',
            children: (
              <div className="space-y-4">
                <Alert
                  type="info"
                  showIcon
                  message="仅超级管理员 (admin) 可配置数据脱敏权限"
                  description="默认情况下，所有角色的客户手机号与邮箱均脱敏展示。勾选以下选项后，对应角色可查看明文数据。"
                />

                <div className="border border-gray-200 rounded-md p-4 space-y-3 bg-white">
                  <div>
                    <Checkbox
                      checked={maskConfig.unmaskPhone}
                      onChange={(e) =>
                        setMaskConfig((prev) => ({
                          ...prev,
                          unmaskPhone: e.target.checked
                        }))
                      }
                    >
                      <span className="font-medium">手机不脱敏</span>
                    </Checkbox>
                    <div className="text-xs text-secondary pl-6 mt-1">
                      示例效果：11位 {maskPhone('13812345678', maskConfig.unmaskPhone)} / 7位 {maskPhone('8765432', maskConfig.unmaskPhone)}
                    </div>
                  </div>

                  <div>
                    <Checkbox
                      checked={maskConfig.unmaskEmail}
                      onChange={(e) =>
                        setMaskConfig((prev) => ({
                          ...prev,
                          unmaskEmail: e.target.checked
                        }))
                      }
                    >
                      <span className="font-medium">邮箱不脱敏</span>
                    </Checkbox>
                    <div className="text-xs text-secondary pl-6 mt-1">
                      示例效果：{maskEmail('trader.demo@vts.example', maskConfig.unmaskEmail)}
                    </div>
                  </div>
                </div>
              </div>
            )
          }
        ]
      : [])
  ]

  return (
    <Modal
      open={open}
      title={isEdit ? '编辑角色' : '新增角色'}
      width={780}
      centered
      destroyOnClose
      maskClosable={false}
      confirmLoading={submitting}
      okText="保存"
      cancelText="取消"
      onCancel={onCancel}
      onOk={handleSubmit}
    >
      <Form form={form} layout="vertical" className="mt-2">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">
          <Form.Item
            name="roleName"
            label="角色名称"
            rules={[
              { required: true, message: '请输入角色名称' },
              { max: 64, message: '角色名称最多 64 个字符' }
            ]}
          >
            <Input placeholder="例如：运营专员 / 客服经理" maxLength={64} />
          </Form.Item>

          <Form.Item
            name="roleAlias"
            label="角色别名"
            rules={[{ max: 64, message: '角色别名最多 64 个字符' }]}
            tooltip="用于系统鉴权标识，留空时将自动生成"
          >
            <Input placeholder="例如：ops_specialist" maxLength={64} />
          </Form.Item>

          <Form.Item name="sort" label="排序">
            <InputNumber min={0} max={9999} className="!w-full" placeholder="1" />
          </Form.Item>

          <Form.Item name="remark" label="角色说明" rules={[{ max: 255, message: '角色说明最多 255 个字符' }]}>
            <Input placeholder="补充描述该角色的适用范围" maxLength={255} />
          </Form.Item>
        </div>
      </Form>

      <Tabs activeKey={activeTab} onChange={(key) => setActiveTab(key as 'permission' | 'masking')} items={tabItems} />
    </Modal>
  )
}
