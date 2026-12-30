import React from '@/im/runtime'

const paths = {
  emoji: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M8 14q4 5 8 0 M9 9v.7 M15 9v.7',
  attachment: 'm20 11-8.5 8.5a6 6 0 0 1-8.5-8.5l9-9a4 4 0 1 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8L14 6',
  quick: 'M13 2 3 14h8l-1 8 11-12h-8z',
  mention: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8',
  send: 'M3 3l18 9-18 9 3-9z M6 12h15',
  up: 'M12 20V4m-7 7 7-7 7 7',
  reply: 'M9 5 3 11l6 6 M3 11h10a7 7 0 0 1 7 7',
  note: 'M13 4H4v16h16v-9 M17 3a2.8 2.8 0 0 1 4 4L12 16l-5 1 1-5z',
  assistant: 'm10 3 2.5 7L20 13l-7.5 2.5L10 23l-2.5-7.5L1 13l6.5-3L10 3zM19 1v7M15.5 4.5h7'
}

export function ComposerIcon({ name, size = 17 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function ToolButton({
  name,
  label,
  open,
  disabled,
  buttonRef,
  onClick
}: {
  name: keyof typeof paths
  label: string
  open?: boolean
  disabled?: boolean
  buttonRef?: React.Ref<HTMLButtonElement>
  onClick: () => void
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      title={label}
      aria-label={label}
      aria-expanded={open}
      className={'im-icon-btn im-tool-' + name}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <ComposerIcon name={name} />
    </button>
  )
}
