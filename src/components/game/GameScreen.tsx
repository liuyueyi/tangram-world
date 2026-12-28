import { t } from '../../i18n'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link, useNavigate } from '../../i18n/router'
import confetti from 'canvas-confetti'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  Clock,
  Copy,
  FlipHorizontal2,
  Footprints,
  Grid3X3,
  Image as ImageIcon,
  Lightbulb,
  Lock,
  LockOpen,
  Pencil,
  Play,
  RefreshCcw,
  RotateCcw,
  RotateCw,
  Share2,
  Sparkles,
  Trophy,
  Undo2,
  Redo2,
} from 'lucide-react'
import { LEVELS, getChapterById } from '../../data/localized'
import { CHAPTER_STYLES, categoryStyle } from '../../data/styles'
import { authorLabel, categoryLabel } from '../../i18n/content'
import {
  clonePieces,
  flipPieceHorizontally,
  getPiecePolygon,
  getTargetSilhouette,
  multiPolygonToPath,
  normalizeAngleValue,
  pointsToSvg,
  unionPieces,
  validatePiecesAgainstTarget,
  type MatchResult,
} from '../../engine/geometry'
import {
  DEFAULT_GRID,
  settlePiecePosition,
  snapPiecePosition,
  type SnapGuides,
} from '../../engine/snapping'
import { PIECE_DEFS } from '../../engine/pieces'
import { CANVAS, type PieceId, type PiecePlacement, type PieceState, type TangramLevel, type WorkRecord } from '../../engine/types'
import { makeInitialPieces } from '../../data/presets'
import { useAppStore } from '../../store/useAppStore'
import { cn, dateKey, difficultyLabel, formatDateCN, formatTime, starsForHints } from '../../utils/format'
import { buildChallengeUrl, centerSharedPieces, copyText } from '../../utils/share'
import { playSound } from '../../utils/sound'
import { Modal } from '../Modal'
import { MobileBoard } from './MobileBoard'
import { RotationRing } from './RotationRing'
import { LeaderboardModal } from '../leaderboard/LeaderboardModal'
import { ScoreSubmitCard } from '../leaderboard/ScoreSubmitCard'
import { SharePosterModal } from '../SharePosterModal'
import type { PosterWork } from '../../utils/sharePoster'
import { Silhouette } from '../Silhouette'
import { Breadcrumbs, type Crumb } from '../Breadcrumbs'
import { Stars, DifficultyDots } from '../Stars'
type GameMode = 'campaign' | 'daily' | 'challenge'
interface GameScreenProps {
  mode: GameMode
  level?: TangramLevel
  work?: WorkRecord
  dailyDate?: string
  /** 顶部可见面包屑（与页面 BreadcrumbList 结构化数据一致） */
  crumbs?: Crumb[]
  /** 覆盖返回按钮的跳转目标（例如从剪影广场进入挑战时返回 /explore） */
  backTo?: string
}
const GRID = DEFAULT_GRID
interface DragState {
  id: PieceId
  offsetX: number
  offsetY: number
  startX: number
  startY: number
  before: PieceState[]
  moved: boolean
  pointerId: number
  lastX: number
  lastY: number
  /** 指针换算出的原始（未吸附）落点，用于松手时重新判定吸附 */
  lastRawX: number
  lastRawY: number
}
export function GameScreen({ mode, level, work, dailyDate, crumbs, backTo: backToOverride }: GameScreenProps) {
  const navigate = useNavigate()
  const settings = useAppStore((s) => s.settings)
  const completeLevel = useAppStore((s) => s.completeLevel)
  const recordDaily = useAppStore((s) => s.recordDaily)
  const incrementWorkPlay = useAppStore((s) => s.incrementWorkPlay)
  const dailyRecords = useAppStore((s) => s.dailyRecords)
  const isChallenge = mode === 'challenge'
  // 挑战作品统一居中到画布目标区，避免创作者贴边摆放导致体验不便
  const targetPieces = useMemo<PiecePlacement[]>(
    () => (isChallenge ? centerSharedPieces(work?.pieces ?? []) : (level?.solution ?? [])),
    [isChallenge, work, level],
  )
  const solution = targetPieces
  const targetSilhouette = useMemo(() => getTargetSilhouette(targetPieces), [targetPieces])
  const targetPath = useMemo(() => multiPolygonToPath(targetSilhouette), [targetSilhouette])
  const chapter = level ? getChapterById(level.chapterId) : undefined
  const style = isChallenge
    ? categoryStyle(work?.category ?? '创意图形')
    : (CHAPTER_STYLES[level?.chapterId ?? 'geometry'] ?? {
        color: '#5B8DEF',
        tint: '#EAF0FD',
      })
  const title = isChallenge ? (work?.title ?? t('玩家挑战')) : (level?.title ?? t('七巧挑战'))
  const description = isChallenge ? work?.description || t('挑战朋友创作的剪影，看看你能不能用七块板还原它。') : (level?.description ?? '')
  const difficulty = isChallenge ? (work?.difficulty ?? 3) : (level?.difficulty ?? 2)
  const regionHint =
    level?.regionHint ??
    t('先观察「{p0}」最上方与最宽的部分，那里通常藏着一块大三角形。', {
      p0: title,
    })
  const today = dailyDate ?? dateKey()
  const todayRecord = dailyRecords[today]
  const kicker = isChallenge
    ? t('玩家挑战 · {p0} 的作品', {
        p0: authorLabel(work?.author ?? t('七巧玩家')),
      })
    : mode === 'daily'
      ? t('每日挑战 · {p0}', {
          p0: formatDateCN(new Date()),
        })
      : t('第 {p0} 关 · {p1}', {
          p0: level?.index ?? 1,
          p1: chapter?.title ?? t('七巧闯关'),
        })
  const backTo = backToOverride || (isChallenge ? '/gallery' : mode === 'daily' ? '/daily' : `/play/${level?.chapterId ?? 'geometry'}`)
  const nextLevel = mode === 'campaign' && level ? LEVELS.find((l) => l.index === level.index + 1) : undefined
  // 每个关卡（含每日挑战）都能包装成可分享作品，复用挑战分享图弹窗；挑战模式直接用原作品
  const shareWork = useMemo<PosterWork | null>(() => {
    if (isChallenge) return work ?? null
    if (!level) return null
    return {
      title: level.title,
      author: level.author || t('七巧世界'),
      category: level.category,
      description: level.description || undefined,
      difficulty: level.difficulty,
      pieces: centerSharedPieces(level.solution),
    }
  }, [isChallenge, work, level])

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  const [pieces, setPieces] = useState<PieceState[]>(() => makeInitialPieces())
  const piecesRef = useRef(pieces)
  piecesRef.current = pieces
  const [selectedId, setSelectedId] = useState<PieceId | null>(null)
  const selectedIdRef = useRef<PieceId | null>(null)
  selectedIdRef.current = selectedId
  const [past, setPast] = useState<PieceState[][]>([])
  const [future, setFuture] = useState<PieceState[][]>([])
  const [hintLevel, setHintLevel] = useState(0)
  const [hintsUsed, setHintsUsed] = useState(0)
  const hintsUsedRef = useRef(0)
  hintsUsedRef.current = hintsUsed
  const [moves, setMoves] = useState(0)
  const movesRef = useRef(0)
  movesRef.current = moves
  const [elapsed, setElapsed] = useState(0)
  const elapsedRef = useRef(0)
  const startedRef = useRef(false)
  const startedAtRef = useRef(0)
  const [timerRunning, setTimerRunning] = useState(false)
  const [completed, setCompleted] = useState(false)
  const completedRef = useRef(false)
  const [showComplete, setShowComplete] = useState(false)
  const [resultStars, setResultStars] = useState<1 | 2 | 3>(3)
  const [match, setMatch] = useState<MatchResult | null>(null)
  const [guides, setGuides] = useState<SnapGuides | null>(null)
  const [dragId, setDragId] = useState<PieceId | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [showGrid, setShowGrid] = useState(settings.showGrid)
  const [copied, setCopied] = useState(false)
  const [posterOpen, setPosterOpen] = useState(false)
  const [leaderboardOpen, setLeaderboardOpen] = useState(false)
  const [silhouetteZoom, setSilhouetteZoom] = useState(false)
  const [isCompact, setIsCompact] = useState(false)
  const [lockedIds, setLockedIds] = useState<Set<PieceId>>(() => new Set())
  const lockedIdsRef = useRef(lockedIds)
  lockedIdsRef.current = lockedIds

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const sync = () => setIsCompact(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const lockPiece = useCallback((id: PieceId) => {
    setLockedIds((prev) => {
      if (prev.has(id)) return prev
      const next = new Set(prev)
      next.add(id)
      return next
    })
  }, [])
  const unlockPiece = useCallback((id: PieceId) => {
    setLockedIds((prev) => {
      if (!prev.has(id)) return prev
      const next = new Set(prev)
      next.delete(id)
      return next
    })
  }, [])
  const lockAllPlaced = useCallback(() => {
    const ids = piecesRef.current.filter((p) => p.y < CANVAS.trayTop).map((p) => p.id)
    if (!ids.length) return
    setLockedIds((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => next.add(id))
      return next
    })
    playSound('snap', settings.sound)
  }, [settings.sound])
  const unlockAllPieces = useCallback(() => {
    setLockedIds(new Set())
  }, [])
  const applyLivePieces = useCallback((next: PieceState[]) => {
    setPieces(next)
    piecesRef.current = next
  }, [])
  /** 对画布上的拼块做几何吸附：参考解槽位 > 拼块/轮廓对齐 > 0.5 网格兜底 */
  const computeSnap = useCallback(
    (piece: PieceState, rawX: number, rawY: number) => {
      const others = piecesRef.current.filter((p) => p.id !== piece.id && p.y < CANVAS.trayTop)
      return snapPiecePosition({
        piece: { ...piece, x: rawX, y: rawY },
        others,
        silhouette: targetSilhouette,
        solution: targetPieces,
      })
    },
    [targetPieces, targetSilhouette],
  )

  const accent = style.color
  const tint = style.tint

  // ---------------------------------------------------------------------------
  // Timer
  // ---------------------------------------------------------------------------
  const startTimer = useCallback(() => {
    if (startedRef.current) return
    startedRef.current = true
    startedAtRef.current = Date.now()
    setTimerRunning(true)
  }, [])
  useEffect(() => {
    if (!timerRunning) return
    const tick = () => {
      const next = Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000))
      elapsedRef.current = next
      setElapsed(next)
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [timerRunning])

  // ---------------------------------------------------------------------------
  // Completion
  // ---------------------------------------------------------------------------
  const finishGame = useCallback(() => {
    if (completedRef.current) return
    completedRef.current = true
    const finalTime = startedRef.current ? Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000)) : 0
    elapsedRef.current = finalTime
    setElapsed(finalTime)
    setTimerRunning(false)
    setCompleted(true)
    const stars = starsForHints(hintsUsedRef.current)
    setResultStars(stars)
    if (mode === 'campaign' && level) {
      completeLevel(level.id, {
        time: finalTime,
        moves: movesRef.current,
        hints: hintsUsedRef.current,
      })
    }
    if (mode === 'daily' && level) {
      recordDaily({
        date: today,
        levelId: level.id,
        completed: true,
        time: finalTime,
        stars,
        completedAt: Date.now(),
      })
    }
    if (mode === 'challenge' && work?.source === 'user') {
      incrementWorkPlay(work.id)
    }
    playSound('success', settings.sound)
    const colors = ['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4']
    window.setTimeout(() => {
      try {
        confetti({
          particleCount: 110,
          spread: 74,
          startVelocity: 42,
          origin: {
            y: 0.62,
          },
          colors,
          disableForReducedMotion: true,
        })
      } catch {
        // ignore
      }
    }, 120)
    window.setTimeout(() => setShowComplete(true), 700)
  }, [completeLevel, incrementWorkPlay, level, mode, recordDaily, settings.sound, today, work])
  const evaluate = useCallback(
    (nextPieces: PieceState[]) => {
      const res = validatePiecesAgainstTarget(nextPieces, targetSilhouette, {
        useAllPieces: true,
      })
      setMatch(res)
      if (res.valid) finishGame()
    },
    [finishGame, targetSilhouette],
  )
  const commit = useCallback(
    (next: PieceState[], snapshot?: PieceState[]) => {
      const before = snapshot ?? clonePieces(piecesRef.current)
      setPast((prev) => [...prev.slice(-49), before])
      setFuture([])
      setPieces(next)
      piecesRef.current = next
      setMoves((m) => m + 1)
      evaluate(next)
    },
    [evaluate],
  )

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------
  const rotateSelected = useCallback(
    (delta: number) => {
      const id = selectedIdRef.current
      if (!id || completedRef.current) return
      if (isCompact && lockedIdsRef.current.has(id) && (piecesRef.current.find((p) => p.id === id)?.y ?? CANVAS.height) < CANVAS.trayTop) return
      startTimer()
      const before = clonePieces(piecesRef.current)
      const target = before.find((p) => p.id === id)
      if (!target) return
      const rotated = { ...target, rotation: normalizeAngleValue(target.rotation + delta) }
      let position = { x: rotated.x, y: rotated.y }
      // 旋转时保持中心不动；若旋转后正好靠近可吸附的位置（槽位/邻块），顺势吸附过去
      if (rotated.y < CANVAS.trayTop) {
        const snapped = computeSnap(rotated, rotated.x, rotated.y)
        if (snapped.kind !== 'none' && snapped.kind !== 'grid') position = { x: snapped.x, y: snapped.y }
      }
      const next = before.map((p) => (p.id === id ? { ...p, ...position, rotation: rotated.rotation } : p))
      commit(next, before)
      playSound('rotate', settings.sound)
    },
    [commit, computeSnap, isCompact, settings.sound, startTimer],
  )
  const flipSelected = useCallback(() => {
    const id = selectedIdRef.current
    if (!id || completedRef.current) return
    if (isCompact && lockedIdsRef.current.has(id)) return
    startTimer()
    const before = clonePieces(piecesRef.current)
    const target = before.find((p) => p.id === id)
    if (!target) return
    const flipped = flipPieceHorizontally(target)
    let position = { x: flipped.x, y: flipped.y }
    if (flipped.y < CANVAS.trayTop) {
      const snapped = computeSnap(flipped, flipped.x, flipped.y)
      if (snapped.kind !== 'none' && snapped.kind !== 'grid') position = { x: snapped.x, y: snapped.y }
    }
    const next = before.map((p) => (p.id === id ? { ...p, ...position, rotation: flipped.rotation, flipped: flipped.flipped } : p))
    commit(next, before)
    playSound('flip', settings.sound)
  }, [commit, computeSnap, isCompact, settings.sound, startTimer])
  // 旋转圆环：拖动过程中实时预览（不入历史），松手时统一吸附位置并提交
  const ringBeforeRef = useRef<PieceState[] | null>(null)
  const handleRingRotateStart = useCallback(() => {
    startTimer()
    ringBeforeRef.current = clonePieces(piecesRef.current)
  }, [startTimer])
  const handleRingRotatePreview = useCallback((rotation: number) => {
    const id = selectedIdRef.current
    if (!id) return
    const next = piecesRef.current.map((p) => (p.id === id ? { ...p, rotation } : p))
    setPieces(next)
    piecesRef.current = next
  }, [])
  const handleRingRotateCancel = useCallback(() => {
    const before = ringBeforeRef.current
    ringBeforeRef.current = null
    if (!before) return
    setPieces(before)
    piecesRef.current = before
  }, [])
  const handleRingRotateCommit = useCallback(
    (rotation: number) => {
      const before = ringBeforeRef.current
      ringBeforeRef.current = null
      const id = selectedIdRef.current
      if (!before || !id) return
      const target = before.find((p) => p.id === id)
      if (!target) return
      const rotated = { ...target, rotation }
      let position = { x: rotated.x, y: rotated.y }
      // 与工具栏旋转保持一致：若旋转后正好靠近可吸附的位置（槽位/邻块），顺势吸附过去
      if (rotated.y < CANVAS.trayTop) {
        const snapped = computeSnap(rotated, rotated.x, rotated.y)
        if (snapped.kind !== 'none' && snapped.kind !== 'grid') position = { x: snapped.x, y: snapped.y }
      }
      const next = before.map((p) => (p.id === id ? { ...p, ...position, rotation } : p))
      const changed = rotation !== target.rotation || position.x !== target.x || position.y !== target.y
      if (!changed) return
      setPieces(next)
      piecesRef.current = next
      commit(next, before)
      playSound('rotate', settings.sound)
    },
    [commit, computeSnap, settings.sound],
  )
  const handleRingStepSound = useCallback(() => playSound('rotate', settings.sound), [settings.sound])
  const undo = useCallback(() => {
    if (completedRef.current || !past.length) return
    const prev = past[past.length - 1]
    const current = clonePieces(piecesRef.current)
    setPast(past.slice(0, -1))
    setFuture([current, ...future].slice(0, 50))
    setPieces(prev)
    piecesRef.current = prev
    setGuides(null)
    playSound('select', settings.sound)
    evaluate(prev)
  }, [evaluate, future, past, settings.sound])
  const redo = useCallback(() => {
    if (completedRef.current || !future.length) return
    const next = future[0]
    const current = clonePieces(piecesRef.current)
    setFuture(future.slice(1))
    setPast([...past, current].slice(-50))
    setPieces(next)
    piecesRef.current = next
    playSound('select', settings.sound)
    evaluate(next)
  }, [evaluate, future, past, settings.sound])
  const restart = useCallback(() => {
    const initial = makeInitialPieces()
    setPieces(initial)
    piecesRef.current = initial
    setPast([])
    setFuture([])
    setSelectedId(null)
    selectedIdRef.current = null
    setHintLevel(0)
    setHintsUsed(0)
    hintsUsedRef.current = 0
    setMoves(0)
    movesRef.current = 0
    setElapsed(0)
    elapsedRef.current = 0
    startedRef.current = false
    startedAtRef.current = 0
    setTimerRunning(false)
    setCompleted(false)
    completedRef.current = false
    setShowComplete(false)
    setResultStars(3)
    setMatch(null)
    setGuides(null)
    setDragId(null)
    dragRef.current = null
    setLockedIds(new Set())
  }, [])
  const resetPuzzle = useCallback(() => {
    if (completedRef.current) {
      restart()
      return
    }
    restart()
    playSound('select', settings.sound)
  }, [restart, settings.sound])
  const requestHint = useCallback(() => {
    if (completedRef.current) return
    if (hintLevel >= 3) return
    startTimer()
    const next = hintLevel + 1
    setHintLevel(next)
    setHintsUsed((h) => h + 1)
    hintsUsedRef.current += 1
    playSound('hint', settings.sound)
  }, [hintLevel, settings.sound, startTimer])

  // ---------------------------------------------------------------------------
  // Pointer interactions
  // ---------------------------------------------------------------------------
  const toWorld = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg)
      return {
        x: 0,
        y: 0,
      }
    const ctm = svg.getScreenCTM()
    if (!ctm)
      return {
        x: 0,
        y: 0,
      }
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const world = pt.matrixTransform(ctm.inverse())
    return {
      x: world.x,
      y: world.y,
    }
  }, [])
  const handlePiecePointerDown = (id: PieceId, e: ReactPointerEvent<SVGGElement>) => {
    if (completedRef.current) return
    e.stopPropagation()
    e.preventDefault()
    startTimer()
    const before = clonePieces(piecesRef.current)
    const piece = before.find((p) => p.id === id)
    if (!piece) return
    const world = toWorld(e.clientX, e.clientY)
    const maxZ = Math.max(...before.map((p) => p.z))
    const withZ = before.map((p) =>
      p.id === id
        ? {
            ...p,
            z: maxZ + 1,
          }
        : p,
    )
    setPieces(withZ)
    piecesRef.current = withZ
    setSelectedId(id)
    selectedIdRef.current = id
    playSound('select', settings.sound)
    dragRef.current = {
      id,
      offsetX: world.x - piece.x,
      offsetY: world.y - piece.y,
      startX: piece.x,
      startY: piece.y,
      before,
      moved: false,
      pointerId: e.pointerId,
      lastX: piece.x,
      lastY: piece.y,
      lastRawX: piece.x,
      lastRawY: piece.y,
    }
    setDragId(id)
    try {
      svgRef.current?.setPointerCapture(e.pointerId)
    } catch {
      // pointer capture is best-effort
    }
  }
  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const world = toWorld(e.clientX, e.clientY)
    const rawX = Math.min(CANVAS.width - 0.5, Math.max(0.5, world.x - drag.offsetX))
    const rawY = Math.min(CANVAS.height - 0.5, Math.max(0.5, world.y - drag.offsetY))
    const piece = piecesRef.current.find((p) => p.id === drag.id)
    if (!piece) return
    const snapped = computeSnap(piece, rawX, rawY)
    const x = snapped.x
    const y = snapped.y
    drag.lastRawX = rawX
    drag.lastRawY = rawY
    if (Math.hypot(rawX - drag.startX, rawY - drag.startY) > 0.04) drag.moved = true
    if (Math.abs(x - drag.lastX) < 0.0005 && Math.abs(y - drag.lastY) < 0.0005) {
      setGuides(snapped.guides)
      return
    }
    drag.lastX = x
    drag.lastY = y
    const next = piecesRef.current.map((p) =>
      p.id === drag.id
        ? {
            ...p,
            x,
            y,
          }
        : p,
    )
    setPieces(next)
    piecesRef.current = next
    setGuides(snapped.guides)
  }
  const handlePointerUp = (e: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current
    if (!drag) return
    dragRef.current = null
    setDragId(null)
    setGuides(null)
    try {
      svgRef.current?.releasePointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    const current = piecesRef.current.find((p) => p.id === drag.id)
    if (!current) return
    let finalPos = { x: current.x, y: current.y }
    if (drag.moved) {
      const rawPiece = { ...current, x: drag.lastRawX, y: drag.lastRawY }
      const snapped = computeSnap(current, drag.lastRawX, drag.lastRawY)
      const settled = settlePiecePosition(rawPiece, snapped, { grid: GRID, forceGrid: true })
      finalPos = { x: settled.x, y: settled.y }
    }
    const finalPieces = piecesRef.current.map((p) =>
      p.id === drag.id
        ? {
            ...p,
            ...finalPos,
          }
        : p,
    )
    const orig = drag.before.find((p) => p.id === drag.id)
    const changed = !!orig && (finalPos.x !== orig.x || finalPos.y !== orig.y)
    if (changed) {
      setPieces(finalPieces)
      piecesRef.current = finalPieces
      commit(finalPieces, drag.before)
      playSound('snap', settings.sound)
    } else {
      setPieces(finalPieces)
      piecesRef.current = finalPieces
    }
  }

  // ---------------------------------------------------------------------------
  // Keyboard shortcuts
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
      if (showComplete) return
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (e.key === 'Escape') {
        setSelectedId(null)
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (key === 'r') {
        e.preventDefault()
        rotateSelected(e.shiftKey ? -45 : 45)
      } else if (key === 'f') {
        e.preventDefault()
        flipSelected()
      } else if (key === 'h') {
        e.preventDefault()
        requestHint()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ---------------------------------------------------------------------------
  // Derived render data
  // ---------------------------------------------------------------------------
  const sortedPieces = useMemo(() => {
    return [...pieces].sort((a, b) => {
      if (a.id === selectedId) return 1
      if (b.id === selectedId) return -1
      return a.z - b.z
    })
  }, [pieces, selectedId])
  const selectedPiece = pieces.find((p) => p.id === selectedId) ?? null
  const topSolutionPiece = useMemo(() => {
    if (!solution.length) return null
    let best = solution[0]
    let bestY = Infinity
    for (const p of solution) {
      const y = Math.min(...getPiecePolygon(p).map((v) => v.y))
      if (y < bestY) {
        bestY = y
        best = p
      }
    }
    return best
  }, [solution])
  const ghostPieces = hintLevel >= 3 ? solution : hintLevel === 2 ? solution.slice(0, 2) : []
  const ghostPath = useMemo(() => {
    if (hintLevel < 3) return ''
    return multiPolygonToPath(unionPieces(solution))
  }, [hintLevel, solution])
  const mobileHintGhost = useMemo(
    () => ghostPieces.map((p) => ({ id: p.id, points: pointsToSvg(getPiecePolygon(p)), color: p.color })),
    [ghostPieces],
  )
  const mobileRingHint = hintLevel >= 1 && topSolutionPiece && !completed ? { x: topSolutionPiece.x, y: topSolutionPiece.y, color: accent } : null
  const coveragePct = Math.round((match?.coverage ?? 0) * 100)
  const hasPlacedOnBoard = pieces.some((p) => p.y < CANVAS.trayTop)
  const hasLockedOnBoard = pieces.some((p) => p.y < CANVAS.trayTop && lockedIds.has(p.id))
  const hasOverlap = (match?.overlap ?? 0) > 0.06
  const selectedMeta = selectedPiece
    ? `${PIECE_DEFS[selectedPiece.type].name} ${selectedPiece.id} · ${selectedPiece.rotation}°${selectedPiece.flipped ? t(' · 已翻转') : ''}`
    : t('点击一块拼块开始，或直接拖动它')

  // ---------------------------------------------------------------------------
  // Share & navigation
  // ---------------------------------------------------------------------------
  const handleDailyShare = async () => {
    const url = `${window.location.origin}${import.meta.env.BASE_URL || '/'}`.replace(/\/+$/, '') + '/daily'
    const text = t('我在七巧世界完成了今日挑战「{p0}」，用时 {p1}，获得 {p2}。来试试：{p3}', {
      p0: title,
      p1: formatTime(elapsed),
      p2: '★'.repeat(resultStars),
      p3: url,
    })
    const ok = await copyText(text)
    setCopied(ok)
    window.setTimeout(() => setCopied(false), 2200)
  }
  const handleChallengeShare = async () => {
    if (!work) return
    const url = buildChallengeUrl(work)
    const ok = await copyText(url)
    setCopied(ok)
    window.setTimeout(() => setCopied(false), 2200)
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="container-page pb-16 pt-2.5 sm:pb-24 sm:pt-8">
      {crumbs && crumbs.length > 0 && <Breadcrumbs className="mb-4 hidden md:block" items={crumbs} />}

      {/* 移动端紧凑顶栏：单行放下返回、标题、计时/步数与分享 */}
      <div className="flex items-center justify-between gap-2 md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Link to={backTo} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink" aria-label={t('返回')}>
            <ArrowLeft size={17} />
          </Link>
          <div className="min-w-0">
            <div className="truncate text-[10px] font-bold uppercase tracking-[0.1em] text-muted">{kicker}</div>
            <h1 className="truncate text-[17px] font-extrabold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2.5 text-xs font-semibold text-ink-soft">
          {settings.showTimer && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock size={13} className="text-muted" />
              {formatTime(elapsed)}
            </span>
          )}
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Footprints size={13} className="text-muted" />
            {moves}
          </span>
          {shareWork && (
            <button
              type="button"
              onClick={() => setPosterOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-white text-ink"
              aria-label={isChallenge ? t('分享挑战') : t('分享这一关')}
            >
              <Share2 size={15} />
            </button>
          )}
        </div>
      </div>

      {/* 桌面端顶栏 */}
      <div className="hidden flex-wrap items-center justify-between gap-3 md:flex sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link to={backTo} className="btn-icon" aria-label={t('返回')}>
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-muted">
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: accent,
                }}
              />
              <span className="truncate">{kicker}</span>
            </div>
            <h1 className="mt-1 truncate text-[22px] font-extrabold tracking-[-0.03em] text-ink sm:text-[26px]">{title}</h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {mode === 'daily' && todayRecord?.completed && (
            <span className="chip bg-brand-green/12 text-brand-green">
              <Check size={13} /> {t('今日最佳')} {formatTime(todayRecord.time)} · {todayRecord.stars} {t('星')}{' '}
            </span>
          )}
          {settings.showTimer && (
            <span className="chip bg-white text-ink-soft shadow-sm">
              <Clock size={14} className="text-muted" />
              <span className="tabular-nums">{formatTime(elapsed)}</span>
            </span>
          )}
          <span className="chip bg-white text-ink-soft shadow-sm">
            <Footprints size={14} className="text-muted" />
            <span className="tabular-nums">
              {moves} {t('步')}
            </span>
          </span>
          <span className="chip hidden bg-white text-ink-soft shadow-sm sm:inline-flex">
            <Lightbulb size={14} className="text-muted" />
            {hintsUsed} {t('次提示')}{' '}
          </span>
          {shareWork && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setPosterOpen(true)}>
              <Share2 size={14} /> {isChallenge ? t('分享挑战') : t('分享这一关')}
            </button>
          )}
        </div>
      </div>

      {isCompact ? (
        <div className="mt-3 flex flex-col gap-2.5">
          {/* 紧凑目标剪影条：不与画布争夺首屏空间 */}
          <button
            type="button"
            onClick={() => setSilhouetteZoom(true)}
            className="flex items-center gap-3 rounded-2xl border border-line bg-white px-3 py-2 text-left"
            aria-label={t('放大查看目标剪影')}
          >
            <div
              className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl"
              style={{ backgroundColor: tint }}
            >
              <Silhouette pieces={targetPieces} mode="silhouette" padding={4} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-ink-soft">{t('目标剪影 · 点看大图')}</span>
                <DifficultyDots level={difficulty} />
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-paper-deep">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, coveragePct)}%`, backgroundColor: completed ? '#5DBB80' : accent }}
                  />
                </div>
                <span className="w-8 text-right text-[11px] font-bold tabular-nums text-ink-soft">{coveragePct}%</span>
              </div>
            </div>
          </button>

          {hasOverlap && (
            <div className="inline-flex items-center gap-1 self-center rounded-full bg-brand-orange/12 px-3 py-1 text-[11px] font-bold text-brand-orange">
              <CircleAlert size={12} /> {t('拼块有重叠')}
            </div>
          )}

          <MobileBoard
            pieces={pieces}
            selectedId={selectedId}
            lockedIds={lockedIds}
            targetSilhouette={targetSilhouette}
            solution={targetPieces}
            targetPath={targetPath}
            hintLevel={hintLevel}
            hintGhost={mobileHintGhost}
            ghostPath={ghostPath}
            ringHint={mobileRingHint}
            completed={completed}
            accent={accent}
            dragId={dragId}
            onSelect={setSelectedId}
            onLivePieces={applyLivePieces}
            onCommit={commit}
            onDragIdChange={setDragId}
            onLock={lockPiece}
            onUnlock={unlockPiece}
            onRotate={rotateSelected}
            onFlip={flipSelected}
            onStartTimer={startTimer}
            onSelectSound={() => playSound('select', settings.sound)}
            onSnapSound={() => playSound('snap', settings.sound)}
            onRotateSound={() => playSound('rotate', settings.sound)}
          />

          {/* 移动端快捷工具栏 */}
          <div className="card flex items-center justify-between gap-1.5 p-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={undo}
                disabled={!past.length || completed}
                className="mobile-tool-btn"
                aria-label={t('撤销')}
                title={t('撤销')}
              >
                <Undo2 size={16} />
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={!future.length || completed}
                className="mobile-tool-btn"
                aria-label={t('重做')}
                title={t('重做')}
              >
                <Redo2 size={16} />
              </button>
              <button type="button" onClick={resetPuzzle} className="mobile-tool-btn" aria-label={t('重置')} title={t('重置')}>
                <RefreshCcw size={15} />
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              {hasLockedOnBoard ? (
                <button
                  type="button"
                  onClick={unlockAllPieces}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-line bg-white px-2.5 text-[12px] font-semibold text-ink"
                  aria-label={t('全部解锁')}
                >
                  <LockOpen size={15} /> {t('解锁')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={lockAllPlaced}
                  disabled={!hasPlacedOnBoard || completed}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-line bg-white px-2.5 text-[12px] font-semibold text-ink disabled:opacity-35"
                  aria-label={t('锁定已放置拼块')}
                >
                  <Lock size={15} /> {t('锁定已放')}
                </button>
              )}
              <button
                type="button"
                onClick={requestHint}
                disabled={hintLevel >= 3 || completed}
                className="inline-flex h-10 items-center gap-1 rounded-xl bg-brand-yellow/25 px-2.5 text-[12px] font-semibold text-ink disabled:opacity-40"
              >
                <Lightbulb size={15} /> {t('提示')}
                {hintLevel > 0 && <span className="rounded-full bg-white/70 px-1 text-[10px] font-extrabold">{hintLevel}/3</span>}
              </button>
              {level && !isChallenge && (
                <button
                  type="button"
                  onClick={() => setLeaderboardOpen(true)}
                  className="mobile-tool-btn"
                  aria-label={t('查看排行榜')}
                  title={t('查看排行榜')}
                >
                  <Trophy size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
      <div className="mt-6 grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        {/* Sidebar */}
        <aside className="order-2 flex flex-col gap-4 lg:order-1 lg:sticky lg:top-24">
          <div className="card overflow-hidden">
            <div
              className="relative flex h-40 items-center justify-center sm:h-44 lg:h-56"
              style={{
                backgroundColor: tint,
              }}
            >
              <div className="absolute inset-0 dotted-bg opacity-40" />
              <div className="relative h-[82%] w-[82%]">
                <Silhouette pieces={targetPieces} mode="silhouette" padding={2} />
              </div>
              <span className="absolute left-3 top-3 chip bg-white/85 text-ink backdrop-blur">
                <Sparkles
                  size={12}
                  style={{
                    color: accent,
                  }}
                />{' '}
                {t('目标剪影')}{' '}
              </span>
              <span
                className="absolute bottom-3 right-3 chip bg-white/85 backdrop-blur"
                style={{
                  color: accent,
                }}
              >
                <DifficultyDots level={difficulty} /> {difficultyLabel(difficulty)}
              </span>
            </div>
            <div className="p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
                  {mode === 'campaign' ? chapter?.title : mode === 'daily' ? t('每日一题') : categoryLabel(work?.category ?? '创意图形')}
                </span>
                <span className="text-[11px] font-semibold text-muted">
                  {solution.length} {t('块标准板')}
                </span>
              </div>
              <h2 className="mt-1.5 text-[21px] font-extrabold tracking-[-0.02em] text-ink">{title}</h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-soft">{description}</p>

              <div className="mt-4 flex flex-wrap gap-1.5">
                <span className="chip bg-paper-deep text-[11px]">{t('7 块全部使用')}</span>
                <span className="chip bg-paper-deep text-[11px]">{t('允许翻转')}</span>
                <span className="chip bg-paper-deep text-[11px]">{t('自动检查')}</span>
              </div>

              {completed && !showComplete && (
                <button type="button" className="btn btn-primary btn-sm mt-4 w-full" onClick={() => setShowComplete(true)}>
                  <Sparkles size={14} /> {t('查看完成结果')}{' '}
                </button>
              )}
            </div>
          </div>

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h3 className="inline-flex items-center gap-2 text-[15px] font-bold text-ink">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: tint,
                    color: accent,
                  }}
                >
                  <Lightbulb size={15} />
                </span>
                {t('分级提示')}{' '}
              </h3>
              <span className="text-xs font-semibold text-muted">{hintLevel}/3</span>
            </div>

            <div className="mt-4 space-y-2.5">
              {[
                {
                  step: 1,
                  label: t('观察关键区域'),
                  text: regionHint,
                },
                {
                  step: 2,
                  label: t('标出两块拼块'),
                  text: t('画布中已用半透明色标出两块板的位置，试着把它们拖过去。'),
                },
                {
                  step: 3,
                  label: t('显示完整方案'),
                  text: t('完整的七块板位置已显示，照着轮廓把拼块摆上去即可。'),
                },
              ].map((item) => {
                const active = hintLevel >= item.step
                return (
                  <div
                    key={item.step}
                    className={cn(
                      'rounded-2xl border px-3.5 py-3 transition-all duration-300',
                      active ? 'border-transparent bg-paper' : 'border-line/80 bg-white',
                    )}
                    style={
                      active
                        ? {
                            backgroundColor: tint,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-2 text-[13px] font-bold">
                      <span
                        className={cn(
                          'flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-extrabold',
                          active ? 'text-white' : 'bg-paper-deep text-muted',
                        )}
                        style={
                          active
                            ? {
                                backgroundColor: accent,
                              }
                            : undefined
                        }
                      >
                        {active ? <Check size={12} /> : item.step}
                      </span>
                      <span className={active ? 'text-ink' : 'text-muted'}>{item.label}</span>
                    </div>
                    <p className={cn('mt-1.5 text-[12.5px] leading-relaxed', active ? 'text-ink-soft' : 'text-muted/70')}>
                      {active ? item.text : t('获取提示后显示')}
                    </p>
                  </div>
                )
              })}
            </div>

            <button type="button" onClick={requestHint} disabled={hintLevel >= 3 || completed} className="btn btn-soft btn-sm mt-4 w-full">
              <Lightbulb size={14} />
              {hintLevel >= 3 ? t('完整方案已显示') : hintLevel === 0 ? t('获取第一条提示') : t('显示下一条提示')}
            </button>
            <p className="mt-2.5 text-center text-[11px] leading-relaxed text-muted">{t('提示不会影响通关，但会减少获得的星星')} </p>
          </div>
        </aside>

        {/* Canvas */}
        <section className="card order-1 overflow-hidden p-3 sm:p-4 lg:order-2">
          <div className="flex flex-wrap items-center justify-between gap-3 px-1 pb-3 pt-1 sm:px-2">
            <div className="flex items-center gap-2.5">
              <h2 className="text-[15px] font-bold text-ink">{t('拼装画布')}</h2>
              <span className="hidden text-xs text-muted sm:inline">{t('拖动拼块 · 点击选中 · 靠近拼块或轮廓自动吸附')}</span>
            </div>
            <div className="flex items-center gap-2.5">
              {hasOverlap && (
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-orange/12 px-2.5 py-1 text-[11px] font-bold text-brand-orange">
                  <CircleAlert size={12} /> {t('拼块有重叠')}{' '}
                </span>
              )}
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-paper-deep sm:w-28">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, coveragePct)}%`,
                      backgroundColor: completed ? '#5DBB80' : accent,
                    }}
                  />
                </div>
                <span className="w-9 text-right text-xs font-bold tabular-nums text-ink-soft">{coveragePct}%</span>
              </div>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={cn('btn-icon h-8 w-8', showGrid && 'border-ink bg-ink text-white hover:bg-ink hover:text-white')}
                aria-label={showGrid ? t('隐藏网格') : t('显示网格')}
                title={showGrid ? t('隐藏网格') : t('显示网格')}
              >
                <Grid3X3 size={14} />
              </button>
              {!isChallenge && level && (
                <button
                  type="button"
                  onClick={() => setLeaderboardOpen(true)}
                  className="btn-icon h-8 w-8"
                  aria-label={t('查看排行榜')}
                  title={t('查看排行榜')}
                >
                  <Trophy size={14} className="text-[#D9A81E]" />
                </button>
              )}
            </div>
          </div>

          <div className="relative overflow-hidden rounded-[22px] border border-line bg-white shadow-canvas">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${CANVAS.width} ${CANVAS.height}`}
              className="block aspect-[3/2] h-auto w-full touch-none select-none"
              role="application"
              aria-label={t('七巧板拼装画布')}
              onPointerDown={(e) => {
                if (e.target === e.currentTarget) setSelectedId(null)
              }}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <defs>
                <pattern id="board-dots" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
                  <circle cx="0.25" cy="0.25" r="0.032" fill="#20242E" opacity="0.16" />
                </pattern>
                <filter id="piece-shadow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="0.12" stdDeviation="0.14" floodColor="#20242E" floodOpacity="0.22" />
                </filter>
                <linearGradient id="tray-fade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FBFAF7" stopOpacity="0" />
                  <stop offset="100%" stopColor="#FBFAF7" stopOpacity="1" />
                </linearGradient>
              </defs>

              <rect x="0" y="0" width={CANVAS.width} height={CANVAS.height} fill="#FFFFFF" onPointerDown={() => setSelectedId(null)} />
              {showGrid && <rect x="0" y="0" width={CANVAS.width} height={CANVAS.trayTop} fill="url(#board-dots)" pointerEvents="none" />}

              {/* tray divider */}
              <g pointerEvents="none">
                <line
                  x1="0.7"
                  y1={CANVAS.trayTop}
                  x2={CANVAS.width - 0.7}
                  y2={CANVAS.trayTop}
                  stroke="#DDD9D0"
                  strokeWidth="0.035"
                  strokeDasharray="0.16 0.2"
                />
                <text x="1" y={CANVAS.trayTop + 0.42} fontSize="0.31" fontWeight="700" fill="#9AA0AD" letterSpacing="0.06">
                  {t('拼块区 · 把七块板拖到上方')}{' '}
                </text>
                <text x={CANVAS.width - 1} y={CANVAS.trayTop + 0.42} fontSize="0.29" fontWeight="600" fill="#B3B7C1" textAnchor="end">
                  {t('R 旋转 · F 翻转 · Ctrl+Z 撤销')}{' '}
                </text>
              </g>

              {/* target silhouette */}
              <path d={targetPath} fill="#232733" fillRule="evenodd" pointerEvents="none" />

              {/* hint ghost pieces */}
              {hintLevel >= 2 && hintLevel < 3 && (
                <g pointerEvents="none">
                  {ghostPieces.map((p) => (
                    <g key={`ghost-${p.id}`} transform={`translate(${p.x} ${p.y}) rotate(${p.rotation}) scale(${p.flipped ? -1 : 1} 1)`}>
                      <polygon
                        points={pointsToSvg(PIECE_DEFS[p.type].local)}
                        fill={p.color}
                        fillOpacity="0.32"
                        stroke={p.color}
                        strokeWidth="0.08"
                        strokeDasharray="0.16 0.12"
                        strokeLinejoin="round"
                      />
                    </g>
                  ))}
                </g>
              )}
              {hintLevel >= 3 && ghostPath && (
                <path
                  d={ghostPath}
                  fill="#FFFFFF"
                  fillOpacity="0.55"
                  stroke={accent}
                  strokeWidth="0.07"
                  strokeDasharray="0.16 0.12"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              )}

              {/* region hint ring */}
              {hintLevel >= 1 && topSolutionPiece && !completed && (
                <g pointerEvents="none">
                  <circle
                    cx={topSolutionPiece.x}
                    cy={topSolutionPiece.y}
                    r="1.15"
                    fill="none"
                    stroke={accent}
                    strokeWidth="0.07"
                    strokeDasharray="0.18 0.14"
                    opacity="0.9"
                  />
                  <circle cx={topSolutionPiece.x} cy={topSolutionPiece.y} r="0.42" fill={accent} opacity="0.22" />
                </g>
              )}

              {/* snap guides */}
              {guides && (
                <g pointerEvents="none">
                  {guides.vertical !== undefined && (
                    <line
                      x1={guides.vertical}
                      y1="0.2"
                      x2={guides.vertical}
                      y2={CANVAS.height - 0.2}
                      stroke={accent}
                      strokeWidth="0.035"
                      strokeDasharray="0.14 0.16"
                      opacity="0.55"
                    />
                  )}
                  {guides.horizontal !== undefined && (
                    <line
                      x1="0.2"
                      y1={guides.horizontal}
                      x2={CANVAS.width - 0.2}
                      y2={guides.horizontal}
                      stroke={accent}
                      strokeWidth="0.035"
                      strokeDasharray="0.14 0.16"
                      opacity="0.55"
                    />
                  )}
                  {guides.segments?.map((seg, i) => (
                    <line
                      key={`snap-seg-${i}`}
                      x1={seg.x1}
                      y1={seg.y1}
                      x2={seg.x2}
                      y2={seg.y2}
                      stroke={accent}
                      strokeWidth="0.1"
                      strokeLinecap="round"
                      opacity="0.85"
                    />
                  ))}
                  {guides.points?.map((pt, i) => (
                    <circle key={`snap-pt-${i}`} cx={pt.x} cy={pt.y} r="0.17" fill={accent} opacity="0.9" />
                  ))}
                </g>
              )}

              {/* pieces */}
              {sortedPieces.map((p) => {
                const isSelected = p.id === selectedId
                const isDragging = p.id === dragId
                return (
                  <g
                    key={p.id}
                    data-piece={p.id}
                    transform={`translate(${p.x} ${p.y}) rotate(${p.rotation}) scale(${p.flipped ? -1 : 1} 1)`}
                    onPointerDown={(e) => handlePiecePointerDown(p.id, e)}
                    style={{
                      cursor: completed ? 'default' : isDragging ? 'grabbing' : 'grab',
                      filter: isDragging || isSelected ? 'url(#piece-shadow)' : undefined,
                    }}
                  >
                    <polygon
                      points={pointsToSvg(PIECE_DEFS[p.type].local)}
                      fill={p.color}
                      stroke={isSelected ? '#20242E' : '#FFFFFF'}
                      strokeWidth={isSelected ? 0.095 : 0.075}
                      strokeLinejoin="round"
                      opacity={completed && isDragging ? 0.9 : 1}
                    />
                    {isSelected && <circle cx="0" cy="0" r="0.16" fill="#FFFFFF" stroke="#20242E" strokeWidth="0.06" pointerEvents="none" />}
                  </g>
                )
              })}

              {/* 选中拼块的旋转圆环：拖动旋转 / 点击箭头 ±45° / 点击顶部按钮翻转 */}
              {selectedPiece && !completed && !dragId && (
                <RotationRing
                  piece={selectedPiece}
                  accent={accent}
                  viewBounds={{ minX: 0, minY: 0, maxX: CANVAS.width, maxY: CANVAS.height }}
                  onRotateStep={rotateSelected}
                  onRotateStart={handleRingRotateStart}
                  onRotatePreview={handleRingRotatePreview}
                  onRotateCommit={handleRingRotateCommit}
                  onRotateCancel={handleRingRotateCancel}
                  onFlip={flipSelected}
                  onStepSound={handleRingStepSound}
                />
              )}
            </svg>

            {/* canvas floating labels */}
            <div className="pointer-events-none absolute left-3 top-3 hidden items-center gap-2 sm:flex">
              <span className="chip bg-white/85 text-[11px] text-ink-soft backdrop-blur">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: accent,
                  }}
                />
                {completed ? t('拼装完成') : t('目标剪影已给出')}
              </span>
            </div>
          </div>

          {/* Toolbar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <ToolButton label={t('撤销')} icon={<Undo2 size={16} />} onClick={undo} disabled={!past.length || completed} title={t('撤销 (Ctrl+Z)')} />
              <ToolButton label={t('重做')} icon={<Redo2 size={16} />} onClick={redo} disabled={!future.length || completed} title={t('重做 (Ctrl+Shift+Z)')} />
              <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
              <ToolButton
                label={t('左转 45°')}
                icon={<RotateCcw size={16} />}
                onClick={() => rotateSelected(-45)}
                disabled={!selectedId || completed}
                title={t('逆时针旋转 45° (Shift+R)')}
              />
              <ToolButton
                label={t('右转 45°')}
                icon={<RotateCw size={16} />}
                onClick={() => rotateSelected(45)}
                disabled={!selectedId || completed}
                title={t('顺时针旋转 45° (R)')}
              />
              <ToolButton
                label={t('翻转')}
                icon={<FlipHorizontal2 size={16} />}
                onClick={flipSelected}
                disabled={!selectedId || completed}
                title={t('水平翻转 (F)')}
              />
              <span className="mx-1 hidden h-6 w-px bg-line sm:block" />
              <ToolButton label={t('重置')} icon={<RefreshCcw size={15} />} onClick={resetPuzzle} title={t('重新开始')} />
              <button
                type="button"
                onClick={requestHint}
                disabled={hintLevel >= 3 || completed}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-transparent bg-brand-yellow/20 px-3.5 text-[13px] font-semibold text-ink transition-colors hover:bg-brand-yellow/30 disabled:opacity-40"
                title={t('获取提示 (H)')}
              >
                <Lightbulb size={15} /> {t('提示')}{' '}
                {hintLevel > 0 && <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px] font-extrabold">{hintLevel}/3</span>}
              </button>
            </div>
            <div className="hidden items-center gap-2 text-xs text-muted xl:flex">
              <span className="max-w-[260px] truncate">{selectedMeta}</span>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 px-1 text-xs text-muted xl:hidden">
            <span className="truncate">{selectedMeta}</span>
            <span className="shrink-0">{formatTime(elapsed)}</span>
          </div>
        </section>
      </div>
      )}

      {level && !isChallenge && (
        <LeaderboardModal open={leaderboardOpen} onClose={() => setLeaderboardOpen(false)} level={level} />
      )}

      {/* 目标剪影放大查看 */}
      <Modal open={silhouetteZoom} onClose={() => setSilhouetteZoom(false)} className="max-w-sm text-center">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted">{t('目标剪影')}</p>
        <h3 className="mt-1 text-[22px] font-extrabold text-ink">{title}</h3>
        <div className="relative mx-auto mt-4 flex h-72 w-72 items-center justify-center overflow-hidden rounded-3xl" style={{ backgroundColor: tint }}>
          <div className="absolute inset-0 dotted-bg opacity-40" />
          <div className="relative h-[86%] w-[86%]">
            <Silhouette pieces={targetPieces} mode="silhouette" padding={3} />
          </div>
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-ink-soft">{description}</p>
      </Modal>

      {/* Completion modal */}
      <Modal open={showComplete} onClose={() => setShowComplete(false)} className="max-w-lg text-center" compact>
        <div className="flex items-center justify-center gap-3 text-left">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
            style={{
              backgroundColor: tint,
            }}
          >
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full text-white"
              style={{
                backgroundColor: accent,
              }}
            >
              <Sparkles size={17} />
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.16em] text-muted">
              {mode === 'campaign' ? t('关卡完成') : mode === 'daily' ? t('今日挑战完成') : t('挑战成功')}
            </p>
            <h2 className="text-[22px] font-extrabold leading-tight tracking-[-0.03em] text-ink">
              {mode === 'campaign' ? t('拼好啦！') : mode === 'daily' ? t('今天也拼出来了！') : t('你还原了它！')}
            </h2>
            <p className="text-[12.5px] leading-snug text-ink-soft">「{title}」</p>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-center gap-1.5">
          <Stars value={resultStars} size={24} />
        </div>
        <p className="mt-0.5 text-[11.5px] font-semibold text-muted">
          {resultStars === 3 ? t('无提示完成，空间感满分') : resultStars === 2 ? t('用了少量提示，依然很棒') : t('在提示的帮助下完成了挑战')}
        </p>

        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-paper px-2 py-2">
            <div className="text-[10.5px] font-semibold text-muted">{t('用时')}</div>
            <div className="mt-0.5 text-[15px] font-extrabold tabular-nums text-ink">{formatTime(elapsed)}</div>
          </div>
          <div className="rounded-xl bg-paper px-2 py-2">
            <div className="text-[10.5px] font-semibold text-muted">{t('步数')}</div>
            <div className="mt-0.5 text-[15px] font-extrabold tabular-nums text-ink">{moves}</div>
          </div>
          <div className="rounded-xl bg-paper px-2 py-2">
            <div className="text-[10.5px] font-semibold text-muted">{t('提示')}</div>
            <div className="mt-0.5 text-[15px] font-extrabold tabular-nums text-ink">{hintsUsed}</div>
          </div>
        </div>
        {level && !isChallenge && (
          <ScoreSubmitCard levelId={level.id} timeSeconds={elapsed} moves={moves} pieces={pieces} />
        )}

        <div className="mt-3.5 flex flex-col gap-2">
          {mode === 'campaign' && nextLevel && (
            <button type="button" className="btn btn-primary h-11 w-full text-[14px]" onClick={() => navigate(`/play/${nextLevel.id}`)}>
              {t('下一关 ·')} {nextLevel.title} <ArrowRight size={16} />
            </button>
          )}
          {mode === 'daily' && (
            <button type="button" className="btn btn-primary h-11 w-full text-[14px]" onClick={handleDailyShare}>
              {copied ? <Check size={16} /> : <Share2 size={16} />}
              {copied ? t('成绩已复制，去分享吧') : t('分享今日成绩')}
            </button>
          )}
          {mode === 'challenge' && (
            <>
              <button type="button" className="btn btn-primary h-11 w-full text-[14px]" onClick={() => navigate('/create')}>
                <Pencil size={16} /> {t('我也要创作')}{' '}
              </button>
              <button type="button" className="btn btn-outline h-11 w-full text-[14px]" onClick={handleChallengeShare}>
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? t('挑战链接已复制') : t('复制挑战链接')}
              </button>
            </>
          )}

          {!isChallenge && level && shareWork ? (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-outline btn-sm h-10 min-w-0 px-3 text-[13px]" onClick={() => navigate(`/create?from=${level.id}`)}>
                <Pencil size={15} /> {t('修改这个图形')}{' '}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm h-10 min-w-0 px-3 text-[13px]"
                onClick={() => {
                  setShowComplete(false)
                  setPosterOpen(true)
                }}
              >
                <ImageIcon size={15} /> {t('分享这一关')}
              </button>
            </div>
          ) : (
            <>
              {!isChallenge && level && (
                <button type="button" className="btn btn-outline btn-sm h-10 w-full text-[13px]" onClick={() => navigate(`/create?from=${level.id}`)}>
                  <Pencil size={15} /> {t('修改这个图形')}{' '}
                </button>
              )}
              {shareWork && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm h-10 w-full text-[13px]"
                  onClick={() => {
                    setShowComplete(false)
                    setPosterOpen(true)
                  }}
                >
                  <ImageIcon size={15} /> {isChallenge ? t('生成挑战分享图') : t('分享这一关')}
                </button>
              )}
            </>
          )}

          <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12.5px] font-semibold text-ink-soft">
            <button type="button" className="inline-flex items-center gap-1.5 hover:text-ink" onClick={restart}>
              <Play size={12} /> {t('再玩一次')}{' '}
            </button>
            {mode === 'campaign' && (
              <Link to={`/play/${level?.chapterId ?? 'geometry'}`} className="inline-flex items-center gap-1.5 hover:text-ink">
                {t('返回关卡列表')}{' '}
              </Link>
            )}
            {mode === 'daily' && (
              <Link to="/daily" className="inline-flex items-center gap-1.5 hover:text-ink">
                {t('返回挑战日历')}{' '}
              </Link>
            )}
            {isChallenge && (
              <Link to={backToOverride || '/gallery'} className="inline-flex items-center gap-1.5 hover:text-ink">
                {backToOverride === '/explore' ? t('浏览剪影广场') : t('浏览作品图鉴')}{' '}
              </Link>
            )}
          </div>
        </div>
      </Modal>

      <SharePosterModal
        open={posterOpen}
        onClose={() => setPosterOpen(false)}
        work={shareWork}
        score={completed ? { elapsed, moves, stars: resultStars } : null}
      />
    </div>
  )
}
function ToolButton({ label, icon, onClick, disabled, title }: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-paper-deep px-3.5 text-[13px] font-semibold text-ink transition-all hover:bg-[#ebe8df] active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
    >
      {icon}
      {label}
    </button>
  )
}
