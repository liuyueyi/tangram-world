import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { FlipHorizontal2, Lock, LockOpen, RotateCcw, RotateCw, Undo2 } from 'lucide-react'
import { t } from '../../i18n'
import { PIECE_DEFS, PIECE_ORDER, TRAY_POSITIONS } from '../../engine/pieces'
import {
  boundsOfMulti,
  boundsOfPoints,
  getPiecePolygon,
  pointsToSvg,
} from '../../engine/geometry'
import { snapPiecePosition, type SnapGuides } from '../../engine/snapping'
import { CANVAS, type MultiPolygon, type PieceId, type PiecePlacement, type PieceState, type Point } from '../../engine/types'
import { cn } from '../../utils/format'
import { RotationRing } from './RotationRing'

/** 手指移动超过该距离（CSS px）才判定为拖动，避免轻点被误判为拖拽 */
const DRAG_START_PX = 7
/** 已锁定拼块的长按解锁时长 */
const LONG_PRESS_MS = 420

interface MobileDrag {
  id: PieceId
  source: 'tray' | 'canvas'
  startClientX: number
  startClientY: number
  offsetX: number
  offsetY: number
  startX: number
  startY: number
  before: PieceState[]
  pointerId: number
  active: boolean
  clientX: number
  clientY: number
  preview: Point | null
}

export interface MobileBoardProps {
  pieces: PieceState[]
  selectedId: PieceId | null
  lockedIds: Set<PieceId>
  targetSilhouette: MultiPolygon
  /** 参考解：用于把拼块磁吸到正确槽位 */
  solution: PiecePlacement[]
  targetPath: string
  hintLevel: number
  hintGhost: { id: string; points: string; color: string }[]
  ghostPath: string
  ringHint: { x: number; y: number; color: string } | null
  completed: boolean
  accent: string
  dragId: PieceId | null
  onSelect: (id: PieceId | null) => void
  /** 拖拽过程中的实时位置更新（不进入历史记录） */
  onLivePieces: (next: PieceState[]) => void
  /** 落点提交（进入历史记录并判定通关） */
  onCommit: (next: PieceState[], snapshot?: PieceState[]) => void
  onDragIdChange: (id: PieceId | null) => void
  onLock: (id: PieceId) => void
  onUnlock: (id: PieceId) => void
  onRotate: (delta: number) => void
  onFlip: () => void
  onStartTimer: () => void
  onSelectSound: () => void
  onSnapSound: () => void
  onRotateSound: () => void
}

/** 统一图元视口尺寸，让七块板在托盘与浮层中保持真实的大小比例 */
const GLYPH_SIDE = 4.9

/** 把单块拼块渲染为居中、保持真实比例的图元（用于托盘格子与跟手浮层） */
function pieceGlyphView(piece: PieceState) {
  const poly = getPiecePolygon({ ...piece, x: 0, y: 0 })
  const b = boundsOfPoints(poly)
  return {
    points: pointsToSvg(poly),
    viewBox: `${b.cx - GLYPH_SIDE / 2} ${b.cy - GLYPH_SIDE / 2} ${GLYPH_SIDE} ${GLYPH_SIDE}`,
  }
}

