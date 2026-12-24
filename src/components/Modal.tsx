import { t } from '../i18n'
import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { cn } from '../utils/format'
interface ModalProps {
  open: boolean
  onClose: () => void
  children: ReactNode
  className?: string
  /** hide the default close button */
  hideClose?: boolean
  labelledBy?: string
}
export function Modal({ open, onClose, children, className, hideClose = false, labelledBy }: ModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (typeof document === 'undefined') return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
          initial={{
            opacity: 0,
          }}
          animate={{
            opacity: 1,
          }}
          exit={{
            opacity: 0,
          }}
          transition={{
            duration: 0.2,
          }}
        >
          <div className="absolute inset-0 bg-ink/45 backdrop-blur-[6px]" onClick={onClose} aria-hidden="true" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={labelledBy}
            className={cn(
              'relative z-10 max-h-[92vh] w-full overflow-y-auto rounded-[32px] bg-white p-6 shadow-lift sm:p-8',
              !className?.includes('max-w-') && 'max-w-lg',
              className,
            )}
            initial={{
              opacity: 0,
              y: 24,
              scale: 0.96,
            }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              y: 16,
              scale: 0.97,
            }}
            transition={{
              type: 'spring',
              stiffness: 320,
              damping: 28,
            }}
          >
            {!hideClose && (
              <button type="button" onClick={onClose} className="btn-icon absolute right-5 top-5 z-20 h-9 w-9" aria-label={t('关闭')}>
                <X size={16} />
              </button>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
