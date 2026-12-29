import { useIntl, useModel } from '@umijs/max'
import { useState } from 'react'

import { createGoogleScret, getGoogleAuthList, isBindGoogleAuthCode, resetMchGoogle, verifyGoogleScret } from '@/services/api/crm/manager'
import { message } from '@/utils/message'

const OTP_PATTERN = /^\d{6}$/

type IProps = {
  userId?: string
  code?: string
  /** 本人解绑需要二次验证当前 6 位动态码；超级管理员代他人重置可关闭 */
  requireUnbindCode?: boolean
}

/**
 * 谷歌验证码授权
 */
export default function useAuthenticator(props?: IProps) {
  const intl = useIntl()
  const { initialState } = useModel('@@initialState')
  const currentUser = initialState?.currentUser
  const userId = (props?.userId || currentUser?.user_id) as string
  const code = props?.code as string
  const requireUnbindCode = props?.requireUnbindCode ?? true
  const [devices, setDevices] = useState<Manager.GoogleAuthDevice[]>([])
  const [isBindGoogleAuth, setIsBindGoogleAuth] = useState(false)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(false)
  const [scretInfo, setScretInfo] = useState<Manager.createGoogleScretRes>({})

  // 刷新谷歌授权码信息
  const onRefreshScret = async (label?: string) => {
    if (!userId) {
      return {} as Manager.createGoogleScretRes
    }
    setLoading(true)
    try {
      const res = await createGoogleScret({
        userId,
        label: label?.trim() || undefined
      })
      if (res?.success) {
        const next = (res.data || {}) as Manager.createGoogleScretRes
        setScretInfo(next)
        return next
      }
      setScretInfo({})
      return {} as Manager.createGoogleScretRes
    } finally {
      setLoading(false)
    }
  }

  const onQueryIsBindGoogleAuth = async (id?: string) => {
    const res = await isBindGoogleAuthCode({ userId: id || userId })
    const isBind = !!res.success && !!res.data
    setIsBindGoogleAuth(isBind)
    return isBind
  }

  const onQueryGoogleAuthList = async (id?: string): Promise<Manager.GoogleAuthDevice[] | null> => {
    const targetUserId = id || userId
    if (!targetUserId) {
      setDevices([])
      setIsBindGoogleAuth(false)
      return []
    }
    const res = await getGoogleAuthList({ userId: targetUserId })
    if (res?.success) {
      const list = Array.isArray(res.data) ? res.data : []
      setDevices(list)
      setIsBindGoogleAuth(list.length > 0)
      return list
    }
    return null
  }

  const onCheckUserAuth = async () => {
    if (!userId) return
    setLoading(true)
    let shouldRefresh = false
    try {
      const list = await onQueryGoogleAuthList()
      if (list === null) {
        const isBind = await onQueryIsBindGoogleAuth()
        setDevices([])
        shouldRefresh = !isBind
      } else {
        shouldRefresh = list.length === 0
      }
    } finally {
      setLoading(false)
    }
    if (shouldRefresh) {
      await onRefreshScret()
    }
  }

  // 绑定谷歌授权
  const onVerifyGoogleScret = async (verifyCode: string, label?: string) => {
    const trimmedCode = (verifyCode || '').trim()
    if (!OTP_PATTERN.test(trimmedCode)) {
      message.info(intl.formatMessage({ id: 'mt.yanzhengmabunengweikong' }))
      setError(true)
      return false
    }
    if (!scretInfo?.secret) {
      setError(true)
      return false
    }
    setSubmitting(true)
    try {
      const trimmedLabel = label?.trim() || undefined
      const res = await verifyGoogleScret({
        googleCode: trimmedCode,
        secret: scretInfo.secret,
        userId,
        ...(trimmedLabel ? { label: trimmedLabel } : {})
      })
      if (res.success && res.data !== false) {
        setError(false)
        message.info(intl.formatMessage({ id: 'common.opSuccess' }))
        setIsBindGoogleAuth(true)
        setScretInfo({})
        await onQueryGoogleAuthList()
        return true
      }
      setError(true)
      return false
    } finally {
      setSubmitting(false)
    }
  }

  const onReset = async (verifyCode?: string, authenticatorId?: string) => {
    const trimmedCode = (verifyCode ?? code ?? '').trim()
    if (requireUnbindCode && !OTP_PATTERN.test(trimmedCode)) {
      message.info(intl.formatMessage({ id: 'mt.yanzhengmabunengweikong' }))
      setError(true)
      return false
    }
    setSubmitting(true)
    try {
      const res = await resetMchGoogle({
        userId,
        ...(authenticatorId ? { authenticatorId } : {}),
        ...(requireUnbindCode ? { googleCode: trimmedCode } : {})
      })
      if (res.success && res.data !== false) {
        setError(false)
        message.info(intl.formatMessage({ id: 'common.opSuccess' }))
        const list = await onQueryGoogleAuthList()
        if (list === null) {
          if (!authenticatorId) {
            setDevices([])
            setIsBindGoogleAuth(false)
            await onRefreshScret()
          } else {
            const isBind = await onQueryIsBindGoogleAuth()
            if (!isBind) {
              setDevices([])
              await onRefreshScret()
            }
          }
        } else if (list.length === 0) {
          await onRefreshScret()
        }
        return true
      }
      setError(true)
      return false
    } finally {
      setSubmitting(false)
    }
  }

  const onSubmit = async (label?: string) => {
    if (isBindGoogleAuth) {
      return onReset(code)
    }
    return onVerifyGoogleScret(code, label)
  }

  return {
    onCheckUserAuth,
    onRefreshScret,
    onQueryIsBindGoogleAuth,
    onQueryGoogleAuthList,
    onVerifyGoogleScret,
    onReset,
    onSubmit,

    devices,
    scretInfo,
    isBindGoogleAuth,
    setIsBindGoogleAuth,
    loading,
    submitting,
    error,
    setError
  }
}
