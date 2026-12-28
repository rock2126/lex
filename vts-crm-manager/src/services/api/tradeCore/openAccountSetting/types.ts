export type AccountEnvironment = 'DEMO' | 'REAL'

export interface MultiLangText {
  language: string
  content: string
}

export interface OpenAccountAgreementItem {
  id: string
  language: string
  title: string
  url: string
  required?: boolean
}

export interface CompanyUrlsConfig {
  demoOpenUrl: string
  realOpenUrl: string
  propOpenUrl: string
  personalCenterUrl: string
  depositUrl: string
  withdrawUrl: string
  transferUrl: string
  officialWebsiteUrl: string
  supportUrl: string
  customerServiceUrl: string
}

export interface OpenAccountMetaConfig {
  declarations: MultiLangText[]
  agreements: OpenAccountAgreementItem[]
  companyUrls: CompanyUrlsConfig
  filterOfficialServerInList: boolean
  updatedAt?: string
  updatedBy?: string
}

export interface InitialFundOption {
  currency: string
  amounts: string[]
  defaultAmount?: string
}

export interface CurrencyDefaultGroup {
  currency: string
  groupId: string
  groupCode: string
}

export interface NativeAccountTypeConfig {
  id: string
  environment: AccountEnvironment
  islamic: boolean
  accountTypeNames: MultiLangText[]
  groupIds: string[]
  groupCodes: string[]
  defaultOpeningGroups: CurrencyDefaultGroup[]
  leverages: string[]
  defaultLeverage?: string
  initialFunds: InitialFundOption[]
  status?: 'ENABLED' | 'DISABLED'
  updatedAt?: string
}

export interface OpeningGroupOption {
  id: string
  groupCode: string
  groupName: string
  currency: string
  isSimulate: boolean
  enabled: boolean
  leverages?: string[]
  defaultLeverage?: string
  defaultDeposit?: string
  isOfficialServer?: boolean
}

export interface SaveNativeAccountTypeParams {
  id?: string
  environment: AccountEnvironment
  islamic: boolean
  accountTypeNames: MultiLangText[]
  groupIds: string[]
  groupCodes: string[]
  defaultOpeningGroups: CurrencyDefaultGroup[]
  leverages: string[]
  defaultLeverage?: string
  initialFunds: InitialFundOption[]
}

export interface OpenAccountTypeListParams {
  environment?: AccountEnvironment
  islamic?: boolean
  keyword?: string
}
