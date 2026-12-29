import { DeleteOutlined, EditOutlined, SettingOutlined, UnorderedListOutlined } from '@ant-design/icons'
import { FormattedMessage, useIntl } from '@umijs/max'
import { useRequest } from 'ahooks'
import { message, Popconfirm, Tooltip } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import DragSortTable from '@/components/Admin/StandardTable/DragSortTable'
import TableAction from '@/components/Admin/TableAction'
import Button from '@/components/Base/Button'
import { useEnv } from '@/context/envProvider'
import { getQuoteSourceList, removeQuoteSource, sortQuoteSourceList } from '@/services/api/quoteSource'
import { push } from '@/utils/navigator'

import QuoteSourceSwitchRuleModal from './QuoteSourceSwitchRuleModal'
import RenameModal from './RenameModal'
import SubscribeListModal from './SubscribeListModal'
import { getColumns } from './tableConfig'

export default function List() {
  const intl = useIntl()
  const { isMobile } = useEnv()
  const [modalQuoteSourceInfo, setQuoteSourceInfo] = useState<QuoteSource.QuoteSourceListItem>({})
  const [quoteSources, setQuoteSources] = useState<QuoteSource.QuoteSourceListItem[]>([])
  const quoteSourceSwitchRuleModalRef = useRef<any>(null)
  const renameModalRef = useRef<any>(null)
  const subscribeListModalRef = useRef<any>(null)

  const { loading, run } = useRequest(getQuoteSourceList, {
    manual: true,
    onSuccess: (res) => {
      if (res.success && Array.isArray(res.data)) setQuoteSources(res.data)
    }
  })

  useEffect(() => {
    run()
  }, [run])

  const [sorting, setSorting] = useState(false)
  const handleDragSortEnd = useCallback(
    async (_before: number, _after: number, next: QuoteSource.QuoteSourceListItem[]) => {
      if (sorting || loading || next.some((row) => !row.id)) return
      setSorting(true)
      try {
        const res = await sortQuoteSourceList({ ids: next.map((row) => row.id).join(',') })
        if (!res.success || res.data === false) {
          message.error(res.msg || res.message || '行情源排序失败')
          run()
          return
        }
        setQuoteSources(next)
        message.info(intl.formatMessage({ id: 'mt.xiugailiepaixuchenggong' }))
      } finally {
        setSorting(false)
      }
    },
    [intl, loading, run, sorting]
  )

  return (
    <PageContainer pageBgColorMode="gray">
      <DragSortTable
        columns={getColumns(run)}
        // ghost
        showOptionColumn
        opColumnWidth={isMobile ? 260 : intl.locale.startsWith('en') ? 360 : 260}
        scroll={{ x: 'max-content' }}
        hideSearch
        tableExtraRender={() => (
          <div className="flex items-center gap-x-3">
            <Button
              onClick={() => quoteSourceSwitchRuleModalRef.current?.show()}
              className="!px-2 !gap-x-0"
              icon={<img src="/img/switch-rule-icon.png" width={24} height={24} />}
            >
              <FormattedMessage id="mt.peizhiqiehuanguize" />
            </Button>
            <Button
              className="!px-2 !gap-x-0"
              onClick={() => push('/quote-sources/list/add')}
              icon={<img src="/img/add-quote-source-icon.png" width={24} height={24} />}
            >
              <FormattedMessage id="mt.xinzenghangqingyuan" />
            </Button>
          </div>
        )}
        renderOptionColumn={(record) => {
          return (
            <div className="inline-flex max-w-full flex-nowrap items-center gap-2 justify-end overflow-x-auto">
              <TableAction
                icon={<SettingOutlined />}
                onClick={() => {
                  // 跳转到交易页面，带上交易品种等信息，填入交易输入框
                  push(`/quote-sources/list/edit/${record.id}`)
                }}
              >
                <FormattedMessage id="mt.peizhi" />
              </TableAction>
              <TableAction
                icon={<EditOutlined />}
                onClick={() => {
                  renameModalRef.current?.show()
                  setQuoteSourceInfo(record)
                }}
              >
                <FormattedMessage id="mt.chongmingming" />
              </TableAction>
              <TableAction
                icon={<UnorderedListOutlined />}
                onClick={() => {
                  subscribeListModalRef.current?.show()
                  setQuoteSourceInfo(record)
                }}
              >
                <FormattedMessage id="mt.dingyueliebiao" />
              </TableAction>
              <Tooltip title={intl.formatMessage({ id: 'common.delete' })}>
                <Popconfirm
                  title={intl.formatMessage({ id: 'common.confirmDelete' })}
                  onConfirm={() => {
                    removeQuoteSource({ id: record.id }).then((res) => {
                      if (res.success && res.data !== false) {
                        message.info(intl.formatMessage({ id: 'common.deleteSuccess' }))
                        run()
                      } else {
                        message.error(res.msg || res.message || '行情源删除失败')
                      }
                    })
                  }}
                >
                  <TableAction danger icon={<DeleteOutlined />} aria-label={intl.formatMessage({ id: 'common.delete' })} />
                </Popconfirm>
              </Tooltip>
            </div>
          )
        }}
        pageSize={100}
        loading={loading || sorting}
        dataSource={quoteSources}
        onDragSortEnd={handleDragSortEnd}
        dragSortKey="sort"
      />
      {/* 配置切换规则弹窗 */}
      <QuoteSourceSwitchRuleModal ref={quoteSourceSwitchRuleModalRef} />
      {/* 重命名配置弹窗 */}
      <RenameModal
        ref={renameModalRef}
        info={modalQuoteSourceInfo}
        onClose={() => {
          setQuoteSourceInfo({})
        }}
      />
      {/* 订阅列表弹窗 */}
      <SubscribeListModal
        ref={subscribeListModalRef}
        info={modalQuoteSourceInfo}
        onClose={() => {
          setQuoteSourceInfo({})
        }}
      />
    </PageContainer>
  )
}
