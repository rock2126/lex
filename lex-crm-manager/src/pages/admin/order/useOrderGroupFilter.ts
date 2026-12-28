import { type RefObject, useRef, useState } from 'react'

import type { Instance } from '@/components/Admin/StandardTable'

import type { AccountGroupSelection } from './comp/AccountGroupSidebar'

export function useOrderGroupFilter(instanceRef: RefObject<Instance | undefined>, allGroupsLabel: string) {
  const selected = useRef<AccountGroupSelection>()
  const [groupSelection, setGroupSelection] = useState<AccountGroupSelection>({ label: allGroupsLabel })

  const handleGroupSelect = (selection: AccountGroupSelection) => {
    selected.current = selection
    const form = instanceRef.current?.form
    form?.setFieldValue('isSimulate', selection.isSimulate)
    form?.submit()
  }

  const onReset = () => {
    selected.current = undefined
  }

  const beforeSearchSubmit = (params: Record<string, unknown>) => {
    if (selected.current?.isSimulate && selected.current.isSimulate !== String(params.isSimulate)) onReset()
    const groupId = selected.current?.groupId
    if (groupId && !groupId.startsWith('root:')) params.accountGroupId = groupId
    setGroupSelection(selected.current ?? { label: allGroupsLabel })
  }

  return { groupSelection, handleGroupSelect, groupFilterProps: { beforeSearchSubmit, onReset } }
}
