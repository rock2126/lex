// 校验线上版本是否更新，如果更新则提示用户刷新页面

export const checkVersion = (updateCb?: () => void) => {
  if (process.env.NODE_ENV === 'development') {
    return
  }
  if (typeof document !== 'undefined' && document.hidden) {
    return
  }
  const htmlVersion = (document.querySelector('meta[name="version"]') as any)?.content
  if (!htmlVersion) {
    return
  }
  fetch('/version.json?t=' + Date.now())
    .then((res) => {
      if (!res.ok) return null
      const contentType = res.headers.get('content-type') || ''
      if (!contentType.includes('application/json')) return null
      return res.json()
    })
    .then((res: any) => {
      if (!res || typeof res !== 'object') return
      const { version } = res
      if (Number(version) && version !== Number(htmlVersion)) {
        updateCb?.()
        window.location.reload()
      }
    })
    .catch(() => {})
}
