/**
 * 工作台画布逻辑（与创作工坊同款交互）：拖动、45° 旋转圆环、翻转、吸附、缩放平移、撤销重做。
 * 从 `CreatePage` 的画布实现中抽取，供关卡编辑页复用。
 */
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  clonePieces,
  flipPieceHorizontally,
  getOverlapInfo,
  getPiecePolygon,
  multiPolygonToPath,
  normalizeAngleValue,
  unionPieces,
} from '../engine/geometry'
import { isAxisAlignedRotation, settlePiecePosition, snapPiecePosition, type SnapGuides } from '../engine/snapping'
import { PIECE_ID_TO_TYPE } from '../engine/pieces'
import { CANVAS, type PieceId, type PiecePlacement, type PieceState } from '../engine/types'
import { clamp } from '../utils/format'

const GRID = 0.5

export type WorkspaceTool = 'select' | 'rotate' | 'flip'
export type WorkspacePreviewMode = 'edit' | 'silhouette'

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

/** 七块板 → 可保存的参考解（不含内部 z 字段）。 */
export function toPlacements(pieces: PieceState[]): PiecePlacement[] {
  return pieces.map((p) => ({
    id: p.id,
    type: PIECE_ID_TO_TYPE[p.id],
    x: Math.round(p.x * 10000) / 10000,
    y: Math.round(p.y * 10000) / 10000,
    rotation: normalizeAngleValue(p.rotation),
    flipped: p.flipped,
    color: p.color,
  }))
}

/** 参考解 → 画布状态（补齐 z 层叠顺序）。 */
export function toStates(pieces: PiecePlacement[]): PieceState[] {
  return pieces.map((p, i) => ({ ...p, z: i }))
}

export function useWorkspaceBoard(initialPieces: PieceState[], options: { onChange?: (pieces: PieceState[]) => void } = {}) {
  const { onChange } = options
  const [pieces, setPieces] = useState<PieceState[]>(initialPieces)
  const piecesRef = useRef(pieces)
  piecesRef.current = pieces
  const [past, setPast] = useState<PieceState[][]>([])
  const [future, setFuture] = useState<PieceState[][]>([])
  const [selectedId, setSelectedId] = useState<PieceId | null>(null)
  const selectedIdRef = useRef<PieceId | null>(null)
  selectedIdRef.current = selectedId
  const [tool, setTool] = useState<WorkspaceTool>('select')
  const [showGrid, setShowGrid] = useState(true)
  const [previewMode, setPreviewMode] = useState<WorkspacePreviewMode>('edit')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [guides, setGuides] = useState<SnapGuides | null>(null)
  const [dragId, setDragId] = useState<PieceId | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const panRef = useRef<PanState | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)

  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  useEffect(() => {
    onChangeRef.current?.(pieces)
  }, [pieces])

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

  /** 拼块之间做几何吸附（顶点/边对齐 + 0.5 网格兜底），不参考关卡剪影 */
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
  const applyColor = useCallback(
    (id: PieceId, color: string) => {
      const before = clonePieces(piecesRef.current)
      const next = before.map((p) => (p.id === id ? { ...p, color } : p))
      commit(next, before)
    },
    [commit],
  )
  const setPiecePosition = useCallback(
    (id: PieceId, axis: 'x' | 'y', raw: number) => {
      if (!Number.isFinite(raw)) return
      const current = piecesRef.current.find((p) => p.id === id)
      if (!current) return
      // 90° 朝向吸附到 0.5 网格；45° 旋转的混排拼块允许 0.01 精度
      const rounded = isAxisAlignedRotation(current.rotation) ? Math.round(raw / GRID) * GRID : Math.round(raw * 100) / 100
      const value = clamp(rounded, 0.5, axis === 'x' ? CANVAS.width - 0.5 : CANVAS.height - 0.5)
      if (Math.abs(current[axis] - value) < 1e-6) return
      const before = clonePieces(piecesRef.current)
      const next = before.map((p) => (p.id === id ? { ...p, [axis]: value } : p))
      commit(next, before)
    },
    [commit],
  )

  // 旋转圆环：拖动实时预览（不入历史），松手时吸附位置并提交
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

  // 缩放 / 平移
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
      return { x: clamp(prev.x, -limitX, limitX), y: clamp(prev.y, -limitY, limitY) }
    })
  }, [])
  const resetView = useCallback(() => {
    setZoom(1)
    setPan({ x: 0, y: 0 })
  }, [])

  // 指针交互
  const toWorld = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const ctm = svg.getScreenCTM()
    if (!ctm) return { x: 0, y: 0 }
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const world = pt.matrixTransform(ctm.inverse())
    return { x: world.x, y: world.y }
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
    const withTop = before.map((p) => (p.id === id ? { ...p, z: maxZ + 1 } : p))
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
    const next = piecesRef.current.map((p) => (p.id === drag.id ? { ...p, x, y } : p))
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
    const finalPieces = piecesRef.current.map((p) => (p.id === drag.id ? { ...p, ...finalPos } : p))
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

  // 键盘快捷键（输入框内不触发）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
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
    if (!pts.length) return { width: 0, height: 0 }
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) }
  }, [pieces])

  return {
    pieces,
    piecesRef,
    past,
    future,
    undo,
    redo,
    commit,
    selectedId,
    setSelectedId,
    selectedIdRef,
    selectedPiece,
    tool,
    setTool,
    showGrid,
    setShowGrid,
    previewMode,
    setPreviewMode,
    zoom,
    changeZoom,
    resetView,
    view: { x: viewX, y: viewY, w: viewW, h: viewH },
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
  }
}

export type WorkspaceBoard = ReturnType<typeof useWorkspaceBoard>
