import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl, useParams } from '@umijs/max'
import { Alert, Button, Form, FormInstance, Input, message, Modal as AntModal, Space, Tag } from 'antd'
import classNames from 'classnames'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'

import ProFormText from '@/components/Admin/Form/ProFormText'
import Modal from '@/components/Admin/ModalForm'
import StandardTable, { Instance } from '@/components/Admin/StandardTable'
import { AddButton } from '@/components/Base/Button'
import {
  AccountGroupSymbolRule,
  generateConfirmCode8,
  resolveAccountGroupSymbolConfig,
  verifyConfirmCode8
} from '@/pages/admin/accountGroup/rules'
import { deleteAccountGroupSymbol, getAccountGroupSymbolList, saveAccountGroupSymbol } from '@/services/api/tradeCore/accountGroup'

import ModalForm from './comp/ModalForm'
import { getColumns } from './tableConfig'

const GROUP_SYMBOL_ORDER_KEY = 'vts_crm_account_group_symbol_order_v1'

function saveGroupSymbolOrder(groupId: string, orderedIds: string[]) {
  try {
    const raw = window.localStorage.getItem(GROUP_SYMBOL_ORDER_KEY)
    const map = raw ? (JSON.parse(raw) as Record<string, string[]>) : {}
    map[groupId] = orderedIds
    window.localStorage.setItem(GROUP_SYMBOL_ORDER_KEY, JSON.stringify(map))
  } catch {
    // ignore storage errors
  }
}

function applyGroupSymbolOrder(
  groupId: string | undefined,
  list: AccountGroup.AccountGroupSymbolPageListItem[]
): AccountGroup.AccountGroupSymbolPageListItem[] {
  if (!groupId) return list
  try {
    const raw = window.localStorage.getItem(GROUP_SYMBOL_ORDER_KEY)
    if (!raw) return list
    const map = JSON.parse(raw) as Record<string, string[]>
    const orderedIds = map[groupId]
    if (!orderedIds?.length) return list
    const rank = new Map(orderedIds.map((id, idx) => [id, idx]))
    return [...list].sort((a, b) => {
      const ra = rank.get(String(a.id ?? '')) ?? Number.MAX_SAFE_INTEGER
      const rb = rank.get(String(b.id ?? '')) ?? Number.MAX_SAFE_INTEGER
      return ra - rb
    })
  } catch {
    return list
  }
}

type SymbolTabProps = {
  style?: React.CSSProperties
  onFieldsChange?: (changedFields: unknown, allFields: unknown) => void
  onValuesChange?: (values: Record<string, unknown>) => void
  initialValues?: AccountGroup.AccountGroupPageListItem
}

