import { useTheme } from '@/context/themeProvider'

export default function Logo({
  variant = 'auto',
  textColor
}: {
  variant?: 'header' | 'auto' | 'light' | 'dark'
  textColor?: string
  iconColor1?: string
  iconColor2?: string
}) {
  const { theme } = useTheme()
  const useDarkLogo = variant === 'header' || variant === 'dark' || textColor === 'white' || (variant === 'auto' && theme.isDark)

  return (
    <span
      className="agent-brand cursor-default"
      onClick={(e) => {
        e.stopPropagation()
      }}
    >
      <img
        className="h-[40px] w-auto max-w-[172px] object-contain"
        src={useDarkLogo ? '/platform/img/pc-logo-dark.svg' : '/platform/img/pc-logo.svg'}
        alt="LEX"
      />
    </span>
  )
}
