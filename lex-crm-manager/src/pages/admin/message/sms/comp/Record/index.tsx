import { Card, Descriptions, Drawer, Statistic, Tag } from 'antd'
import { useMemo, useState } from 'react'

import StandardTable from '@/components/Admin/StandardTable'
import TableAction from '@/components/Admin/TableAction'
import type { SmsLogQueryParams, SmsLogRecord, SmsSendStats } from '@/services/api/sms'
import { getSmsLogList } from '@/services/api/sms'

import { buildSmsLogQueryParams, computeSmsSendStats, parseSmsLogRecord } from '../../smsHelpers'
import { getRecordColumns } from './tableConfig'

const EMPTY_STATS: SmsSendStats = {
  total: 0,
  sentSuccess: 0,
  sentFailed: 0,
  pending: 0,
  delivered: 0,
  deliveryFailed: 0,
  waitingCallback: 0
}

export default function SmsRecordTab() {
  const [stats, setStats] = useState<SmsSendStats>(EMPTY_STATS)
  const [detailRecord, setDetailRecord] = useState<SmsLogRecord | null>(null)
  const columns = useMemo(() => getRecordColumns(), [])

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <Card size="small">
          <Statistic title="本页记录数" value={stats.total} />
        </Card>
        <Card size="small">
          <Statistic title="发送成功" value={stats.sentSuccess} valueStyle={{ color: '#16a34a' }} />
        </Card>
        <Card size="small">
          <Statistic title="发送失败" value={stats.sentFailed} valueStyle={{ color: '#dc2626' }} />
        </Card>
        <Card size="small">
          <Statistic title="待发送 / 发送中" value={stats.pending} />
        </Card>
        <Card size="small">
          <Statistic title="已送达" value={stats.delivered} valueStyle={{ color: '#2563eb' }} />
        </Card>
        <Card size="small">
          <Statistic title="等待回调" value={stats.waitingCallback} valueStyle={{ color: '#d97706' }} />
        </Card>
      </div>

      <StandardTable<SmsLogRecord, SmsLogQueryParams>
        columns={columns}
        search={{ span: 5 }}
        showOptionColumn
        hiddenEditBtn
        hiddenDeleteBtn
        opColumnWidth={100}
        renderOptionColumn={(record) => <TableAction onClick={() => setDetailRecord(record)}>详情</TableAction>}
        action={{
          query: async (params) => {
            const filterQuery = buildSmsLogQueryParams({
              current: params.current,
              pageSize: params.pageSize,
              size: params.size,
              keyword: params.keyword,
              createBy: params.createBy,
              logLevel: params.logLevel,
              startTime: params.startTime,
              endTime: params.endTime
            })
            const res = await getSmsLogList(filterQuery)
            const rawRecords = res?.data?.records || []
            const parsedRecords = rawRecords.map((item, idx) => parseSmsLogRecord(item, idx))
            setStats(computeSmsSendStats(parsedRecords))
            return {
              ...res,
              data: {
                ...(res?.data || { total: 0, size: 20, pages: 0, current: 1 }),
                records: parsedRecords
              }
            }
          }
        }}
      />

      <Drawer title="短信发送记录详情" open={Boolean(detailRecord)} onClose={() => setDetailRecord(null)} width={520}>
        {detailRecord && (
          <Descriptions
            column={1}
            bordered
            size="small"
            items={[
              { key: 'id', label: '日志 ID', children: detailRecord.id },
              { key: 'createTime', label: '发送时间', children: detailRecord.createTime },
              { key: 'summary', label: '事件摘要', children: detailRecord.summary },
              { key: 'provider', label: '通道 / 服务商', children: detailRecord.provider },
              { key: 'scene', label: '发送场景', children: detailRecord.scene },
              { key: 'recipient', label: '接收手机号（脱敏）', children: detailRecord.recipient },
              { key: 'region', label: '地区', children: detailRecord.region },
              {
                key: 'sendStatus',
                label: '发送状态',
                children: (
                  <Tag
                    color={
                      detailRecord.sendStatus === 'SUCCESS' ? 'success' : detailRecord.sendStatus === 'FAILED' ? 'error' : 'processing'
                    }
                  >
                    {detailRecord.sendStatus}
                  </Tag>
                )
              },
              {
                key: 'receiveStatus',
                label: '接收状态',
                children: (
                  <Tag
                    color={
                      detailRecord.receiveStatus === 'SUCCESS' ? 'success' : detailRecord.receiveStatus === 'FAILED' ? 'error' : 'warning'
                    }
                  >
                    {detailRecord.receiveStatus}
                  </Tag>
                )
              },
              { key: 'logLevel', label: '日志级别', children: detailRecord.logLevel },
              { key: 'serviceId', label: '服务名', children: detailRecord.serviceId },
              { key: 'requestUri', label: '请求路径', children: detailRecord.requestUri },
              { key: 'remoteIp', label: '来源 IP', children: detailRecord.remoteIp },
              { key: 'createBy', label: '操作人', children: detailRecord.createBy }
            ]}
          />
        )}
      </Drawer>
    </div>
  )
}
