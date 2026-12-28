import { getIntl } from '@umijs/max'
import React from 'react'

type Props = {
  size?: number
  className?: string
  style?: React.CSSProperties
}

/**
 * Clean 2x2 four-dot pulsing grid loader (no container rotation).
 * Keeps the `.lex-bubble-loader` root class so Ant Design Spin overrides stay compatible.
 */
export default function BubbleSpinner({ size, className = '', style }: Props) {
  const customStyle: React.CSSProperties = {
    ...(size ? ({ '--lex-loader-size': `${size}px` } as React.CSSProperties) : {}),
    ...style
  }

  return (
    <span
      className={`lex-bubble-loader ${className}`.trim()}
      style={customStyle}
      role="status"
      aria-label={getIntl().formatMessage({ id: 'ui.loading' })}
    >
      <span className="lex-grid-dot lex-grid-dot-1" />
      <span className="lex-grid-dot lex-grid-dot-2" />
      <span className="lex-grid-dot lex-grid-dot-3" />
      <span className="lex-grid-dot lex-grid-dot-4" />
    </span>
  )
}
