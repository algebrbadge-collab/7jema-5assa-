import React, { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, Trash2, X } from 'lucide-react'
import { cn } from '../../lib/utils'

import { tx } from '../../i18n'
interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  footer?: React.ReactNode
}

const sizeMap = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-2xl',
}

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Lock body scroll while any modal is open (supports nested modals). */
let openModals = 0
function lockScroll() {
  openModals += 1
  document.body.style.overflow = 'hidden'
}
function unlockScroll() {
  openModals = Math.max(0, openModals - 1)
  if (openModals === 0) document.body.style.overflow = ''
}

function useDialogBehavior(isOpen: boolean, onClose: () => void, panelRef: React.RefObject<HTMLDivElement | null>) {
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!isOpen) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    lockScroll()

    // Move focus into the dialog (first field if any, else the panel).
    const raf = requestAnimationFrame(() => {
      const panel = panelRef.current
      if (!panel) return
      const firstField = panel.querySelector<HTMLElement>('input, select, textarea')
      ;(firstField || panel).focus({ preventScroll: true })
    })

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab' || !panelRef.current) return
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes[nodes.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('keydown', handleKeyDown)
      unlockScroll()
      previouslyFocused?.focus?.({ preventScroll: true })
    }
  }, [isOpen, panelRef])
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  size = 'md',
  footer,
}) => {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()
  useDialogBehavior(isOpen, onClose, panelRef)

  if (!isOpen) return null

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-[#141412]/45 backdrop-blur-sm animate-overlay-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel — bottom sheet on phones, centered dialog on larger screens */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          'relative w-full flex flex-col max-h-[92vh] sm:max-h-[88vh] outline-none',
          'rounded-t-3xl sm:rounded-2xl border border-white/10',
          'bg-ink-800 shadow-2xl',
          'animate-scale-in',
          sizeMap[size]
        )}
      >
        {/* Grab handle (mobile) */}
        <div className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-white/15" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 pt-4 sm:pt-5 pb-4 border-b border-white/[0.06]">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base sm:text-lg font-bold text-white leading-snug">{title}</h2>
            {description && (
              <p id={descId} className="mt-1 text-xs sm:text-[13px] text-slate-400 leading-relaxed">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="icon-btn -mt-1 -me-1.5 flex-shrink-0"
            aria-label={tx("إغلاق")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">{children}</div>

        {/* Footer */}
        {footer && (
          <div className="px-5 py-4 border-t border-white/[0.06] pb-[max(1rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}

interface ConfirmModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  variant?: 'danger' | 'warning'
  loading?: boolean
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = tx("تأكيد"),
  cancelText = tx("إلغاء"),
  variant = 'danger',
  loading = false,
}) => {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useDialogBehavior(isOpen, loading ? () => undefined : onClose, panelRef)

  if (!isOpen) return null
  const Icon = variant === 'danger' ? Trash2 : AlertTriangle

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#141412]/45 backdrop-blur-sm animate-overlay-in" onClick={loading ? undefined : onClose} />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="relative w-full max-w-sm rounded-2xl border border-white/10 bg-ink-800 shadow-2xl animate-scale-in p-6 outline-none"
      >
        <div className={cn(
          'w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 ring-1',
          variant === 'danger' ? 'bg-rose-500/12 text-rose-300 ring-rose-500/25' : 'bg-amber-500/12 text-amber-300 ring-amber-500/25'
        )}>
          <Icon className="w-6 h-6" />
        </div>
        <h3 id={titleId} className="text-lg font-bold text-white text-center mb-2">{title}</h3>
        <p className="text-sm text-slate-400 text-center mb-6 leading-relaxed">{message}</p>
        <div className="flex gap-3">
          <button type="button" onClick={onClose} disabled={loading} className="btn-secondary flex-1">
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={cn('flex-1', variant === 'danger' ? 'btn-danger' : 'btn-primary')}
          >
            {loading && <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />}
            {loading ? tx("جاري...") : confirmText}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
