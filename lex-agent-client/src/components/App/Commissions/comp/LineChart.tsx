import { Line } from '@ant-design/charts'

import Loading from '@/components/Base/Loading'
import { useEnv } from '@/context/envProvider'
import { useTheme } from '@/context/themeProvider'
import { useI18n } from '@/pages/webapp/hooks/useI18n'
import { formatTime } from '@/utils'
import { useState } from 'react'

const LineChat = ({
  name,
  datas
}: {
  name: string
  datas: {
    date: string
    value: number
  }[]
}) => {
  const { breakPoint, isMobile } = useEnv()
  const { theme } = useTheme()
  const { locale } = useI18n()
  // const { homeInfo, queryHomeInfo } = useModel('home')
  const [loading, setLoading] = useState(false)

  const list = datas
    .map((v) => ({
      ...v,
      day: formatTime(v.date, locale === 'vi-VN' ? 'DD/MM' : 'MM/DD'),
      value: v.value
    }))
    .reverse()

  // 计算滑块开始位置，尽可能首次加载展示首屏数据，避免数据太多看不全
  const getSliderStart = () => {
    const len = list.length
    let result = 0
    if (len > 20) {
      result = 0.5
    } else if (len > 40) {
      result = 0.6
    } else if (len > 100) {
      result = 0.7
    } else if (len > 200) {
      result = 0.8
    }

    return result
  }

  const lineColor = theme.isDark ? '#60a5fa' : '#2563eb'
  const axisLabelColor = theme.isDark ? '#94a3b8' : '#64748b'
  const gridLineColor = theme.isDark ? '#1e293b' : '#e2e8f0'

  const config = {
    data: list,
    height: breakPoint === 'xs' ? 200 : breakPoint === 'xl' ? 240 : 325,
    xField: 'day',
    yField: 'value',
    label: {},
    point: {
      size: 4,
      shape: 'circle',
      style: {
        fill: theme.isDark ? '#111827' : '#ffffff',
        stroke: lineColor,
        lineWidth: 2
      }
    },
    tooltip: {
      showMarkers: false,
      formatter: (d: any) => {
        return { name, value: d.value }
      }
    },
    padding: 'auto',
    smooth: false,
    color: lineColor,
    xAxis: {
      line: { style: { stroke: '' } },
      label: {
        style: {
          fill: axisLabelColor,
          fontSize: 12,
          fontWeight: 400
        }
      },
      tickCount: isMobile ? 5 : 12,
      grid: {
        line: {
          style: {
            stroke: gridLineColor,
            lineDash: [4, 5]
          }
        }
      }
    },
    yAxis: {
      line: { style: { stroke: '' } },
      label: {
        style: {
          fill: axisLabelColor,
          fontSize: 12,
          fontWeight: 400
        }
      },
      grid: {
        line: {
          style: {
            stroke: gridLineColor,
            lineDash: [4, 5]
          }
        }
      }
    },
    state: {
      active: {
        style: {
          shadowBlur: 4,
          stroke: '#000',
          fill: 'red'
        }
      }
    }
  }

  if (list?.length > 20) {
    // @ts-ignore
    config.slider = {
      start: getSliderStart(), // 滑块开始位置
      end: 1, // 结束位置
      height: 10,
      handlerStyle: {
        // 手柄
        height: 12
      }
    }
  }

  return (
    <Loading loading={loading} isEmpty={list.length === 0}>
      {/* @ts-ignore */}
      <Line {...config} />
    </Loading>
  )
}

export default LineChat
