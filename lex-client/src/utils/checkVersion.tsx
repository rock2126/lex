// 校验线上版本是否更新，如果更新则提示用户刷新页面

export const checkVersion = (updateCb?: () => void) => {
  if (process.env.NODE_ENV === 'development') {
    return
  }
  fetch('/version.json?t=' + Date.now(), { cache: 'no-store' })
    .then(async (res) => {
      if (!res.ok) return null
      const contentType = res.headers.get('content-type') || ''
      if (contentType && !contentType.includes('json')) return null
      const text = await res.text()
      if (!text || text.trim().startsWith('<')) return null
      try {
        return JSON.parse(text)
      } catch {
        return null
      }
    })
    .then((res: any) => {
      if (!res || typeof res !== 'object') return
      const { version } = res
      const htmlVersion = (document.querySelector('meta[name="version"]') as any)?.content
      if (htmlVersion && Number(version) && Number(version) !== Number(htmlVersion)) {
        updateCb?.()
        window.location.reload()
      }
    })
    .catch(() => {
      // 忽略网络或非 JSON 响应异常，避免定时轮询上报未捕获拒绝
    })
}
