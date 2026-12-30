import { FormattedMessage } from '@umijs/max'

export default function TodayTotal() {
  return (
    <>
      <div className="flex items-center justify-between">
        <div className="flex flex-col items-center">
          <span className="text-main font-bold text-base">$ 123</span>
          <span className="text-sub">
            <FormattedMessage id="a.xinzengyongjin" />
          </span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-main font-bold text-base">{/* {homeInfo?.newAgent || 0} <FormattedMessage id="admin.people" /> */}</span>
          <span className="text-sub">
            <FormattedMessage id="agencyDesktop.newUsers" />
          </span>
        </div>
        <div className="flex flex-col items-center">
          <span className="text-main font-bold text-base">$ 123</span>
          <span className="text-sub">
            <FormattedMessage id="agencyDesktop.newDeposits" />
          </span>
        </div>
      </div>
    </>
  )
}
