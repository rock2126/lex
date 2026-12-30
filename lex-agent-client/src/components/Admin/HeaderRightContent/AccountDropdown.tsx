import { LogoutOutlined, UserOutlined } from '@ant-design/icons'
import { FormattedMessage } from '@umijs/max'
import { ConfigProvider, Dropdown } from 'antd'
import { observer } from 'mobx-react'

import { stores } from '@/context/mobxProvider'
import { hiddenCenterPartStr } from '@/utils'
import { onLogout } from '@/utils/navigator'

import { HeaderTheme } from '../Header/types'

type IProps = {
  /**主题 */
  theme: HeaderTheme
}

function AccountDropdown({ theme: _theme }: IProps) {
  const { agent } = stores
  const displayName = agent?.info?.agentName || agent?.info?.userName || agent?.info?.userUid || <FormattedMessage id="a.daili" />

  return (
    <ConfigProvider
      theme={{
        token: {
          boxShadowSecondary: 'none'
        }
      }}
    >
      <Dropdown
        placement="bottomRight"
        dropdownRender={(origin) => {
          return (
            <div className="flex flex-col bg-[var(--dropdown-bg)] border border-[var(--dropdown-border-color)] w-[272px] z-[800] rounded-xl shadow-lg overflow-hidden">
              <div className="flex items-center justify-center w-full pt-6 pb-4 px-4">
                <div className="flex items-center w-full flex-col">
                  <div className="bg-[var(--agent-active-bg)] text-[var(--color-brand-primary)] rounded-full w-[52px] h-[52px] flex items-center justify-center text-xl">
                    <UserOutlined />
                  </div>
                  <span className="text-sm font-semibold text-[var(--color-text-primary)] mt-3">{displayName}</span>
                  <span className="text-[var(--color-text-weak)] text-xs mt-1">
                    UID:&nbsp;{hiddenCenterPartStr(agent?.info?.userUid, 6)}
                  </span>

                  {agent?.info?.levelName && (
                    <div className="flex flex-row items-center justify-center gap-1.5 mt-2.5 px-2.5 py-0.5 rounded-full bg-[var(--agent-surface-subtle)] border border-[var(--agent-border)]">
                      <img src={`/img/agent/i${agent?.info?.levelIndex ?? 1}.png`} width={18} height={18} />
                      <span className="text-xs font-medium text-[var(--color-text-secondary)]">{agent?.info?.levelName}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="border-t border-[var(--divider-line-color)] w-full p-1">{origin}</div>
            </div>
          )
        }}
        menu={{
          onClick: () => {
            onLogout()
          },
          items: [
            {
              label: (
                <div className="flex flex-row items-center justify-center gap-2 w-full py-1 text-[var(--color-text-primary)]">
                  <LogoutOutlined />
                  <span>
                    <FormattedMessage id="common.logout" />
                  </span>
                </div>
              ),
              key: 'account'
            }
          ]
        }}
      >
        <button type="button" className="agent-account-trigger" aria-label={displayName}>
          <span className="agent-account-avatar">
            <UserOutlined />
          </span>
          <span className="agent-account-meta">
            <span className="agent-account-name">{displayName}</span>
            {agent?.info?.levelName && <span className="agent-account-level">{agent.info.levelName}</span>}
          </span>
        </button>
      </Dropdown>
    </ConfigProvider>
  )
}

export default observer(AccountDropdown)
