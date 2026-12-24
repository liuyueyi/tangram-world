import { t } from '../i18n'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from '../i18n/router'
import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  FlipHorizontal,
  Grid3x3,
  History,
  Layers,
  Lightbulb,
  MousePointer2,
  Pencil,
  RotateCcw,
  RotateCw,
  Ruler,
  Shapes,
  Sparkles,
  Users,
} from 'lucide-react'
import { PIECE_COLORS, PIECE_DEFS, PIECE_ORDER } from '../engine/pieces'
import { SQUARE_PLACEMENTS } from '../data/presets'
import type { PieceId, PiecePlacement, PieceType } from '../engine/types'
import { Silhouette } from '../components/Silhouette'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { RingMotif } from '../components/RingMotif'
import { FAQ_ITEMS } from '../seo/faq'
import { TEACHING_TIPS, TIMELINE, type TeachingIconKey } from '../seo/knowledge'
import { cn } from '../utils/format'
const SECTIONS = [
  {
    id: 'history',
    label: '历史',
  },
  {
    id: 'pieces',
    label: '七块板',
  },
  {
    id: 'area',
    label: '面积关系',
  },
  {
    id: 'transform',
    label: '变换实验室',
  },
  {
    id: 'classic',
    label: '经典构造',
  },
  {
    id: 'teaching',
    label: '教学建议',
  },
  {
    id: 'faq',
    label: '常见问题',
  },
] as const
const PIECE_COUNTS: Record<PieceType, number> = {
  large_triangle: 2,
  medium_triangle: 1,
  small_triangle: 2,
  square: 1,
  parallelogram: 1,
}
const PIECE_DEFS_ID_TYPE: Record<PieceId, PieceType> = {
  L1: 'large_triangle',
  L2: 'large_triangle',
  M1: 'medium_triangle',
  S1: 'small_triangle',
  S2: 'small_triangle',
  Q1: 'square',
  P1: 'parallelogram',
}
function piecePlacement(id: PieceId, x: number, y: number, rotation: number, flipped = false): PiecePlacement {
  return {
    id,
    type: PIECE_DEFS_ID_TYPE[id],
    x,
    y,
    rotation,
    flipped,
    color: PIECE_COLORS[id],
  }
}
const AREA_BAR = PIECE_ORDER.map((id) => ({
  id,
  color: PIECE_COLORS[id],
  area: PIECE_DEFS[PIECE_DEFS_ID_TYPE[id]].area,
  get label() {
    return PIECE_DEFS[PIECE_DEFS_ID_TYPE[id]].shortName
  },
}))

/* ------------------------------------------------------------------ */
/* 变换实验室                                                          */
/* ------------------------------------------------------------------ */

