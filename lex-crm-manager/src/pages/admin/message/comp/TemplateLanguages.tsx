import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { ProFormTextArea } from '@ant-design/pro-components'
import { FormattedMessage, useIntl } from '@umijs/max'
import { Form, FormInstance } from 'antd'
import { forwardRef } from 'react'

import ProFormSelect from '@/components/Admin/Form/ProFormSelect'
import ProFormText from '@/components/Admin/Form/ProFormText'
import WangEditorV3 from '@/components/Admin/WangEditorV3'
import Button from '@/components/Base/Button'
import { getLngOptions } from '@/constants/enum'

import { englishFirst, hasTemplateContent, messageText, Translation } from './messageForm'

type Props = {
  email?: boolean
  initialValues?: {
    id?: string
    language?: string
    content?: string
    title?: string
    templateLanguageVOList?: Translation[]
    messageTemplateLanguageVOList?: Translation[]
  }
}

export default forwardRef<FormInstance, Props>(function TemplateLanguages({ email, initialValues }, ref) {
  const intl = useIntl()
  const t = (id: string) => intl.formatMessage({ id })
  const name = email ? 'templateLanguageAddDTOList' : 'messageTemplateLanguageDTOList'
  const translations = email ? initialValues?.templateLanguageVOList : initialValues?.messageTemplateLanguageVOList
  const { language, title, content } = initialValues || {}
  const rows = englishFirst(translations?.length ? translations : language ? [{ language, title, content }] : [])
  const languages = [...getLngOptions(), { label: t('mt.yuenanyue'), value: 'vi-VN' }]
  return (
    <Form key={initialValues?.id || 'create'} ref={ref} layout="vertical" initialValues={{ [name]: rows }}>
      <Form.List
        name={name}
        rules={[
          {
            validator: (_, items: Translation[]) => {
              if (items?.[0]?.language !== 'en-US') return Promise.reject(t('mt.yingwen'))
              const codes = items.map((row) => row?.language).filter(Boolean)
              return new Set(codes).size === codes.length ? Promise.resolve() : Promise.reject(messageText(intl.locale).unique)
            }
          }
        ]}
      >
        {(fields, { add, remove }, { errors }) => (
          <>
            {fields.map(({ key, name: index }) => (
              <div key={key} className="relative border border-gray-180 rounded-md p-4 mb-7">
                <div className="grid grid-cols-2 gap-7 mb-6">
                  <ProFormSelect
                    name={[index, 'language']}
                    required
                    label={t('mt.yuyanxuanze')}
                    options={languages.filter((item) => (index === 0) === (item.value === 'en-US'))}
                    disabled={index === 0}
                  />
                  <ProFormText
                    rules={[{ required: true, whitespace: true }]}
                    maxLength={100}
                    name={[index, 'title']}
                    label={t('mt.biaoti')}
                  />
                </div>
                {email ? (
                  <Form.Item
                    name={[index, 'content']}
                    label={t('mt.neirong')}
                    rules={[
                      {
                        required: true,
                        validator: (_, content) => (hasTemplateContent(content) ? Promise.resolve() : Promise.reject(t('mt.shuruneirong')))
                      }
                    ]}
                  >
                    <WangEditorV3 domId={`email-template-${key}`} />
                  </Form.Item>
                ) : (
                  <ProFormTextArea
                    name={[index, 'content']}
                    rules={[{ required: true, whitespace: true, message: t('mt.shuruneirong') }]}
                    label={t('mt.neirong')}
                    fieldProps={{ maxLength: 1024, autoSize: { minRows: 4, maxRows: 10 } }}
                  />
                )}
                {index > 0 && (
                  <MinusCircleOutlined
                    className="absolute -right-3 -top-3 cursor-pointer hover:text-red"
                    style={{ fontSize: 20 }}
                    onClick={() => remove(index)}
                  />
                )}
              </div>
            ))}
            <Form.ErrorList errors={errors} />
            {fields.length < languages.length && (
              <Button block type="dashed" size="large" icon={<PlusOutlined />} onClick={() => add({})}>
                <FormattedMessage id="mt.xinzengyihang" />
              </Button>
            )}
          </>
        )}
      </Form.List>
    </Form>
  )
})
