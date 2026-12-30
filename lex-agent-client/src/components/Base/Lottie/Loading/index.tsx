import './index.less'

import { useIntl } from '@umijs/max'
import { observer } from 'mobx-react'
import { forwardRef, useEffect, useImperativeHandle, useState } from 'react'

import Modal from '../../Modal'

type IProps = {
  width?: number
  height?: number
}

function DarkLexMark({ size = 84 }: { size?: number }) {
  const intl = useIntl()
  return (
    <div
      className="lex-dark-loader"
      style={{ width: size, height: size }}
      role="status"
      aria-label={intl.formatMessage({ id: 'agency.loading' })}
    >
      <span className="lex-dark-loader__ring" aria-hidden="true" />
      <svg className="lex-dark-loader__icon" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path
          fill="#1E293B"
          stroke="#334155"
          strokeWidth="1"
          d="M0.5 13.8496C0.5 2.75 2.75 0.5 13.8496 0.5H18.1504C29.25 0.5 31.5 2.75 31.5 13.8496V18.1504C31.5 29.25 29.25 31.5 18.1504 31.5H13.8496C2.75 31.5 0.5 29.25 0.5 18.1504V13.8496Z"
        />
        <path
          fill="#F8FAFC"
          d="M10.9674 8.98186L6.05373 21.748L3.99178 21.7556C3.42906 21.7577 3.0401 21.1935 3.24217 20.6684L7.26527 10.2119C7.55039 9.47083 8.26242 8.98186 9.05643 8.98186L10.9674 8.98186Z"
        />
        <path
          fill="#F8FAFC"
          d="M5.55914 21.748L5.55914 19.364L16.5145 19.364L14.894 21.4267C14.7601 21.5971 14.5558 21.6971 14.3391 21.6983L5.55914 21.748Z"
        />
        <path fill="#F8FAFC" d="M9.85394 17.5239L10.8011 15.1399L16.8561 15.1399L15.6372 17.5239L9.85394 17.5239Z" />
        <path
          fill="#F8FAFC"
          d="M16.561 21.7474L19.574 21.7474L26.0251 12.814L27.0329 14.1631L26.9355 9.58196L22.3324 11.6845L24.1856 11.82L16.561 21.7474Z"
        />
        <path fill="#F8FAFC" d="M27.2247 21.1808H23.8585L20.3685 16.9424L21.9687 14.7956L27.2247 21.1808Z" />
        <path
          fill="#F8FAFC"
          d="M18.5305 11.04C18.7501 11.04 18.9583 11.1383 19.0978 11.3078L20.9643 13.5753L19.3133 15.6609L17.6919 13.6918C17.5523 13.5223 17.3442 13.4241 17.1246 13.4241H11.3016L12.3567 11.04H18.5305Z"
        />
      </svg>
    </div>
  )
}

function Loading({ width = 128, height = 128 }: IProps) {
  const iconSize = Math.min(Math.max(Math.min(width, height) * 0.65, 64), 96)

  return (
    <div className="lex-dark-loader-wrap" style={{ width, height }}>
      <DarkLexMark size={iconSize} />
    </div>
  )
}

export default observer(Loading)

export type ModalLoadingRef = {
  show: (before?: () => void) => void
  close: (after?: () => void) => void
}

export const ModalLoading = forwardRef(
  (
    { title, tips, open, width }: { width?: number; title?: React.ReactNode; tips?: React.ReactNode; open?: boolean },
    ref: React.Ref<ModalLoadingRef>
  ) => {
    const [isOpen, setIsOpen] = useState<any>(false)

    useImperativeHandle(ref, () => {
      return {
        show: (before?: () => void) => {
          before?.()
          setIsOpen(true)
        },
        close: (after?: () => void) => {
          setIsOpen(false)
          after?.()
        }
      }
    })

    useEffect(() => {
      setIsOpen(open)
    }, [open])

    return (
      <Modal
        open={isOpen}
        width={width || 400}
        closable={false}
        maskClosable={false}
        footer={null}
        centered
        title={title}
        styles={{ content: { padding: 0 }, header: { paddingInline: 20, paddingTop: 20 } }}
      >
        <div className="py-6 flex flex-col items-center justify-center gap-4">
          <Loading width={140} height={140} />
          <div className="flex items-center justify-center text-secondary text-base">
            {tips}
            <span className="dot-ani" />
          </div>
        </div>
      </Modal>
    )
  }
)