type LabPieceId = 'S1' | 'Q1' | 'P1'
const LAB_PIECES: {
  id: LabPieceId
  label: string
  note: string
}[] = [
  {
    id: 'S1',
    label: '小三角形',
    note: '每转 45° 就换一个朝向，转满一圈共有 8 种不同的朝向。它是轴对称图形，翻转之后和原来完全重合。',
  },
  {
    id: 'Q1',
    label: '正方形',
    note: '每转 90° 就会和自己重合，看起来只有 4 种朝向；它也是轴对称图形，翻转对它没有任何影响。',
  },
  {
    id: 'P1',
    label: '平行四边形',
    note: '旋转只有 4 种朝向，转 180° 就回到原样。但它没有对称轴——无论怎么旋转，都转不出它的镜像，必须翻转才行。',
  },
]
function TransformLab() {
  const [pieceId, setPieceId] = useState<LabPieceId>('S1')
  const [rotation, setRotation] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const meta = LAB_PIECES.find((p) => p.id === pieceId) ?? LAB_PIECES[0]
  const def = PIECE_DEFS[PIECE_DEFS_ID_TYPE[pieceId]]
  const color = PIECE_COLORS[pieceId]
  const normalized = ((rotation % 360) + 360) % 360
  const points = useMemo(() => def.local.map((p) => `${p.x},${p.y}`).join(' '), [def])
  function choose(id: LabPieceId) {
    setPieceId(id)
    setRotation(0)
    setFlipped(false)
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch">
      <div className="relative overflow-hidden rounded-[26px] border border-line bg-white shadow-canvas">
        <div className="dotted-bg absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="relative flex aspect-square w-full items-center justify-center p-5 sm:p-8">
          <svg
            viewBox="-3.5 -3.5 7 7"
            className="h-full w-full"
            role="img"
            aria-label={t('{p0}当前旋转 {p1} 度{p2}', {
              p0: t(meta.label),
              p1: normalized,
              p2: flipped ? t('，已翻转') : '',
            })}
          >
            {/* 1 单位网格 */}
            {[-3, -2, -1, 1, 2, 3].map((v) => (
              <g key={v} stroke="rgba(32,36,46,0.08)" strokeWidth="0.02">
                <line x1={v} y1={-3.5} x2={v} y2={3.5} />
                <line x1={-3.5} y1={v} x2={3.5} y2={v} />
              </g>
            ))}
            <line x1="-3.5" y1="0" x2="3.5" y2="0" stroke="rgba(32,36,46,0.16)" strokeWidth="0.03" />
            <line x1="0" y1="-3.5" x2="0" y2="3.5" stroke="rgba(32,36,46,0.16)" strokeWidth="0.03" />

            {/* 原始位置的淡淡轮廓 */}
            <polygon points={points} fill="none" stroke="rgba(32,36,46,0.18)" strokeWidth="0.04" strokeDasharray="0.16 0.14" strokeLinejoin="round" />

            {/* 当前拼块：围绕原点旋转 / 镜像 */}
            <g
              style={{
                transform: `rotate(${rotation}deg) scaleX(${flipped ? -1 : 1})`,
                transformOrigin: '0px 0px',
                transformBox: 'view-box',
                transition: 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <polygon points={points} fill={color} stroke="#ffffff" strokeWidth="0.07" strokeLinejoin="round" />
            </g>

            {/* 旋转中心 */}
            <circle cx="0" cy="0" r="0.11" fill="#20242E" />
            <circle cx="0" cy="0" r="0.26" fill="none" stroke="rgba(32,36,46,0.35)" strokeWidth="0.035" />
          </svg>

          <div className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-bold text-ink-soft shadow-soft backdrop-blur">
            {t('虚线 = 初始位置')}{' '}
          </div>
        </div>
      </div>

      <div className="flex flex-col rounded-[26px] border border-line bg-white p-6 shadow-soft sm:p-7">
        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{t('选择一块板')}</div>
        <div className="mt-3 flex flex-wrap gap-2">
          {LAB_PIECES.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => choose(p.id)}
              className={cn(
                'inline-flex h-10 items-center gap-2 rounded-full border px-4 text-[13px] font-semibold transition-all',
                pieceId === p.id ? 'border-ink bg-ink text-white shadow-soft' : 'border-line bg-white text-ink-soft hover:border-line-strong hover:text-ink',
              )}
              aria-pressed={pieceId === p.id}
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  backgroundColor: PIECE_COLORS[p.id],
                }}
              />
              {t(p.label)}
            </button>
          ))}
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-paper-deep px-4 py-3">
            <div className="text-[11px] font-semibold text-muted">{t('旋转角度')}</div>
            <div className="mt-0.5 text-[22px] font-extrabold tabular-nums tracking-[-0.02em] text-ink">{normalized}°</div>
          </div>
          <div className="rounded-2xl bg-paper-deep px-4 py-3">
            <div className="text-[11px] font-semibold text-muted">{t('是否翻转')}</div>
            <div className="mt-0.5 text-[22px] font-extrabold tracking-[-0.02em] text-ink">{flipped ? t('已翻转') : t('未翻转')}</div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setRotation((r) => r - 45)}>
            <RotateCcw size={15} /> {t('左转 45°')}{' '}
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setRotation((r) => r + 45)}>
            <RotateCw size={15} /> {t('右转 45°')}{' '}
          </button>
          <button
            type="button"
            className={cn('btn btn-sm', flipped ? 'bg-brand-blue text-white hover:bg-brand-blue/90' : 'btn-outline')}
            onClick={() => setFlipped((f) => !f)}
          >
            <FlipHorizontal size={15} /> {flipped ? t('取消翻转') : t('翻转')}
          </button>
          <button
            type="button"
            className="btn btn-soft btn-sm"
            onClick={() => {
              setRotation(0)
              setFlipped(false)
            }}
          >
            {t('重置')}{' '}
          </button>
        </div>

        <div className="mt-auto pt-6">
          <div className="flex items-start gap-3 rounded-2xl border border-line bg-paper px-4 py-4">
            <Lightbulb size={18} className="mt-0.5 shrink-0 text-brand-yellow" />
            <div>
              <p className="text-[13.5px] font-semibold leading-relaxed text-ink">{t(meta.note)}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {t('七巧板里只有两种基本变换：旋转（每次 45°）和翻转。任何拼法，都是由初始位置经过这两种变换再平移到位的。')}{' '}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 经典构造：两块小三角形                                               */
