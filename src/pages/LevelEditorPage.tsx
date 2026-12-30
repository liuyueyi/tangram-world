/**
 * 关卡编辑页（/editor）
 *
 * 与创作工坊同款的自由画布：直接拖动、45° 旋转、翻转七块板来调整关卡剪影，
 * 并在右侧面板修改标题、描述与难度。保存后立即同步到服务端，对所有访客生效；
 * 本地开发还会写回 src/data/level-overrides.json，静态托管可导出 JSON 后重新构建。
 *
 * 访问限制：本地开发环境，或白名单账号（见 src/data/editorAccess.ts）。
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  Download,
  FlipHorizontal2,
  Grid3X3,
  Hand,
  Info,
  LayoutList,
  Lock,
  Minus,
  MousePointer2,
  Palette,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  TriangleAlert,
  Undo2,
  Upload,
} from 'lucide-react'
import { t } from '../i18n'
import { Link, useSearchParams } from '../i18n/router'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { Modal } from '../components/Modal'
import { RotationRing } from '../components/game/RotationRing'
import { Silhouette } from '../components/Silhouette'
import { CHAPTERS, LEVELS as RAW_LEVELS } from '../data/levels.generated'
import { LEVEL_EDITOR_EMAILS, useEditorAccess } from '../data/editorAccess'
import {
  clearAllOverrides,
  diffDraft,
  exportLocalOverridesText,
  getLocalOverrides,
  getOverrideSource,
  importOverrides,
  sameSolution,
  saveOverride,
  syncOverridesToServer,
  useOverrides,
  loadRemoteOverrides,
  getRemoteOverrides,
  type LevelOverride,
  type OverrideMap,
  type OverrideSource,
} from '../data/levelOverrides'
import { useAuthStore } from '../store/useAuthStore'
import {
  boundsOfPieces,
  getOverlapInfo,
  getTargetSilhouette,
  multiPolygonArea,
  multiPolygonToPath,
  pointsToSvg,
  unionPieces,
  validatePiecesAgainstTarget,
} from '../engine/geometry'
import { PIECE_COLORS, PIECE_DEFS } from '../engine/pieces'
import { CANVAS, type TangramLevel } from '../engine/types'
import { toPlacements, toStates, useWorkspaceBoard } from '../hooks/useWorkspaceBoard'
import { cn, difficultyLabel } from '../utils/format'

const EDITOR_LEVEL_KEY = 'tangram-world-editor-level'
const DIFFICULTIES: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5]
const COLOR_OPTIONS = ['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4', '#7EA9F6', '#20242E']

interface Notice {
  text: string
  tone?: 'ok' | 'warn'
}

function pickInitialLevel(param: string | null): string {
  if (param && RAW_LEVELS.some((l) => l.id === param)) return param
  try {
    const saved = localStorage.getItem(EDITOR_LEVEL_KEY)
    if (saved && RAW_LEVELS.some((l) => l.id === saved)) return saved
  } catch {
    // ignore
  }
  return RAW_LEVELS.find((l) => l.id === 'sym-01')?.id ?? RAW_LEVELS[0]?.id ?? ''
}

function effectiveDraft(level: TangramLevel, ov?: LevelOverride) {
  return {
    title: ov?.title ?? level.title,
    description: ov?.description ?? level.description,
    difficulty: (ov?.difficulty ?? level.difficulty) as 1 | 2 | 3 | 4 | 5,
    solution: (ov?.solution ?? level.solution).map((p) => ({ ...p })),
  }
}

/* -------------------------------------------------------------------------- */
/* 权限门                                                                      */
/* -------------------------------------------------------------------------- */

