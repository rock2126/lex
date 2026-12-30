import { FormattedMessage, useIntl } from '@umijs/max'
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react'

import Modal from '@/components/Admin/Modal'
import { stores } from '@/context/mobxProvider'
import { EditableProTable } from '@ant-design/pro-components'
import { observer } from 'mobx-react'
import { getColumns } from './tableConfig'

type IProps = {
  trigger?: JSX.Element
}

function MultiLevelRebateModal({ trigger }: IProps, ref: any) {
  const modalRef = useRef<any>()
  const intl = useIntl()
  const { agent } = stores

  useImperativeHandle(ref, () => {
    return modalRef.current
  })

  const [editableKeys, setEditableRowKeys] = useState<React.Key[]>([])

  const data = agent.agentCountData

  const value = useMemo(() => {
    console.log('data', data.agentLevelConfigVO?.multiLevelConfigVOList)
    return data.agentLevelConfigVO?.multiLevelConfigVOList || []
  }, [data])

  return (
    <Modal
      onFinish={() => {
        modalRef.current?.close()
      }}
      okText={intl.formatMessage({ id: 'common.confirm' })}
      // title={<FormattedMessage id="a.duocengjimoshifanyong" />}
      contentStyle={{ padding: '0 0 14px 0' }}
      renderTitle={() => (
        <div className="text-lg font-medium text-[var(--color-text-primary)]">
          <FormattedMessage id="a.duocengjimoshifanyong" />
        </div>
      )}
      trigger={trigger}
      width={544}
      //   footer={null}
      ref={modalRef}
    >
      <div className="flex items-center w-full flex-col gap-[22px] ">
        <div className="w-full">
          <EditableProTable
            rowKey="dataIndex"
            cardProps={{
              className: '!rounded-0 border-0',
              bodyStyle: { padding: '0 14px 14px 14px' }
            }}
            recordCreatorProps={false}
            scroll={{ x: '100%' }}
            editable={{
              type: 'multiple',
              editableKeys,
              onSave: async (rowKey, data, row) => {
                // data 是新的数据，row是旧的数据
                console.log(rowKey, data, row)
                // await waitTime(2000);
              },
              onChange: setEditableRowKeys,
              actionRender: (row, config, defaultDom) => {
                return [defaultDom.save, defaultDom.cancel]
              }
            }}
            columns={getColumns()}
            value={value}
          />
        </div>
      </div>
    </Modal>
  )
}

export default observer(forwardRef(MultiLevelRebateModal))