/* ------------------------------------------------------------------ */

const TWO_TRIANGLE_SHAPES: {
  id: string
  label: string
  pieces: PiecePlacement[]
  caption: string
  color: string
}[] = [
  {
    id: 'square',
    label: '正方形',
    pieces: [piecePlacement('S1', 0, 0, 0), piecePlacement('S2', 0, 0, 180)],
    caption: '两块小三角形沿斜边拼在一起，得到一个边长为 √2 的正方形，面积是 2。',
    color: '#5B8DEF',
  },
  {
    id: 'triangle',
    label: '大三角形',
    pieces: [piecePlacement('S1', 1, 0, 0), piecePlacement('S2', 0, 1, 270)],
    caption: '沿直角边拼在一起，得到一个两条直角边都是 2 的大三角形，面积还是 2。',
    color: '#EF8A4E',
  },
  {
    id: 'parallelogram',
    label: '平行四边形',
    pieces: [piecePlacement('S1', 0, 0, 0), piecePlacement('S2', 1, 1, 180)],
    caption: '把其中一块转 180° 再沿直角边拼上，就得到一个平行四边形，面积依然是 2。',
    color: '#B18CE8',
  },
]
function ClassicLab() {
  const [shapeId, setShapeId] = useState('square')
  const shape = TWO_TRIANGLE_SHAPES.find((s) => s.id === shapeId) ?? TWO_TRIANGLE_SHAPES[0]
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
      <div className="rounded-[26px] border border-line bg-white p-6 shadow-soft sm:p-7">
        <div className="flex flex-wrap gap-2">
          {TWO_TRIANGLE_SHAPES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setShapeId(s.id)}
              className={cn(
                'inline-flex h-10 items-center rounded-full border px-4 text-[13px] font-semibold transition-all',
                shapeId === s.id ? 'border-ink bg-ink text-white shadow-soft' : 'border-line bg-white text-ink-soft hover:border-line-strong hover:text-ink',
              )}
              aria-pressed={shapeId === s.id}
            >
              {t(s.label)}
            </button>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-center rounded-[22px] bg-paper-deep/60 p-4">
          <div className="h-52 w-52 sm:h-60 sm:w-60">
            <Silhouette key={shape.id} pieces={shape.pieces} mode="color" padding={18} strokeWidth={1.6} />
          </div>
        </div>

        <p className="mt-5 text-[14px] leading-relaxed text-ink-soft">{t(shape.caption)}</p>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {t('同一组拼块（2 块小三角形）可以拼出三种不同的图形，但面积始终不变——这就是「拼图不变量」。')}{' '}
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <div className="relative flex flex-1 flex-col justify-between overflow-hidden rounded-[26px] bg-ink p-6 text-white shadow-soft sm:p-7">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 opacity-25">
            <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={6} />
          </div>
          <div className="relative">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
              <Shapes size={13} className="text-brand-yellow" /> {t('经典构造')}{' '}
            </span>
            <h3 className="mt-3 text-[24px] font-extrabold tracking-[-0.03em]">{t('用全部七块板，拼回一个正方形')}</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/65">
              {t('这是七巧板最经典的构造：七块板严丝合缝，拼成一个 4×4 的正方形，面积正好是 16。所有的关卡，都是从这一个正方形「拆」出来的。')}{' '}
            </p>
          </div>
          <div className="relative mt-6 flex items-center gap-5">
            <div className="h-32 w-32 shrink-0 rounded-[20px] bg-white p-3 sm:h-36 sm:w-36">
              <Silhouette pieces={SQUARE_PLACEMENTS} mode="color" padding={4} strokeWidth={1.2} />
            </div>
            <div className="flex flex-col gap-2.5">
              <Link to="/play/geo-01" className="btn btn-sm bg-white text-ink hover:bg-white/90">
                {t('挑战第 1 关')} <ArrowRight size={14} />
              </Link>
              <Link to="/create" className="btn btn-sm border-white/20 bg-white/5 text-white hover:bg-white/10">
                <Pencil size={14} /> {t('自由拆一拆')}{' '}
              </Link>
            </div>
          </div>
        </div>

        <div className="rounded-[26px] border border-line bg-white p-6 shadow-soft">
          <h4 className="text-[15px] font-extrabold text-ink">{t('三个小结论')}</h4>
          <ul className="mt-3 space-y-2.5">
            {[
              t('所有拼块的内角只有 45°、90° 和 135° 三种。'),
              t('两块小三角形可以拼成正方形、大三角形或平行四边形。'),
              t('只要七块板都用上、不重叠、不留空，面积就一定是 16。'),
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink-soft">
                <span className="mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-brand-green/15 text-brand-green">
                  <Check size={11} strokeWidth={3} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 页面                                                                */
/* ------------------------------------------------------------------ */

const TIP_ICONS: Record<TeachingIconKey, typeof Shapes> = {
  shapes: Shapes,
  compass: Compass,
  ruler: Ruler,
}
export function LearnPage() {
  const location = useLocation()
  const [active, setActive] = useState<string>('history')

  // 从其他页面带 hash 跳转过来时，滚动到对应章节
  useEffect(() => {
    const hash = location.hash.replace('#', '')
    if (!hash) return
    const target = document.getElementById(hash)
    if (target) {
      const timer = window.setTimeout(
        () =>
          target.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          }),
        60,
      )
      setActive(hash)
      return () => window.clearTimeout(timer)
    }
  }, [location.hash, location.key])

  // 滚动时高亮当前章节
  useEffect(() => {
    const onScroll = () => {
      let current: string = SECTIONS[0].id
      for (const s of SECTIONS) {
        const el = document.getElementById(s.id)
        if (el && el.getBoundingClientRect().top <= 170) current = s.id
      }
      setActive(current)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, {
      passive: true,
    })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  function jump(id: string) {
    setActive(id)
    const el = document.getElementById(id)
    if (el)
      el.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    window.history.replaceState(null, '', `#${id}`)
  }
  return (
    <div className="pb-6">
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-28 -top-28 h-[360px] w-[360px] opacity-50">
          <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={7} />
        </div>
        <div className="container-page relative pt-10 sm:pt-14">
          <Breadcrumbs
            className="mb-5"
            items={[
              {
                name: t('首页'),
                to: '/',
              },
              {
                name: t('七巧课堂'),
              },
            ]}
          />
          <div className="max-w-2xl">
            <span className="eyebrow">
              <span className="h-2 w-2 rounded-full bg-brand-blue" /> {t('Learn · 七巧课堂')}{' '}
            </span>
            <h1 className="display mt-4 text-[42px] text-ink sm:text-[56px]">
              {t('先懂七块板，')} <br />
              {t('再拼整个世界。')}{' '}
            </h1>
            <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-soft">
              {t('七巧板不只是一个玩具。它藏着面积的比例、全等的秘密，也藏着旋转与翻转的全部规则。花五分钟读完这一页，再动手试一试。')}{' '}
            </p>
          </div>

          <div className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                value: '7',
                unit: t('块'),
                label: t('标准拼块'),
                color: '#5B8DEF',
              },
              {
                value: '5',
                unit: t('种'),
                label: t('基本形状'),
                color: '#5DBB80',
              },
              {
                value: '16',
                unit: t('单位'),
                label: t('总面积'),
                color: '#EF8A4E',
              },
              {
                value: '∞',
                unit: '',
                label: t('种拼法'),
                color: '#B18CE8',
              },
            ].map((s) => (
              <div key={s.label} className="rounded-[22px] border border-line bg-white px-5 py-4 shadow-soft">
                <div className="flex items-baseline gap-1">
                  <span
                    className="text-[28px] font-extrabold tracking-[-0.03em] tabular-nums"
                    style={{
                      color: s.color,
                    }}
                  >
                    {s.value}
                  </span>
                  <span className="text-[13px] font-bold text-muted">{s.unit}</span>
                </div>
                <div className="mt-1 text-xs font-semibold text-ink-soft">{t(s.label)}</div>
              </div>
            ))}
          </div>

          {/* 速答：定义先行的可引用段落 */}
          <div id="what" className="mt-8 scroll-mt-32 rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-orange/15 text-brand-orange">
                <Lightbulb size={16} />
              </span>
              <h2 className="text-[18px] font-extrabold tracking-[-0.02em] text-ink">{t('30 秒读懂七巧板')}</h2>
            </div>
            <p className="mt-4 max-w-3xl text-[15.5px] leading-[1.85] text-ink-soft">
              <strong className="font-bold text-ink">{t('七巧板（Tangram）')}</strong>
              {t(
                '是中国传统的平面拼图玩具，由七块板组成：两块大三角形、一块中三角形、两块小三角形、一块正方形和一块平行四边形。七块板可以严丝合缝拼成一个 4×4 的正方形，也能拼出成千上万种图形。若把最小三角形的面积记为 1，七块板的面积分别是 4、4、2、2、2、1、1，合计 16。',
              )}{' '}
            </p>
            <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  t: t('7 块板 · 5 种形状'),
                  d: t('2 块大三角形、1 块中三角形、2 块小三角形、1 块正方形、1 块平行四边形'),
                },
                {
                  t: t('4 : 2 : 1 面积比'),
                  d: t('大三角 : 中三角 : 小三角；七块合计 16 个单位面积，等于 4×4 正方形'),
                },
                {
                  t: t('45° 旋转与翻转'),
                  d: t('拼块以 45° 为单位旋转；平行四边形没有对称轴，必须翻转才能得到镜像'),
                },
                {
                  t: t('宋代起源 · 清代定型'),
                  d: t('从宋代燕几图、明代蝶翅几，到清代《七巧图》最终定型，19 世纪传入欧美'),
                },
              ].map((f) => (
                <div key={f.t} className="rounded-2xl bg-paper p-4">
                  <dt className="text-[13.5px] font-extrabold text-ink">{f.t}</dt>
                  <dd className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">{f.d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Section nav */}
      <div className="sticky top-[72px] z-30 mt-8 border-y border-line/70 bg-paper/90 backdrop-blur-xl">
        <div className="container-page no-scrollbar flex items-center gap-1.5 overflow-x-auto py-2.5">
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={(e) => {
                e.preventDefault()
                jump(s.id)
              }}
              className={cn(
                'inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition-all',
                active === s.id ? 'bg-ink text-white' : 'text-ink-soft hover:bg-white hover:text-ink',
              )}
            >
              {t(s.label)}
            </a>
          ))}
        </div>
      </div>

      {/* 01 历史 */}
      <section id="history" className="container-page scroll-mt-32 pt-14">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-blue/12 text-brand-blue">
            <History size={17} />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{t('01 · 从燕几到七巧')}</span>
        </div>
        <h2 className="display mt-4 max-w-2xl text-[32px] text-ink sm:text-[40px]">
          {t('一千年前的一顿饭，')}
          <br className="hidden sm:block" />
          {t('吃出了一套几何玩具。')}
        </h2>
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-ink-soft">
          {t('七巧板不是被「发明」出来的，而是从中国的宴席家具一步步演变而来。它的历史，也是一部把生活里的形状越拆越简的历史。')}{' '}
        </p>

        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {TIMELINE.map((item, i) => (
            <article key={item.title} className="relative flex flex-col rounded-[26px] border border-line bg-white p-6 shadow-soft">
              <div className="flex items-center justify-between">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
                  style={{
                    backgroundColor: item.tint,
                    color: item.color,
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      backgroundColor: item.color,
                    }}
                  />
                  {item.era}
                </span>
                <span className="text-[28px] font-extrabold tabular-nums leading-none text-line-strong">0{i + 1}</span>
              </div>
              <h3 className="mt-4 text-[20px] font-extrabold tracking-[-0.02em] text-ink">{item.title}</h3>
              <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink-soft">{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 02 七块板 */}
      <section id="pieces" className="container-page scroll-mt-32 pt-16">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-green/15 text-brand-green">
            <Layers size={17} />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{t('02 · 七块板的组成')}</span>
        </div>
        <div className="mt-4 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <h2 className="display text-[32px] text-ink sm:text-[40px]">{t('五块三角形，一块正方形，一块平行四边形。')}</h2>
            <p className="mt-4 text-[15.5px] leading-relaxed text-ink-soft">
              {t(
                '标准七巧板一共 7 块，却只有 5 种形状：两块一样大的三角形、一块中三角形、两块一样小的小三角形、一块正方形和一块平行四边形。同样形状的拼块，大小和面积完全相同。',
              )}{' '}
            </p>
          </div>
          <div className="flex items-center gap-4 rounded-[24px] border border-line bg-white p-4 shadow-soft">
            <div className="h-24 w-24 shrink-0">
              <Silhouette pieces={SQUARE_PLACEMENTS} mode="color" padding={4} strokeWidth={1.2} />
            </div>
            <div className="pr-2">
              <div className="text-[13px] font-extrabold text-ink">{t('4 × 4 正方形')}</div>
              <div className="mt-1 text-xs leading-relaxed text-muted">
                {t('七块板刚好拼满，')}
                <br />
                {t('没有重叠也没有空隙。')}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {PIECE_ORDER.map((id) => {
            const def = PIECE_DEFS[PIECE_DEFS_ID_TYPE[id]]
            const single = piecePlacement(id, 0, 0, 0)
            return (
              <article key={id} className="flex flex-col rounded-[24px] border border-line bg-white p-4 shadow-soft">
                <div
                  className="rounded-[18px] p-2"
                  style={{
                    backgroundColor: `${PIECE_COLORS[id]}1f`,
                  }}
                >
                  <div className="mx-auto h-24 w-24">
                    <Silhouette pieces={[single]} mode="color" padding={22} strokeWidth={0} />
                  </div>
                </div>
                <div className="mt-3.5 flex items-center justify-between">
                  <h3 className="text-[15px] font-extrabold tracking-[-0.01em] text-ink">{def.shortName}</h3>
                  <span className="rounded-full bg-paper-deep px-2 py-0.5 text-[10.5px] font-bold text-muted">{id}</span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{def.formula}</p>
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs">
                  <span className="font-semibold text-ink-soft">× {PIECE_COUNTS[def.type]}</span>
                  <span
                    className="font-extrabold"
                    style={{
                      color: PIECE_COLORS[id],
                    }}
                  >
                    {t('面积')} {def.area}
                  </span>
                </div>
              </article>
            )
          })}
        </div>

        {/* 基本操作 */}
        <div className="mt-8 rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
          <div className="flex items-center gap-2.5">
            <MousePointer2 size={17} className="text-brand-blue" />
            <h3 className="text-[18px] font-extrabold tracking-[-0.02em] text-ink">{t('基本操作，只有四件事')}</h3>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: MousePointer2,
                title: t('拖动'),
                text: t('按住任意一块板，把它拖到剪影的对应位置。'),
                color: '#5B8DEF',
              },
              {
                icon: RotateCw,
                title: t('旋转 45°'),
                text: t('点击旋转按钮、按 R 键，或双击拼块，每次转 45°。'),
                color: '#EF8A4E',
              },
              {
                icon: FlipHorizontal,
                title: t('翻转'),
                text: t('按 F 键或点击翻转，让拼块沿竖直方向镜像。'),
                color: '#B18CE8',
              },
              {
                icon: Grid3x3,
                title: t('吸附'),
                text: t('靠近相邻拼块、剪影边缘或正确位置时会自动吸附对齐，轻微偏差会被自动纠正。'),
                color: '#5DBB80',
              },
            ].map((op) => (
              <div key={op.title} className="rounded-[20px] bg-paper p-4">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: `${op.color}1f`,
                    color: op.color,
                  }}
                >
                  <op.icon size={16} />
                </span>
                <h4 className="mt-3 text-[14.5px] font-extrabold text-ink">{op.title}</h4>
                <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">{op.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 03 面积与几何关系 */}
      <section id="area" className="container-page scroll-mt-32 pt-16">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-orange/15 text-brand-orange">
            <Ruler size={17} />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{t('03 · 面积与几何关系')}</span>
        </div>
        <h2 className="display mt-4 max-w-2xl text-[32px] text-ink sm:text-[40px]">{t('所有面积，都是小三角形的整数倍。')}</h2>
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-ink-soft">
          {t(
            '把最小的三角形面积记为 1，七块板的面积关系立刻变得清清楚楚：大三角形是 4，中三角形、正方形、平行四边形都是 2，小三角形是 1。加起来正好是 16。',
          )}{' '}
        </p>

        <div className="mt-8 grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
          <div className="rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
            <div className="flex items-baseline justify-between">
              <h3 className="text-[16px] font-extrabold text-ink">{t('七块板的面积占比')}</h3>
              <span className="text-xs font-semibold text-muted">{t('合计 16 个单位')}</span>
            </div>
            <div className="mt-6 flex h-16 w-full overflow-hidden rounded-2xl">
              {AREA_BAR.map((item) => (
                <div
                  key={item.id}
                  className="flex h-full flex-col items-center justify-center border-r-2 border-white last:border-r-0"
                  style={{
                    width: `${(item.area / 16) * 100}%`,
                    backgroundColor: item.color,
                  }}
                  title={t('{p0} · 面积 {p1}', {
                    p0: item.label,
                    p1: item.area,
                  })}
                >
                  <span className="text-[13px] font-extrabold text-white drop-shadow-sm">{item.id}</span>
                  <span className="text-[10.5px] font-bold text-white/85">{item.area}</span>
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {[
                {
                  big: '4 : 2 : 1',
                  label: t('大三角 : 中三角 : 小三角'),
                  color: '#5B8DEF',
                },
                {
                  big: '1 = 2 = 2 = 2',
                  label: t('小三角 = 正方形 = 平行四边形 = 中三角 ÷ 2'),
                  color: '#5DBB80',
                },
                {
                  big: '16 = 4 × 4',
                  label: t('七块合计面积 = 拼成正方形的面积'),
                  color: '#EF8A4E',
                },
              ].map((f) => (
                <div key={f.label} className="rounded-2xl bg-paper p-4">
                  <div
                    className="text-[20px] font-extrabold tabular-nums tracking-[-0.02em]"
                    style={{
                      color: f.color,
                    }}
                  >
                    {f.big}
                  </div>
                  <div className="mt-1 text-[11.5px] font-semibold leading-relaxed text-ink-soft">{f.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="rounded-[28px] border border-line bg-white p-6 shadow-soft">
              <h3 className="text-[15px] font-extrabold text-ink">{t('换个方式看：')}</h3>
              <div className="mt-4 space-y-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 shrink-0">
                    <Silhouette pieces={[piecePlacement('L1', 0, 0, 0)]} mode="color" padding={16} strokeWidth={0} />
                  </div>
                  <span className="text-[13px] font-bold text-ink-soft">{t('1 个大三角形')}</span>
                  <span className="text-muted">=</span>
                  <div className="flex items-center gap-1">
                    {['M1', 'M1'].map((id, i) => (
                      <div key={i} className="h-9 w-9">
                        <Silhouette pieces={[piecePlacement(id as PieceId, 0, 0, 0)]} mode="color" padding={14} strokeWidth={0} />
                      </div>
                    ))}
                  </div>
                  <span className="text-[13px] font-bold text-ink-soft">{t('2 个中三角形')}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 shrink-0">
                    <Silhouette pieces={[piecePlacement('M1', 0, 0, 0)]} mode="color" padding={16} strokeWidth={0} />
                  </div>
                  <span className="text-[13px] font-bold text-ink-soft">{t('1 个中三角形')}</span>
                  <span className="text-muted">=</span>
                  <div className="flex items-center gap-1">
                    {['S1', 'S2'].map((id) => (
                      <div key={id} className="h-8 w-8">
                        <Silhouette pieces={[piecePlacement(id as PieceId, 0, 0, 0)]} mode="color" padding={14} strokeWidth={0} />
                      </div>
                    ))}
                  </div>
                  <span className="text-[13px] font-bold text-ink-soft">{t('2 个小三角形')}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 shrink-0">
                    <Silhouette pieces={[piecePlacement('Q1', 0, 0, 0)]} mode="color" padding={16} strokeWidth={0} />
                  </div>
                  <span className="text-[13px] font-bold text-ink-soft">{t('正方形')}</span>
                  <span className="text-muted">=</span>
                  <div className="h-9 w-9">
                    <Silhouette pieces={[piecePlacement('P1', 0, 0, 0)]} mode="color" padding={16} strokeWidth={0} />
                  </div>
                  <span className="text-[13px] font-bold text-ink-soft">{t('平行四边形')}</span>
                  <span className="text-muted">=</span>
                  <span className="text-[13px] font-bold text-ink-soft">{t('面积都是 2')}</span>
                </div>
              </div>
            </div>
            <div className="rounded-[28px] bg-brand-yellow/18 p-6">
              <div className="flex items-start gap-3">
                <Lightbulb size={18} className="mt-0.5 shrink-0 text-brand-orange" />
                <p className="text-[13.5px] font-semibold leading-relaxed text-ink">
                  {t('因为拼图只是移动、旋转和翻转，面积永远不变。所以只要七块板都用上、不重叠、不留空，拼出来的图形面积就一定是 16。')}{' '}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 04 变换实验室 */}
      <section id="transform" className="container-page scroll-mt-32 pt-16">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-purple/15 text-brand-purple">
            <RotateCw size={17} />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{t('04 · 对称、旋转与翻转')}</span>
        </div>
        <div className="mt-4 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <h2 className="display text-[32px] text-ink sm:text-[40px]">{t('转一转，翻一翻。')}</h2>
            <p className="mt-4 text-[15.5px] leading-relaxed text-ink-soft">
              {t(
                '选一块板，亲手试试旋转与翻转。点击「右转 45°」，看它转过一个角度后的样子；点击「翻转」，看它变成自己的镜像。很多卡住的关卡，差的只是最后这一次翻转。',
              )}{' '}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 self-start rounded-full border border-line bg-white px-4 py-2 text-xs font-semibold text-ink-soft shadow-soft lg:self-auto">
            <Sparkles size={14} className="text-brand-purple" /> {t('可操作演示 · 点击按钮试试看')}{' '}
          </div>
        </div>
        <div className="mt-8">
          <TransformLab />
        </div>
      </section>

      {/* 05 经典构造 */}
      <section id="classic" className="container-page scroll-mt-32 pt-16">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-pink/15 text-brand-pink">
            <Shapes size={17} />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{t('05 · 经典构造方式')}</span>
        </div>
        <div className="mt-4 max-w-2xl">
          <h2 className="display text-[32px] text-ink sm:text-[40px]">{t('同样的拼块，不同的答案。')}</h2>
          <p className="mt-4 text-[15.5px] leading-relaxed text-ink-soft">
            {t('经典构造是七巧板的「基本句型」。从最简单的两块小三角形开始，看看同一组拼块能变出多少种图形——然后再去拼更复杂的动物、人物与建筑。')}{' '}
          </p>
        </div>
        <div className="mt-8">
          <ClassicLab />
        </div>
      </section>

      {/* 06 教学建议 */}
      <section id="teaching" className="container-page scroll-mt-32 pt-16">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-blue/12 text-brand-blue">
            <Users size={17} />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{t('06 · 给老师与家长的建议')}</span>
        </div>
        <h2 className="display mt-4 max-w-2xl text-[32px] text-ink sm:text-[40px]">{t('不同年龄，玩不同的深度。')}</h2>
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-ink-soft">
          {t('七巧板适合所有年龄，但引导方式不一样。下面是我们给三个年龄段的建议，你可以根据孩子的节奏自由调整。')}{' '}
        </p>

        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {TEACHING_TIPS.map((tip) => {
            const TipIcon = TIP_ICONS[tip.iconKey]
            return (
              <article key={tip.age} className="flex flex-col rounded-[28px] border border-line bg-white p-6 shadow-soft sm:p-7">
                <div className="flex items-center justify-between">
                  <span
                    className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12px] font-extrabold"
                    style={{
                      backgroundColor: tip.tint,
                      color: tip.color,
                    }}
                  >
                    <TipIcon size={14} /> {tip.age}
                  </span>
                  <BookOpen size={18} className="text-line-strong" />
                </div>
                <h3 className="mt-5 text-[19px] font-extrabold tracking-[-0.02em] text-ink">{tip.title}</h3>
                <ul className="mt-4 space-y-3">
                  {tip.points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-[13.5px] leading-relaxed text-ink-soft">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: tip.color,
                        }}
                      />
                      {p}
                    </li>
                  ))}
                </ul>
              </article>
            )
          })}
        </div>

        <div className="relative mt-10 overflow-hidden rounded-[32px] bg-ink p-7 text-white sm:p-10">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 opacity-25">
            <RingMotif className="h-full w-full animate-spin-slow" thickness={22} gap={6} />
          </div>
          <div className="relative flex flex-col items-start justify-between gap-7 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
                <Sparkles size={13} className="text-brand-yellow" /> {t('学完了，去试试看')}{' '}
              </span>
              <h3 className="mt-3 text-[28px] font-extrabold tracking-[-0.03em] sm:text-[34px]">{t('现在，轮到你的手了。')}</h3>
              <p className="mt-2.5 text-[14.5px] leading-relaxed text-white/65">
                {t('从最简单的「方方正正」开始闯关，或者直接走进创作工坊，把刚刚学到的旋转与翻转用起来。')}{' '}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/play" className="btn btn-lg bg-white text-ink hover:bg-white/90">
                {t('去玩七巧板')} <ArrowRight size={16} />
              </Link>
              <Link to="/create" className="btn btn-lg border-white/20 bg-white/5 text-white hover:bg-white/10">
                <Pencil size={16} /> {t('去创作工坊')}{' '}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 07 常见问题 */}
      <section id="faq" className="container-page scroll-mt-32 pt-16">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-green/15 text-brand-green">
            <Lightbulb size={17} />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">{t('07 · 常见问题')}</span>
        </div>
        <h2 className="display mt-4 max-w-2xl text-[32px] text-ink sm:text-[40px]">{t('关于七巧板，最常被问到的 8 个问题。')}</h2>
        <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-ink-soft">
          {t('每个问题都先给结论，再补细节。想快速确认一个数字或一条规则，直接在这里查就好。')}{' '}
        </p>

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          {FAQ_ITEMS.map((item) => (
            <article key={item.q} className="flex flex-col rounded-[26px] border border-line bg-white p-6 shadow-soft sm:p-7">
              <h3 className="flex items-start gap-2.5 text-[17px] font-extrabold leading-snug tracking-[-0.01em] text-ink">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-blue/12 text-[12px] font-extrabold text-brand-blue">
                  Q
                </span>
                {item.q}
              </h3>
              <p className="mt-3 text-[14px] leading-[1.85] text-ink-soft">{item.a}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}
