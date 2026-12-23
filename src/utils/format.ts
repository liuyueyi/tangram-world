import clsx, { type ClassValue } from 'clsx'
import { getActiveLocale, type Locale } from '../i18n/locale'

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs)
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds || 0))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function dateKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatDateCN(date: Date = new Date(), locale: Locale = getActiveLocale()): string {
  if (locale === 'en') {
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    return `${months[date.getMonth()]} ${date.getDate()} · ${weekdays[date.getDay()]}`
  }
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 · ${weekdays[date.getDay()]}`
}

export function formatDateShort(timestamp: number, locale: Locale = getActiveLocale()): string {
  const d = new Date(timestamp)
  const now = new Date()
  const diff = now.getTime() - timestamp
  if (locale === 'en') {
    if (diff < 60 * 1000) return 'just now'
    if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} min ago`
    if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} h ago`
    if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)} d ago`
    return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
  }
  if (diff < 60 * 1000) return '刚刚'
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} 分钟前`
  if (diff < 24 * 60 * 60 * 1000) return `${Math.floor(diff / 3600000)} 小时前`
  if (diff < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(diff / 86400000)} 天前`
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
}

export function difficultyLabel(level: number, locale: Locale = getActiveLocale()): string {
  const labels = locale === 'en' ? ['Beginner', 'Easy', 'Medium', 'Challenging', 'Expert'] : ['入门', '简单', '中等', '较难', '困难']
  if (level <= 1) return labels[0]
  if (level === 2) return labels[1]
  if (level === 3) return labels[2]
  if (level === 4) return labels[3]
  return labels[4]
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function starsForHints(hintsUsed: number): 1 | 2 | 3 {
  if (hintsUsed <= 0) return 3
  if (hintsUsed <= 2) return 2
  return 1
}

export function formatCount(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}
