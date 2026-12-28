import { CheckCircleOutlined, ClockCircleOutlined, DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import { ProCard } from '@ant-design/pro-components'
import { getLocale } from '@umijs/max'
import { useRequest } from 'ahooks'
import { Alert, Button, Divider, Input, message as antdMessage, Modal, Select, Space, Spin, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { observer } from 'mobx-react'
import { useEffect, useMemo, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { useStores } from '@/context/mobxProvider'
import { getSystemInfo, updateSystemSet } from '@/services/api/system'
import { message } from '@/utils/message'

import {
  cloneWeeklySchedule,
  CLOSED_DAY_SESSION,
  computeNextInitCountdown,
  createDefaultWeeklySchedule,
  formatDaySessionsSummary,
  formatTimeZoneDisplay,
  formatTimeZoneForBackend,
  FULL_DAY_SESSION,
  isClosedDaySessions,
  isFullDaySessions,
  normalizeDailyInitTime,
  parseTimeZoneOffsetHours,
  type TimeSubSession,
  TIMEZONE_OPTIONS,
  validateDailyInitTime,
  validateDaySessions,
  validateWeeklySchedule,
  WEEKDAY_ORDER,
  type WeekdayKey,
  type WeeklySchedule
} from './model'

const COPY = {
  'zh-CN': {
    generalTitle: '常规设置',
    dailyTitle: '每日设置（服务器工作时间）',
    timezone: '时区',
    timezoneHint: '更改时区后将影响：服务器工作时间、假期时间、路由时间设置及每日统计时间；更改后需重启服务器生效。',
    timezoneConfirmTitle: '提示',
    timezoneConfirmContent: '是否确定更改时区？更改后需要重启服务器才会生效。建议您在非交易时间再操作，避免报价异常及无法交易。',
    initTime: '每日行情初始化时间',
    initTimeHint: '须避开周一至周日已配置的行情/工作时段（全天工作或全天休市时仅允许 00:00）。',
    countdownPrefix: '距离下次行情初始化还有',
    hoursUnit: '时',
    minutesUnit: '分',
    pendingBanner: '当前存在未应用的更改，请点击右上角【应用】按钮使时区与每日工作时间设置生效。',
    apply: '应用',
    refresh: '刷新',
    editSchedule: '编辑每日设置',
    modalTitle: '编辑每日设置（周日 - 周六）',
    weekdayCol: '星期',
    sessionsCol: '工作时段（左闭右开 [开始, 结束)）',
    statusCol: '状态',
    actionCol: '操作',
    editRow: '编辑',
    fullDayTag: '全天工作',
    partialTag: '分段工作',
    closedTag: '不工作',
    addSession: '添加子时段',
    presetFullDay: '全天 00:00-24:00',
    presetClosed: '不工作 00:00-00:00',
    scheduleDesc:
      '非工作时间客户仍可连接服务器查看图表与历史记录，但不可执行交易操作。最长为 00:00 - 24:00，00:00 - 00:00 表示全天不工作。双击任意行可打开编辑弹窗。',
    applySuccess: '应用成功',
    confirm: '确定',
    cancel: '取消',
    weekdays: {
      sunday: '星期日',
      monday: '星期一',
      tuesday: '星期二',
      wednesday: '星期三',
      thursday: '星期四',
      friday: '星期五',
      saturday: '星期六'
    }
  },
  'zh-TW': {
    generalTitle: '常規設定',
    dailyTitle: '每日設定（伺服器工作時間）',
    timezone: '時區',
    timezoneHint: '更改時區後將影響：伺服器工作時間、假期時間、路由時間設定及每日統計時間；更改後需重啟伺服器生效。',
    timezoneConfirmTitle: '提示',
    timezoneConfirmContent: '是否確定更改時區？更改後需要重啟伺服器才會生效。建議您在非交易時間再操作，避免報價異常及無法交易。',
    initTime: '每日行情初始化時間',
    initTimeHint: '須避開週一至週日已配置的行情/工作時段（全天工作或全天休市時僅允許 00:00）。',
    countdownPrefix: '距離下次行情初始化還有',
    hoursUnit: '時',
    minutesUnit: '分',
    pendingBanner: '目前存在未套用的變更，請點擊右上角【應用】按鈕使時區與每日工作時間設定生效。',
    apply: '應用',
    refresh: '重新整理',
    editSchedule: '編輯每日設定',
    modalTitle: '編輯每日設定（週日 - 週六）',
    weekdayCol: '星期',
    sessionsCol: '工作時段（左閉右開 [開始, 結束)）',
    statusCol: '狀態',
    actionCol: '操作',
    editRow: '編輯',
    fullDayTag: '全天工作',
    partialTag: '分段工作',
    closedTag: '不工作',
    addSession: '新增子時段',
    presetFullDay: '全天 00:00-24:00',
    presetClosed: '不工作 00:00-00:00',
    scheduleDesc:
      '非工作時間客戶仍可連接伺服器查看圖表與歷史記錄，但不可執行交易操作。最長為 00:00 - 24:00，00:00 - 00:00 表示全天不工作。雙擊任意列可開啟編輯視窗。',
    applySuccess: '套用成功',
    confirm: '確定',
    cancel: '取消',
    weekdays: {
      sunday: '星期日',
      monday: '星期一',
      tuesday: '星期二',
      wednesday: '星期三',
      thursday: '星期四',
      friday: '星期五',
      saturday: '星期六'
    }
  },
  'en-US': {
    generalTitle: 'General Settings',
    dailyTitle: 'Daily Working Schedule',
    timezone: 'Time Zone',
    timezoneHint:
      'Changing time zone affects server working hours, holidays, routing time rules, and daily statistics. Server restart required.',
    timezoneConfirmTitle: 'Confirm Time Zone Change',
    timezoneConfirmContent:
      'Changing the server time zone requires a restart to take effect. Perform this during non-trading hours to avoid quote or trading disruption.',
    initTime: 'Daily Market Initialization Time',
    initTimeHint: 'Must not overlap any active daily session (only 00:00 is allowed when all days are full-day or closed).',
    countdownPrefix: 'Next market initialization in',
    hoursUnit: 'h',
    minutesUnit: 'm',
    pendingBanner: 'You have unapplied changes. Click [Apply] in the top right to activate time zone and schedule updates.',
    apply: 'Apply',
    refresh: 'Refresh',
    editSchedule: 'Edit Daily Schedule',
    modalTitle: 'Edit Daily Working Schedule (Sun - Sat)',
    weekdayCol: 'Weekday',
    sessionsCol: 'Working Sessions ([start, end))',
    statusCol: 'Status',
    actionCol: 'Action',
    editRow: 'Edit',
    fullDayTag: 'Full Day',
    partialTag: 'Multi-Session',
    closedTag: 'Closed',
    addSession: 'Add Sub-Session',
    presetFullDay: 'Full Day 00:00-24:00',
    presetClosed: 'Closed 00:00-00:00',
    scheduleDesc:
      'Outside working hours, clients can connect and view charts/history but cannot trade. Max 00:00 - 24:00; 00:00 - 00:00 means closed. Double-click any row to edit.',
    applySuccess: 'Applied successfully',
    confirm: 'Confirm',
    cancel: 'Cancel',
    weekdays: {
      sunday: 'Sunday',
      monday: 'Monday',
      tuesday: 'Tuesday',
      wednesday: 'Wednesday',
      thursday: 'Thursday',
      friday: 'Friday',
      saturday: 'Saturday'
    }
  }
} as const

type DailyTableRow = {
  key: WeekdayKey
  day: WeekdayKey
  sessions: TimeSubSession[]
}

function TimeSetting() {
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const { global } = useStores()
  const { data, run, loading } = useRequest(getSystemInfo, { manual: true })

  // Applied server snapshot
  const [appliedOffset, setAppliedOffset] = useState<number>(0)
  const [preservedDaylight, setPreservedDaylight] = useState<string>('false')
  const [appliedInitTime, setAppliedInitTime] = useState<string>('00:00')
  const [appliedSchedule, setAppliedSchedule] = useState<WeeklySchedule>(() => createDefaultWeeklySchedule())

  // Draft values staged until explicit Apply click
  const [draftOffset, setDraftOffset] = useState<number>(0)
  const [draftInitTime, setDraftInitTime] = useState<string>('00:00')
  const [draftSchedule, setDraftSchedule] = useState<WeeklySchedule>(() => createDefaultWeeklySchedule())
  const [applying, setApplying] = useState<boolean>(false)

  // Modal state for editing weekly multi-sub-session daily setting
  const [scheduleModalOpen, setScheduleModalOpen] = useState<boolean>(false)
  const [modalSchedule, setModalSchedule] = useState<WeeklySchedule>(() => createDefaultWeeklySchedule())
  const [modalError, setModalError] = useState<string>('')

  useEffect(() => {
    run()
  }, [run])

  useEffect(() => {
    const info = data?.data
    if (!info) return
    const offset = parseTimeZoneOffsetHours(info.timeZone)
    const initTime = normalizeDailyInitTime(info.dailyInitTime || info.daily || '00:00', offset)
    const schedule = cloneWeeklySchedule(info.weeklySchedule)
    const daylight = info.daylightTime !== undefined && info.daylightTime !== null ? String(info.daylightTime) : 'false'

    setAppliedOffset(offset)
    setAppliedInitTime(initTime)
    setAppliedSchedule(schedule)
    setPreservedDaylight(daylight)

    setDraftOffset(offset)
    setDraftInitTime(initTime)
    setDraftSchedule(schedule)
  }, [data])

  const initValidation = useMemo(() => validateDailyInitTime(draftInitTime, draftSchedule), [draftInitTime, draftSchedule])
  const countdown = useMemo(() => computeNextInitCountdown(draftInitTime, draftOffset), [draftInitTime, draftOffset])

  const hasPendingChanges = useMemo(() => {
    return (
      draftOffset !== appliedOffset ||
      draftInitTime !== appliedInitTime ||
      JSON.stringify(draftSchedule) !== JSON.stringify(appliedSchedule)
    )
  }, [draftOffset, appliedOffset, draftInitTime, appliedInitTime, draftSchedule, appliedSchedule])

  const tableRows: DailyTableRow[] = useMemo(
    () =>
      WEEKDAY_ORDER.map((day) => ({
        key: day,
        day,
        sessions: draftSchedule[day]
      })),
    [draftSchedule]
  )

  const openScheduleModal = () => {
    setModalSchedule(cloneWeeklySchedule(draftSchedule))
    setModalError('')
    setScheduleModalOpen(true)
  }

  const updateModalDaySession = (day: WeekdayKey, index: number, field: 'start' | 'end', value: string) => {
    setModalSchedule((prev) => {
      const nextDay = prev[day].map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
      return { ...prev, [day]: nextDay }
    })
    setModalError('')
  }

  const addModalDaySession = (day: WeekdayKey) => {
    setModalSchedule((prev) => {
      const current = prev[day]
      if (isClosedDaySessions(current)) {
        return { ...prev, [day]: [{ start: '09:00', end: '17:00' }] }
      }
      const lastEnd = current[current.length - 1]?.end || '00:00'
      const nextStart = lastEnd === '24:00' ? '23:00' : lastEnd
      return { ...prev, [day]: [...current, { start: nextStart, end: '24:00' }] }
    })
    setModalError('')
  }

  const removeModalDaySession = (day: WeekdayKey, index: number) => {
    setModalSchedule((prev) => {
      const remaining = prev[day].filter((_, idx) => idx !== index)
      return { ...prev, [day]: remaining.length > 0 ? remaining : [{ ...CLOSED_DAY_SESSION }] }
    })
    setModalError('')
  }

  const applyDayPreset = (day: WeekdayKey, preset: 'full' | 'closed') => {
    setModalSchedule((prev) => ({
      ...prev,
      [day]: [preset === 'full' ? { ...FULL_DAY_SESSION } : { ...CLOSED_DAY_SESSION }]
    }))
    setModalError('')
  }

  const handleConfirmScheduleModal = () => {
    const scheduleCheck = validateWeeklySchedule(modalSchedule)
    if (!scheduleCheck.valid) {
      const msg = scheduleCheck.message || '子时段配置有误'
      setModalError(msg)
      antdMessage.error(msg)
      return
    }
    const reverseInitCheck = validateDailyInitTime(draftInitTime, modalSchedule)
    if (!reverseInitCheck.valid) {
      const msg = reverseInitCheck.message || '初始化时间不能与行情时段重叠'
      setModalError(msg)
      antdMessage.error(msg)
      return
    }
    setDraftSchedule(cloneWeeklySchedule(modalSchedule))
    setScheduleModalOpen(false)
  }

  const executeApply = async () => {
    const scheduleCheck = validateWeeklySchedule(draftSchedule)
    if (!scheduleCheck.valid) {
      antdMessage.error(scheduleCheck.message || '每日工作时段配置无效')
      return
    }
    const initCheck = validateDailyInitTime(draftInitTime, draftSchedule)
    if (!initCheck.valid) {
      antdMessage.error(initCheck.message || '初始化时间不能与行情时段重叠')
      return
    }

    setApplying(true)
    try {
      const res = await updateSystemSet({
        timeZone: formatTimeZoneForBackend(draftOffset),
        daylightTime: preservedDaylight || 'false',
        daily: draftInitTime,
        dailyInitTime: draftInitTime,
        weeklySchedule: draftSchedule
      })
      if (res?.success) {
        const nextCountdown = computeNextInitCountdown(draftInitTime, draftOffset)
        message.info(`${t.applySuccess}，${t.countdownPrefix} ${nextCountdown.hours}${t.hoursUnit}${nextCountdown.minutes}${t.minutesUnit}`)
        setAppliedOffset(draftOffset)
        setAppliedInitTime(draftInitTime)
        setAppliedSchedule(cloneWeeklySchedule(draftSchedule))
        run()
        global.queryTimeZone()
      }
    } finally {
      setApplying(false)
    }
  }

  const handleApplyClick = () => {
    const scheduleCheck = validateWeeklySchedule(draftSchedule)
    if (!scheduleCheck.valid) {
      antdMessage.error(scheduleCheck.message || '每日工作时段配置无效')
      return
    }
    const initCheck = validateDailyInitTime(draftInitTime, draftSchedule)
    if (!initCheck.valid) {
      antdMessage.error(initCheck.message || '初始化时间不能与行情时段重叠')
      return
    }

    if (draftOffset !== appliedOffset) {
      Modal.confirm({
        title: t.timezoneConfirmTitle,
        content: t.timezoneConfirmContent,
        okText: t.confirm,
        cancelText: t.cancel,
        onOk: executeApply
      })
      return
    }
    void executeApply()
  }

  const columns: ColumnsType<DailyTableRow> = [
    {
      title: t.weekdayCol,
      dataIndex: 'day',
      width: 140,
      render: (day: WeekdayKey) => <Typography.Text strong>{t.weekdays[day]}</Typography.Text>
    },
    {
      title: t.sessionsCol,
      dataIndex: 'sessions',
      render: (sessions: TimeSubSession[]) => (
        <Space wrap size={[6, 6]}>
          {sessions.map((item, idx) => (
            <Tag key={`${item.start}-${item.end}-${idx}`} color={isClosedDaySessions(sessions) ? 'default' : 'blue'}>
              {item.start} - {item.end}
            </Tag>
          ))}
        </Space>
      )
    },
    {
      title: t.statusCol,
      dataIndex: 'sessions',
      key: 'status',
      width: 130,
      render: (sessions: TimeSubSession[]) => {
        if (isClosedDaySessions(sessions)) return <Tag color="error">{t.closedTag}</Tag>
        if (isFullDaySessions(sessions)) return <Tag color="success">{t.fullDayTag}</Tag>
        return <Tag color="processing">{t.partialTag}</Tag>
      }
    },
    {
      title: t.actionCol,
      key: 'action',
      width: 100,
      render: () => (
        <Button type="link" size="small" icon={<EditOutlined />} onClick={openScheduleModal}>
          {t.editRow}
        </Button>
      )
    }
  ]

  return (
    <PageContainer
      pageBgColorMode="gray"
      renderRight={() => (
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => run()} loading={loading}>
            {t.refresh}
          </Button>
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            loading={applying}
            disabled={!initValidation.valid}
            onClick={handleApplyClick}
          >
            {t.apply}
          </Button>
        </Space>
      )}
    >
      <Spin spinning={loading}>
        <Space direction="vertical" size={16} className="w-full">
          {hasPendingChanges && <Alert type="warning" showIcon message={t.pendingBanner} />}

          <ProCard title={t.generalTitle} bordered>
            <div className="flex items-start gap-6">
              <div
                className="flex items-center rounded-full justify-center w-[56px] h-[56px] shrink-0"
                style={{
                  background: 'var(--crm-surface-subtle, #f1f5f9)',
                  border: '1px solid var(--crm-border, #e2e8f0)'
                }}
              >
                <ClockCircleOutlined style={{ fontSize: 24, color: 'var(--color-brand-primary)' }} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1">
                <div>
                  <div className="text-sm font-medium mb-2">{t.timezone}</div>
                  <Select
                    size="large"
                    className="w-full"
                    value={draftOffset}
                    options={TIMEZONE_OPTIONS}
                    onChange={(value) => setDraftOffset(value)}
                  />
                  <div className="text-xs text-gray-500 mt-2">{t.timezoneHint}</div>
                </div>

                <div>
                  <div className="text-sm font-medium mb-2">{t.initTime}</div>
                  <Input
                    size="large"
                    value={draftInitTime}
                    placeholder="00:00"
                    status={initValidation.valid ? undefined : 'error'}
                    onChange={(e) => setDraftInitTime(e.target.value)}
                    suffix={<Typography.Text type="secondary">{formatTimeZoneDisplay(draftOffset)}</Typography.Text>}
                  />
                  {!initValidation.valid ? (
                    <div className="text-xs text-red-500 mt-2">{initValidation.message}</div>
                  ) : (
                    <div className="text-xs text-gray-500 mt-2">
                      {t.initTimeHint}
                      <span className="ml-2 font-medium text-blue-600">
                        {t.countdownPrefix} {countdown.hours}
                        {t.hoursUnit}
                        {countdown.minutes}
                        {t.minutesUnit}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </ProCard>

          <ProCard
            title={t.dailyTitle}
            bordered
            extra={
              <Button type="default" icon={<EditOutlined />} onClick={openScheduleModal}>
                {t.editSchedule}
              </Button>
            }
          >
            <Alert type="info" showIcon message={t.scheduleDesc} className="mb-4" />
            <Table<DailyTableRow>
              rowKey="key"
              columns={columns}
              dataSource={tableRows}
              pagination={false}
              size="middle"
              onRow={() => ({
                onDoubleClick: openScheduleModal
              })}
            />
          </ProCard>
        </Space>
      </Spin>

      <Modal
        open={scheduleModalOpen}
        title={t.modalTitle}
        width={760}
        onCancel={() => setScheduleModalOpen(false)}
        onOk={handleConfirmScheduleModal}
        okText={t.confirm}
        cancelText={t.cancel}
        destroyOnClose
      >
        {modalError && <Alert type="error" showIcon message={modalError} className="mb-4" />}
        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {WEEKDAY_ORDER.map((day) => {
            const sessions = modalSchedule[day]
            const dayValidation = validateDaySessions(sessions, day)
            return (
              <div key={day} className="border border-gray-200 rounded-md p-3">
                <div className="flex items-center justify-between mb-2">
                  <Space>
                    <Typography.Text strong>{t.weekdays[day]}</Typography.Text>
                    <Typography.Text type="secondary" className="text-xs">
                      {formatDaySessionsSummary(sessions)}
                    </Typography.Text>
                  </Space>
                  <Space size={6}>
                    <Button size="small" onClick={() => applyDayPreset(day, 'full')}>
                      {t.presetFullDay}
                    </Button>
                    <Button size="small" onClick={() => applyDayPreset(day, 'closed')}>
                      {t.presetClosed}
                    </Button>
                    <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={() => addModalDaySession(day)}>
                      {t.addSession}
                    </Button>
                  </Space>
                </div>

                <div className="space-y-2">
                  {sessions.map((session, idx) => (
                    <div key={`${day}-${idx}`} className="flex items-center gap-2">
                      <Input
                        value={session.start}
                        placeholder="00:00"
                        style={{ width: 120 }}
                        onChange={(e) => updateModalDaySession(day, idx, 'start', e.target.value)}
                      />
                      <span>~</span>
                      <Input
                        value={session.end}
                        placeholder="24:00"
                        style={{ width: 120 }}
                        onChange={(e) => updateModalDaySession(day, idx, 'end', e.target.value)}
                      />
                      <Button size="small" danger type="text" icon={<DeleteOutlined />} onClick={() => removeModalDaySession(day, idx)} />
                    </div>
                  ))}
                </div>

                {!dayValidation.valid && <div className="text-xs text-red-500 mt-1">{dayValidation.message}</div>}
              </div>
            )
          })}
        </div>
        <Divider className="my-3" />
        <Typography.Text type="secondary" className="text-xs">
          {t.pendingBanner}
        </Typography.Text>
      </Modal>
    </PageContainer>
  )
}

export default observer(TimeSetting)
