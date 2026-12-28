import { message, Modal } from 'antd'
import { useCallback, useMemo, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import type { Instance } from '@/components/Admin/StandardTable'
import StandardTable from '@/components/Admin/StandardTable'
import TableAction from '@/components/Admin/TableAction'
import { AddButton } from '@/components/Base/Button'
import type { RoleListParams, RoleTableRow } from '@/services/api/role'
import { getRoleList, getSystemUserList, removeRole } from '@/services/api/role'

import RoleModalForm from './comp/RoleModalForm'
import { canDeleteRole, countUsersByRole, flattenRoleTree } from './roleHelpers'
import { getRoleColumns } from './tableConfig'

export default function RoleManagementPage() {
  const tableRef = useRef<Instance>()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRole, setEditingRole] = useState<RoleTableRow | null>(null)

  const columns = useMemo(() => getRoleColumns(), [])

  const reloadTable = useCallback(() => {
    tableRef.current?.action?.reload()
  }, [])

  const handleOpenCreate = () => {
    setEditingRole(null)
    setModalOpen(true)
  }

  const handleOpenEdit = (record: RoleTableRow) => {
    setEditingRole(record)
    setModalOpen(true)
  }

  const handleDelete = (record: RoleTableRow) => {
    const guard = canDeleteRole(record)
    if (!guard.allowed) {
      Modal.warning({
        title: '无法删除角色',
        content: guard.reason || '该角色下已有用户，不可删除。',
        okText: '知道了'
      })
      return
    }

    Modal.confirm({
      title: '删除角色',
      content: '是否确认删除该角色？',
      okText: '确认删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        const res = await removeRole(record.id)
        if (res?.success) {
          message.success('角色删除成功')
          reloadTable()
        } else {
          message.error(res?.message || res?.msg || '删除角色失败')
        }
      }
    })
  }

  return (
    <PageContainer pageBgColorMode="gray" pageTitle="角色管理">
      <StandardTable<RoleTableRow, RoleListParams>
        columns={columns}
        search={{ span: 5 }}
        showOptionColumn
        opColumnWidth={160}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        tableExtraRender={() => <AddButton onClick={handleOpenCreate}>新增</AddButton>}
        renderOptionColumn={(record) => {
          const guard = canDeleteRole(record)
          return (
            <div className="inline-flex items-center gap-3">
              <TableAction onClick={() => handleOpenEdit(record)}>编辑</TableAction>
              <TableAction danger onClick={() => handleDelete(record)} title={guard.allowed ? undefined : guard.reason}>
                删除
              </TableAction>
            </div>
          )
        }}
        action={{
          query: async (params) => {
            const queryFilter: RoleListParams = {}
            if (params.roleName) queryFilter.roleName = params.roleName
            if (params.roleAlias) queryFilter.roleAlias = params.roleAlias

            const [roleRes, userRes] = await Promise.all([getRoleList(queryFilter), getSystemUserList({ current: 1, size: 1000 })])

            const userCounts = countUsersByRole(userRes?.data?.records || [])
            const rows = flattenRoleTree(roleRes?.data || [], userCounts)

            return {
              success: Boolean(roleRes?.success),
              data: rows
            }
          }
        }}
        getInstance={(instance) => {
          tableRef.current = instance
        }}
      />

      <RoleModalForm
        open={modalOpen}
        editingRole={editingRole}
        onCancel={() => setModalOpen(false)}
        onSuccess={() => {
          setModalOpen(false)
          setEditingRole(null)
          reloadTable()
        }}
      />
    </PageContainer>
  )
}
