import { t } from '../i18n'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from '../i18n/router'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  ChevronLeft,
  Download,
  FlipHorizontal2,
  Globe2,
  Grid3X3,
  Hand,
  Layers,
  Minus,
  MousePointer2,
  Palette,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react'
import { getLevelById } from '../data/localized'
import { WORK_CATEGORIES, makeWorkshopInitialPieces, makeWorkshopPiecesFromLayout } from '../data/presets'
import { categoryLabel, displayNickname } from '../i18n/content'
import {
  centerPieces,
  clonePieces,
  flipPieceHorizontally,
  getOverlapInfo,
  getPiecePolygon,
  multiPolygonToPath,
  normalizeAngleValue,
  pointsToSvg,
  unionPieces,
} from '../engine/geometry'
import {
  isAxisAlignedRotation,
  settlePiecePosition,
  snapPiecePosition,
  type SnapGuides,
} from '../engine/snapping'
import { PIECE_DEFS, PIECE_ID_TO_TYPE, PIECE_ORDER } from '../engine/pieces'
import { CANVAS, type PieceId, type PiecePlacement, type PieceState, type WorkRecord } from '../engine/types'
import { useAppStore } from '../store/useAppStore'
import { cn, clamp } from '../utils/format'
import { exportPiecesAsPng } from '../utils/exportImage'
import { SharePosterModal } from '../components/SharePosterModal'
import { CommunityPublishModal } from '../components/CommunityPublishModal'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { RotationRing } from '../components/game/RotationRing'
const GRID = 0.5
const DRAFT_KEY = 'tangram-world-draft-v1'
const COLOR_OPTIONS = ['#5B8DEF', '#5DBB80', '#EF8A4E', '#F4CF4B', '#B18CE8', '#EF8FB4', '#7EA9F6', '#20242E']
const COLOR_PRESETS: {
  name: string
  colors: Record<PieceId, string>
}[] = [
  {
    name: '七巧六色',
    colors: {
      L1: '#5B8DEF',
      L2: '#B18CE8',
      M1: '#5DBB80',
      S1: '#F4CF4B',
      S2: '#EF8FB4',
      Q1: '#EF8A4E',
      P1: '#7EA9F6',
    },
  },
  {
    name: '暖阳',
    colors: {
      L1: '#EF8A4E',
      L2: '#F4CF4B',
      M1: '#EF8FB4',
      S1: '#F7D774',
      S2: '#F2A47A',
      Q1: '#E86A4A',
      P1: '#F6BE5C',
    },
  },
  {
    name: '海风',
    colors: {
      L1: '#5B8DEF',
      L2: '#7EA9F6',
      M1: '#5DBB80',
      S1: '#A7D8B8',
      S2: '#B18CE8',
      Q1: '#4FA7C7',
      P1: '#8FD0D8',
    },
  },
  {
    name: '墨色',
    colors: {
      L1: '#20242E',
      L2: '#3C4352',
      M1: '#5A6272',
      S1: '#7A8292',
      S2: '#4B5262',
      Q1: '#2D3341',
      P1: '#667080',
    },
  },
]
type Tool = 'select' | 'rotate' | 'flip'
type PreviewMode = 'edit' | 'silhouette'
interface InitialData {
  pieces: PieceState[]
  title: string
  category: string
  description: string
  editingWorkId: string | null
  restoredDraft: boolean
  source: 'work' | 'level' | 'draft' | 'blank'
}
interface DragState {
  id: PieceId
  offsetX: number
  offsetY: number
  startX: number
  startY: number
  before: PieceState[]
  pointerId: number
  lastX: number
  lastY: number
  /** 指针换算出的原始（未吸附）落点，用于松手时重新判定吸附 */
  lastRawX: number
  lastRawY: number
  moved: boolean
}
interface PanState {
  startWorldX: number
  startWorldY: number
  startPanX: number
  startPanY: number
  pointerId: number
}
function cleanForSave(pieces: PieceState[]): PiecePlacement[] {
  return pieces.map((p) => ({
    id: p.id,
    type: PIECE_ID_TO_TYPE[p.id],
    x: p.x,
    y: p.y,
    rotation: normalizeAngleValue(p.rotation),
    flipped: p.flipped,
    color: p.color,
  }))
}
function withZ(pieces: PiecePlacement[]): PieceState[] {
  return pieces.map((p, i) => ({
    ...p,
    z: i,
  }))
}
function categoryForChapter(chapterId: string | undefined): string {
  switch (chapterId) {
    case 'animals':
      return '动物王国'
    case 'people':
      return '人物百态'
    case 'transport':
      return '交通世界'
    case 'architecture':
      return '建筑天地'
    case 'creative':
      return '创意图形'
    default:
      return '创意图形'
  }
}
function loadInitial(workParam: string | null, fromParam: string | null): InitialData {
  const state = useAppStore.getState()
  if (workParam) {
    const work = state.works.find((w) => w.id === workParam)
    if (work) {
      return {
        pieces: withZ(
          centerPieces(work.pieces, 12, 8).map((p) => ({
            ...p,
            color: p.color,
          })),
        ),
        title: work.title,
        category: work.category,
        description: work.description ?? '',
        editingWorkId: work.id,
        restoredDraft: false,
        source: 'work',
      }
    }
  }
  if (fromParam) {
    const level = getLevelById(fromParam)
    if (level) {
      return {
        pieces: makeWorkshopPiecesFromLayout(level.solution),
        title: t('{p0} · 我的版本', {
          p0: level.title,
        }),
        category: categoryForChapter(level.chapterId),
        description: t('从关卡「{p0}」改编的创作', {
          p0: level.title,
        }),
        editingWorkId: null,
        restoredDraft: false,
        source: 'level',
      }
    }
  }
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    if (raw) {
      const draft = JSON.parse(raw) as {
        title?: string
        category?: string
        description?: string
        pieces?: PieceState[]
        editingWorkId?: string | null
      }
      if (Array.isArray(draft.pieces) && draft.pieces.length === 7) {
        return {
          pieces: withZ(centerPieces(draft.pieces as PiecePlacement[], 12, 8)),
          title: draft.title || t('未命名作品'),
          category: draft.category || '创意图形',
          description: draft.description || '',
          editingWorkId: draft.editingWorkId ?? null,
          restoredDraft: true,
          source: 'draft',
        }
      }
    }
  } catch {
    // ignore malformed draft
  }
  return {
    pieces: makeWorkshopInitialPieces(),
    title: t('未命名作品'),
    category: '创意图形',
    description: '',
    editingWorkId: null,
    restoredDraft: false,
    source: 'blank',
  }
}
export function CreatePage() {
  const [params] = useSearchParams()
  const workParam = params.get('work')
  const fromParam = params.get('from')
  const works = useAppStore((s) => s.works)
  const saveWork = useAppStore((s) => s.saveWork)
  const settings = useAppStore((s) => s.settings)
  const initial = useMemo(() => loadInitial(workParam, fromParam), [workParam, fromParam])
  const [pieces, setPieces] = useState<PieceState[]>(initial.pieces)
  const piecesRef = useRef(pieces)
  piecesRef.current = pieces
  const [past, setPast] = useState<PieceState[][]>([])
  const [future, setFuture] = useState<PieceState[][]>([])
  const [selectedId, setSelectedId] = useState<PieceId | null>(null)
  const selectedIdRef = useRef<PieceId | null>(null)
  selectedIdRef.current = selectedId
  const [tool, setTool] = useState<Tool>('select')
  const [showGrid, setShowGrid] = useState(true)
  const [previewMode, setPreviewMode] = useState<PreviewMode>('edit')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({
    x: 0,
    y: 0,
  })
  const [guides, setGuides] = useState<SnapGuides | null>(null)
  const [dragId, setDragId] = useState<PieceId | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const panRef = useRef<PanState | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [title, setTitle] = useState(initial.title)
  const [category, setCategory] = useState(initial.category)
  const [description, setDescription] = useState(initial.description)
  const [editingWorkId, setEditingWorkId] = useState<string | null>(initial.editingWorkId)
  const [shareWork, setShareWork] = useState<WorkRecord | null>(null)
  const [posterOpen, setPosterOpen] = useState(false)
  const [communityWork, setCommunityWork] = useState<WorkRecord | null>(null)
  const [communityOpen, setCommunityOpen] = useState(false)
  const [toast, setToast] = useState<{
    text: string
    tone?: 'ok' | 'warn'
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null)
  const firstLoadRef = useRef(true)
  const toastTimer = useRef<number | null>(null)
  const showToast = useCallback((text: string, tone: 'ok' | 'warn' = 'ok') => {
    setToast({
      text,
      tone,
    })
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])
  const applyLoaded = useCallback(
    (data: InitialData) => {
      setPieces(data.pieces)
      piecesRef.current = data.pieces
      setPast([])
      setFuture([])
      setSelectedId(null)
      selectedIdRef.current = null
      setTitle(data.title)
      setCategory(data.category)
      setDescription(data.description)
      setEditingWorkId(data.editingWorkId)
      setTool('select')
      setPreviewMode('edit')
      setZoom(1)
      setPan({
        x: 0,
        y: 0,
      })
      setGuides(null)
      setDragId(null)
      dragRef.current = null
      if (data.restoredDraft) showToast(t('已恢复上次未完成的草稿'))
    },
    [showToast],
  )

  // Reload when query params change (e.g. from level → saved work).
  useEffect(() => {
    if (firstLoadRef.current) {
      firstLoadRef.current = false
      if (initial.restoredDraft) showToast(t('已恢复上次未完成的草稿'))
      return
    }
    applyLoaded(initial)
  }, [initial, applyLoaded, showToast])

  // Auto-save draft (debounced).
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({
            title,
            category,
            description,
            pieces: cleanForSave(pieces),
            editingWorkId,
            savedAt: Date.now(),
          }),
        )
        setDraftSavedAt(Date.now())
      } catch {
        // localStorage may be unavailable (private mode)
      }
    }, 600)
    return () => window.clearTimeout(id)
  }, [pieces, title, category, description, editingWorkId])

  // ---------------------------------------------------------------------------
  // History helpers
  // ---------------------------------------------------------------------------
  const commit = useCallback((next: PieceState[], snapshot?: PieceState[]) => {
    const before = snapshot ?? clonePieces(piecesRef.current)
    setPast((prev) => [...prev.slice(-49), before])
    setFuture([])
    setPieces(next)
    piecesRef.current = next
  }, [])
  const undo = useCallback(() => {
    if (!past.length) return
    const prev = past[past.length - 1]
    const current = clonePieces(piecesRef.current)
    setPast(past.slice(0, -1))
    setFuture([current, ...future].slice(0, 50))
    setPieces(prev)
    piecesRef.current = prev
    setGuides(null)
  }, [future, past])
  const redo = useCallback(() => {
    if (!future.length) return
    const next = future[0]
    const current = clonePieces(piecesRef.current)
    setFuture(future.slice(1))
    setPast([...past, current].slice(-50))
    setPieces(next)
    piecesRef.current = next
  }, [future, past])
  /** 创作画布没有目标剪影与参考解，只在拼块之间做几何吸附（并保留 0.5 网格兜底） */
  const computeSnap = useCallback((piece: PieceState, rawX: number, rawY: number) => {
    const others = piecesRef.current.filter((p) => p.id !== piece.id)
    return snapPiecePosition({ piece: { ...piece, x: rawX, y: rawY }, others })
  }, [])
  const applyRotation = useCallback(
    (id: PieceId, delta: number) => {
      const before = clonePieces(piecesRef.current)
      const target = before.find((p) => p.id === id)
      if (!target) return
      const rotated = { ...target, rotation: normalizeAngleValue(target.rotation + delta) }
      let position = { x: rotated.x, y: rotated.y }
      const snapped = computeSnap(rotated, rotated.x, rotated.y)
      if (snapped.kind !== 'none' && snapped.kind !== 'grid') position = { x: snapped.x, y: snapped.y }
      const next = before.map((p) => (p.id === id ? { ...p, ...position, rotation: rotated.rotation } : p))
      commit(next, before)
    },
    [commit, computeSnap],
  )
  const applyFlip = useCallback(
    (id: PieceId) => {
      const before = clonePieces(piecesRef.current)
      const target = before.find((p) => p.id === id)
      if (!target) return
      const flipped = flipPieceHorizontally(target)
      let position = { x: flipped.x, y: flipped.y }
      const snapped = computeSnap(flipped, flipped.x, flipped.y)
      if (snapped.kind !== 'none' && snapped.kind !== 'grid') position = { x: snapped.x, y: snapped.y }
      const next = before.map((p) => (p.id === id ? { ...p, ...position, rotation: flipped.rotation, flipped: flipped.flipped } : p))
      commit(next, before)
    },
    [commit, computeSnap],
  )
  // 旋转圆环：拖动过程中实时预览（不入历史），松手时统一吸附位置并提交
  const ringBeforeRef = useRef<PieceState[] | null>(null)
  const handleRingRotateStart = useCallback(() => {
    ringBeforeRef.current = clonePieces(piecesRef.current)
    setGuides(null)
  }, [])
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
      const snapped = computeSnap(rotated, rotated.x, rotated.y)
      if (snapped.kind !== 'none' && snapped.kind !== 'grid') position = { x: snapped.x, y: snapped.y }
      const next = before.map((p) => (p.id === id ? { ...p, ...position, rotation } : p))
      const changed = rotation !== target.rotation || position.x !== target.x || position.y !== target.y
      if (!changed) return
      setPieces(next)
      piecesRef.current = next
      commit(next, before)
    },
    [commit, computeSnap],
  )
  const applyColor = useCallback(
    (id: PieceId, color: string) => {
      const before = clonePieces(piecesRef.current)
      const next = before.map((p) =>
        p.id === id
          ? {
              ...p,
              color,
            }
          : p,
      )
      commit(next, before)
    },
    [commit],
  )
  const applyPreset = useCallback(
    (colors: Record<PieceId, string>) => {
      const before = clonePieces(piecesRef.current)
      const next = before.map((p) => ({
        ...p,
        color: colors[p.id] ?? p.color,
      }))
      commit(next, before)
      showToast(t('已应用整体配色'))
    },
    [commit, showToast],
  )
  const setPiecePosition = useCallback(
    (id: PieceId, axis: 'x' | 'y', raw: number) => {
      if (!Number.isFinite(raw)) return
      const current = piecesRef.current.find((p) => p.id === id)
      if (!current) return
      // 经典 90° 朝向吸附到 0.5 网格；45° 旋转的混排拼块允许 0.01 精度
      const rounded = isAxisAlignedRotation(current.rotation) ? Math.round(raw / GRID) * GRID : Math.round(raw * 100) / 100
      const value = clamp(rounded, 0.5, axis === 'x' ? CANVAS.width - 0.5 : CANVAS.height - 0.5)
      if (Math.abs(current[axis] - value) < 1e-6) return
      const before = clonePieces(piecesRef.current)
      const next = before.map((p) =>
        p.id === id
          ? {
              ...p,
              [axis]: value,
            }
          : p,
      )
      commit(next, before)
    },
    [commit],
  )
  const resetSelectedColor = useCallback(() => {
    if (!selectedId) return
    const defaults: Record<PieceId, string> = {
      L1: '#5B8DEF',
      L2: '#B18CE8',
      M1: '#5DBB80',
      S1: '#F4CF4B',
      S2: '#EF8FB4',
      Q1: '#EF8A4E',
      P1: '#7EA9F6',
    }
    applyColor(selectedId, defaults[selectedId])
  }, [applyColor, selectedId])
  const handleNew = useCallback(() => {
    const fresh: InitialData = {
      pieces: makeWorkshopInitialPieces(),
      title: t('未命名作品'),
      category: '创意图形',
      description: '',
      editingWorkId: null,
      restoredDraft: false,
      source: 'blank',
    }
    applyLoaded(fresh)
    try {
      localStorage.removeItem(DRAFT_KEY)
    } catch {
      // ignore
    }
    showToast(t('已新建空白画布'))
  }, [applyLoaded, showToast])

  // ---------------------------------------------------------------------------
  // Zoom / pan
  // ---------------------------------------------------------------------------
  const viewW = CANVAS.width / zoom
  const viewH = CANVAS.height / zoom
  const maxPanX = (CANVAS.width - viewW) / 2
  const maxPanY = (CANVAS.height - viewH) / 2
  const clampedPanX = clamp(pan.x, -maxPanX, maxPanX)
  const clampedPanY = clamp(pan.y, -maxPanY, maxPanY)
  const viewX = maxPanX + clampedPanX
  const viewY = maxPanY + clampedPanY
  const changeZoom = useCallback((nextZoom: number) => {
    const z = clamp(nextZoom, 1, 2.6)
    setZoom(z)
    setPan((prev) => {
      const limitX = (CANVAS.width - CANVAS.width / z) / 2
      const limitY = (CANVAS.height - CANVAS.height / z) / 2
      return {
        x: clamp(prev.x, -limitX, limitX),
        y: clamp(prev.y, -limitY, limitY),
      }
    })
  }, [])
  const resetView = useCallback(() => {
    setZoom(1)
    setPan({
      x: 0,
      y: 0,
    })
  }, [])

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
    if (previewMode === 'silhouette') return
    e.stopPropagation()
    e.preventDefault()
    const piece = piecesRef.current.find((p) => p.id === id)
    if (!piece) return
    setSelectedId(id)
    selectedIdRef.current = id
    if (tool === 'rotate') {
      applyRotation(id, 45)
      return
    }
    if (tool === 'flip') {
      applyFlip(id)
      return
    }
    const before = clonePieces(piecesRef.current)
    const world = toWorld(e.clientX, e.clientY)
    const maxZ = Math.max(...before.map((p) => p.z))
    const withTop = before.map((p) =>
      p.id === id
        ? {
            ...p,
            z: maxZ + 1,
          }
        : p,
    )
    setPieces(withTop)
    piecesRef.current = withTop
    dragRef.current = {
      id,
      offsetX: world.x - piece.x,
      offsetY: world.y - piece.y,
      startX: piece.x,
      startY: piece.y,
      before,
      pointerId: e.pointerId,
      lastX: piece.x,
      lastY: piece.y,
      lastRawX: piece.x,
      lastRawY: piece.y,
      moved: false,
    }
    setDragId(id)
    try {
      svgRef.current?.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
  }
  const handleBackgroundPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (previewMode === 'silhouette') {
      setPreviewMode('edit')
      return
    }
    if (e.target !== e.currentTarget && (e.target as Element).getAttribute('data-bg') !== 'true') return
    setSelectedId(null)
    selectedIdRef.current = null
    if (zoom > 1) {
      const world = toWorld(e.clientX, e.clientY)
      panRef.current = {
        startWorldX: world.x,
        startWorldY: world.y,
        startPanX: clampedPanX,
        startPanY: clampedPanY,
        pointerId: e.pointerId,
      }
      try {
        svgRef.current?.setPointerCapture(e.pointerId)
      } catch {
        // ignore
      }
    }
  }
  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const panState = panRef.current
    if (panState) {
      const world = toWorld(e.clientX, e.clientY)
      setPan({
        x: clamp(panState.startPanX + (panState.startWorldX - world.x), -maxPanX, maxPanX),
        y: clamp(panState.startPanY + (panState.startWorldY - world.y), -maxPanY, maxPanY),
      })
      return
    }
    const drag = dragRef.current
    if (!drag) return
    const world = toWorld(e.clientX, e.clientY)
    const rawX = clamp(world.x - drag.offsetX, 0.5, CANVAS.width - 0.5)
    const rawY = clamp(world.y - drag.offsetY, 0.5, CANVAS.height - 0.5)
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
    if (panRef.current) {
      panRef.current = null
      try {
        svgRef.current?.releasePointerCapture(e.pointerId)
      } catch {
        // ignore
      }
      return
    }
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
      if (posterOpen) return
      const key = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'Escape') {
        setSelectedId(null)
        selectedIdRef.current = null
        return
      }
      if (key === 'v') setTool('select')
      else if (key === 'r') {
        e.preventDefault()
        if (selectedIdRef.current) applyRotation(selectedIdRef.current, e.shiftKey ? -45 : 45)
      } else if (key === 'f') {
        e.preventDefault()
        if (selectedIdRef.current) applyFlip(selectedIdRef.current)
      } else if (key === 'g') {
        setShowGrid((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ---------------------------------------------------------------------------
  // Derived
  // ---------------------------------------------------------------------------
  const sortedPieces = useMemo(() => {
    return [...pieces].sort((a, b) => {
      if (a.id === selectedId) return 1
      if (b.id === selectedId) return -1
      return a.z - b.z
    })
  }, [pieces, selectedId])
  const selectedPiece = pieces.find((p) => p.id === selectedId) ?? null
  const overlapInfo = useMemo(() => getOverlapInfo(pieces), [pieces])
  const silhouettePath = useMemo(() => multiPolygonToPath(unionPieces(pieces)), [pieces])
  const bbox = useMemo(() => {
    const pts = pieces.flatMap((p) => getPiecePolygon(p))
    if (!pts.length)
      return {
        width: 0,
        height: 0,
      }
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    return {
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    }
  }, [pieces])
  const cursorClass = previewMode === 'silhouette' ? 'cursor-pointer' : dragId ? 'cursor-grabbing' : zoom > 1 ? 'cursor-grab' : 'cursor-default'
  const toolLabel =
    previewMode === 'silhouette'
      ? t('剪影预览 · 点击任意处返回编辑')
      : tool === 'select'
        ? t('选择工具 · 拖动拼块，靠近拼块自动吸附')
        : tool === 'rotate'
          ? t('旋转工具 · 点击拼块顺时针旋转 45°')
          : t('翻转工具 · 点击拼块水平翻转')

  // ---------------------------------------------------------------------------
  // Save / share / export
  // ---------------------------------------------------------------------------
  const buildWork = useCallback((): WorkRecord => {
    const existing = editingWorkId ? works.find((w) => w.id === editingWorkId) : undefined
    return {
      id: editingWorkId ?? `work-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: title.trim() || t('未命名作品'),
      description: description.trim() || undefined,
      pieces: cleanForSave(piecesRef.current),
      category,
      author: settings.nickname?.trim() || '小小拼图家',
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      source: 'user',
      likes: existing?.likes ?? 0,
      plays: existing?.plays ?? 0,
      difficulty: 3,
    }
  }, [category, description, editingWorkId, settings.nickname, title, works])
  const handleSave = useCallback(
    (silent = false): WorkRecord => {
      const work = buildWork()
      saveWork(work)
      setEditingWorkId(work.id)
      if (!silent) showToast(t('已保存到「我的作品」'))
      return work
    },
    [buildWork, saveWork, showToast],
  )
  const handleExport = async () => {
    if (saving) return
    setSaving(true)
    try {
      await exportPiecesAsPng(cleanForSave(piecesRef.current), title.trim() || t('七巧作品'), previewMode === 'silhouette' ? 'silhouette' : 'color')
      showToast(t('PNG 已开始下载'))
    } catch (err) {
      showToast((err as Error).message || t('导出失败，请重试'), 'warn')
    } finally {
      setSaving(false)
    }
  }
  const handlePublish = () => {
    const work = handleSave(true)
    // 发布挑战直接进入分享图弹窗（内含挑战链接、复制与打开挑战页预览）
    setShareWork(work)
    setPosterOpen(true)
  }
  const handlePublishCommunity = () => {
    const work = handleSave(true)
    setCommunityWork(work)
    setCommunityOpen(true)
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <div className="container-page pb-20 pt-6 sm:pt-8">
      <Breadcrumbs
        className="mb-4"
        items={[
          {
            name: t('首页'),
            to: '/',
          },
          {
            name: t('创作工坊'),
          },
        ]}
      />
      {/* 页面标题与说明 */}
      <header className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <span className="eyebrow">
            <span className="h-2 w-2 rounded-full bg-brand-purple" /> {t('Create · 创作工坊')}{' '}
          </span>
          <h1 className="display mt-2 text-[28px] text-ink sm:text-[34px]">{t('在线拼七巧板，出你自己的题。')}</h1>
        </div>
        <p className="max-w-md text-[13.5px] leading-relaxed text-muted">
          {t('在自由画布上拖动、旋转、翻转七块标准七巧板，一键生成黑色剪影，导出 PNG，发布成挑战链接，或分享到剪影广场让其他玩家挑战。')}{' '}
        </p>
      </header>

      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-[220px] flex-1 items-center gap-3">
          <Link to="/gallery" className="btn-icon" aria-label={t('返回作品图鉴')}>
            <ChevronLeft size={18} />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 whitespace-nowrap text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
              <span className="h-2 w-2 rounded-full bg-brand-purple" /> {t('创作工坊')} <span className="hidden text-muted/50 sm:inline">·</span>
              <span className="hidden font-medium normal-case tracking-normal text-muted sm:inline">
                {draftSavedAt ? t('草稿已自动保存') : t('自由排列七块板')}
              </span>
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={30}
              placeholder={t('给作品起个名字')}
              aria-label={t('作品名称')}
              className="mt-1 w-full max-w-md truncate rounded-lg border border-transparent bg-transparent px-0 py-0.5 text-[24px] font-extrabold tracking-[-0.03em] text-ink transition-colors placeholder:text-muted/50 hover:border-line focus:border-line focus:bg-white focus:px-2 sm:text-[28px]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleNew} className="btn btn-outline btn-sm">
            <Trash2 size={14} /> {t('新建')}{' '}
          </button>
          <Link to="/profile?tab=works" className="btn btn-outline btn-sm">
            <Layers size={14} /> {t('我的作品')}{' '}
          </Link>
          <button type="button" onClick={() => handleSave()} className="btn btn-primary btn-sm">
            <Save size={15} /> {t('保存作品')}{' '}
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[64px_minmax(0,1fr)_300px] lg:items-start">
        {/* Left toolbar */}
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

        {/* Canvas column */}
        <section className="min-w-0">
          <div className="card overflow-hidden p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-3 pt-1 sm:px-2">
              <div className="flex items-center gap-2.5">
                <h2 className="text-[15px] font-bold text-ink">{t('创作画布')}</h2>
                <span className="chip bg-paper-deep text-[11px]">{t('七块板 · 全部可用 7 / 7')}</span>
              </div>
              <div className="flex items-center gap-2">
                {overlapInfo.total > 0.004 && <span className="chip bg-brand-orange/12 text-[11px] text-brand-orange">{t('拼块有重叠')}</span>}
                {previewMode === 'silhouette' && (
                  <span className="chip bg-ink text-[11px] text-white">
                    <Sparkles size={12} /> {t('剪影预览')}{' '}
                  </span>
                )}
              </div>
            </div>

            <div className="relative overflow-hidden rounded-[22px] border border-line bg-white shadow-canvas">
              <svg
                ref={svgRef}
                viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
                className={cn('block aspect-[3/2] h-auto w-full touch-none select-none', cursorClass)}
                role="application"
                aria-label={t('自由创作画布')}
                onPointerDown={handleBackgroundPointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <defs>
                  <pattern id="ws-dots" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
                    <circle cx="0.25" cy="0.25" r="0.032" fill="#20242E" opacity="0.16" />
                  </pattern>
                  <filter id="ws-shadow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="0.12" stdDeviation="0.14" floodColor="#20242E" floodOpacity="0.2" />
                  </filter>
                </defs>

                <rect x="0" y="0" width={CANVAS.width} height={CANVAS.height} fill="#FFFFFF" data-bg="true" />
                {showGrid && <rect x="0" y="0" width={CANVAS.width} height={CANVAS.height} fill="url(#ws-dots)" pointerEvents="none" />}

                {/* center crosshair */}
                {previewMode === 'edit' && (
                  <g pointerEvents="none" opacity="0.5">
                    <line x1={CANVAS.width / 2} y1="0.6" x2={CANVAS.width / 2} y2="1.1" stroke="#C9C5BC" strokeWidth="0.04" />
                    <line x1={CANVAS.width / 2} y1={CANVAS.height - 1.1} x2={CANVAS.width / 2} y2={CANVAS.height - 0.6} stroke="#C9C5BC" strokeWidth="0.04" />
                    <line x1="0.6" y1={CANVAS.height / 2} x2="1.1" y2={CANVAS.height / 2} stroke="#C9C5BC" strokeWidth="0.04" />
                    <line x1={CANVAS.width - 1.1} y1={CANVAS.height / 2} x2={CANVAS.width - 0.6} y2={CANVAS.height / 2} stroke="#C9C5BC" strokeWidth="0.04" />
                  </g>
                )}

                {/* guides */}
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
                        key={`ws-snap-seg-${i}`}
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
                      <circle key={`ws-snap-pt-${i}`} cx={pt.x} cy={pt.y} r="0.17" fill="#B18CE8" opacity="0.9" />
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
                          filter: isDragging || isSelected ? 'url(#ws-shadow)' : undefined,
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

                {/* 选中拼块的旋转圆环：拖动旋转 / 点击箭头 ±45° / 点击顶部按钮翻转 */}
                {previewMode === 'edit' && tool === 'select' && selectedPiece && dragId !== selectedPiece.id && (
                  <RotationRing
                    piece={selectedPiece}
                    accent="#B18CE8"
                    viewBounds={{ minX: viewX, minY: viewY, maxX: viewX + viewW, maxY: viewY + viewH }}
                    onRotateStep={(delta) => applyRotation(selectedPiece.id, delta)}
                    onRotateStart={handleRingRotateStart}
                    onRotatePreview={handleRingRotatePreview}
                    onRotateCommit={handleRingRotateCommit}
                    onRotateCancel={handleRingRotateCancel}
                    onFlip={() => applyFlip(selectedPiece.id)}
                  />
                )}
              </svg>

              {/* floating labels */}
              <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
                <span className="chip bg-white/85 text-[11px] text-ink-soft shadow-soft backdrop-blur">
                  <span className={cn('h-1.5 w-1.5 rounded-full', previewMode === 'silhouette' ? 'bg-ink' : 'bg-brand-purple')} />
                  {toolLabel}
                </span>
              </div>

              {/* zoom controls */}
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
                  <Hand size={12} /> {t('拖动空白处平移画布')}{' '}
                </div>
              )}
            </div>

            {/* Bottom action bar */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-0.5">
              <div className="flex items-center gap-1 rounded-full bg-paper-deep p-1">
                <button
                  type="button"
                  onClick={() => setPreviewMode('edit')}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-all',
                    previewMode === 'edit' ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  <Palette size={14} /> {t('展示模式')}{' '}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('silhouette')}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-all',
                    previewMode === 'silhouette' ? 'bg-ink text-white shadow-sm' : 'text-ink-soft hover:text-ink',
                  )}
                >
                  <Sparkles size={14} /> {t('剪影预览')}{' '}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={handleExport} disabled={saving} className="btn btn-outline btn-sm">
                  <Download size={15} /> {saving ? t('导出中…') : t('导出 PNG')}
                </button>
                <button type="button" onClick={handlePublishCommunity} className="btn btn-outline btn-sm">
                  <Globe2 size={15} /> {t('发布到剪影广场')}{' '}
                </button>
                <button type="button" onClick={handlePublish} className="btn btn-primary btn-sm">
                  <Share2 size={15} /> {t('发布为挑战')}{' '}
                </button>
              </div>
            </div>
          </div>

          {/* mobile info */}
          <div className="mt-3 flex items-center justify-between gap-2 px-2 text-xs text-muted lg:hidden">
            <span>
              {selectedPiece
                ? t('已选中：{p0} {p1}', {
                    p0: PIECE_DEFS[selectedPiece.type].name,
                    p1: selectedPiece.id,
                  })
                : t('点击拼块查看属性')}
            </span>
            <span>
              {t('作品尺寸')} {bbox.width.toFixed(1)} × {bbox.height.toFixed(1)}
            </span>
          </div>
        </section>

        {/* Right properties panel */}
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <div className="card p-5">
            {selectedPiece ? (
              <>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-4 w-4 rounded-full border-2 border-white shadow-sm"
                      style={{
                        backgroundColor: selectedPiece.color,
                      }}
                    />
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
                      <RotateCcw size={14} /> {t('左转 45°')}{' '}
                    </button>
                    <button type="button" onClick={() => applyRotation(selectedPiece.id, 45)} className="btn btn-soft btn-sm">
                      <RotateCw size={14} /> {t('右转 45°')}{' '}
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
                    <button type="button" onClick={resetSelectedColor} className="text-[11px] font-semibold text-muted hover:text-ink">
                      {t('恢复默认')}{' '}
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
                        style={{
                          backgroundColor: color,
                        }}
                        aria-label={t('选择颜色 {p0}', {
                          p0: color,
                        })}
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
                  {t('点击画布中的任意拼块，即可调整位置、旋转、翻转与颜色。也可以直接拖动它们自由组合。')}{' '}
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

          <div className="card p-5">
            <h3 className="text-[14px] font-bold text-ink">{t('整体配色')}</h3>
            <p className="mt-1 text-[11.5px] text-muted">{t('一键替换七块板的颜色方案')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => applyPreset(preset.colors)}
                  className="flex items-center gap-1.5 rounded-2xl border border-line bg-white px-2.5 py-2.5 text-left transition-all hover:border-ink"
                >
                  <span className="flex -space-x-2">
                    {PIECE_ORDER.slice(0, 4).map((id) => (
                      <span
                        key={id}
                        className="h-3.5 w-3.5 rounded-full border border-white"
                        style={{
                          backgroundColor: preset.colors[id],
                        }}
                      />
                    ))}
                  </span>
                  <span className="whitespace-nowrap text-[12px] font-bold text-ink-soft">{t(preset.name)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="card p-5">
            <h3 className="text-[14px] font-bold text-ink">{t('作品信息')}</h3>
            <div className="mt-3 space-y-3">
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-ink-soft" htmlFor="work-category">
                  {t('分类')}{' '}
                </label>
                <select id="work-category" value={category} onChange={(e) => setCategory(e.target.value)} className="field">
                  {WORK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {categoryLabel(c)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-ink-soft" htmlFor="work-desc">
                  {t('一句话说明')}{' '}
                </label>
                <textarea
                  id="work-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                  maxLength={80}
                  placeholder={t('这个图形让你想到了什么？')}
                  className="w-full resize-none rounded-2xl border border-line-strong bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-ink transition-colors placeholder:text-muted/60 focus:border-brand-blue focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span>
                  {t('创作者：')}
                  {displayNickname(settings.nickname)}
                </span>
                <span>{editingWorkId ? t('正在编辑已保存作品') : t('尚未保存')}</span>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Share poster modal：发布挑战直接弹出，集成挑战链接、复制与打开挑战页预览 */}
      <SharePosterModal open={posterOpen} onClose={() => setPosterOpen(false)} work={shareWork} />
      <CommunityPublishModal open={communityOpen} onClose={() => setCommunityOpen(false)} work={communityWork} />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{
              opacity: 0,
              y: 18,
              scale: 0.96,
            }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
            }}
            exit={{
              opacity: 0,
              y: 12,
              scale: 0.97,
            }}
            className="fixed bottom-6 left-1/2 z-[90] flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lift"
          >
            {toast.tone === 'warn' ? <RotateCcw size={14} className="shrink-0 text-brand-yellow" /> : <Check size={14} className="shrink-0 text-brand-green" />}
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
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
