import { forwardRef, useCallback } from 'react'
import {
  Link as RRLink,
  NavLink as RRNavLink,
  useNavigate as useRRNavigate,
  type LinkProps,
  type NavLinkProps,
  type NavigateFunction,
  type NavigateOptions,
  type To,
} from 'react-router-dom'
import { localizePath, type Locale } from './locale'
import { useLocale } from './I18nProvider'

export * from 'react-router-dom'

function localizeTo(to: To, locale: Locale): To {
  if (typeof to === 'string') return localizePath(to, locale)
  if (to && typeof to === 'object' && typeof to.pathname === 'string') {
    return { ...to, pathname: localizePath(to.pathname, locale) }
  }
  return to
}

/** 自动带语言前缀的 Link（英文界面下 /play → /en/play） */
export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, ...rest }, ref) {
  const locale = useLocale()
  return <RRLink ref={ref} to={localizeTo(to, locale)} {...rest} />
})

export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>(function NavLink({ to, ...rest }, ref) {
  const locale = useLocale()
  return <RRNavLink ref={ref} to={localizeTo(to, locale)} {...rest} />
})

/** 自动带语言前缀的 navigate */
export function useNavigate(): NavigateFunction {
  const navigate = useRRNavigate()
  const locale = useLocale()
  return useCallback(
    (to: To | number, options?: NavigateOptions) => {
      if (typeof to === 'number') return navigate(to)
      return navigate(localizeTo(to, locale), options)
    },
    [locale, navigate],
  ) as NavigateFunction
}
