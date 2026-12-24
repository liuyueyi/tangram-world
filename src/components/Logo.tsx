import { Link } from 'react-router-dom'
import { SQUARE_PLACEMENTS } from '../data/presets'
import { getPiecePolygon, pointsToSvg } from '../engine/geometry'
import { cn } from '../utils/format'
import { useLocale } from '../i18n/I18nProvider'
import { t } from '../i18n'

interface LogoProps {
  inverse?: boolean
  compact?: boolean
  className?: string
}

export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
      <rect width="40" height="40" rx="12" fill="#20242E" />
      <g transform="translate(8 8) scale(6)">
        {SQUARE_PLACEMENTS.map((p) => (
          <polygon key={p.id} points={pointsToSvg(getPiecePolygon(p))} fill={p.color} stroke="#20242E" strokeWidth="0.16" strokeLinejoin="round" />
        ))}
      </g>
    </svg>
  )
}

export function Logo({ inverse = false, compact = false, className }: LogoProps) {
  const locale = useLocale()
  return (
    <Link to="/" className={cn('group inline-flex shrink-0 items-center gap-3', className)} aria-label={`${t('七巧世界')} · ${t('首页')}`}>
      <span className="transition-transform duration-500 group-hover:rotate-[-8deg]">
        <LogoMark size={40} />
      </span>
      {!compact && (
        <span className="flex flex-col whitespace-nowrap leading-none">
          <span className={cn('text-[19px] font-extrabold tracking-[-0.03em]', inverse ? 'text-white' : 'text-ink')}>
            {locale === 'en' ? 'Tangram World' : '七巧世界'}
          </span>
          <span className={cn('mt-1 text-[9px] font-bold uppercase tracking-[0.24em]', inverse ? 'text-white/45' : 'text-muted')}>
            {locale === 'en' ? 'Seven Pieces' : 'Tangram World'}
          </span>
        </span>
      )}
    </Link>
  )
}