export default forwardRef<FormInstance, SymbolTabProps>(({ style, onFieldsChange, onValuesChange, initialValues }, ref) => {
  const intl = useIntl()
  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [form] = Form.useForm()
  const [currentRow, setCurrentRow] = useState<Partial<AccountGroup.AccountGroupSymbolPageListItem>>({})
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<AccountGroup.AccountGroupSymbolPageListItem[]>([])
  const instanceRef = useRef<Instance | undefined>(undefined)

  // 8-char random case-sensitive confirmation modal state for deleting symbol configs
  const [deleteTarget, setDeleteTarget] = useState<AccountGroup.AccountGroupSymbolPageListItem | null>(null)
  const [confirmCode, setConfirmCode] = useState('')
  const [confirmInput, setConfirmInput] = useState('')
  const [deleting, setDeleting] = useState(false)

  // Precedence live tester
  const [previewSymbol, setPreviewSymbol] = useState('Forex/EURUSD')

  const params = useParams()
  const accountGroupId = params.id

  useImperativeHandle(ref, () => form)

  useEffect(() => {
    form.setFieldValue('symbolTableList', rows)
  }, [rows, form])

  useEffect(() => {
    if (initialValues) {
      form.setFieldsValue(initialValues)
    }
  }, [initialValues, form])

  const reload = () => {
    instanceRef.current?.action?.reload()
  }

  const openDeleteWithCode = (record: AccountGroup.AccountGroupSymbolPageListItem) => {
    setDeleteTarget(record)
    setConfirmCode(generateConfirmCode8())
    setConfirmInput('')
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    if (!verifyConfirmCode8(confirmCode, confirmInput)) {
      message.error('确认码不正确（区分大小写），请重新输入')
      return
    }
    setDeleting(true)
    try {
      const res = await deleteAccountGroupSymbol({ id: deleteTarget.id })
      if (res.success) {
        message.success('已移除品种配置')
        setDeleteTarget(null)
        reload()
      }
    } finally {
      setDeleting(false)
    }
  }

  const handleMoveRow = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1
    if (targetIdx < 0 || targetIdx >= rows.length) return
    const next = [...rows]
    const [item] = next.splice(index, 1)
    next.splice(targetIdx, 0, item)
    setRows(next)
    if (accountGroupId) {
      saveGroupSymbolOrder(String(accountGroupId), next.map((r) => String(r.id ?? '')).filter(Boolean))
    }
    message.success(direction === 'up' ? '已上移规则优先级（本地视图排序已保存）' : '已下移规则优先级（本地视图排序已保存）')
  }

  const precedencePreview = useMemo(() => {
    const rules: AccountGroupSymbolRule[] = rows.map((r) => ({
      id: String(r.id ?? ''),
      pattern: r.symbols || '*',
      isDefault: Boolean(r.isDefault),
      config: r.isDefault
        ? undefined
        : {
            spreadMode: r.symbolConf?.spreadConf?.type,
            tradeLicense: r.symbolConf?.tradeLicense,
            limitStopLevel: r.symbolConf?.limitStopLevel
          }
    }))
    return resolveAccountGroupSymbolConfig({ spreadMode: 'float', tradeLicense: 'ENABLE', limitStopLevel: 0 }, rules, previewSymbol)
  }, [rows, previewSymbol])

  return (
    <>
      <Alert
        type="info"
        showIcon
        className="mb-4"
        message="多配置取值优先级（Bottom-Most Non-Default Wins）：系统自上而下匹配全部规则；当多条规则同时命中且参数均为非默认时，以最下方的一条非默认配置为准。"
        description={
          <Space className="mt-2" wrap>
            <span className="text-xs text-gray-600">规则生效预览：</span>
            <Input
              size="small"
              style={{ width: 180 }}
              value={previewSymbol}
              onChange={(e) => setPreviewSymbol(e.target.value)}
              placeholder="输入品种路径如 Forex/EURUSD"
            />
            <Tag color="blue">命中规则数：{precedencePreview.matchedRuleIds.length}</Tag>
            <Tag color="green">生效点差：{precedencePreview.effective.spreadMode || '默认'}</Tag>
            <Tag color="purple">生效许可：{precedencePreview.effective.tradeLicense || '默认'}</Tag>
          </Space>
        }
      />

      <Form
        onValuesChange={(_, allValues) => {
          const next = { ...formData, ...allValues }
          setFormData(next)
          onValuesChange?.(next)
        }}
        onFieldsChange={(changedFields, allFields) => {
          onFieldsChange?.(changedFields, allFields)
        }}
        initialValues={initialValues}
        form={form}
        layout="vertical"
        style={style}
      >
        <Form.Item name="symbolTableList" noStyle>
          <StandardTable<AccountGroup.AccountGroupSymbolPageListItem, AccountGroup.AccountGroupSymbolPageListParam>
            columns={getColumns({ setOpen, setCurrentRow })}
            hiddenDeleteBtn
            opColumnWidth={240}
            renderEditBtn={(record, index) => {
              const isDefault = record.isDefault
              return (
                <Space size="middle">
                  <Button
                    type="text"
                    size="small"
                    icon={<ArrowUpOutlined />}
                    disabled={index <= 0}
                    onClick={() => void handleMoveRow(index, 'up')}
                  />
                  <Button
                    type="text"
                    size="small"
                    icon={<ArrowDownOutlined />}
                    disabled={index >= rows.length - 1}
                    onClick={() => void handleMoveRow(index, 'down')}
                  />
                  <a
                    className={classNames('text-sm font-medium', isDefault ? '!text-gray-400 pointer-events-none' : '!text-gray')}
                    onClick={() => {
                      setCurrentRow(record)
                      setOpen(true)
                    }}
                  >
                    <FormattedMessage id="common.bianji" />
                  </a>
                  <a className="text-sm font-medium text-red-600 inline-flex items-center gap-1" onClick={() => openDeleteWithCode(record)}>
                    <DeleteOutlined /> 删除
                  </a>
                </Space>
              )
            }}
            showOptionColumn
            hideSearch
            pageSize={999}
            stripe={false}
            hasTableBordered
            bodyStyle={{ paddingInline: 0, paddingTop: 0, paddingBottom: 50 }}
            tableExtraRender={() => (
              <div className="flex gap-3">
                <Modal
                  width={500}
                  title={<FormattedMessage id="mt.xuanzepinzhong" />}
                  onFinish={async (values: { symbol?: string }) => {
                    const res = await saveAccountGroupSymbol({
                      accountGroupId,
                      isDefault: true,
                      symbols: values.symbol,
                      status: 'ENABLE'
                    })
                    if (res.success) {
                      reload()
                    }
                    return res.success
                  }}
                  trigger={<AddButton />}
                >
                  <ProFormText
                    required
                    name="symbol"
                    label={`${intl.formatMessage({ id: 'mt.symbol' })}（支持通配符如 * / Forex/* / !Forex/USDJPY）`}
                  />
                </Modal>
              </div>
            )}
            action={{
              query: async (queryParams) => {
                const res = await getAccountGroupSymbolList({
                  ...queryParams,
                  accountGroupId
                })
                const ordered = applyGroupSymbolOrder(accountGroupId ? String(accountGroupId) : undefined, res?.data?.records || [])
                setRows(ordered)
                return {
                  ...res,
                  data: {
                    ...res.data,
                    records: ordered
                  }
                }
              }
            }}
            getInstance={(instance) => {
              instanceRef.current = instance
            }}
          />
        </Form.Item>
      </Form>

      <ModalForm
        info={currentRow}
        reload={reload}
        onClose={() => {
          setCurrentRow({})
          setOpen(false)
        }}
        open={open}
      />

      <AntModal
        open={deleteTarget !== null}
        title="高危操作确认：删除账户组品种配置"
        okText="确认删除"
        okButtonProps={{ danger: true, disabled: !verifyConfirmCode8(confirmCode, confirmInput) }}
        confirmLoading={deleting}
        cancelText="取消"
        onOk={handleConfirmDelete}
        onCancel={() => {
          setDeleteTarget(null)
          setConfirmInput('')
        }}
      >
        <div className="space-y-3">
          <Alert
            type="error"
            showIcon
            message={`即将删除品种配置：${deleteTarget?.symbols || ''}`}
            description="若该账户组内存在该品种的未平仓持仓，删除后系统将强平并写入备注 [Not supported]（未强平的遗留持仓将无法操作且不计入保证金/盈亏）。"
          />
          <div className="text-sm">
            请输入下方 8 位随机确认码（<strong>区分大小写</strong>）以继续：
            <Tag color="volcano" className="ml-2 text-base font-mono tracking-wider px-2 py-0.5 select-all">
              {confirmCode}
            </Tag>
          </div>
          <Input
            value={confirmInput}
            onChange={(e) => setConfirmInput(e.target.value)}
            placeholder="请输入 8 位区分大小写的确认码"
            maxLength={8}
          />
        </div>
      </AntModal>
    </>
  )
})
