import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LOCALE_META, LOCALE_STORAGE_KEY, localeFromPathname, setActiveLocale, type Locale } from './locale'

const LocaleContext = createContext<Locale>('zh')

/**
 * 根据当前 URL 推导语言，并在渲染前同步全局语言（SSR 与客户端共用）。
 * 首次访问根路径时，如果用户上次选择了 English，则自动跳转到 /en。
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const locale = localeFromPathname(location.pathname)
  setActiveLocale(locale)

  useEffect(() => {
    document.documentElement.lang = LOCALE_META[locale].htmlLang
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale)
    } catch {
      // localStorage 不可用时忽略
    }
  }, [locale])

  useEffect(() => {
    if (location.pathname !== '/') return
    try {
      if (localStorage.getItem(LOCALE_STORAGE_KEY) === 'en') navigate('/en', { replace: true })
    } catch {
      // ignore
    }
    // 仅在首次进入时检查一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
}

export function useLocale(): Locale {
  return useContext(LocaleContext)
}
