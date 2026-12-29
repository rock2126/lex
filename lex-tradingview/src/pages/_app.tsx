import '@/styles/globals.scss'

import type { AppProps } from 'next/app'
import Head from 'next/head'
import { useEffect } from 'react'

import { Provider } from '@/context'
import stores from '@/stores'

export default function App({ Component, pageProps }: AppProps) {
  useEffect(() => {
    let active = true
    const init = async () => {
      // 全局请求环境配置后再建立 WS 连接，避免首屏回退到旧域名
      if (process.env.APP_MODE !== '1') {
        await stores.global.getPlatformConfig()
      }
      if (active) {
        stores.ws.connect()
      }
    }
    void init()
    return () => {
      active = false
    }
  }, [])

  return (
    <>
      <Head>
        <meta content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=0" name="viewport" />
        {process.env.APP_MODE !== '1' && (!process.env.PLATFORM || process.env.PLATFORM === 'lex') && (
          <link rel="icon" href="/platform/favicon.ico?v=775a0fc2" />
        )}
      </Head>
      <Provider>
        {/* @ts-ignore */}
        <Component {...pageProps} />
      </Provider>
    </>
  )
}
