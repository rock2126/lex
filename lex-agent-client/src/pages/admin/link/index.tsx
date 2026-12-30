import './index.less'

import { ArrowLeftOutlined, CopyOutlined, TeamOutlined, UserOutlined } from '@ant-design/icons'
import { FormattedMessage, history, useIntl } from '@umijs/max'
import { Button } from 'antd'
import { observer } from 'mobx-react'
import { useEffect } from 'react'

import PageContainer from '@/components/Admin/PageContainer'
import { useEnv } from '@/context/envProvider'
import { stores } from '@/context/mobxProvider'
import { copyToClipboard } from '@/utils'

function Link() {
  const intl = useIntl()
  const { agent } = stores
  const { isMobileOrIpad } = useEnv()
  useEffect(() => {
    agent.fetchLinkList()
  }, [agent])

  const groups = [
    {
      id: 'agent',
      title: intl.formatMessage({ id: 'a.yaoqingdaililianjie' }),
      type: intl.formatMessage({ id: 'a.daili' }),
      links: agent.agentLink,
      icon: <TeamOutlined />
    },
    {
      id: 'user',
      title: intl.formatMessage({ id: 'a.yaoqingputongyonghu' }),
      type: intl.formatMessage({ id: 'a.putongyonghu' }),
      links: agent.userLink,
      icon: <UserOutlined />
    }
  ]
  return (
    <PageContainer contentClassNames="block">
      <section className="agent-invites">
        <h1>
          {isMobileOrIpad && (
            <Button
              type="text"
              aria-label={intl.formatMessage({ id: 'common.back' })}
              icon={<ArrowLeftOutlined />}
              onClick={() => history.back()}
            />
          )}
          <FormattedMessage id="menu.link" />
        </h1>
        {groups.map((group) => {
          const links = group.links.filter((row) => row.invitationLink)
          return (
            <section key={group.id}>
              <h2>
                {group.icon} {group.title}
              </h2>
              {!links.length ? (
                <p>
                  <FormattedMessage id="common.noData" />
                </p>
              ) : (
                links.map((item) => {
                  const url = window.location.origin + '/' + intl.locale + '/user/register' + item.invitationLink
                  return (
                    <div className="agent-invite" key={item.id || item.invitationLink}>
                      <div>
                        <small>
                          <FormattedMessage id="a.leixing" />
                        </small>
                        <strong>{group.id === 'user' ? item.accountGroupName || group.type : group.type}</strong>
                      </div>
                      <div>
                        <small>
                          <FormattedMessage id="a.tuiguanglianjie" />
                        </small>
                        <span>{url}</span>
                      </div>
                      <Button icon={<CopyOutlined />} onClick={() => copyToClipboard(url)}>
                        <FormattedMessage id="a.fuzhilianjie" />
                      </Button>
                    </div>
                  )
                })
              )}
            </section>
          )
        })}
      </section>
    </PageContainer>
  )
}

export default observer(Link)
