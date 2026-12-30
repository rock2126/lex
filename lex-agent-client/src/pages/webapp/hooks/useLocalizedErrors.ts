import { useIntl } from '@umijs/max'
import { useUpdateEffect } from 'ahooks'
import type { FieldErrors, FieldValues, Path, UseFormTrigger } from 'react-hook-form'

export function useLocalizedErrors<T extends FieldValues>(errors: FieldErrors<T>, trigger: UseFormTrigger<T>) {
  const { locale } = useIntl()

  useUpdateEffect(() => {
    const fields = Object.keys(errors) as Path<T>[]
    if (fields.length) void trigger(fields)
  }, [locale])
}
