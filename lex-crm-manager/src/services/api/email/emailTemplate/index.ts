import { request } from '@/utils/request'

// 邮箱模板-分页
export async function getEmailTemplateList(params: EmailTemplate.ListItemParams) {
  return request<API.Response<API.PageResult<EmailTemplate.EmailTemplateListItem>>>('/api/blade-email/emailApi/template/list', {
    method: 'GET',
    params
  })
}

// 邮箱模板详情
export async function getEmailTemplateDetail(params: API.IdParam) {
  return request<API.Response<EmailTemplate.EmailTemplateListItem>>('/api/blade-email/emailApi/template/detail', {
    method: 'GET',
    params
  }).then((res) => {
    if (res.data && res.data.templateLanguageVOList?.length) {
      res.data.templateLanguageVOList = res.data.templateLanguageVOList?.map((item: any) => ({
        ...item,
        // content: Base64.decode(item.content)
        content: decodeURIComponent(item.content)
      }))
    }
    return res
  })
}

// 邮箱模板-新增
export async function submitEmailTemplate(body: EmailTemplate.SubmitEmailTemplateParams) {
  return request<API.Response>(`/api/blade-email/emailApi/template/submit`, {
    method: 'POST',
    data: body
  })
}

// 邮箱模板-删除
export async function removeEmailTemplate(body: API.IdParam) {
  return request<API.Response>(`/api/blade-email/emailApi/template/remove?ids=${body.id}`, {
    method: 'POST'
  })
}

// 邮箱模板-停用启用
export async function updateSwitch(body: { id: string | number; sendSwitch: boolean }) {
  return request<API.Response>(`/api/blade-email/emailApi/template/updateSwitch`, {
    method: 'POST',
    data: body
  })
}

export type EmailHeaderFooterPayload = {
  backgroundImageUrl: string
  logoUrl: string
  themeMode: 'DARK' | 'LIGHT'
  footerBgColor: string
  appDownloads: { id: string; store: 'App Store' | 'Google Play'; url: string }[]
  socials: { platform: string; url: string }[]
  companyIntroByLang: Record<string, string>
  copyright: string
}

// 邮件头尾配置-获取
export async function getEmailHeaderFooterConfig() {
  return request<API.Response<EmailHeaderFooterPayload>>('/api/blade-email/emailApi/template/headerFooter/detail', {
    method: 'GET',
    skipErrorHandler: true
  })
}

// 邮件头尾配置-保存
export async function saveEmailHeaderFooterConfig(body: EmailHeaderFooterPayload) {
  return request<API.Response>('/api/blade-email/emailApi/template/headerFooter/save', {
    method: 'POST',
    data: body,
    skipErrorHandler: true
  })
}
