import { Tag } from 'antd'

import type { ProColumns } from '@/components/Admin/StandardTable'
import type { RoleTableRow } from '@/services/api/role'

export function getRoleColumns(): ProColumns<RoleTableRow>[] {
  return [
    {
      title: '角色',
      dataIndex: 'roleName',
      hideInSearch: false,
      fixed: 'left',
      width: 240,
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: '输入角色名称',
        allowClear: true
      },
      render: (_, record) => (
        <div className="flex items-center gap-2" style={{ paddingLeft: record.depth * 16 }}>
          <span className="font-medium text-primary">{record.roleName}</span>
          {record.roleAlias && <Tag className="!m-0">{record.roleAlias}</Tag>}
        </div>
      )
    },
    {
      title: '角色别名',
      dataIndex: 'roleAlias',
      hideInTable: true,
      hideInSearch: false,
      formItemProps: { label: '' },
      fieldProps: {
        placeholder: '输入角色别名',
        allowClear: true
      }
    },
    {
      title: '用户人数',
      dataIndex: 'userCount',
      hideInSearch: true,
      width: 120,
      render: (_, record) => (
        <Tag color={record.userCount > 0 ? 'blue' : 'default'} className="!m-0">
          {record.userCount}
        </Tag>
      )
    },
    {
      title: '创建时间',
      dataIndex: 'createTime',
      hideInSearch: true,
      width: 180,
      renderText: (value: string | undefined) => value || '—'
    },
    {
      title: '创建人',
      dataIndex: 'createUserName',
      hideInSearch: true,
      width: 140,
      renderText: (_: string | undefined, record: RoleTableRow) => record.createUserName || record.createUser || '—'
    },
    {
      title: '角色说明',
      dataIndex: 'remark',
      hideInSearch: true,
      ellipsis: true,
      width: 240,
      renderText: (_: string | undefined, record: RoleTableRow) => record.remark || record.parentName || '—'
    }
  ]
}
