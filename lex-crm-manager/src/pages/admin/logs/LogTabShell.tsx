import { getLocale } from '@umijs/max'
import { Segmented } from 'antd'
import { useState } from 'react'

import LogViewer from '@/components/Admin/LogViewer'
import PageContainer from '@/components/Admin/PageContainer'
import type { LogKind } from '@/services/api/systemLog'

import StructuredAuditLog from './StructuredAuditLog'

type LogViewMode = 'structured' | 'classic'

type LogTabShellProps = {
  kind: LogKind
  defaultMode?: LogViewMode
}

const COPY = {
  'zh-CN': {
    structured: '结构化审计日志',
    classic: '原始日志视图'
  },
  'zh-TW': {
    structured: '結構化稽核日誌',
    classic: '原始日誌視圖'
  },
  'en-US': {
    structured: 'Structured Audit Log',
    classic: 'Classic Log View'
  }
} as const

export default function LogTabShell({ kind, defaultMode = 'classic' }: LogTabShellProps) {
  const locale = getLocale()
  const t = locale === 'en-US' ? COPY['en-US'] : locale === 'zh-TW' ? COPY['zh-TW'] : COPY['zh-CN']
  const [mode, setMode] = useState<LogViewMode>(defaultMode)

  const switcher = (
    <div className="px-6 pt-3 pb-1 flex items-center justify-end">
      <Segmented<LogViewMode>
        value={mode}
        onChange={setMode}
        options={[
          { label: t.classic, value: 'classic' },
          { label: t.structured, value: 'structured' }
        ]}
      />
    </div>
  )

  if (mode === 'classic') {
    return (
      <div>
        {switcher}
        <LogViewer kind={kind} />
      </div>
    )
  }

  return (
    <div>
      {switcher}
      <PageContainer pageBgColorMode="gray">
        <StructuredAuditLog kind={kind} />
      </PageContainer>
    </div>
  )
}
