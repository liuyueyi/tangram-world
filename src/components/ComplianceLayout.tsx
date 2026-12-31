import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from '../i18n/router'
import { useLocale } from '../i18n/I18nProvider'
import { Breadcrumbs } from './Breadcrumbs'

export interface ComplianceSection {
  heading: string
  body: ReactNode[]
}

/** 隐私政策 / 服务条款 / 帮助支持共用的合规文档版式 */
export function ComplianceLayout({
  title,
  updated,
  intro,
  icon,
  sections,
  back,
  actions,
}: {
  title: string
  updated: string
  intro: ReactNode
  icon: ReactNode
  sections: ComplianceSection[]
  back: string
  actions?: ReactNode
}) {
  const locale = useLocale()
  const homePath = locale === 'en' ? '/en' : '/'

  return (
    <div className="container-page py-12 sm:py-16">
      <Breadcrumbs items={[{ name: locale === 'en' ? 'Home' : '首页', to: homePath }, { name: title }]} />
      <div className="mx-auto mt-8 max-w-3xl">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
            {icon}
          </span>
          <div>
            <h1 className="display text-3xl sm:text-4xl">{title}</h1>
            <p className="mt-1 text-xs font-semibold text-ink-soft">{updated}</p>
          </div>
        </div>

        <div className="mt-8 text-[15px] leading-8 text-ink-soft">{intro}</div>

        <div className="mt-8 space-y-5">
          {sections.map((section) => (
            <section key={section.heading} className="card p-6 sm:p-7">
              <h2 className="text-lg font-extrabold tracking-tight text-ink">{section.heading}</h2>
              <div className="mt-3 space-y-3 text-[14px] leading-7 text-ink-soft">
                {section.body.map((paragraph, i) => (
                  <div key={i}>{paragraph}</div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link to={homePath} className="btn btn-primary">
            <ArrowLeft size={16} /> {back}
          </Link>
          {actions}
        </div>
      </div>
    </div>
  )
}
