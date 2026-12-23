import { t } from '../i18n'
import { Link } from '../i18n/router'
import { ChevronRight } from 'lucide-react'
import { cn } from '../utils/format'
export interface Crumb {
  name: string
  to?: string
}

/** 可见面包屑导航：与页面 JSON-LD 中的 BreadcrumbList 保持一致 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label={t('面包屑导航')} className={cn('flex flex-wrap items-center gap-1 text-xs font-semibold text-muted', className)}>
      {items.map((item, i) => {
        const last = i === items.length - 1
        return (
          <span key={`${item.name}-${i}`} className="inline-flex items-center gap-1">
            {i > 0 && <ChevronRight size={12} className="text-line-strong" aria-hidden="true" />}
            {item.to && !last ? (
              <Link to={item.to} className="transition-colors hover:text-ink">
                {item.name}
              </Link>
            ) : (
              <span className={last ? 'text-ink-soft' : undefined} aria-current={last ? 'page' : undefined}>
                {item.name}
              </span>
            )}
          </span>
        )
      })}
    </nav>
  )
}
