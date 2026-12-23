import { t } from '../i18n'
import { Star } from 'lucide-react'
import { cn } from '../utils/format'
interface StarsProps {
  value: number
  size?: number
  className?: string
  /** show 3 empty stars when value is 0 */
  showEmpty?: boolean
}
export function Stars({ value, size = 16, className, showEmpty = true }: StarsProps) {
  if (value <= 0 && !showEmpty) return null
  return (
    <span
      className={cn('inline-flex items-center gap-0.5', className)}
      aria-label={t('{p0} 星', {
        p0: value,
      })}
    >
      {[1, 2, 3].map((i) => (
        <Star
          key={i}
          size={size}
          strokeWidth={1.8}
          className={i <= value ? 'text-brand-yellow' : 'text-line-strong'}
          fill={i <= value ? '#F4CF4B' : 'transparent'}
        />
      ))}
    </span>
  )
}
export function DifficultyDots({ level, className }: { level: number; className?: string }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1', className)}
      aria-label={t('难度 {p0}/5', {
        p0: level,
      })}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <span
          key={i}
          className="h-1.5 w-1.5 rounded-full transition-colors"
          style={{
            backgroundColor: i <= level ? 'currentColor' : 'rgba(32,36,46,0.12)',
          }}
        />
      ))}
    </span>
  )
}
