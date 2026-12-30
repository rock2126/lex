import { ProFormDigit as FormDigit } from '@ant-design/pro-components'
import { useIntl } from '@umijs/max'
import { GetProps } from 'antd'

type IProps = GetProps<typeof FormDigit> & {
  /**标签label加上星号提示必填 */
  requiredLabel?: boolean
  autoFocus?: boolean
  placeholder?: string
}

export default function ProFormDigit({ label, requiredLabel = false, required, placeholder, fieldProps, ...res }: IProps) {
  const intl = useIntl()
  const msg =
    typeof label === 'string' && label
      ? intl.formatMessage({ id: 'a.qingshuru1' }, { value: label })
      : intl.formatMessage({ id: 'common.pleaseInput' })

  return (
    <FormDigit
      fieldProps={{ autoComplete: 'off', style: { width: '100%' }, size: 'large', ...fieldProps }}
      label={label}
      placeholder={placeholder || msg}
      rules={[{ required, message: msg }]}
      {...res}
    />
  )
}
