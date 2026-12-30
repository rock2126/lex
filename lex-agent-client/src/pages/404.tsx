import { FormattedMessage } from '@umijs/max'
import { Button, Result } from 'antd'
import React from 'react'

import { push } from '@/utils/navigator'

const NoFoundPage: React.FC = () => {
  return (
    <Result
      status="404"
      title="404"
      subTitle={<FormattedMessage id="agencyDesktop.notFound" />}
      extra={
        <Button
          type="primary"
          onClick={() => {
            // @ts-ignore
            if (window.ReactNativeWebView) {
              // @ts-ignore
              window.ReactNativeWebView.postMessage(
                JSON.stringify({
                  type: 'home'
                })
              )
            } else {
              push('/')
            }
          }}
        >
          <FormattedMessage id="agencyDesktop.backHome" />
        </Button>
      }
    />
  )
}

export default NoFoundPage