export function MobileBoard({
  pieces,
  selectedId,
  lockedIds,
  targetSilhouette,
  solution,
  targetPath,
  hintLevel,
  hintGhost,
  ghostPath,
  ringHint,
  completed,
  accent,
  dragId,
  onSelect,
  onLivePieces,
  onCommit,
  onDragIdChange,
  onLock,
  onUnlock,
  onRotate,
  onFlip,
  onStartTimer,
  onSelectSound,
  onSnapSound,
  onRotateSound,
}: MobileBoardProps) {
  const canvasRef = useRef<SVGSVGElement | null>(null)
  const boardWrapRef = useRef<HTMLDivElement | null>(null)
  const dragRef = useRef<MobileDrag | null>(null)
  const longPressRef = useRef<number | null>(null)
  const piecesRef = useRef(pieces)
  piecesRef.current = pieces
  const [dragVisual, setDragVisual] = useState<{ id: PieceId; clientX: number; clientY: number; size: number } | null>(null)
  const [preview, setPreview] = useState<{ id: PieceId; x: number; y: number } | null>(null)
  const [guides, setGuides] = useState<SnapGuides | null>(null)

  // 聚焦画布：按目标剪影包围盒动态确定正方形 viewBox，让剪影尽可能占满画布
  const boardView = useMemo(() => {
    const b = boundsOfMulti(targetSilhouette)
    const span = Math.max(b.width, b.height, 4)
    const side = Math.min(18, Math.max(8.5, span + 3.4))
    return { x: b.cx - side / 2, y: b.cy - side / 2, side }
  }, [targetSilhouette])
  const viewBox = `${boardView.x} ${boardView.y} ${boardView.side} ${boardView.side}`
  /** 画布上 1 世界单位对应的屏幕像素，用于让跟手浮层与落点 1:1 对齐 */
  const canvasUnitPx = useCallback(
    () => (canvasRef.current?.getBoundingClientRect().width ?? 348) / boardView.side,
    [boardView.side],
  )

  const canvasToWorld = useCallback((clientX: number, clientY: number): Point => {
    const svg = canvasRef.current
    if (!svg) return { x: 0, y: 0 }
    const ctm = svg.getScreenCTM()
    if (!ctm) return { x: 0, y: 0 }
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const world = pt.matrixTransform(ctm.inverse())
    return { x: world.x, y: world.y }
  }, [])

  const isInsideCanvas = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return false
    return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
  }, [])

  const clearLongPress = useCallback(() => {
    if (longPressRef.current !== null) {
      window.clearTimeout(longPressRef.current)
      longPressRef.current = null
    }
  }, [])

  const computeSnap = useCallback(
    (piece: PieceState, rawX: number, rawY: number) => {
      const clampedX = Math.min(CANVAS.width - 0.5, Math.max(0.5, rawX))
      const clampedY = Math.min(CANVAS.trayTop - 0.5, Math.max(0.5, rawY))
      const others = piecesRef.current.filter((p) => p.id !== piece.id && p.y < CANVAS.trayTop)
      return snapPiecePosition({
        piece: { ...piece, x: clampedX, y: clampedY },
        others,
        silhouette: targetSilhouette,
        solution,
      })
    },
    [solution, targetSilhouette],
  )

  // 旋转圆环：拖动过程中实时预览（不入历史），松手时统一吸附位置并提交
  const ringBeforeRef = useRef<PieceState[] | null>(null)
  const handleRingRotateStart = useCallback(() => {
    onStartTimer()
    ringBeforeRef.current = cloneSource(piecesRef.current)
    setGuides(null)
  }, [onStartTimer])
  const handleRingRotatePreview = useCallback(
    (rotation: number) => {
      if (!selectedId) return
      const next = piecesRef.current.map((p) => (p.id === selectedId ? { ...p, rotation } : p))
      piecesRef.current = next
      onLivePieces(next)
    },
    [onLivePieces, selectedId],
  )
  const handleRingRotateCancel = useCallback(() => {
    const before = ringBeforeRef.current
    ringBeforeRef.current = null
    if (!before) return
    piecesRef.current = before
    onLivePieces(before)
  }, [onLivePieces])
  const handleRingRotateCommit = useCallback(
    (rotation: number) => {
      const before = ringBeforeRef.current
      ringBeforeRef.current = null
      if (!before || !selectedId) return
      const target = before.find((p) => p.id === selectedId)
      if (!target) return
      const rotated = { ...target, rotation }
      let position = { x: rotated.x, y: rotated.y }
      if (rotated.y < CANVAS.trayTop) {
        const snapped = computeSnap(rotated, rotated.x, rotated.y)
        if (snapped.kind !== 'none' && snapped.kind !== 'grid') position = { x: snapped.x, y: snapped.y }
      }
      const next = before.map((p) => (p.id === selectedId ? { ...p, ...position, rotation } : p))
      const changed = rotation !== target.rotation || position.x !== target.x || position.y !== target.y
      if (!changed) return
      piecesRef.current = next
      onCommit(next, before)
    },
    [computeSnap, onCommit, selectedId],
  )

  const beginDrag = useCallback(
    (
      id: PieceId,
      source: 'tray' | 'canvas',
      e: ReactPointerEvent,
      offsetX: number,
      offsetY: number,
      before: PieceState[],
    ) => {
      const piece = before.find((p) => p.id === id)
      if (!piece) return
      onStartTimer()
      onSelect(id)
      onSelectSound()
      const maxZ = Math.max(...before.map((p) => p.z))
      const lifted = before.map((p) => (p.id === id ? { ...p, z: maxZ + 1 } : p))
      onLivePieces(lifted)
      dragRef.current = {
        id,
        source,
        startClientX: e.clientX,
        startClientY: e.clientY,
        offsetX,
        offsetY,
        startX: piece.x,
        startY: piece.y,
        before,
        pointerId: e.pointerId,
        active: false,
        clientX: e.clientX,
        clientY: e.clientY,
        preview: null,
      }
      onDragIdChange(id)
    },
    [onDragIdChange, onLivePieces, onSelect, onSelectSound, onStartTimer],
  )

  const handleTrayPointerDown = (id: PieceId, e: ReactPointerEvent<HTMLButtonElement>) => {
    if (completed) return
    e.preventDefault()
    clearLongPress()
    const before = cloneSource(piecesRef.current)
    // 托盘拼块居中跟随手指，手感更稳
    beginDrag(id, 'tray', e, 0, 0, before)
  }

  const handleCanvasPiecePointerDown = (id: PieceId, e: ReactPointerEvent<SVGGElement>) => {
    if (completed) return
    e.stopPropagation()
    e.preventDefault()
    clearLongPress()
    const before = cloneSource(piecesRef.current)
    const piece = before.find((p) => p.id === id)
    if (!piece) return
    onSelect(id)
    onSelectSound()
    if (lockedIds.has(id)) {
      // 已锁定的拼块：轻点只选中不拖动；长按解锁后可继续拖动
      longPressRef.current = window.setTimeout(() => {
        longPressRef.current = null
        onUnlock(id)
        const world = canvasToWorld(e.clientX, e.clientY)
        beginDrag(id, 'canvas', e, world.x - piece.x, world.y - piece.y, before)
      }, LONG_PRESS_MS)
      return
    }
    const world = canvasToWorld(e.clientX, e.clientY)
    beginDrag(id, 'canvas', e, world.x - piece.x, world.y - piece.y, before)
  }

  // 全局追踪拖动，支持从托盘跨越到画布
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY)
      if (!drag.active) {
        if (dist < DRAG_START_PX) return
        drag.active = true
      }
      drag.clientX = e.clientX
      drag.clientY = e.clientY
      setDragVisual({ id: drag.id, clientX: e.clientX, clientY: e.clientY, size: canvasUnitPx() * GLYPH_SIDE })

      const world = canvasToWorld(e.clientX, e.clientY)
      const rawX = world.x - drag.offsetX
      const rawY = world.y - drag.offsetY
      const inCanvas = isInsideCanvas(e.clientX, e.clientY)
      const piece = piecesRef.current.find((p) => p.id === drag.id)
      if (!piece) return
      const snapped = computeSnap(piece, rawX, rawY)
      drag.preview = inCanvas ? { x: snapped.x, y: snapped.y } : null
      setPreview(inCanvas ? { id: drag.id, x: snapped.x, y: snapped.y } : null)
      setGuides(inCanvas ? snapped.guides : null)
      if (drag.source === 'canvas') {
        const next = piecesRef.current.map((p) =>
          p.id === drag.id ? { ...p, x: snapped.x, y: snapped.y } : p,
        )
        onLivePieces(next)
      }
    }

    const finish = (e: PointerEvent) => {
      clearLongPress()
      const drag = dragRef.current
      if (!drag || drag.pointerId !== e.pointerId) return
      dragRef.current = null
      setDragVisual(null)
      setPreview(null)
      setGuides(null)
      onDragIdChange(null)

      if (!drag.active) {
        // 轻点：已解锁的托盘拼块不改动，仅保持选中
        return
      }
      if (!isInsideCanvas(e.clientX, e.clientY)) {
        // 放回原处：托盘拼块本就没动，画布拼块回退到拖动前
        if (drag.source === 'canvas') {
          onLivePieces(drag.before)
        }
        return
      }
      const world = canvasToWorld(e.clientX, e.clientY)
      const piece = drag.before.find((p) => p.id === drag.id)
      if (!piece) return
      const snapped = computeSnap(piece, world.x - drag.offsetX, world.y - drag.offsetY)
      const orig = drag.before.find((p) => p.id === drag.id)
      const changed = !orig || orig.x !== snapped.x || orig.y !== snapped.y
      const next = drag.before.map((p) =>
        p.id === drag.id
          ? { ...p, x: snapped.x, y: snapped.y, z: Math.max(...drag.before.map((q) => q.z)) + 1 }
          : p,
      )
      if (changed) {
        onCommit(next, drag.before)
        onSnapSound()
      } else {
        onLivePieces(drag.before)
      }
    }

    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }
  }, [canvasToWorld, canvasUnitPx, clearLongPress, computeSnap, isInsideCanvas, onCommit, onDragIdChange, onLivePieces, onLock, onSnapSound])

  // 点击画布空白处：若有选中的未锁定拼块，则轻点把它移动到该处（吸附到 0.5 格）
  const handleCanvasBackgroundDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (completed) return
    if (e.target !== e.currentTarget && (e.target as Element).getAttribute('data-board-bg') !== 'true') return
    clearLongPress()
    const targetId = selectedId
    const selectedPieceNow = targetId ? piecesRef.current.find((p) => p.id === targetId) : undefined
    const isLockedOnBoard = !!selectedPieceNow && targetId !== null && selectedPieceNow.y < CANVAS.trayTop && lockedIds.has(targetId)
    if (!targetId || !selectedPieceNow || isLockedOnBoard) {
      onSelect(null)
      return
    }
    const world = canvasToWorld(e.clientX, e.clientY)
    const before = cloneSource(piecesRef.current)
    const snapped = computeSnap(selectedPieceNow, world.x, world.y)
    const next = before.map((p) => (p.id === targetId ? { ...p, x: snapped.x, y: snapped.y } : p))
    onCommit(next, before)
    onSnapSound()
  }

  const sortedPieces = useMemo(
    () => [...pieces].sort((a, b) => (a.id === selectedId ? 1 : b.id === selectedId ? -1 : a.z - b.z)),
    [pieces, selectedId],
  )
  const selectedPiece = pieces.find((p) => p.id === selectedId) ?? null
  const selectedLocked = !!selectedPiece && selectedPiece.y < CANVAS.trayTop && lockedIds.has(selectedPiece.id)
  const trayPieces = useMemo(() => PIECE_ORDER.map((id) => pieces.find((p) => p.id === id)).filter(Boolean) as PieceState[], [pieces])
  const placedIds = useMemo(() => new Set(pieces.filter((p) => p.y < CANVAS.trayTop).map((p) => p.id)), [pieces])
  const dragPiece = dragVisual ? pieces.find((p) => p.id === dragVisual.id) ?? null : null

  return (
    <div className="flex flex-col gap-3" ref={boardWrapRef}>
      {/* 聚焦画布 */}
      <div className="relative overflow-hidden rounded-[20px] border border-line bg-white shadow-canvas">
        <svg
          ref={canvasRef}
          viewBox={viewBox}
          className="block aspect-square h-auto w-full touch-none select-none"
          role="application"
          aria-label={t('七巧板拼装画布')}
          onPointerDown={handleCanvasBackgroundDown}
        >
          <defs>
            <pattern id="mobile-board-dots" width="0.5" height="0.5" patternUnits="userSpaceOnUse">
              <circle cx="0.25" cy="0.25" r="0.03" fill="#20242E" opacity="0.14" />
            </pattern>
            <filter id="mobile-piece-shadow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="0.16" stdDeviation="0.18" floodColor="#20242E" floodOpacity="0.26" />
            </filter>
          </defs>

          <rect x="-20" y="-20" width="64" height="64" fill="#FFFFFF" data-board-bg="true" />
          <rect x="-20" y="-20" width="64" height="64" fill="url(#mobile-board-dots)" data-board-bg="true" pointerEvents="none" />

          {/* 目标剪影 */}
          <path d={targetPath} fill="#232733" fillRule="evenodd" pointerEvents="none" />

          {/* 提示 */}
          {hintLevel >= 2 && hintLevel < 3 && (
            <g pointerEvents="none">
              {hintGhost.map((g) => (
                <polygon
                  key={g.id}
                  points={g.points}
                  fill={g.color}
                  fillOpacity="0.34"
                  stroke={g.color}
                  strokeWidth="0.08"
                  strokeDasharray="0.16 0.12"
                  strokeLinejoin="round"
                />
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
          {hintLevel >= 1 && ringHint && !completed && (
            <g pointerEvents="none">
              <circle cx={ringHint.x} cy={ringHint.y} r="1.15" fill="none" stroke={ringHint.color} strokeWidth="0.07" strokeDasharray="0.18 0.14" opacity="0.9" />
              <circle cx={ringHint.x} cy={ringHint.y} r="0.42" fill={ringHint.color} opacity="0.22" />
            </g>
          )}

          {/* 吸附参考线 */}
          {guides && (
            <g pointerEvents="none">
              {guides.vertical !== undefined && (
                <line x1={guides.vertical} y1="-20" x2={guides.vertical} y2="36" stroke={accent} strokeWidth="0.035" strokeDasharray="0.14 0.16" opacity="0.55" />
              )}
              {guides.horizontal !== undefined && (
                <line x1="-20" y1={guides.horizontal} x2="44" y2={guides.horizontal} stroke={accent} strokeWidth="0.035" strokeDasharray="0.14 0.16" opacity="0.55" />
              )}
              {guides.segments?.map((seg, i) => (
                <line
                  key={`m-snap-seg-${i}`}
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
                <circle key={`m-snap-pt-${i}`} cx={pt.x} cy={pt.y} r="0.17" fill={accent} opacity="0.9" />
              ))}
            </g>
          )}

          {/* 拖拽落点预览 */}
          {preview && (
            <g transform={`translate(${preview.x} ${preview.y})`} pointerEvents="none" opacity="0.5">
              <polygon
                points={pointsToSvg(PIECE_DEFS[pieces.find((p) => p.id === preview.id)?.type ?? 'small_triangle'].local)}
                transform={`rotate(${pieces.find((p) => p.id === preview.id)?.rotation ?? 0}) scale(${pieces.find((p) => p.id === preview.id)?.flipped ? -1 : 1} 1)`}
                fill={pieces.find((p) => p.id === preview.id)?.color ?? accent}
                stroke="#20242E"
                strokeWidth="0.08"
                strokeDasharray="0.16 0.1"
                strokeLinejoin="round"
              />
            </g>
          )}

          {/* 已放到画布上的拼块 */}
          {sortedPieces.map((p) => {
            if (p.y >= CANVAS.trayTop) return null
            const isSelected = p.id === selectedId
            const isLocked = lockedIds.has(p.id)
            const isDragging = p.id === dragId
            return (
              <g
                key={p.id}
                data-piece={p.id}
                transform={`translate(${p.x} ${p.y}) rotate(${p.rotation}) scale(${p.flipped ? -1 : 1} 1)`}
                onPointerDown={(e) => handleCanvasPiecePointerDown(p.id, e)}
                style={{
                  cursor: completed ? 'default' : isLocked ? 'pointer' : isDragging ? 'grabbing' : 'grab',
                  filter: isDragging || isSelected ? 'url(#mobile-piece-shadow)' : undefined,
                }}
              >
                <polygon
                  points={pointsToSvg(PIECE_DEFS[p.type].local)}
                  fill={p.color}
                  stroke={isSelected ? '#20242E' : '#FFFFFF'}
                  strokeWidth={isSelected ? 0.1 : 0.075}
                  strokeLinejoin="round"
                />
                {isLocked && (
                  <circle cx="0" cy="0" r="0.26" fill="#FFFFFF" opacity="0.9" pointerEvents="none" />
                )}
                {isLocked && (
                  <g pointerEvents="none" stroke="#20242E" strokeWidth="0.07" fill="none">
                    <rect x="-0.13" y="-0.05" width="0.26" height="0.2" rx="0.04" />
                    <path d="M -0.07 -0.05 v -0.07 a 0.07 0.07 0 0 1 0.14 0 v 0.07" />
                  </g>
                )}
              </g>
            )
          })}

          {/* 选中拼块的旋转圆环：拖动旋转 / 点击箭头 ±45° / 点击顶部按钮翻转 */}
          {selectedPiece && selectedPiece.y < CANVAS.trayTop && !selectedLocked && !completed && dragId !== selectedPiece.id && (
            <RotationRing
              piece={selectedPiece}
              accent={accent}
              viewBounds={{
                minX: boardView.x,
                minY: boardView.y,
                maxX: boardView.x + boardView.side,
                maxY: boardView.y + boardView.side,
              }}
              onRotateStep={onRotate}
              onRotateStart={handleRingRotateStart}
              onRotatePreview={handleRingRotatePreview}
              onRotateCommit={handleRingRotateCommit}
              onRotateCancel={handleRingRotateCancel}
              onFlip={onFlip}
              onStepSound={onRotateSound}
            />
          )}
        </svg>
        <div className="pointer-events-none absolute left-3 top-3">
          <span className="chip bg-white/88 text-[11px] text-ink-soft backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
            {completed ? t('拼装完成') : t('拖动下方拼块到剪影上')}
          </span>
        </div>
      </div>

      {/* 选中拼块的悬浮操作条 */}
      {selectedPiece && !completed && (
        <div className="flex items-center justify-between gap-1.5 rounded-2xl border border-line bg-white px-2 py-1.5 shadow-sm">
          <span className="min-w-0 flex-1 truncate pl-1 text-[12px] font-semibold text-ink-soft">
            {PIECE_DEFS[selectedPiece.type].name} · {selectedPiece.rotation}°
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              disabled={selectedLocked}
              onClick={() => onRotate(-45)}
              className="mobile-tool-btn"
              aria-label={t('左转 45°')}
            >
              <RotateCcw size={15} />
            </button>
            <button
              type="button"
              disabled={selectedLocked}
              onClick={() => onRotate(45)}
              className="mobile-tool-btn"
              aria-label={t('右转 45°')}
            >
              <RotateCw size={15} />
            </button>
            <button
              type="button"
              disabled={selectedLocked}
              onClick={onFlip}
              className="mobile-tool-btn"
              aria-label={t('翻转')}
            >
              <FlipHorizontal2 size={15} />
            </button>
            {selectedPiece.y < CANVAS.trayTop && (
              <>
                <button
                  type="button"
                  onClick={() => (selectedLocked ? onUnlock(selectedPiece.id) : onLock(selectedPiece.id))}
                  className={cn('mobile-tool-btn', selectedLocked && 'mobile-tool-btn-accent')}
                  aria-label={selectedLocked ? t('解除固定') : t('固定这块拼块')}
                  title={selectedLocked ? t('解除固定') : t('固定这块拼块')}
                >
                  {selectedLocked ? <LockOpen size={15} /> : <Lock size={15} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const before = cloneSource(piecesRef.current)
                    const pos = TRAY_POSITIONS[selectedPiece.id]
                    onCommit(
                      before.map((p) =>
                        p.id === selectedPiece.id ? { ...p, x: pos.x, y: pos.y, rotation: pos.rotation, flipped: false } : p,
                      ),
                      before,
                    )
                    onUnlock(selectedPiece.id)
                  }}
                  className="mobile-tool-btn"
                  aria-label={t('放回拼块区')}
                  title={t('放回拼块区')}
                >
                  <Undo2 size={15} />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 拼块托盘：每块独立大格子，触控命中区远大于拼块本身 */}
      <div className="touch-none rounded-2xl border border-line bg-paper-deep/60 p-2.5">
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{t('拼块区')}</span>
          <span className="text-[11px] font-semibold text-muted">
            {t('拖到画布 · 点选后点画布放置')}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {trayPieces.map((p) => {
            const placed = placedIds.has(p.id)
            const isSelected = p.id === selectedId
            const isFloating = dragVisual?.id === p.id && placed === false
            const glyph = pieceGlyphView(p)
            return (
              <button
                key={p.id}
                type="button"
                disabled={completed || placed}
                onPointerDown={(e) => {
                  if (!placed) handleTrayPointerDown(p.id, e)
                }}
                className={cn(
                  'relative flex h-[68px] touch-none items-center justify-center rounded-xl border bg-white transition-all active:scale-95',
                  placed ? 'border-dashed border-line-strong/70 opacity-35' : 'border-line shadow-sm',
                  isSelected && !placed && 'ring-2 ring-ink',
                  isFloating && 'opacity-30',
                )}
                aria-label={`${PIECE_DEFS[p.type].name} ${p.id}`}
              >
                {placed ? (
                  <span className="text-[11px] font-semibold text-muted">{t('已放置')}</span>
                ) : (
                  <svg viewBox={glyph.viewBox} className="h-12 w-12 pointer-events-none" aria-hidden="true">
                    <polygon
                      points={glyph.points}
                      fill={p.color}
                      stroke="#FFFFFF"
                      strokeWidth="0.12"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* 跟手拖拽浮层 */}
      {dragVisual &&
        dragPiece &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="pointer-events-none fixed z-[100] -translate-x-1/2 -translate-y-1/2"
            style={{ left: dragVisual.clientX, top: dragVisual.clientY - 22, width: dragVisual.size, height: dragVisual.size }}
          >
            <svg
              viewBox={pieceGlyphView(dragPiece).viewBox}
              className="h-full w-full drop-shadow-[0_10px_16px_rgba(32,36,46,0.28)]"
              aria-hidden="true"
            >
              <polygon
                points={pieceGlyphView(dragPiece).points}
                fill={dragPiece.color}
                stroke="#20242E"
                strokeWidth="0.1"
                strokeLinejoin="round"
              />
            </svg>
          </div>,
          document.body,
        )}
    </div>
  )
}

function cloneSource(pieces: PieceState[]): PieceState[] {
  return pieces.map((p) => ({ ...p }))
}
