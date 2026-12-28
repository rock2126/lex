import '@/styles/globals.scss'

import type { AppProps } from 'next/app'
import Head from 'next/head'
import { useEffect } from 'react'

import { Provider } from '@/context'
import stores from '@/stores'

export default function App({ Component, pageProps }: AppProps) {
  useEffect(() => {
    stores.ws.connect()
    // 全局请求环境配置
    if (process.env.APP_MODE !== '1') {
      stores.global.getPlatformConfig()
    }
  }, [])

  return (
    <>
      <Head>
        <meta content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=0;" name="viewport" />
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
