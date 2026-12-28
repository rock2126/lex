import { useState } from 'react'

import PageContainer from '@/components/Admin/PageContainer'

import SmsGatewayTab from './comp/Gateway'
import SmsRecordTab from './comp/Record'
import SmsTemplateTab from './comp/Template'

type SmsCenterTabKey = 'Gateway' | 'Template' | 'Record'

export default function SmsCenterPage() {
  const [activeKey, setActiveKey] = useState<SmsCenterTabKey>('Gateway')

  const tabList = [
    {
      label: '短信网关配置',
      key: 'Gateway',
      icon: 'kehuzu'
    },
    {
      label: '短信模板管理',
      key: 'Template',
      icon: 'moban'
    },
    {
      label: '发送记录',
      key: 'Record',
      icon: 'a-duanxinshouye'
    }
  ]

  return (
    <PageContainer
      pageBgColorMode="gray"
      pageTitle="SMS 短信"
      tabList={tabList}
      tabActiveKey={activeKey}
      tabPersistence
      onChangeTab={(key) => {
        if (key === 'Gateway' || key === 'Template' || key === 'Record') {
          setActiveKey(key)
        }
      }}
    >
      {activeKey === 'Gateway' && <SmsGatewayTab />}
      {activeKey === 'Template' && <SmsTemplateTab />}
      {activeKey === 'Record' && <SmsRecordTab />}
    </PageContainer>
  )
}
