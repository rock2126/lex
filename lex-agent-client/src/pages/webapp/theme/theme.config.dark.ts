import { black, brand, gray, green, red, white } from './colors'
import { mobileLightTheme } from './theme.config'

export const mobileDarkTheme = {
  ...mobileLightTheme,

  // ======== 修改默认颜色 ========
  // 品牌色
  brand: {
    ...brand,
    DEFAULT: '#2563eb'
  },
  // 默认全局绿
  green: {
    ...green,
    DEFAULT: '#45A48A'
  },
  // 默认全局红
  red: {
    ...red,
    DEFAULT: '#EB4848'
  },

  textColor: {
    brand: '#8db7ff',
    primary: '#f1f5f9',
    secondary: '#cbd5e1',
    weak: '#a7b8cf',
    muted: '#91a2b9',
    reverse: '#0f172a',
    reverse_weak: '#334155'
  },
  backgroundColor: {
    brandPrimary: '#2563eb',
    primary: '#111e30',
    secondary: '#0b1320',
    transparent: 'transparent',
    heavy: '#1b2c43',
    reverse: '#f8fafc'
  },
  borderColor: { primary: '#324760', weak: '#26354a', active: '#82b1ff' },
  Button: { primary: '#2563eb', defaultBorder: '#324760', defaultActiveBorder: '#82b1ff', disabledBg: '#243347' },
  Input: {
    bgColor: '#142338',
    disabledBg: '#1e2c41',
    disabledBorder: '#26354a',
    borderColor: '#354966',
    activeBorderColor: '#82b1ff',
    placeholderTextColor: '#93a7c0'
  },
  Tabs: { borderColor: '#26354a', cardBg: '#142338', inkBarColor: '#82b1ff' },
  Modal: { bgColor: '#111e30', borderColor: '#26354a', maskBg: 'rgba(0,0,0,0.56)', handleIndicatorBg: '#40526c' },
  Switch: { activeThumbColor: '#fff', inactiveThumbColor: '#b7c5d9', activeTrackColor: '#2563eb', inactiveTrackColor: '#334155' },

  // Slider组件
  Slider: {
    /** 滑块激活背景颜色 */
    activeTrackBg: gray.DEFAULT,
    /** 滑块未激活背景颜色 */
    inactiveTrackBg: '#EBEBEB',
    /** 滑块提示背景颜色 */
    toolTipBg: '#f3f3f3'
  },

  // 分段控制器
  Segmented: {
    /** 选项文本颜色 */
    itemColor: '#cbd5e1',
    /** 选项选中时背景颜色 */
    itemSelectedBg: '#243e5e',
    /** 选项选中时文字颜色 */
    itemSelectedColor: '#f1f5f9',
    /** Segmented 控件容器背景色 */
    trackBg: '#142338',
    /** 容器边框颜色 */
    borderColor: '#324760'
  },

  // CheckBox组件
  CheckBox: {
    /** 激活边框样式 */
    activeBorderColor: '#979797',
    /** 未激活边框样式 */
    inactiveBorderColor: gray[100],
    /** 激活中间块样式 */
    activeBlockBg: gray.DEFAULT,
    /** 未激活中间块样式 */
    inactiveBlockBg: white.DEFAULT
  },

  // ==== divider=====
  /** 分割线条颜色 */
  Divider: {
    /** 深 */
    primary: gray[500],
    /** 浅 */
    weak: gray[70],
    /** 颜色较深 */
    heavy: gray[500]
  },

  // ===== 深度进度条颜色 =====
  /** 买 */
  depthBuyBg: 'linear-gradient( 90deg, rgba(0,179,138,0) 0%, rgba(0,179,138,0.16) 100%)',
  /** 卖 */
  depthSellBg: 'linear-gradient( 90deg, rgba(230,52,79,0) 0%, rgba(255,107,130,0.16) 100%)'
}
