import { t } from '../i18n'
import { Link } from '../i18n/router'
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  Download,
  Eye,
  Heart,
  MousePointer2,
  Pencil,
  Play,
  RotateCw,
  Share2,
  Shapes,
  Sparkles,
} from 'lucide-react'
import { CHAPTERS, LEVELS, LEVELS_BY_CHAPTER, getLevelById, useLevelsVersion } from '../data/localized'
import { OFFICIAL_WORKS, getDailyLevel } from '../data/presets'
import { CHAPTER_STYLES } from '../data/styles'
import { useAppStore } from '../store/useAppStore'
import { dateKey, formatDateCN, formatTime } from '../utils/format'
import { WorkCard } from '../components/WorkCard'
import { Silhouette } from '../components/Silhouette'
import { RingDots, RingMotif } from '../components/RingMotif'
import { DifficultyDots } from '../components/Stars'
const CHAPTER_PREVIEW: Record<string, string> = {
  geometry: 'geo-04',
  animals: 'ani-01',
  people: 'peo-01',
  transport: 'tra-01',
  architecture: 'arc-01',
  creative: 'cre-01',
}
export function HomePage() {
  // 关卡覆盖变化时重新读取预览剪影
  useLevelsVersion()
  const progress = useAppStore((s) => s.progress)
  const dailyRecords = useAppStore((s) => s.dailyRecords)
  const today = dateKey()
  const dailyLevel = getDailyLevel(today)
  const dailyRecord = dailyRecords[today]
  const catLevel = getLevelById('ani-01') ?? LEVELS[0]
  const featured = OFFICIAL_WORKS.filter((w) => w.featured).slice(0, 4)
  const completedCount = Object.values(progress).filter((p) => p.completed).length
  return (
    <div>
      {/* ------------------------------------------------------------------ */}
      {/* Hero */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-40 top-10 h-[420px] w-[420px] rounded-full bg-brand-blue/8 blur-3xl" />
        <div className="pointer-events-none absolute right-0 top-40 h-[380px] w-[380px] rounded-full bg-brand-yellow/10 blur-3xl" />

        <div className="container-page relative grid items-center gap-12 pb-16 pt-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-8 lg:pb-24 lg:pt-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2.5 rounded-full border border-line bg-white px-4 py-2 text-[12px] font-semibold text-ink-soft shadow-soft">
              <RingDots className="inline-flex gap-1" />
              {t('全年龄 · 七巧板互动创作平台')}{' '}
            </span>

            <h1 className="display mt-6 text-[46px] text-ink sm:text-[64px] lg:text-[76px]">
              {t('七块板，')} <br />
              {t('拼出')}{' '}
              <span className="relative inline-block text-brand-blue">
                {t('无限可能')}{' '}
                <svg className="absolute -bottom-3 left-0 h-3.5 w-full" viewBox="0 0 260 14" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M4 9 C 52 3, 96 12, 148 6 S 220 4, 256 8" fill="none" stroke="#F4CF4B" strokeWidth="5" strokeLinecap="round" />
                </svg>
              </span>
              {t('。')}
            </h1>

            <p className="mt-7 max-w-xl text-[16.5px] leading-[1.85] text-ink-soft sm:text-[17.5px]">
              {t('打开就能玩的七巧板互动平台。')}
              {LEVELS.length}{' '}
              {t('道经过校验的七巧剪影、一块自由创作的画布，以及可以把作品变成挑战的分享方式——在移动、旋转、翻转之间，把空间想象变成看得见的图形。')}{' '}
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to="/play" className="btn btn-primary btn-lg">
                <Play size={17} fill="currentColor" /> {t('开始挑战')}{' '}
              </Link>
              <Link to="/create" className="btn btn-outline btn-lg">
                <Pencil size={17} /> {t('自由创作')}{' '}
              </Link>
              <Link
                to="/learn"
                className="ml-1 inline-flex items-center gap-1.5 px-2 py-3 text-[14px] font-semibold text-ink-soft transition-colors hover:text-ink"
              >
                {t('先了解七巧板')} <ArrowUpRight size={15} />
              </Link>
            </div>

            <div className="mt-11 grid max-w-lg grid-cols-4 gap-4">
              {[
                {
                  value: String(LEVELS.length),
                  label: t('道验证关卡'),
                },
                {
                  value: String(CHAPTERS.length),
                  label: t('大主题章节'),
                },
                {
                  value: '7',
                  label: t('块标准板'),
                },
                {
                  value: '0',
                  label: t('门槛开始'),
                },
              ].map((stat, i) => (
                <div key={stat.label} className={i > 0 ? 'border-l border-line pl-4' : ''}>
                  <div className="text-[28px] font-extrabold leading-none tracking-[-0.04em] text-ink">{stat.value}</div>
                  <div className="mt-2 text-[11.5px] font-medium text-muted">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Hero visual */}
          <div className="relative mx-auto h-[430px] w-full max-w-[560px] animate-fade-up animation-delay-150 sm:h-[520px] lg:h-[580px]">
            <div className="pointer-events-none absolute -right-10 top-2 h-56 w-56 opacity-90 sm:h-72 sm:w-72">
              <RingMotif className="h-full w-full animate-spin-slow" thickness={24} gap={6} />
            </div>

            {/* floating colored shards */}
            <svg className="pointer-events-none absolute -left-2 top-8 h-12 w-12 animate-float" viewBox="0 0 48 48" aria-hidden="true">
              <polygon points="6,40 6,10 38,10" fill="#EF8FB4" opacity="0.9" />
            </svg>
            <svg className="pointer-events-none absolute right-2 bottom-24 h-10 w-10 animate-float-slower" viewBox="0 0 48 48" aria-hidden="true">
              <polygon points="24,4 44,40 4,40" fill="#F4CF4B" />
            </svg>
            <svg className="pointer-events-none absolute left-8 bottom-2 h-8 w-8 animate-float animation-delay-300" viewBox="0 0 48 48" aria-hidden="true">
              <polygon points="6,10 42,10 24,42" fill="#5DBB80" />
            </svg>

            {/* main card */}
            <div className="absolute inset-x-3 bottom-12 top-10 overflow-hidden rounded-[40px] border border-line bg-white shadow-lift sm:inset-x-6 sm:bottom-16 sm:top-8">
              <div className="absolute inset-0 dotted-bg opacity-50" />
              <div
                className="absolute -right-14 -top-14 h-48 w-48 rounded-full"
                style={{
                  backgroundColor: CHAPTER_STYLES.animals.tint,
                }}
              />
              <div className="absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-brand-blue/8" />

              <div className="absolute left-5 top-5 z-10 flex items-center gap-2 rounded-full border border-line bg-white/90 px-3.5 py-2 text-xs font-bold text-ink shadow-soft backdrop-blur sm:left-7 sm:top-7">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-green/15 text-brand-green">
                  <Sparkles size={12} />
                </span>
                {t('精选图形 ·')} {catLevel.title}
              </div>

              <div className="absolute inset-x-8 bottom-8 top-16 flex items-center justify-center sm:inset-x-12 sm:bottom-10 sm:top-14">
                <div className="h-full w-full max-w-[380px] drop-shadow-[0_22px_28px_rgba(32,36,46,0.12)]">
                  <Silhouette pieces={catLevel.solution} mode="color" padding={8} strokeWidth={1.8} />
                </div>
              </div>

              <div className="absolute bottom-5 right-5 z-10 hidden items-center gap-2 rounded-full border border-line bg-white/90 px-3.5 py-2 text-xs font-bold text-ink-soft shadow-soft backdrop-blur sm:flex sm:bottom-7 sm:right-7">
                <Shapes size={14} className="text-brand-blue" /> {t('7 / 7 块 · 全部使用')}{' '}
              </div>
            </div>

            {/* floating daily card */}
            <Link
              to="/daily"
              className="group absolute -left-1 bottom-2 z-20 flex w-[178px] items-center gap-3 rounded-[22px] border border-line bg-white p-3 shadow-lift transition-transform duration-300 hover:-translate-y-1 sm:left-0 sm:w-[196px] sm:rotate-[-3deg]"
            >
              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl p-2"
                style={{
                  backgroundColor: CHAPTER_STYLES.animals.tint,
                }}
              >
                <Silhouette pieces={dailyLevel.solution} mode="silhouette" padding={3} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                  <CalendarDays size={11} className="text-brand-orange" /> {t('今日挑战')}{' '}
                </div>
                <div className="mt-1 truncate text-[14px] font-extrabold text-ink">{dailyLevel.title}</div>
                <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-brand-orange">
                  {t('去拼一拼')} <ArrowRight size={11} className="transition-transform group-hover:translate-x-0.5" />
                </div>
              </div>
            </Link>

            {/* floating progress card */}
            <div className="absolute right-0 top-24 z-20 hidden rotate-[4deg] items-center gap-2.5 rounded-[20px] border border-line bg-white px-4 py-3 shadow-lift sm:flex lg:top-28">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-green/15 text-brand-green">
                <Check size={16} strokeWidth={3} />
              </span>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{t('刚刚完成')}</div>
                <div className="text-[13px] font-extrabold text-ink">{t('小鱼 · 01:24')}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Three steps */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="eyebrow">
              <span className="h-2 w-2 rounded-full bg-brand-green" /> How it works
            </span>
            <h2 className="mt-3 text-[32px] font-extrabold tracking-[-0.03em] text-ink sm:text-[40px]">{t('从看到，到拼出。')}</h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted">{t('规则只有一条：七块板，不重叠，拼出轮廓。剩下的，交给你的空间直觉。')} </p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            {
              no: '01',
              title: t('发现图形'),
              text: t('选择一个主题或剪影。先别急着动手，观察它的尖角、凹口与最宽的地方。'),
              icon: <Eye size={22} />,
              color: '#5B8DEF',
              tint: '#EAF0FD',
              tag: t('观察'),
            },
            {
              no: '02',
              title: t('动手拼装'),
              text: t('拖动、旋转 45°、翻转。拼块靠近相邻拼块、剪影边缘或正确位置时会自动吸附，轻微偏差也能自动纠正。'),
              icon: <MousePointer2 size={22} />,
              color: '#5DBB80',
              tint: '#E8F5EC',
              tag: t('操作'),
            },
            {
              no: '03',
              title: t('完成或创造'),
              text: t('无提示通关得三星；也可以把拼好的图形带进创作工坊，改造成自己的谜题。'),
              icon: <Sparkles size={22} />,
              color: '#EF8FB4',
              tint: '#FDEDF3',
              tag: t('创造'),
            },
          ].map((step) => (
            <div
              key={step.no}
              className="group relative overflow-hidden rounded-[28px] border border-line bg-white p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift sm:p-7"
            >
              <div className="flex items-center justify-between">
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: step.tint,
                    color: step.color,
                  }}
                >
                  {step.icon}
                </span>
                <span className="text-[38px] font-extrabold leading-none tracking-[-0.05em] text-paper-deep transition-colors group-hover:text-line">
                  {step.no}
                </span>
              </div>
              <span
                className="mt-6 inline-block text-[11px] font-bold uppercase tracking-[0.16em]"
                style={{
                  color: step.color,
                }}
              >
                {step.tag}
              </span>
              <h3 className="mt-1.5 text-[21px] font-extrabold tracking-[-0.02em] text-ink">{step.title}</h3>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ink-soft">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* What is tangram */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page mt-20" id="what-is-tangram">
        <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <span className="eyebrow">
              <span className="h-2 w-2 rounded-full bg-brand-blue" /> What is tangram
            </span>
            <h2 className="mt-3 text-[32px] font-extrabold tracking-[-0.03em] text-ink sm:text-[40px]">{t('七巧板是什么？')}</h2>
            <p className="mt-4 max-w-2xl text-[15.5px] leading-[1.85] text-ink-soft">
              <strong className="font-bold text-ink">{t('七巧板（Tangram）')}</strong>
              {t(
                '是中国传统的平面拼图玩具，由七块板组成：两块大三角形、一块中三角形、两块小三角形、一块正方形和一块平行四边形。七块板可以严丝合缝拼成一个 4×4 的正方形，也能拼出成千上万种图形——从几何图形、动物、人物到建筑与抽象构成。',
              )}{' '}
            </p>
            <p className="mt-3 max-w-2xl text-[15.5px] leading-[1.85] text-ink-soft">
              {t('它起源于宋代宴席家具「燕几图」，清代定型为七块板并出现《七巧图》图册，19 世纪初传入欧美后被称为 Tangram。玩法只有一条规则：')}
              <strong className="font-bold text-ink">{t('七块板全部用上，不重叠、不留空，拼出目标剪影')}</strong>。
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/learn" className="btn btn-outline">
                {t('深入七巧课堂')} <ArrowRight size={15} />
              </Link>
              <Link to="/learn#faq" className="btn btn-soft">
                {t('七巧板常见问题')}{' '}
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              {
                value: t('7 块'),
                label: t('5 种形状'),
                note: t('2 大三角 · 1 中三角 · 2 小三角 · 1 正方形 · 1 平行四边形'),
                color: '#5B8DEF',
                tint: '#EAF0FD',
              },
              {
                value: '4 : 2 : 1',
                label: t('三角形面积比'),
                note: t('七块合计 16 个单位面积，等于 4×4 正方形'),
                color: '#5DBB80',
                tint: '#E8F5EC',
              },
              {
                value: t('13 种'),
                label: t('可拼出的凸多边形'),
                note: t('Wang 与 Hsiung 于 1942 年证明的经典结论'),
                color: '#EF8A4E',
                tint: '#FDF0E8',
              },
              {
                value: t('{p0} 关', {
                  p0: LEVELS.length,
                }),
                label: t('在线校验关卡'),
                note: t('每一关都由七块板真实拼出并经过几何校验'),
                color: '#B18CE8',
                tint: '#F2ECFC',
              },
            ].map((fact) => (
              <div key={fact.label} className="rounded-[24px] border border-line bg-white p-5 shadow-soft">
                <div
                  className="text-[26px] font-extrabold leading-none tracking-[-0.03em]"
                  style={{
                    color: fact.color,
                  }}
                >
                  {fact.value}
                </div>
                <div className="mt-2 text-[13px] font-extrabold text-ink">{fact.label}</div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{fact.note}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Daily challenge + themes */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page mt-20">
        <div className="relative overflow-hidden rounded-[36px] bg-ink px-6 py-8 text-white sm:px-10 sm:py-10 lg:px-12">
          <div className="pointer-events-none absolute -right-24 -top-32 h-[380px] w-[380px] opacity-25">
            <RingMotif className="h-full w-full animate-spin-slow" thickness={20} gap={7} />
          </div>
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
              <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-[28px] bg-white p-4 shadow-lift sm:h-40 sm:w-40">
                <Silhouette pieces={dailyLevel.solution} mode="silhouette" padding={4} />
              </div>
              <div className="max-w-xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/70">
                  <CalendarDays size={13} className="text-brand-orange" /> {t('每日挑战 ·')} {formatDateCN(new Date())}
                </div>
                <h2 className="mt-4 text-[30px] font-extrabold tracking-[-0.03em] sm:text-[38px]">
                  {t('今天的剪影：')}
                  {dailyLevel.title}
                </h2>
                <p className="mt-2.5 text-[15px] leading-relaxed text-white/60">
                  {t('每天一道固定谜题，所有人面对同一块剪影。不计时也能玩，完成后再决定要不要分享成绩。')}{' '}
                </p>
                {dailyRecord?.completed && (
                  <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-brand-green/15 px-3.5 py-1.5 text-xs font-semibold text-brand-green">
                    <Check size={13} /> {t('今日已完成 · 最佳')} {formatTime(dailyRecord.time)} · {dailyRecord.stars} {t('星')}{' '}
                  </p>
                )}
              </div>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row lg:flex-col">
              <Link to="/daily" className="btn btn-lg bg-white text-ink hover:bg-white/90">
                {dailyRecord?.completed ? t('查看挑战日历') : t('接受今日挑战')} <ArrowRight size={17} />
              </Link>
              <Link to="/play" className="btn btn-lg border-white/20 bg-white/5 text-white hover:bg-white/10">
                {t('浏览全部关卡')}{' '}
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="eyebrow">
              <span className="h-2 w-2 rounded-full bg-brand-orange" /> Explore themes
            </span>
            <h2 className="mt-3 text-[32px] font-extrabold tracking-[-0.03em] text-ink sm:text-[40px]">{t('按主题探索')}</h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted">{t('从几何启蒙到创意挑战，每个章节都有自己的颜色与性格。')}</p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CHAPTERS.map((chapter) => {
            const st = CHAPTER_STYLES[chapter.id]
            const preview = getLevelById(CHAPTER_PREVIEW[chapter.id]) ?? LEVELS_BY_CHAPTER[chapter.id][0]
            const levels = LEVELS_BY_CHAPTER[chapter.id]
            const done = levels.filter((l) => progress[l.id]?.completed).length
            return (
              <Link
                key={chapter.id}
                to={`/play/${chapter.id}`}
                className="group relative overflow-hidden rounded-[30px] border border-transparent p-6 transition-all duration-300 hover:-translate-y-1 hover:border-line hover:shadow-lift sm:p-7"
                style={{
                  backgroundColor: st.tint,
                }}
              >
                <div className="relative z-10 flex items-start justify-between gap-4">
                  <div>
                    <div
                      className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em]"
                      style={{
                        color: st.color,
                      }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: st.color,
                        }}
                      />
                      Chapter {String(chapter.index).padStart(2, '0')} · {levels.length} {t('关')}{' '}
                    </div>
                    <h3 className="mt-3 text-[25px] font-extrabold tracking-[-0.03em] text-ink">{chapter.title}</h3>
                    <p className="mt-1.5 max-w-[200px] text-[13px] leading-relaxed text-ink-soft">{chapter.subtitle}</p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/70 text-ink transition-all duration-300 group-hover:bg-ink group-hover:text-white">
                    <ArrowUpRight size={16} />
                  </span>
                </div>

                <div className="mt-6 flex items-end justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-soft">
                      <span
                        style={{
                          color: st.color,
                        }}
                      >
                        <DifficultyDots level={chapter.difficulty} />
                      </span>
                      {chapter.description.split('：')[0]}
                    </div>
                    <div className="mt-3 text-xs font-semibold text-ink-soft">
                      {t('已拼')} <span className="font-extrabold text-ink">{done}</span> / {levels.length}
                    </div>
                    <div className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-white/80">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${(done / levels.length) * 100}%`,
                          backgroundColor: st.color,
                        }}
                      />
                    </div>
                  </div>
                  <div className="h-28 w-28 shrink-0 transition-transform duration-500 group-hover:scale-105 group-hover:-rotate-3 sm:h-32 sm:w-32">
                    <Silhouette pieces={preview.solution} mode="silhouette" padding={4} fill="#20242E" />
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Featured works */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page mt-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="eyebrow">
              <span className="h-2 w-2 rounded-full bg-brand-purple" /> Gallery
            </span>
            <h2 className="mt-3 text-[32px] font-extrabold tracking-[-0.03em] text-ink sm:text-[40px]">{t('精选作品')}</h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">{t('每一个剪影，都是一道可以挑战的谜题。悬停卡片，看看它被七块板填满的样子。')}</p>
          </div>
          <Link to="/gallery" className="link-underline self-start text-[14px] sm:self-auto">
            {t('查看全部作品')} <ArrowUpRight size={15} />
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((work) => (
            <WorkCard key={work.id} work={work} />
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Workshop promo */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page mt-20">
        <div className="relative overflow-hidden rounded-[36px] border border-line bg-white shadow-soft">
          <div className="grid items-stretch lg:grid-cols-[1.05fr_0.95fr]">
            <div className="relative z-10 flex flex-col justify-center p-7 sm:p-10 lg:p-12">
              <span className="chip w-fit bg-brand-purple/12 text-brand-purple">
                <Pencil size={12} /> {t('创作工坊')}{' '}
              </span>
              <h2 className="mt-5 text-[34px] font-extrabold leading-[1.1] tracking-[-0.035em] text-ink sm:text-[44px]">
                {t('拼完一关，')} <br />
                {t('只是开始。')}{' '}
              </h2>
              <p className="mt-5 max-w-lg text-[15.5px] leading-[1.85] text-ink-soft">
                {t('在创作工坊里，七块板完全属于你。自由排列、更换配色、切换黑色剪影预览，然后把作品保存、导出成 PNG，或者发布成一道只属于你的挑战题。')}{' '}
              </p>
              <div className="mt-6 grid gap-2.5 sm:grid-cols-3">
                {[
                  {
                    icon: <Shapes size={15} />,
                    label: t('剪影 / 展示双模式'),
                  },
                  {
                    icon: <Download size={15} />,
                    label: t('一键导出 PNG'),
                  },
                  {
                    icon: <Share2 size={15} />,
                    label: t('发布挑战与分享图'),
                  },
                ].map((item) => (
                  <span
                    key={item.label}
                    className="inline-flex items-center gap-2 rounded-2xl bg-paper px-3.5 py-2.5 text-[12.5px] font-semibold text-ink-soft"
                  >
                    <span className="text-brand-purple">{item.icon}</span>
                    {item.label}
                  </span>
                ))}
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/create" className="btn btn-primary">
                  <Pencil size={16} /> {t('打开创作画布')}{' '}
                </Link>
                <Link to="/gallery" className="btn btn-outline">
                  {t('看看别人的作品')}{' '}
                </Link>
              </div>
            </div>

            <div className="relative min-h-[360px] overflow-hidden bg-paper-deep p-6 sm:p-8 lg:min-h-[460px]">
              <div className="absolute inset-0 grid-paper opacity-70" />
              <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 opacity-40">
                <RingMotif className="h-full w-full" thickness={22} gap={6} />
              </div>

              {/* mock editor window */}
              <div className="relative mx-auto mt-6 w-full max-w-[420px] rotate-[-2deg] rounded-[26px] border border-line bg-white p-3 shadow-lift transition-transform duration-500 hover:rotate-0">
                <div className="flex items-center justify-between px-2 pb-2.5 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-pink" />
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-yellow" />
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-green" />
                  </div>
                  <span className="text-[11px] font-bold text-ink-soft">{t('未命名作品 · 7 / 7')}</span>
                  <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[10px] font-semibold text-muted">{t('编辑中')}</span>
                </div>
                <div className="relative aspect-[4/3] overflow-hidden rounded-[18px] border border-line bg-white">
                  <div className="absolute inset-0 grid-paper opacity-60" />
                  <div className="absolute inset-5">
                    <Silhouette pieces={LEVELS.find((l) => l.id === 'arc-11')?.solution ?? catLevel.solution} mode="color" padding={8} strokeWidth={1.8} />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-1.5">
                    {['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4'].map((c) => (
                      <span
                        key={c}
                        className="h-4 w-4 rounded-full border-2 border-white shadow-sm"
                        style={{
                          backgroundColor: c,
                        }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-paper-deep text-ink-soft">
                      <RotateCw size={12} />
                    </span>
                    <span className="rounded-full bg-ink px-3 py-1.5 text-[10px] font-bold text-white">{t('导出 PNG')}</span>
                  </div>
                </div>
              </div>

              <div className="absolute bottom-6 left-5 flex rotate-[3deg] items-center gap-2 rounded-2xl border border-line bg-white px-3.5 py-2.5 shadow-lift sm:left-8">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-green/15 text-brand-green">
                  <Check size={14} strokeWidth={3} />
                </span>
                <div>
                  <div className="text-[10px] font-semibold text-muted">{t('已生成剪影')}</div>
                  <div className="text-[12px] font-extrabold text-ink">{t('可以发布挑战了')}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Classroom */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page mt-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="eyebrow">
              <span className="h-2 w-2 rounded-full bg-brand-yellow" /> Learn
            </span>
            <h2 className="mt-3 text-[32px] font-extrabold tracking-[-0.03em] text-ink sm:text-[40px]">{t('七巧板，也是一堂几何课。')}</h2>
          </div>
          <Link to="/learn" className="link-underline self-start text-[14px] sm:self-auto">
            {t('进入七巧课堂')} <ArrowUpRight size={15} />
          </Link>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            {
              to: '/learn#history',
              no: 'A',
              title: t('从燕几图到七巧板'),
              text: t('一张宋代宴席几案，如何演变成风靡世界的七块板？'),
              color: '#5B8DEF',
              tint: '#EAF0FD',
              icon: <BookOpen size={20} />,
            },
            {
              to: '/learn#pieces',
              no: 'B',
              title: t('七块板的面积秘密'),
              text: t('大三角、中三角、小三角之间，藏着 4 : 2 : 1 的简单比例。'),
              color: '#5DBB80',
              tint: '#E8F5EC',
              icon: <Shapes size={20} />,
            },
            {
              to: '/learn#transform',
              no: 'C',
              title: t('旋转与翻转的魔法'),
              text: t('亲手转动 45°，看平行四边形翻转后如何改变方向。'),
              color: '#EF8FB4',
              tint: '#FDEDF3',
              icon: <RotateCw size={20} />,
            },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group flex flex-col justify-between rounded-[28px] border border-line bg-white p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-lift"
            >
              <div className="flex items-center justify-between">
                <span
                  className="flex h-11 w-11 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: item.tint,
                    color: item.color,
                  }}
                >
                  {item.icon}
                </span>
                <span className="text-[13px] font-extrabold text-muted">{item.no}</span>
              </div>
              <div className="mt-8">
                <h3 className="text-[19px] font-extrabold tracking-[-0.02em] text-ink">{item.title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{item.text}</p>
                <span
                  className="mt-4 inline-flex items-center gap-1 text-[13px] font-bold"
                  style={{
                    color: item.color,
                  }}
                >
                  {t('去课堂看看')} <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Final CTA */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page mt-20">
        <div className="relative overflow-hidden rounded-[40px] bg-ink px-6 py-12 text-center text-white sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 opacity-25">
            <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={6} />
          </div>
          <div className="pointer-events-none absolute -bottom-28 -right-20 h-80 w-80 opacity-20">
            <RingMotif className="h-full w-full animate-spin-slow" thickness={18} gap={8} />
          </div>
          <div className="relative mx-auto max-w-2xl">
            <RingDots className="inline-flex gap-1.5" />
            <h2 className="mt-5 text-[34px] font-extrabold leading-[1.12] tracking-[-0.035em] sm:text-[48px]">
              {t('七块板已经准备好了。')} <br />
              {t('接下来，看你的。')}{' '}
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-[15.5px] leading-relaxed text-white/60">
              {completedCount > 0
                ? t('你已经完成了 {p0} 道谜题。下一块图形，也许就是你自己创造的那一个。', {
                    p0: completedCount,
                  })
                : t('不用注册，不用下载。选一道喜欢的剪影，现在就开始拼。')}
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/play" className="btn btn-lg bg-white text-ink hover:bg-white/90">
                <Play size={17} fill="currentColor" /> {t('开始挑战')}{' '}
              </Link>
              <Link to="/create" className="btn btn-lg border-white/20 bg-white/5 text-white hover:bg-white/10">
                <Pencil size={17} /> {t('自由创作')}{' '}
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-white/45">
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} /> {t('无需注册')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} /> {t('本地保存进度')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={13} /> {t('支持触屏操作')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Heart size={13} /> {t('全年龄友好')}
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
