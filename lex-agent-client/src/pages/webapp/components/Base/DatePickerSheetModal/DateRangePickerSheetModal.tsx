import { CalendarPicker } from 'antd-mobile'
import dayjs from 'dayjs'
import { forwardRef, useImperativeHandle, useMemo, useState } from 'react'

import { useI18n } from '@/pages/webapp/hooks/useI18n'

import type { ModalRef } from '../SheetModal'

type IProps = {
  initialStartDate?: string
  initialEndDate?: string
  onConfirm: (selectedStartDate: Date, selectedEndDate: Date) => void
}

const DateRangePickerSheetModal = forwardRef<ModalRef, IProps>(({ initialStartDate, initialEndDate, onConfirm }, ref) => {
  const { t, locale } = useI18n()
  const [visible, setVisible] = useState(false)
  const [range, setRange] = useState<[Date, Date] | null>(() => {
    if (!initialStartDate && !initialEndDate) return null
    return [dayjs(initialStartDate || initialEndDate).toDate(), dayjs(initialEndDate || initialStartDate).toDate()]
  })
  const dateLabel = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: 'full' }), [locale])
  const today = dayjs().startOf('day')
  const min = today.subtract(3, 'month')

  useImperativeHandle(ref, () => ({
    show: () => setVisible(true),
    close: () => setVisible(false)
  }))

  return (
    <CalendarPicker
      visible={visible}
      title={t('Position.Please Select Date')}
      confirmText={t('Position.Select Date')}
      selectionMode="range"
      min={min.toDate()}
      max={today.toDate()}
      value={range}
      allowClear={false}
      closeOnMaskClick
      renderTop={false}
      renderDate={(date) => (
        <button type="button" aria-label={dateLabel.format(date)} disabled={min.isAfter(date, 'day') || today.isBefore(date, 'day')}>
          {date.getDate()}
        </button>
      )}
      onChange={setRange}
      onConfirm={(dates) => {
        if (dates) onConfirm(...dates)
      }}
      onClose={() => setVisible(false)}
    />
  )
})

export default DateRangePickerSheetModal
