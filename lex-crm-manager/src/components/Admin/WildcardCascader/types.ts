import type React from 'react'

import type { WildcardTreeNode } from '@/utils/wildcard'

export type { WildcardTreeNode }

export interface WildcardCascaderProps {
  /** Hierarchical folder/item tree data (empty folders are hidden automatically) */
  treeData: readonly WildcardTreeNode[]
  /** Controlled wildcard expression string (e.g. "Real/BEE*, !Demo/Asia/BEE*") */
  value?: string
  /** Uncontrolled default wildcard expression */
  defaultValue?: string
  /** Callback when expression changes */
  onChange?: (value: string) => void
  /** Enable multi-select mode with checkboxes, folder collapse (目录/*), select-all & invert */
  multiple?: boolean
  /** Maximum expression length (default 512) */
  maxLength?: number
  /** Case sensitivity for wildcard evaluation (default false) */
  caseSensitive?: boolean
  /** Input placeholder */
  placeholder?: string
  /** Disabled state */
  disabled?: boolean
  /** Allow clearing the input */
  allowClear?: boolean
  /** Show inline preview trigger button for `表达式解析` / `浏览生效品种` */
  showPreviewButton?: boolean
  /** Title for the expression preview modal */
  previewModalTitle?: string
  /** Additional className on wrapper */
  className?: string
  /** Additional inline styles on wrapper */
  style?: React.CSSProperties
}

export interface WildcardPreviewModalProps {
  /** Whether the modal is visible */
  open: boolean
  /** Close handler */
  onClose: () => void
  /** Wildcard expression to evaluate */
  expression: string
  /** Tree data containing categories and leaf items */
  treeData: readonly WildcardTreeNode[]
  /** Modal title (default: 浏览生效品种) */
  title?: string
  /** Search input placeholder (default: 搜索品种代码) */
  searchPlaceholder?: string
  /** Case sensitivity (default: false) */
  caseSensitive?: boolean
  /** Maximum expression length for validation notice (default: 512) */
  maxLength?: number
}
