const internalRole = /管理[员員者人]|主管|超管|[后後][台臺]|系[统統]|坐席|admin|supervisor|superuser|root|quảntrị/iu
export function publicAgentName(value?: string) {
  const name = value?.trim() || ''
  const compact = name.normalize('NFKC').replace(/[ .·’'_-]/g, '')
  if (name.length > 32 || !/^[\p{L}\p{M} .·’'-]+$/u.test(name) || !/\p{L}/u.test(compact) || internalRole.test(compact)) return ''
  return name
}
