export type GroupSelection = {
  realAccountGroupId?: string[]
  demoAccountGroupId?: string[]
}

export type GroupForm = Omit<ClientGroup.AddOrUpdateParams, 'accountGroupId'> & GroupSelection & { withdrawalWay?: string }

export function selectedGroups(ids: string, options: { id: string; isSimulate: boolean }[]) {
  const selected = new Set(ids.split(','))
  const groups = options.filter((group) => selected.has(group.id))
  return {
    realAccountGroupId: groups.filter((group) => !group.isSimulate).map((group) => group.id),
    demoAccountGroupId: groups.filter((group) => group.isSimulate).map((group) => group.id)
  }
}

export function hasGroup({ realAccountGroupId, demoAccountGroupId }: GroupSelection) {
  return Boolean(realAccountGroupId?.length || demoAccountGroupId?.length)
}

export function groupPayload({ realAccountGroupId = [], demoAccountGroupId = [], ...rest }: GroupForm) {
  return {
    ...rest,
    accountGroupId: [...realAccountGroupId, ...demoAccountGroupId].join(','),
    ...(!realAccountGroupId.length && { payWay: '', withdrawalWay: '' })
  }
}
