import { t } from '../i18n'
import { Link } from '../i18n/router'
import { ArrowUpRight } from 'lucide-react'
import { Logo } from './Logo'
import { RingMotif } from './RingMotif'
import { LEVELS } from '../data/localized'
const getColumns = () => [
  {
    title: t('开始玩'),
    links: [
      {
        label: '经典闯关',
        to: '/play',
      },
      {
        label: '每日挑战',
        to: '/daily',
      },
      {
        label: '自由创作',
        to: '/create',
      },
      {
        label: '剪影广场',
        to: '/explore',
      },
      {
        label: '作品图鉴',
        to: '/gallery',
      },
    ],
  },
  {
    title: t('探索'),
    links: [
      {
        label: '七巧课堂',
        to: '/learn',
      },
      {
        label: '七块板的秘密',
        to: '/learn#pieces',
      },
      {
        label: '旋转与翻转',
        to: '/learn#transform',
      },
      {
        label: '个人中心',
        to: '/profile',
      },
    ],
  },
  {
    title: t('关于'),
    links: [
      {
        label: '产品理念',
        to: '/learn#history',
      },
      {
        label: '教学建议',
        to: '/learn#teaching',
      },
      {
        label: '成就系统',
        to: '/profile?tab=achievements',
      },
    ],
  },
]
export function Footer() {
  const columns = getColumns()
  return (
    <footer className="relative mt-24 overflow-hidden bg-ink text-white">
      <div className="pointer-events-none absolute -right-24 -top-32 h-[420px] w-[420px] opacity-20">
        <RingMotif className="h-full w-full animate-spin-slow" thickness={20} gap={7} />
      </div>
      <div className="container-page relative py-16">
        <div className="grid gap-12 lg:grid-cols-[1.25fr_1.75fr]">
          <div>
            <Logo inverse />
            <p className="mt-6 max-w-sm text-[15px] leading-relaxed text-white/60">
              {t('七块板，拼出无限可能。一个全年龄的七巧板互动益智与创作平台——玩、创、看、学，都在这里发生。')}{' '}
            </p>
            <div className="mt-7 inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white/70">
              <span className="h-2 w-2 rounded-full bg-brand-green" />
              {t('无需注册 · 打开就能玩 · 本地保存进度')}{' '}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((col) => (
              <div key={col.title}>
                <h4 className="text-xs font-bold uppercase tracking-[0.18em] text-white/40">{col.title}</h4>
                <ul className="mt-5 space-y-3.5">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        to={link.to}
                        className="group inline-flex items-center gap-1 text-[14px] font-medium text-white/70 transition-colors hover:text-white"
                      >
                        {t(link.label)}
                        <ArrowUpRight size={13} className="opacity-0 transition-all group-hover:opacity-100" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-white/10 pt-7 text-xs text-white/40 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {t('七巧世界 Tangram World · 用几何讲一个好故事')}
            {' · '}
            <Link to="/privacy" className="underline decoration-white/25 underline-offset-4 transition-colors hover:text-white/80">
              {t('隐私政策')}
            </Link>
            {' · '}
            <Link to="/terms" className="underline decoration-white/25 underline-offset-4 transition-colors hover:text-white/80">
              {t('服务条款')}
            </Link>
            {' · '}
            <Link to="/support" className="underline decoration-white/25 underline-offset-4 transition-colors hover:text-white/80">
              {t('帮助与支持')}
            </Link>
          </p>
          <p className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-yellow" />
            {LEVELS.length} {t('道关卡均由真实七块板组合生成并校验')}{' '}
          </p>
        </div>
      </div>
    </footer>
  )
}
