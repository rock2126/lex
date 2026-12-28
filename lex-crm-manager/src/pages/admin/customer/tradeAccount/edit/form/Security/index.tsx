import { CopyOutlined, KeyOutlined, ReloadOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { useAccess, useIntl } from '@umijs/max'
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Divider,
  Input,
  message as antdMessage,
  Modal,
  Space,
  Switch,
  Table,
  Tag,
  Typography
} from 'antd'
import { useEffect, useState } from 'react'

import { generateAccountPassword, maskIp } from '@/pages/admin/customer/parityUtils'
import { UpdateAccount } from '@/services/api/tradeCore/account'
import { message } from '@/utils/message'

type Props = {
  initialValues?: Account.AccountPageListItem & { clientInfo?: Customer.ListItem }
  reload?: (params: API.IdParam) => void
  active?: boolean
}

export default function AccountSecurityTab({ initialValues: account, reload, active }: Props) {
  const intl = useIntl()
  const canEdit = useAccess().canAction('customer:account:edit')
  const [mustChangePwd, setMustChangePwd] = useState(Boolean(account?.mustChangePassword))
  const [forbidChangePwd, setForbidChangePwd] = useState(Boolean(account?.forbidChangePassword))
  const [savingPolicy, setSavingPolicy] = useState(false)
  const [resetKind, setResetKind] = useState<'master' | 'investor' | null>(null)
  const [nextPassword, setNextPassword] = useState('')
  const [savingPwd, setSavingPwd] = useState(false)
  const [showRawIp, setShowRawIp] = useState(false)

  useEffect(() => {
    setMustChangePwd(Boolean(account?.mustChangePassword))
    setForbidChangePwd(Boolean(account?.forbidChangePassword))
  }, [account?.id, account?.mustChangePassword, account?.forbidChangePassword])

  if (!active || !account?.id) return null

  const locked = account.status === 'EXPIRED' || account.status === 'CLOSED'
  // Prototype rule: `禁止修改密码` takes priority over `下次连接改密`
  const effectiveMustChange = forbidChangePwd ? false : mustChangePwd

  const openPasswordReset = (kind: 'master' | 'investor') => {
    setResetKind(kind)
    setNextPassword(generateAccountPassword(8))
  }

  const submitPasswordReset = async () => {
    if (!resetKind || !nextPassword || nextPassword.length < 8) {
      antdMessage.error('密码长度至少为 8 位')
      return
    }
    setSavingPwd(true)
    try {
      const payload: Account.UpdateAccount = {
        id: account.id,
        ...(resetKind === 'master' ? { masterPassword: nextPassword } : { investorPassword: nextPassword })
      }
      const res = await UpdateAccount(payload)
      if (res?.success) {
        message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
        setResetKind(null)
        reload?.({ id: account.id })
      } else {
        antdMessage.error(res?.msg || intl.formatMessage({ id: 'common.opFailed' }))
      }
    } finally {
      setSavingPwd(false)
    }
  }

  const saveSecurityPolicy = async (nextMust: boolean, nextForbid: boolean) => {
    setSavingPolicy(true)
    try {
      const res = await UpdateAccount({
        id: account.id,
        mustChangePassword: nextForbid ? false : nextMust,
        forbidChangePassword: nextForbid
      })
      if (res?.success) {
        setMustChangePwd(nextForbid ? false : nextMust)
        setForbidChangePwd(nextForbid)
        message.info(intl.formatMessage({ id: 'common.saveSuccess' }))
        reload?.({ id: account.id })
      } else {
        antdMessage.error(res?.msg || intl.formatMessage({ id: 'common.opFailed' }))
      }
    } finally {
      setSavingPolicy(false)
    }
  }

  const associatedRecords = [
    {
      key: 'owner',
      role: '所属客户 / 创建者',
      clientId: account.clientId || '000000',
      name: account.userName || account.clientInfo?.userInfo?.realName || '系统用户 (000000)',
      loginType: '交易主密码',
      ip: account.lastLoginIp || account.clientInfo?.userInfo?.lastLoginIp || '—',
      time: account.lastVisitedTime || account.lastLoginTime || account.createTime || '—'
    }
  ]

  return (
    <Space direction="vertical" style={{ width: '100%' }} size={16}>
      <Card
        size="small"
        title={
          <Space>
            <SafetyCertificateOutlined />
            <span>账户密码与安全策略</span>
          </Space>
        }
      >
        <Descriptions column={2} size="small" bordered>
          <Descriptions.Item label="交易主密码">
            <Space>
              <Typography.Text type="secondary">********</Typography.Text>
              {canEdit && !locked && (
                <Button size="small" icon={<KeyOutlined />} onClick={() => openPasswordReset('master')}>
                  重置交易密码
                </Button>
              )}
            </Space>
          </Descriptions.Item>
          <Descriptions.Item label="只读（观摩）密码">
            <Space>
              <Typography.Text type="secondary">********</Typography.Text>
              {canEdit && !locked && (
                <Button size="small" icon={<KeyOutlined />} onClick={() => openPasswordReset('investor')}>
                  重置观摩密码
                </Button>
              )}
            </Space>
          </Descriptions.Item>
          <Descriptions.Item label="OTP 动态密钥状态">
            <Tag color={account.otpBound || account.clientInfo?.userInfo?.googleStatus === 1 ? 'green' : 'default'}>
              {account.otpBound || account.clientInfo?.userInfo?.googleStatus === 1 ? '已绑定' : '未绑定'}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="账户状态">
            <Tag color={account.status === 'ENABLE' ? 'green' : 'default'}>{account.status}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="下次连接修改密码">
            <Switch
              checked={effectiveMustChange}
              disabled={!canEdit || locked || forbidChangePwd || savingPolicy}
              onChange={(checked) => saveSecurityPolicy(checked, forbidChangePwd)}
            />
          </Descriptions.Item>
          <Descriptions.Item label="禁止修改密码">
            <Space>
              <Switch
                checked={forbidChangePwd}
                disabled={!canEdit || locked || savingPolicy}
                onChange={(checked) => saveSecurityPolicy(mustChangePwd, checked)}
              />
              {forbidChangePwd && <Typography.Text type="secondary">已优先覆盖“下次连接改密”</Typography.Text>}
            </Space>
          </Descriptions.Item>
        </Descriptions>

        {forbidChangePwd && (
          <Alert
            className="mt-3"
            type="info"
            showIcon
            message="安全策略冲突规则：当“禁止修改密码”开启时，其优先级高于“首次/下次连接修改密码”。"
          />
        )}
      </Card>

      <Card
        size="small"
        title="关联客户与最近访问记录"
        extra={
          <Space size={6}>
            <Typography.Text type="secondary">显示完整 IP</Typography.Text>
            <Switch size="small" checked={showRawIp} onChange={setShowRawIp} />
          </Space>
        }
      >
        <Table
          size="small"
          pagination={false}
          rowKey="key"
          dataSource={associatedRecords}
          columns={[
            { title: '关系', dataIndex: 'role', width: 150 },
            { title: '客户 ID', dataIndex: 'clientId', width: 160 },
            { title: '名称', dataIndex: 'name', width: 180 },
            { title: '登录类型', dataIndex: 'loginType', width: 120 },
            {
              title: '最近访问 IP',
              dataIndex: 'ip',
              width: 180,
              render: (val: string) => (val === '—' ? val : showRawIp ? val : maskIp(val))
            },
            { title: '最近访问时间', dataIndex: 'time' }
          ]}
        />
      </Card>

      <Modal
        open={Boolean(resetKind)}
        onCancel={() => setResetKind(null)}
        onOk={submitPasswordReset}
        confirmLoading={savingPwd}
        title={resetKind === 'master' ? '重置交易主密码' : '重置只读（观摩）密码'}
        destroyOnClose
      >
        <Typography.Paragraph type="secondary">
          系统已自动生成 8 位高强度密码（含大小写字母、数字与特殊字符），也可手动输入 8-64 位密码。
        </Typography.Paragraph>
        <Space.Compact style={{ width: '100%' }}>
          <Input value={nextPassword} maxLength={64} onChange={(e) => setNextPassword(e.target.value)} />
          <Button icon={<ReloadOutlined />} onClick={() => setNextPassword(generateAccountPassword(8))} />
          <Button
            icon={<CopyOutlined />}
            onClick={() => {
              if (navigator.clipboard && nextPassword) {
                navigator.clipboard.writeText(nextPassword).then(() => message.info(intl.formatMessage({ id: 'common.opSuccess' })))
              }
            }}
          />
        </Space.Compact>
        <Divider style={{ margin: '12px 0' }} />
        <Typography.Text type="warning">提交后立即生效，请妥善告知客户新密码（不会保存在本地浏览器存储）。</Typography.Text>
      </Modal>
    </Space>
  )
}
