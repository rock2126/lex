export type RequestErrorFlags = {
  isTimeout: boolean
  isNetworkError: boolean
}

export function classifyRequestError(error: any): RequestErrorFlags {
  const code = error?.code
  const msg = typeof error?.message === 'string' ? error.message : ''
  const isTimeout = code === 'ECONNABORTED' || msg.toLowerCase().startsWith('timeout') || error?.response?.status === 504
  const isNetworkError = !isTimeout && !error?.response && (Boolean(error?.request) || code === 'ERR_NETWORK')
  return { isTimeout, isNetworkError }
}