export function LevelEditorPage() {
  const access = useEditorAccess()
  const user = useAuthStore((s) => s.user)
  const openLoginModal = useAuthStore((s) => s.openLoginModal)

  if (!access.ready) {
    return (
      <div className="container-page flex min-h-[56vh] flex-col items-center justify-center gap-3 py-20 text-center">
        <h1 className="display text-[26px] text-ink sm:text-[30px]">{t('关卡编辑')}</h1>
        <div className="flex items-center gap-3 rounded-full border border-line bg-white px-5 py-3 text-[13px] font-semibold text-ink-soft shadow-soft">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
          {t('正在确认编辑权限…')}
        </div>
      </div>
    )
  }

  if (!access.allowed) {
    return (
      <div className="container-page flex min-h-[60vh] items-center justify-center py-16">
        <div className="card w-full max-w-md p-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-orange/12 text-brand-orange">
            <Lock size={24} />
          </span>
          <h1 className="mt-4 text-[22px] font-extrabold tracking-[-0.02em] text-ink">{t('关卡编辑仅对指定账号开放')}</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{t('请使用以下账号之一登录后进入关卡编辑：')}</p>
          <ul className="mt-3 space-y-1.5">
            {LEVEL_EDITOR_EMAILS.map((email) => (
              <li key={email} className="rounded-full bg-paper px-3 py-1.5 text-[13px] font-semibold text-ink-soft">
                {email}
              </li>
            ))}
          </ul>
          {user?.email && (
            <p className="mt-4 rounded-2xl bg-brand-orange/8 px-3 py-2 text-[12.5px] font-semibold text-brand-orange">
              {t('当前登录：{p0}，暂无编辑权限', { p0: user.email })}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <button type="button" className="btn btn-primary" onClick={() => openLoginModal('/editor')}>
              {user ? t('切换账号') : t('登录')}
            </button>
            <Link to="/" className="btn btn-outline">
              {t('回到首页')}
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return <LevelEditorWorkspaceShell />
}

/* -------------------------------------------------------------------------- */
/* 外壳：关卡选择、导入导出、提示                                              */
/* -------------------------------------------------------------------------- */

function LevelEditorWorkspaceShell() {
  const overrides = useOverrides()
  /**
   * 最近一次与「服务端」对齐的覆盖表。服务端合并保存时，用它来区分
   * 「本编辑器这次改的 / 恢复默认的」与「其他账号在服务端新发布的」，避免误覆盖。
   */
  const remoteBaseRef = useRef<OverrideMap | null>(null)
  useEffect(() => {
    let alive = true
    void loadRemoteOverrides().then(() => {
      if (alive && remoteBaseRef.current === null) remoteBaseRef.current = { ...getRemoteOverrides() }
    })
    return () => {
      alive = false
    }
  }, [])
  const [params, setParams] = useSearchParams()
  const levelParam = params.get('level')
  const [selectedId, setSelectedId] = useState(() => pickInitialLevel(levelParam))
  const [reloadToken, setReloadToken] = useState(0)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [toast, setToast] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const toastTimer = useRef<number | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const showToast = (text: string, tone: 'ok' | 'warn' = 'ok') => {
    setToast({ text, tone })
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3600)
  }

  useEffect(() => {
    if (levelParam && levelParam !== selectedId && RAW_LEVELS.some((l) => l.id === levelParam)) {
      setSelectedId(levelParam)
      setReloadToken((v) => v + 1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelParam])

  const selectLevel = (id: string) => {
    setSelectedId(id)
    setReloadToken((v) => v + 1)
    setParams({ level: id }, { replace: true })
    try {
      localStorage.setItem(EDITOR_LEVEL_KEY, id)
    } catch {
      // ignore
    }
    setPickerOpen(false)
  }

  const level = RAW_LEVELS.find((l) => l.id === selectedId) ?? RAW_LEVELS[0]
  const override = level ? overrides[level.id] : undefined
  const source = level ? getOverrideSource(level.id) : null

  /** 把当前浏览器里的全部本地修改同步到服务端（所有访客立即生效）；返回给编辑页展示的提示。 */
  const syncLocal = async (base: OverrideMap | null): Promise<{ ok: boolean; text: string; tone: 'ok' | 'warn' }> => {
    setBusy(true)
    try {
      const res = await syncOverridesToServer(getLocalOverrides(), base ?? remoteBaseRef.current ?? {})
      if (res.ok) {
        remoteBaseRef.current = res.overrides ?? {}
        return {
          ok: true,
          tone: 'ok',
          text: t('已同步到服务端，所有访客立即看到新剪影'),
        }
      }
      if (res.denied) {
        return { ok: false, tone: 'warn', text: `${t('已保存在当前浏览器；服务端未同步：')}${res.error ?? t('请先登录')}` }
      }
      if (res.unavailable) {
        return { ok: false, tone: 'warn', text: t('已保存在当前浏览器（当前站点为静态托管，导出 JSON 写回仓库后永久生效）') }
      }
      return { ok: false, tone: 'warn', text: `${t('已保存在当前浏览器；服务端同步失败：')}${res.error ?? ''}` }
    } finally {
      setBusy(false)
    }
  }

  const handleSync = async () => {
    const before = JSON.stringify(getLocalOverrides())
    const res = await syncLocal(remoteBaseRef.current)
    showToast(res.text, res.tone)
    // 服务端已同步的修改已从本地缓存中移除，重新挂载以读取服务端状态
    if (res.ok) {
      if (JSON.stringify(getLocalOverrides()) !== before) setReloadToken((v) => v + 1)
    } else {
      setReloadToken((v) => v + 1)
    }
  }

  const handleExport = () => {
    const blob = new Blob([exportLocalOverridesText()], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'level-overrides.json'
    a.click()
    URL.revokeObjectURL(url)
    showToast(t('已导出 level-overrides.json（仅包含本地修改；覆盖到 src/data/level-overrides.json 并重新构建可做进静态页）'))
  }

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return
    const text = await file.text()
    const res = importOverrides(text)
    if (res.ok) {
      showToast(t('已导入 {p0} 个关卡的覆盖', { p0: res.count }))
      setReloadToken((v) => v + 1)
    } else {
      showToast(`${t('导入失败：')}${res.error ?? ''}`, 'warn')
    }
  }

  const handleClearAll = async () => {
    const base = { ...(remoteBaseRef.current ?? {}) }
    clearAllOverrides()
    setReloadToken((v) => v + 1)
    const res = await syncLocal(base)
    showToast(res.text, res.tone)
  }

  return (
    <>
      {level && (
        <LevelWorkspace
          key={`${level.id}:${reloadToken}`}
          level={level}
          override={override}
          hasOverride={Boolean(override)}
          source={source}
          onSynced={syncLocal}
          onPickLevel={() => setPickerOpen(true)}
          onExport={handleExport}
          onImportClick={() => fileRef.current?.click()}
          onReload={() => setReloadToken((v) => v + 1)}
          onSyncNow={handleSync}
          showToast={showToast}
        />
      )}

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          void handleImportFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      <LevelPickerModal
        open={pickerOpen}
        selectedId={selectedId}
        overrides={overrides}
        onClose={() => setPickerOpen(false)}
        onSelect={selectLevel}
        onClearAll={handleClearAll}
        onExport={handleExport}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.text}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            className="fixed bottom-6 left-1/2 z-[120] flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lift"
          >
            {toast.tone === 'warn' ? <TriangleAlert size={14} className="shrink-0 text-brand-yellow" /> : <Check size={14} className="shrink-0 text-brand-green" />}
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
      {busy && (
        <div className="fixed bottom-6 right-6 z-[120] flex items-center gap-2 rounded-full border border-line bg-white px-4 py-2 text-[12px] font-semibold text-ink-soft shadow-soft">
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-ink/20 border-t-ink" />
          {t('正在同步到服务端…')}
        </div>
      )}
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* 单关工作台（创作工坊式画布）                                                */
/* -------------------------------------------------------------------------- */

function LevelWorkspace({
  level,
  override,
  hasOverride,
  source,
  onPickLevel,
  onExport,
  onImportClick,
  onReload,
  onSynced,
  onSyncNow,
  showToast,
}: {
  level: TangramLevel
  override?: LevelOverride
  hasOverride: boolean
  source: OverrideSource | null
  onPickLevel: () => void
  onExport: () => void
  onImportClick: () => void
  onReload: () => void
  /** 本地保存完成后同步到服务端（base 传 null 表示使用外壳里记录的服务端基准） */
  onSynced: (base: OverrideMap | null) => Promise<{ ok: boolean; text: string; tone: 'ok' | 'warn' }>
  /** 手动把待同步的本地修改发布到服务端 */
  onSyncNow: () => Promise<void>
  showToast: (text: string, tone?: 'ok' | 'warn') => void
}) {
  const initial = useMemo(() => effectiveDraft(level, override), [level, override])
  const board = useWorkspaceBoard(toStates(initial.solution))
  const {
    pieces,
    past,
    future,
    undo,
    redo,
    selectedPiece,
    selectedId,
    tool,
    setTool,
    showGrid,
    setShowGrid,
    previewMode,
    setPreviewMode,
    zoom,
    changeZoom,
    resetView,
    view,
    guides,
    dragId,
    svgRef,
    handlePiecePointerDown,
    handleBackgroundPointerDown,
    handlePointerMove,
    handlePointerUp,
    applyRotation,
    applyFlip,
    applyColor,
    setPiecePosition,
    handleRingRotateStart,
    handleRingRotatePreview,
    handleRingRotateCommit,
    handleRingRotateCancel,
    sortedPieces,
    overlapInfo,
    silhouettePath,
    bbox,
  } = board

  const [title, setTitle] = useState(initial.title)
  const [description, setDescription] = useState(initial.description)
  const [difficulty, setDifficulty] = useState<1 | 2 | 3 | 4 | 5>(initial.difficulty)
  const [saved, setSaved] = useState(initial)
  const [showGhost, setShowGhost] = useState(false)
  const [clearArmed, setClearArmed] = useState(false)

  const currentPieces = useMemo(() => toPlacements(pieces), [pieces])
  const ghostPath = useMemo(() => multiPolygonToPath(unionPieces(level.solution)), [level.solution])

  const stats = useMemo(() => {
    const target = getTargetSilhouette(currentPieces)
    const result = validatePiecesAgainstTarget(currentPieces, target)
    const bounds = boundsOfPieces(currentPieces)
    const overlap = getOverlapInfo(currentPieces).total
    const area = multiPolygonArea(target)
    const inZone =
      bounds.minX >= 1 &&
      bounds.maxX <= CANVAS.width - 1 &&
      bounds.minY >= 0.25 &&
      bounds.maxY <= CANVAS.trayTop - 0.2
    return { result, bounds, overlap, area, inZone }
  }, [currentPieces])

  const dirty =
    title !== saved.title ||
    description !== saved.description ||
    difficulty !== saved.difficulty ||
    !sameSolution(currentPieces, saved.solution)

  const chapter = CHAPTERS.find((c) => c.id === level.chapterId)

  /**
   * 保存：先写入本地（当前浏览器立即生效），再同步到服务端（所有访客立即生效）。
   * base 是拿到的「服务端当前状态」：保存前已读取过服务端，这里直接用最新的覆盖表即可。
   */
  const persistAndSync = async (next: LevelOverride | null) => {
    saveOverride(level.id, next)
    const res = await onSynced(null)
    showToast(res.text, res.tone)
  }

  const handleSave = async () => {
    // 与默认内容一致的字段不写覆盖；参考解以本次提交的拼块为准（同一编辑会话内的修改不会因为「和默认相同」被误删）
    const ov = diffDraft(level, { title, description, difficulty, solution: currentPieces }) ?? {}
    if (ov.solution) ov.solution = ov.solution.map((p) => ({ ...p }))
    const nextOverride: LevelOverride | null = Object.keys(ov).length ? ov : null
    const nextTitle = nextOverride?.title ?? level.title
    const nextDescription = nextOverride?.description ?? level.description
    setTitle(nextTitle)
    setDescription(nextDescription)
    setSaved({ title: nextTitle, description: nextDescription, difficulty: nextOverride?.difficulty ?? level.difficulty, solution: currentPieces })
    await persistAndSync(nextOverride)
  }

  /** 恢复默认：一次点击把本关的标题/描述/难度/参考解全部还原为初始数据，并同步到服务端。 */
  const handleRestoreDefault = async () => {
    if (!hasOverride) return
    saveOverride(level.id, null)
    const res = await onSynced(null)
    showToast(res.text, res.tone)
    onReload()
  }

  /** 右侧面板的「恢复这一关默认」：二次确认后只清除本关覆盖，不影响其他关卡。 */
  const handleClearAllHere = async () => {
    if (!hasOverride) return
    if (!clearArmed) {
      setClearArmed(true)
      window.setTimeout(() => setClearArmed(false), 4000)
      return
    }
    setClearArmed(false)
    await handleRestoreDefault()
  }

  const cursorClass = previewMode === 'silhouette' ? 'cursor-pointer' : dragId ? 'cursor-grabbing' : zoom > 1 ? 'cursor-grab' : 'cursor-default'
  const toolLabel =
    previewMode === 'silhouette'
      ? t('剪影预览 · 点击任意处返回编辑')
      : tool === 'select'
        ? t('选择工具 · 拖动拼块，靠近拼块自动吸附')
        : tool === 'rotate'
          ? t('旋转工具 · 点击拼块顺时针旋转 45°')
          : t('翻转工具 · 点击拼块水平翻转')

  return (
    <div className="container-page pb-20 pt-6 sm:pt-8">
      <Breadcrumbs className="mb-4" items={[{ name: t('首页'), to: '/' }, { name: t('关卡编辑') }]} />

      {/* 页面标题 */}
      <header className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <span className="eyebrow">
            <span className="h-2 w-2 rounded-full bg-brand-purple" /> {t('LEVEL EDITOR · 关卡编辑')}
          </span>
          <h1 className="display mt-2 text-[28px] text-ink sm:text-[34px]">{t('像创作一样，直接改这一关。')}</h1>
        </div>
        <p className="max-w-md text-[13.5px] leading-relaxed text-muted">
          {t('在画布上拖动、旋转、翻转七块板调整这一关的剪影，并修改标题、描述与难度；保存后立即生效，所有访客都能看到新剪影。')}
        </p>
      </header>

      {/* 顶栏：关卡标题 + 操作 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-[220px] flex-1 items-center gap-3">
          <button type="button" onClick={onPickLevel} className="btn-icon" aria-label={t('切换关卡')} title={t('切换关卡')}>
            <LayoutList size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
              <span className="h-2 w-2 rounded-full bg-brand-purple" /> {level.id}
              <span className="text-muted/50">·</span>
              <span className="font-medium normal-case tracking-normal">{chapter?.title ?? level.chapterId}</span>
              <span className="text-muted/50">·</span>
              <span className="font-medium normal-case tracking-normal">#{level.index}</span>
              {source === 'remote' && <span className="rounded-full bg-brand-green/12 px-2 py-0.5 text-[10px] font-bold text-brand-green">{t('已发布 · 所有访客生效')}</span>}
              {source === 'local' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-orange/12 px-2 py-0.5 text-[10px] font-bold text-brand-orange">
                  {t('仅本地 · 待同步')}
                  <button
                    type="button"
                    onClick={() => void onSyncNow()}
                    className="rounded-full bg-brand-orange px-1.5 py-0.5 text-[9px] font-bold text-white hover:opacity-90"
                  >
                    {t('同步到服务端')}
                  </button>
                </span>
              )}
              {source === 'static' && <span className="rounded-full bg-brand-green/12 px-2 py-0.5 text-[10px] font-bold text-brand-green">{t('已写入静态数据')}</span>}
              {dirty && <span className="rounded-full bg-brand-orange/12 px-2 py-0.5 text-[10px] font-bold text-brand-orange">{t('有未保存的修改')}</span>}
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={40}
              placeholder={t('关卡标题')}
              aria-label={t('标题')}
              className="mt-1 w-full max-w-md truncate rounded-lg border border-transparent bg-transparent px-0 py-0.5 text-[24px] font-extrabold tracking-[-0.03em] text-ink transition-colors placeholder:text-muted/50 hover:border-line focus:border-line focus:bg-white focus:px-2 sm:text-[28px]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={onPickLevel} className="btn btn-outline btn-sm">
            <LayoutList size={14} /> {t('切换关卡')}
          </button>
          <button type="button" onClick={onImportClick} className="btn btn-outline btn-sm">
            <Upload size={14} /> {t('导入 JSON')}
          </button>
          <button type="button" onClick={onExport} className="btn btn-outline btn-sm">
            <Download size={14} /> {t('导出 JSON')}
          </button>
          <button type="button" onClick={handleRestoreDefault} disabled={!hasOverride} className="btn btn-outline btn-sm">
            <RotateCcw size={14} /> {t('恢复默认')}
          </button>
          <button type="button" onClick={handleSave} disabled={!dirty} className="btn btn-primary btn-sm">
            <Save size={15} /> {t('保存修改')}
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[64px_minmax(0,1fr)_320px] lg:items-start">
        {/* 左侧工具栏 */}
        <aside className="flex items-center gap-1.5 overflow-x-auto rounded-[22px] border border-line bg-white p-2 shadow-soft lg:sticky lg:top-24 lg:flex-col lg:overflow-visible">
          <ToolbarButton icon={<MousePointer2 size={18} />} label={t('选择')} hint="V" active={tool === 'select'} onClick={() => setTool('select')} />
          <ToolbarButton icon={<RotateCw size={18} />} label={t('旋转')} hint={t('点击拼块')} active={tool === 'rotate'} onClick={() => setTool('rotate')} />
          <ToolbarButton icon={<FlipHorizontal2 size={18} />} label={t('翻转')} hint={t('点击拼块')} active={tool === 'flip'} onClick={() => setTool('flip')} />
          <span className="mx-0.5 h-7 w-px shrink-0 bg-line lg:mx-0 lg:my-1 lg:h-px lg:w-full" />
          <ToolbarButton icon={<Grid3X3 size={18} />} label={t('网格')} hint="G" active={showGrid} onClick={() => setShowGrid((v) => !v)} />
          <span className="mx-0.5 h-7 w-px shrink-0 bg-line lg:mx-0 lg:my-1 lg:h-px lg:w-full" />
          <ToolbarButton icon={<Undo2 size={18} />} label={t('撤销')} hint="Ctrl+Z" disabled={!past.length} onClick={undo} />
          <ToolbarButton icon={<Redo2 size={18} />} label={t('重做')} hint="Ctrl+Shift+Z" disabled={!future.length} onClick={redo} />
        </aside>

        {/* 画布 */}
        <section className="min-w-0">
          <div className="card overflow-hidden p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-3 pt-1 sm:px-2">
              <div className="flex items-center gap-2.5">
                <h2 className="text-[15px] font-bold text-ink">{t('关卡画布')}</h2>
                <span className="chip bg-paper-deep text-[11px]">{t('七块板 · 全部可用 7 / 7')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {overlapInfo.total > 0.004 && <span className="chip bg-brand-orange/12 text-[11px] text-brand-orange">{t('拼块有重叠')}</span>}
                <span className={cn('chip text-[11px]', stats.result.valid ? 'bg-brand-green/12 text-brand-green' : 'bg-brand-orange/12 text-brand-orange')}>
                  {stats.result.valid ? t('可拼（七块板严丝合缝）') : t('校验未通过')}
                </span>
                {previewMode === 'silhouette' && (
                  <span className="chip bg-ink text-[11px] text-white">
                    <Sparkles size={12} /> {t('剪影预览')}
                  </span>
                )}
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[22px] border border-line bg-white shadow-canvas">
              <svg
                ref={svgRef}
                viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
                className={cn('block aspect-[3/2] h-auto w-full touch-none select-none', cursorClass)}
                role="application"
                aria-label={t('关卡编辑画布')}
                onPointerDown={handleBackgroundPointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <defs>
                  <pattern id="ed-dots" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
                    <circle cx="0.25" cy="0.25" r="0.032" fill="#20242E" opacity="0.16" />
                  </pattern>
                  <filter id="ed-shadow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="0.12" stdDeviation="0.14" floodColor="#20242E" floodOpacity="0.2" />
                  </filter>
                </defs>

                <rect x="0" y="0" width={CANVAS.width} height={CANVAS.height} fill="#FFFFFF" data-bg="true" />
                {showGrid && <rect x="0" y="0" width={CANVAS.width} height={CANVAS.height} fill="url(#ed-dots)" pointerEvents="none" />}

                {/* 对照：原始剪影（默认解） */}
                {showGhost && previewMode === 'edit' && <path d={ghostPath} fill="#E9E6DF" fillRule="evenodd" pointerEvents="none" />}

                {/* 中心标记 */}
                {previewMode === 'edit' && (
                  <g pointerEvents="none" opacity="0.5">
                    <line x1={CANVAS.width / 2} y1="0.6" x2={CANVAS.width / 2} y2="1.1" stroke="#C9C5BC" strokeWidth="0.04" />
                    <line x1={CANVAS.width / 2} y1={CANVAS.height - 1.1} x2={CANVAS.width / 2} y2={CANVAS.height - 0.6} stroke="#C9C5BC" strokeWidth="0.04" />
                    <line x1="0.6" y1={CANVAS.height / 2} x2="1.1" y2={CANVAS.height / 2} stroke="#C9C5BC" strokeWidth="0.04" />
                    <line x1={CANVAS.width - 1.1} y1={CANVAS.height / 2} x2={CANVAS.width - 0.6} y2={CANVAS.height / 2} stroke="#C9C5BC" strokeWidth="0.04" />
                  </g>
                )}

                {/* 吸附参考线 */}
                {guides && previewMode === 'edit' && (
                  <g pointerEvents="none">
                    {guides.vertical !== undefined && (
                      <line
                        x1={guides.vertical}
                        y1="0.2"
                        x2={guides.vertical}
                        y2={CANVAS.height - 0.2}
                        stroke="#B18CE8"
                        strokeWidth="0.035"
                        strokeDasharray="0.14 0.16"
                        opacity="0.65"
                      />
                    )}
                    {guides.horizontal !== undefined && (
                      <line
                        x1="0.2"
                        y1={guides.horizontal}
                        x2={CANVAS.width - 0.2}
                        y2={guides.horizontal}
                        stroke="#B18CE8"
                        strokeWidth="0.035"
                        strokeDasharray="0.14 0.16"
                        opacity="0.65"
                      />
                    )}
                    {guides.segments?.map((seg, i) => (
                      <line
                        key={`ed-snap-seg-${i}`}
                        x1={seg.x1}
                        y1={seg.y1}
                        x2={seg.x2}
                        y2={seg.y2}
                        stroke="#B18CE8"
                        strokeWidth="0.1"
                        strokeLinecap="round"
                        opacity="0.85"
                      />
                    ))}
                    {guides.points?.map((pt, i) => (
                      <circle key={`ed-snap-pt-${i}`} cx={pt.x} cy={pt.y} r="0.17" fill="#B18CE8" opacity="0.9" />
                    ))}
                  </g>
                )}

                {previewMode === 'silhouette' ? (
                  <path d={silhouettePath} fill="#20242E" fillRule="evenodd" pointerEvents="none" />
                ) : (
                  sortedPieces.map((p) => {
                    const isSelected = p.id === selectedId
                    const isDragging = p.id === dragId
                    return (
                      <g
                        key={p.id}
                        data-piece={p.id}
                        transform={`translate(${p.x} ${p.y}) rotate(${p.rotation}) scale(${p.flipped ? -1 : 1} 1)`}
                        onPointerDown={(e) => handlePiecePointerDown(p.id, e)}
                        style={{
                          cursor: tool === 'rotate' ? 'alias' : tool === 'flip' ? 'pointer' : isDragging ? 'grabbing' : 'grab',
                          filter: isDragging || isSelected ? 'url(#ed-shadow)' : undefined,
                        }}
                      >
                        <polygon
                          points={pointsToSvg(PIECE_DEFS[p.type].local)}
                          fill={p.color}
                          stroke={isSelected ? '#20242E' : '#FFFFFF'}
                          strokeWidth={isSelected ? 0.095 : 0.075}
                          strokeLinejoin="round"
                        />
                        {isSelected && <circle cx="0" cy="0" r="0.16" fill="#FFFFFF" stroke="#20242E" strokeWidth="0.06" pointerEvents="none" />}
                      </g>
                    )
                  })
                )}

                {previewMode === 'edit' && tool === 'select' && selectedPiece && dragId !== selectedPiece.id && (
                  <RotationRing
                    piece={selectedPiece}
                    accent="#B18CE8"
                    viewBounds={{ minX: view.x, minY: view.y, maxX: view.x + view.w, maxY: view.y + view.h }}
                    onRotateStep={(delta) => applyRotation(selectedPiece.id, delta)}
                    onRotateStart={handleRingRotateStart}
                    onRotatePreview={handleRingRotatePreview}
                    onRotateCommit={handleRingRotateCommit}
                    onRotateCancel={handleRingRotateCancel}
                    onFlip={() => applyFlip(selectedPiece.id)}
                  />
                )}
              </svg>

              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
                <span className="chip bg-white/85 text-[11px] text-ink-soft shadow-soft backdrop-blur">
                  <span className={cn('h-1.5 w-1.5 rounded-full', previewMode === 'silhouette' ? 'bg-ink' : 'bg-brand-purple')} />
                  {toolLabel}
                </span>
              </div>

              <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full border border-line bg-white/90 p-1 shadow-soft backdrop-blur">
                <button
                  type="button"
                  onClick={() => changeZoom(zoom / 1.25)}
                  disabled={zoom <= 1}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-paper-deep disabled:opacity-30"
                  aria-label={t('缩小画布')}
                >
                  <Minus size={14} />
                </button>
                <button
                  type="button"
                  onClick={resetView}
                  className="min-w-[46px] rounded-full px-1.5 py-1 text-[11px] font-bold tabular-nums text-ink-soft transition-colors hover:bg-paper-deep"
                  title={t('适应画布')}
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => changeZoom(zoom * 1.25)}
                  disabled={zoom >= 2.6}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-paper-deep disabled:opacity-30"
                  aria-label={t('放大画布')}
                >
                  <Plus size={14} />
                </button>
              </div>

              {zoom > 1 && previewMode === 'edit' && (
                <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-[11px] font-semibold text-muted shadow-soft backdrop-blur sm:flex">
                  <Hand size={12} /> {t('拖动空白处平移画布')}
                </div>
              )}
            </div>

            {/* 底部操作栏 */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-full bg-paper-deep p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('edit')}
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-all',
                      previewMode === 'edit' ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
                    )}
                  >
                    <Palette size={14} /> {t('展示模式')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('silhouette')}
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-all',
                      previewMode === 'silhouette' ? 'bg-ink text-white shadow-sm' : 'text-ink-soft hover:text-ink',
                    )}
                  >
                    <Sparkles size={14} /> {t('剪影预览')}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGhost((v) => !v)}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors',
                    showGhost ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:border-line-strong',
                  )}
                >
                  <LayersIcon /> {t('对照原剪影')}
                </button>
              </div>

              <Link to={`/play/${level.id}`} className="btn btn-outline btn-sm">
                <Play size={14} /> {t('试玩这一关')}
              </Link>
            </div>
          </div>

          {/* 移动端信息 */}
          <div className="mt-3 flex items-center justify-between gap-2 px-2 text-xs text-muted lg:hidden">
            <span>
              {selectedPiece
                ? t('已选中：{p0} {p1}', { p0: PIECE_DEFS[selectedPiece.type].name, p1: selectedPiece.id })
                : t('点击拼块查看属性')}
            </span>
            <span>
              {t('作品尺寸')} {bbox.width.toFixed(1)} × {bbox.height.toFixed(1)}
            </span>
          </div>
        </section>

        {/* 右侧属性面板 */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          {/* 选中拼块 */}
          <div className="card p-5">
            {selectedPiece ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="h-4 w-4 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: selectedPiece.color }} />
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                        {t('当前拼块 ·')} {selectedPiece.id}
                      </div>
                      <h3 className="text-[18px] font-extrabold tracking-[-0.02em] text-ink">{PIECE_DEFS[selectedPiece.type].name}</h3>
                    </div>
                  </div>
                  <span className="chip bg-paper-deep text-[11px]">
                    {t('面积')} {PIECE_DEFS[selectedPiece.type].area}
                  </span>
                </div>
                <p className="mt-2.5 text-[12px] leading-relaxed text-muted">{PIECE_DEFS[selectedPiece.type].formula}</p>

                <div className="mt-5">
                  <div className="mb-2 text-[12px] font-bold text-ink-soft">{t('位置坐标')}</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="flex items-center gap-2 rounded-2xl border border-line bg-paper px-3 py-2">
                      <span className="text-[11px] font-bold text-muted">X</span>
                      <input
                        type="number"
                        step={0.5}
                        value={Number(selectedPiece.x.toFixed(2))}
                        onChange={(e) => setPiecePosition(selectedPiece.id, 'x', Number(e.target.value))}
                        className="w-full bg-transparent text-[13px] font-bold tabular-nums text-ink outline-none"
                        aria-label={t('X 坐标')}
                      />
                    </label>
                    <label className="flex items-center gap-2 rounded-2xl border border-line bg-paper px-3 py-2">
                      <span className="text-[11px] font-bold text-muted">Y</span>
                      <input
                        type="number"
                        step={0.5}
                        value={Number(selectedPiece.y.toFixed(2))}
                        onChange={(e) => setPiecePosition(selectedPiece.id, 'y', Number(e.target.value))}
                        className="w-full bg-transparent text-[13px] font-bold tabular-nums text-ink outline-none"
                        aria-label={t('Y 坐标')}
                      />
                    </label>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-[12px] font-bold text-ink-soft">
                    <span>{t('旋转角度')}</span>
                    <span className="tabular-nums text-ink">{selectedPiece.rotation}°</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => applyRotation(selectedPiece.id, -45)} className="btn btn-soft btn-sm">
                      <RotateCcw size={14} /> {t('左转 45°')}
                    </button>
                    <button type="button" onClick={() => applyRotation(selectedPiece.id, 45)} className="btn btn-soft btn-sm">
                      <RotateCw size={14} /> {t('右转 45°')}
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-paper px-3.5 py-2.5">
                  <div>
                    <div className="text-[12px] font-bold text-ink-soft">{t('水平翻转')}</div>
                    <div className="mt-0.5 text-[11px] text-muted">{selectedPiece.flipped ? t('已翻转（镜像状态）') : t('未翻转')}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selectedPiece.flipped}
                    aria-label={t('水平翻转')}
                    onClick={() => applyFlip(selectedPiece.id)}
                    className={cn('relative h-6 w-11 rounded-full transition-colors duration-200', selectedPiece.flipped ? 'bg-ink' : 'bg-line-strong')}
                  >
                    <span
                      className={cn(
                        'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-all duration-200',
                        selectedPiece.flipped ? 'left-[22px]' : 'left-0.5',
                      )}
                    />
                  </button>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-[12px] font-bold text-ink-soft">
                    <span>{t('拼块颜色')}</span>
                    <button
                      type="button"
                      onClick={() => applyColor(selectedPiece.id, PIECE_COLORS[selectedPiece.id])}
                      className="text-[11px] font-semibold text-muted hover:text-ink"
                    >
                      {t('恢复默认')}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {COLOR_OPTIONS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => applyColor(selectedPiece.id, color)}
                        className={cn(
                          'flex h-8 w-8 items-center justify-center rounded-full border-2 border-white shadow-sm transition-transform hover:scale-110',
                          selectedPiece.color.toLowerCase() === color.toLowerCase() && 'ring-2 ring-ink ring-offset-2',
                        )}
                        style={{ backgroundColor: color }}
                        aria-label={t('选择颜色 {p0}', { p0: color })}
                      >
                        {selectedPiece.color.toLowerCase() === color.toLowerCase() && <Check size={14} className="text-white" strokeWidth={3} />}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-purple/12 text-brand-purple">
                  <MousePointer2 size={22} />
                </span>
                <h3 className="mt-3 text-[16px] font-extrabold text-ink">{t('选择一块拼块')}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                  {t('点击画布中的任意拼块，即可拖动、旋转、翻转与改色；画布下方可切换剪影预览与对照原剪影。')}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-paper px-2 py-2.5">
                    <div className="text-[17px] font-extrabold tabular-nums text-ink">7/7</div>
                    <div className="mt-0.5 text-[10px] font-semibold text-muted">{t('拼块')}</div>
                  </div>
                  <div className="rounded-2xl bg-paper px-2 py-2.5">
                    <div className="text-[17px] font-extrabold tabular-nums text-ink">{overlapInfo.total > 0.004 ? t('有') : t('无')}</div>
                    <div className="mt-0.5 text-[10px] font-semibold text-muted">{t('重叠')}</div>
                  </div>
                  <div className="rounded-2xl bg-paper px-2 py-2.5">
                    <div className="text-[17px] font-extrabold tabular-nums text-ink">{bbox.width.toFixed(1)}</div>
                    <div className="mt-0.5 text-[10px] font-semibold text-muted">
                      {t('宽 / 高')} {bbox.height.toFixed(1)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 关卡信息 */}
          <div className="card p-5">
            <h3 className="text-[14px] font-bold text-ink">{t('关卡信息')}</h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-ink-soft" htmlFor="level-desc">
                  {t('描述')}
                </label>
                <textarea
                  id="level-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  maxLength={200}
                  className="w-full resize-none rounded-2xl border border-line-strong bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-ink transition-colors placeholder:text-muted/60 focus:border-brand-blue focus:outline-none"
                />
              </div>
              <div>
                <span className="mb-1.5 block text-[12px] font-bold text-ink-soft">{t('难度')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={cn(
                        'rounded-full border px-3 py-1.5 text-[12px] font-bold transition-colors',
                        difficulty === d ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-soft hover:border-line-strong',
                      )}
                    >
                      {d} · {difficultyLabel(d)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 校验状态 */}
            <div className="mt-4 space-y-1.5 rounded-2xl bg-paper px-3.5 py-3 text-[12px] font-semibold text-ink-soft">
              <div className="flex items-center justify-between">
                <span>{t('面积')}</span>
                <span className="tabular-nums">{stats.area.toFixed(3)} / 16</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t('重叠')}</span>
                <span className="tabular-nums">{stats.overlap.toFixed(4)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t('覆盖')}</span>
                <span className="tabular-nums">{(stats.result.coverage * 100).toFixed(1)}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span>{t('画布范围')}</span>
                <span className={stats.inZone ? 'text-brand-green' : 'text-brand-orange'}>{stats.inZone ? t('正常') : t('超出画布范围')}</span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-line bg-white p-2 text-center">
                <div className="text-[10px] font-bold text-muted">{t('当前剪影')}</div>
                <div className="mx-auto h-[92px] w-[92px]">
                  <Silhouette pieces={currentPieces} />
                </div>
              </div>
              <div className="rounded-2xl border border-line bg-white p-2 text-center">
                <div className="text-[10px] font-bold text-muted">{t('原始剪影')}</div>
                <div className="mx-auto h-[92px] w-[92px] opacity-70">
                  <Silhouette pieces={level.solution} />
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-[11px] text-muted">
              <span>
                {source === 'remote'
                  ? t('本关已发布到服务端')
                  : source === 'local'
                    ? t('本关仅保存在当前浏览器')
                    : source === 'static'
                      ? t('本关已写入静态数据')
                      : t('本关为默认内容')}
              </span>
              <button
                type="button"
                onClick={handleClearAllHere}
                disabled={!hasOverride}
                className={cn('font-semibold disabled:opacity-40', clearArmed ? 'text-brand-orange' : 'hover:text-ink')}
              >
                {clearArmed ? t('再点一次确认恢复默认') : t('恢复这一关默认')}
              </button>
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[14px] font-bold text-ink">{t('保存后如何生效')}</h3>
            <ol className="mt-2 space-y-1.5 text-[12px] leading-relaxed text-muted">
              <li>{t('1. 画布调整好后点击「保存修改」：修改会立即保存到服务端，所有访客刷新后马上看到新的剪影（本地开发还会写回 src/data/level-overrides.json）。')}</li>
              <li>{t('2. 若提示「仅本地 · 待同步」（未登录、无权限或服务端不可用），修改只在当前浏览器生效；请登录白名单账号后点「同步到服务端」。')}</li>
              <li>{t('3. 静态托管（GitHub Pages）可点「导出 JSON」下载 level-overrides.json，覆盖 src/data/level-overrides.json 后执行 npm run build 重新构建。')}</li>
            </ol>
            <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-muted">
              <Info size={13} className="mt-0.5 shrink-0" />
              {t('保存后关卡详情、章节列表、首页预览与游戏画布都会立即使用新剪影；其他设备刷新页面即可看到。')}
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* 关卡选择弹窗                                                                */
/* -------------------------------------------------------------------------- */

function LevelPickerModal({
  open,
  selectedId,
  overrides,
  onClose,
  onSelect,
  onClearAll,
  onExport,
}: {
  open: boolean
  selectedId: string
  overrides: Record<string, LevelOverride>
  onClose: () => void
  onSelect: (id: string) => void
  onClearAll: () => void
  onExport: () => void
}) {
  const [chapterFilter, setChapterFilter] = useState<string>(() => (CHAPTERS.some((c) => c.id === 'symbols') ? 'symbols' : 'all'))
  const [query, setQuery] = useState('')
  const [onlyModified, setOnlyModified] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return RAW_LEVELS.filter((l) => {
      if (chapterFilter !== 'all' && l.chapterId !== chapterFilter) return false
      if (onlyModified && !overrides[l.id]) return false
      if (!q) return true
      const title = overrides[l.id]?.title ?? l.title
      return title.toLowerCase().includes(q) || l.id.toLowerCase().includes(q)
    })
  }, [chapterFilter, query, onlyModified, overrides])

  return (
    <Modal open={open} onClose={onClose} className="max-w-2xl">
      <div className="text-left">
        <h2 className="text-[20px] font-extrabold tracking-[-0.02em] text-ink">{t('选择要编辑的关卡')}</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
          {t('共 {p0} 关，已修改 {p1} 关。', { p0: RAW_LEVELS.length, p1: Object.keys(overrides).length })}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('搜索标题或关卡 ID')}
              className="field w-full py-2 pl-9 pr-3 text-[13px]"
            />
          </div>
          <select value={chapterFilter} onChange={(e) => setChapterFilter(e.target.value)} className="field w-auto py-2 text-[13px]">
            <option value="all">{t('全部章节')}</option>
            {CHAPTERS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[12.5px] font-semibold text-ink-soft">
            <input type="checkbox" checked={onlyModified} onChange={(e) => setOnlyModified(e.target.checked)} className="h-3.5 w-3.5 accent-ink" />
            {t('只看已改')}
          </label>
        </div>

        <div className="mt-3 max-h-[48vh] space-y-1 overflow-y-auto pr-1">
          {filtered.map((l) => {
            const ov = overrides[l.id]
            const active = l.id === selectedId
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => onSelect(l.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                  active ? 'bg-ink text-white' : 'hover:bg-paper',
                )}
              >
                <span
                  className={cn(
                    'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold',
                    active ? 'bg-white/15 text-white' : 'bg-paper-deep text-ink-soft',
                  )}
                >
                  {l.index}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-[13px] font-bold', active ? 'text-white' : 'text-ink')}>{ov?.title ?? l.title}</span>
                  <span className={cn('block text-[11px]', active ? 'text-white/70' : 'text-muted')}>
                    {l.id} · {difficultyLabel(ov?.difficulty ?? l.difficulty)}
                  </span>
                </span>
                {ov && (
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                      active ? 'bg-white/20 text-white' : 'bg-brand-green/12 text-brand-green',
                    )}
                  >
                    {t('已改')}
                  </span>
                )}
              </button>
            )
          })}
          {filtered.length === 0 && <p className="px-2 py-8 text-center text-[13px] text-muted">{t('没有匹配的关卡')}</p>}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-[12px]">
          <span className="text-muted">{t('保存后立即同步到服务端，所有访客生效。')}</span>
          <span className="flex items-center gap-3">
            <button type="button" onClick={onExport} className="font-semibold text-ink-soft hover:text-ink">
              {t('导出 JSON')}
            </button>
            <button
              type="button"
              onClick={onClearAll}
              disabled={Object.keys(overrides).length === 0}
              className="inline-flex items-center gap-1 font-semibold text-muted hover:text-brand-orange disabled:opacity-40"
            >
              <Trash2 size={12} /> {t('清空所有已改关卡')}
            </button>
          </span>
        </div>
      </div>
    </Modal>
  )
}

/* -------------------------------------------------------------------------- */
/* 小组件                                                                      */
/* -------------------------------------------------------------------------- */

function LayersIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 3 8l9 5 9-5-9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </svg>
  )
}

function ToolbarButton({
  icon,
  label,
  hint,
  active,
  disabled,
  onClick,
}: {
  icon: ReactNode
  label: string
  hint?: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={hint ? `${label}（${hint}）` : label}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        'group relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-all duration-200 lg:h-12 lg:w-12',
        active ? 'bg-ink text-white shadow-soft' : 'text-ink-soft hover:bg-paper-deep hover:text-ink',
        disabled && 'cursor-not-allowed opacity-30 hover:bg-transparent hover:text-ink-soft',
      )}
    >
      {icon}
      <span className="pointer-events-none absolute left-1/2 top-full z-30 mt-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow-soft transition-opacity group-hover:opacity-100 lg:block">
        {label}
        {hint ? ` · ${hint}` : ''}
      </span>
    </button>
  )
}
