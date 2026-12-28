import type { MenuProps } from 'antd'
import { Menu } from 'antd'
import React, { useEffect } from 'react'

export type ContextMenuPosition = {
  x: number
  y: number
}

type OrderContextMenuProps = {
  position: ContextMenuPosition | null
  items: MenuProps['items']
  onClose: () => void
}

export default function OrderContextMenu({ position, items, onClose }: OrderContextMenuProps) {
  useEffect(() => {
    if (!position) return
    const handleGlobalClick = () => onClose()
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('click', handleGlobalClick)
    window.addEventListener('keydown', handleEsc)
    return () => {
      window.removeEventListener('click', handleGlobalClick)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [position, onClose])

  if (!position) return null

  return (
    <div
      style={{
        position: 'fixed',
        top: Math.min(position.y, typeof window !== 'undefined' ? window.innerHeight - 320 : position.y),
        left: Math.min(position.x, typeof window !== 'undefined' ? window.innerWidth - 220 : position.x),
        zIndex: 1050,
        minWidth: 190
      }}
      className="bg-white rounded-lg shadow-xl border border-gray-200 overflow-hidden"
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Menu mode="vertical" selectable={false} items={items} onClick={() => onClose()} style={{ borderInlineEnd: 'none' }} />
    </div>
  )
}
