import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { t } from '../../i18n'
import { PIECE_DEFS } from '../../engine/pieces'
import { normalizeAngleValue } from '../../engine/geometry'
import { CANVAS, type PiecePlacement, type Point } from '../../engine/types'

/** 圆环交互可用的视口范围（世界坐标），用于把翻转按钮翻到圆环下方避免被裁掉 */
export interface RotationRingBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface RotationRingProps {
  piece: PiecePlacement
  /** 箭头与高亮色（跟随章节/主题强调色） */
  accent: string
  /** 禁用交互（关卡完成或拼块被锁定） */
  disabled?: boolean
  /** 当前视口范围，不传则按整块画布处理 */
  viewBounds?: RotationRingBounds
  /** 点击圆环箭头：按 45° 步进旋转（+45 顺时针，-45 逆时针） */
  onRotateStep: (delta: number) => void
  /** 按住圆环开始拖动（记录撤销快照 / 开始计时） */
  onRotateStart: () => void
  /** 拖动过程中的实时角度（不入历史） */
  onRotatePreview: (rotation: number) => void
  /** 松手提交最终角度 */
  onRotateCommit: (rotation: number) => void
  /** 拖动被系统取消（恢复原角度） */
  onRotateCancel: () => void
  /** 点击翻转按钮 */
  onFlip: () => void
  /** 拖动每跨过 45° 时的音效反馈 */
  onStepSound?: () => void
}

/** 圆环宽度（世界单位） */
const RING_THICKNESS = 0.36
/** 拼块最远顶点到圆环内缘的留白 */
const RING_GAP = 0.4
/** 小拼块的最小外半径，保证圆环与箭头始终可点 */
const MIN_OUTER_RADIUS = 1.92
/** 圆环外侧额外的透明拖动热区宽度 */
const RING_HIT_EXTRA = 0.44
/** 箭头三角形尺寸（收在圆环环带内，不超出环宽） */
const ARROW_LENGTH = 0.36
const ARROW_HALF = 0.145
/** 箭头周围的透明点击热区半径 */
const ARROW_HIT_RADIUS = 0.48
/** 翻转按钮尺寸与间距 */
const BUTTON_WIDTH = 0.96
const BUTTON_HEIGHT = 0.72
const BUTTON_GAP_TOP = 0.16
const BUTTON_GAP_BOTTOM = 0.24
const EDGE_PADDING = 0.12
const STEP = 45
/** 指针移动超过该距离（CSS px）才判定为拖动，否则视为点击箭头 */
const DRAG_START_PX = 5

type HoverTarget = 'ring' | 'cw' | 'ccw' | 'flip' | null

interface RingDrag {
  pointerId: number
  target: SVGElement
  center: Point
  startAngle: number
  startRotation: number
  lastRotation: number
  startClientX: number
  startClientY: number
  /** 箭头按钮的步进角度；null 表示直接拖动圆环（按下即进入拖动） */
  clickDelta: number | null
  /** 是否已进入拖动状态（从箭头按下时需移动超过阈值才进入拖动） */
  started: boolean
}

function clientToWorld(target: Element, clientX: number, clientY: number): Point | null {
  const svg = (target as SVGGraphicsElement).ownerSVGElement
  const ctm = svg?.getScreenCTM()
  if (!svg || !ctm) return null
  const pt = svg.createSVGPoint()
  pt.x = clientX
  pt.y = clientY
  const world = pt.matrixTransform(ctm.inverse())
  return { x: world.x, y: world.y }
}

function angleOf(center: Point, point: Point): number {
  return (Math.atan2(point.y - center.y, point.x - center.x) * 180) / Math.PI
}

function snapRotation(rotation: number): number {
  return normalizeAngleValue(Math.round(rotation / STEP) * STEP)
}

/**
 * 选中拼块的旋转圆环：以拼块中心（旋转轴心）为圆心的圆环。
 * - 拖动圆环（含箭头）：跟手旋转，实时吸附到 45° 倍数；
 * - 点击圆环顶部/底部箭头：顺时针 / 逆时针旋转 45°；
 * - 点击圆环上方按钮：水平翻转。
 * 组件渲染为 SVG 片段，由宿主画布放进自己的 <svg> 内（世界坐标与拼块一致）。
 */
export function RotationRing({
  piece,
  accent,
  disabled = false,
  viewBounds,
  onRotateStep,
  onRotateStart,
  onRotatePreview,
  onRotateCommit,
  onRotateCancel,
  onFlip,
  onStepSound,
}: RotationRingProps) {
  const [hover, setHover] = useState<HoverTarget>(null)
  const [dragRotation, setDragRotation] = useState<number | null>(null)
  const dragRef = useRef<RingDrag | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)
  const latest = useRef({
    piece,
    disabled,
    onRotateStep,
    onRotateStart,
    onRotatePreview,
    onRotateCommit,
    onRotateCancel,
    onFlip,
    onStepSound,
  })
  latest.current = {
    piece,
    disabled,
    onRotateStep,
    onRotateStart,
    onRotatePreview,
    onRotateCommit,
    onRotateCancel,
    onFlip,
    onStepSound,
  }

  useEffect(
    () => () => {
      cleanupRef.current?.()
    },
    [],
  )

  const dragging = dragRotation !== null
  const cx = piece.x
  const cy = piece.y

  const outerRadius = useMemo(() => {
    const local = PIECE_DEFS[piece.type].local
    const maxRadius = Math.max(...local.map((v) => Math.hypot(v.x, v.y)))
    return Math.max(maxRadius + RING_GAP + RING_THICKNESS, MIN_OUTER_RADIUS)
  }, [piece.type])
  const midRadius = outerRadius - RING_THICKNESS / 2
  const hitWidth = Math.max(RING_THICKNESS + RING_HIT_EXTRA, 0.86)

  // 翻转按钮：默认贴在圆环正上方；贴近视口上边缘时翻到圆环正下方
  const bounds = viewBounds ?? { minX: 0, minY: 0, maxX: CANVAS.width, maxY: CANVAS.height }
  const halfW = BUTTON_WIDTH / 2
  const halfH = BUTTON_HEIGHT / 2
  const buttonX = Math.min(bounds.maxX - EDGE_PADDING - halfW, Math.max(bounds.minX + EDGE_PADDING + halfW, cx))
  const topY = cy - outerRadius - BUTTON_GAP_TOP - halfH
  const bottomY = cy + outerRadius + BUTTON_GAP_BOTTOM + halfH
  const topLimit = bounds.minY + EDGE_PADDING + halfH
  const bottomLimit = bounds.maxY - EDGE_PADDING - halfH
  let buttonY = topY
  if (buttonY < topLimit) {
    buttonY = bottomY <= bottomLimit ? bottomY : Math.min(bottomLimit, Math.max(topLimit, topY))
  }

  const topArrowY = cy - midRadius
  const bottomArrowY = cy + midRadius
  const topArrowPoints = [
    [cx - ARROW_LENGTH / 2, topArrowY - ARROW_HALF],
    [cx + ARROW_LENGTH / 2, topArrowY],
    [cx - ARROW_LENGTH / 2, topArrowY + ARROW_HALF],
  ]
    .map((p) => p.join(','))
    .join(' ')
  const bottomArrowPoints = [
    [cx + ARROW_LENGTH / 2, bottomArrowY - ARROW_HALF],
    [cx - ARROW_LENGTH / 2, bottomArrowY],
    [cx + ARROW_LENGTH / 2, bottomArrowY + ARROW_HALF],
  ]
    .map((p) => p.join(','))
    .join(' ')
  const arrowScale = hover === 'cw' || hover === 'ccw' ? 1.04 : 1
  // 旋转过程中圆环整体半透明，让出被选中的拼块与下方剪影；结束后恢复
  const ringOpacity = dragging ? 0.18 : hover === 'ring' ? 0.62 : 0.48
  const arrowOpacity = disabled ? 0.45 : dragging ? 0.35 : hover === 'cw' || hover === 'ccw' ? 1 : 0.92
  const shadowId = `ring-btn-shadow-${piece.id}`

  /**
   * 统一的按下处理：拖动圆环与点击/拖动箭头共用。
   * - 圆环热区：按下即进入拖动；
   * - 箭头热区：未移动则视为点击（步进 45°），移动超过阈值后转为自由拖动。
   */
  const beginRotate = (e: ReactPointerEvent<SVGElement>, clickDelta: number | null) => {
    if (latest.current.disabled) return
    e.stopPropagation()
    e.preventDefault()
    cleanupRef.current?.()
    const target = e.currentTarget
    const world = clientToWorld(target, e.clientX, e.clientY)
    if (!world) return
    const current = latest.current.piece
    const center = { x: current.x, y: current.y }
    const drag: RingDrag = {
      pointerId: e.pointerId,
      target,
      center,
      startAngle: angleOf(center, world),
      startRotation: current.rotation,
      lastRotation: current.rotation,
      startClientX: e.clientX,
      startClientY: e.clientY,
      clickDelta,
      started: clickDelta === null,
    }
    dragRef.current = drag
    if (drag.started) {
      latest.current.onRotateStart()
      setDragRotation(current.rotation)
      setHover('ring')
    }
    try {
      target.setPointerCapture(e.pointerId)
    } catch {
      // pointer capture is best-effort
    }

    function onMove(ev: PointerEvent) {
      if (dragRef.current !== drag || ev.pointerId !== drag.pointerId) return
      if (!drag.started) {
        if (Math.hypot(ev.clientX - drag.startClientX, ev.clientY - drag.startClientY) < DRAG_START_PX) return
        drag.started = true
        latest.current.onRotateStart()
        setDragRotation(drag.lastRotation)
        setHover('ring')
      }
      ev.preventDefault()
      const point = clientToWorld(target, ev.clientX, ev.clientY)
      if (!point) return
      const next = snapRotation(drag.startRotation + (angleOf(drag.center, point) - drag.startAngle))
      if (next === drag.lastRotation) return
      drag.lastRotation = next
      setDragRotation(next)
      latest.current.onRotatePreview(next)
      latest.current.onStepSound?.()
    }

    function cleanup() {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      try {
        target.releasePointerCapture(drag.pointerId)
      } catch {
        // ignore
      }
      cleanupRef.current = null
    }

    function onUp(ev: PointerEvent) {
      if (dragRef.current !== drag || ev.pointerId !== drag.pointerId) return
      dragRef.current = null
      cleanup()
      if (!drag.started) {
        // 箭头轻点：步进 45°
        if (drag.clickDelta !== null) latest.current.onRotateStep(drag.clickDelta)
        return
      }
      setDragRotation(null)
      latest.current.onRotateCommit(drag.lastRotation)
    }

    function onCancel(ev: PointerEvent) {
      if (dragRef.current !== drag || ev.pointerId !== drag.pointerId) return
      dragRef.current = null
      cleanup()
      if (!drag.started) return
      setDragRotation(null)
      if (drag.lastRotation !== drag.startRotation) latest.current.onRotatePreview(drag.startRotation)
      latest.current.onRotateCancel()
    }

    cleanupRef.current = cleanup
    window.addEventListener('pointermove', onMove, { passive: false })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }

  const handleFlipPointerDown = (e: ReactPointerEvent<SVGGElement>) => {
    if (latest.current.disabled) return
    e.stopPropagation()
    e.preventDefault()
    latest.current.onFlip()
  }

  const interactiveCursor = disabled ? 'default' : 'pointer'

  return (
    <g data-rotation-ring={piece.id}>
      <defs>
        <filter id={shadowId} x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="0.07" stdDeviation="0.09" floodColor="#20242E" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* 圆环本体（不拦截指针，事件交给加宽的透明热区） */}
      <circle cx={cx} cy={cy} r={midRadius} fill="none" stroke={piece.color} strokeOpacity={ringOpacity} strokeWidth={RING_THICKNESS} pointerEvents="none" />

      {/* 拖动旋转热区 */}
      <circle
        data-ring-handle="ring"
        cx={cx}
        cy={cy}
        r={midRadius}
        fill="none"
        stroke="transparent"
        strokeWidth={hitWidth}
        pointerEvents="stroke"
        style={{ cursor: disabled ? 'default' : dragging ? 'grabbing' : 'grab' }}
        onPointerDown={(e) => beginRotate(e, null)}
        onPointerEnter={() => !disabled && setHover('ring')}
        onPointerLeave={() => setHover((h) => (h === 'ring' ? null : h))}
      >
        <title>{t('拖动圆环旋转，每次 45°')}</title>
      </circle>

      {/* 顶部箭头：点击顺时针 45°，拖动可自由旋转 */}
      <g
        data-ring-handle="cw"
        style={{ cursor: interactiveCursor }}
        onPointerDown={(e) => beginRotate(e, STEP)}
        onPointerEnter={() => !disabled && setHover('cw')}
        onPointerLeave={() => setHover((h) => (h === 'cw' ? null : h))}
      >
        <title>{t('顺时针旋转 45°')}</title>
        <circle cx={cx} cy={topArrowY} r={ARROW_HIT_RADIUS} fill="transparent" pointerEvents="all" />
        <polygon
          points={topArrowPoints}
          fill={accent}
          opacity={arrowOpacity}
          transform={`translate(${cx} ${topArrowY}) scale(${arrowScale}) translate(${-cx} ${-topArrowY})`}
          stroke={accent}
          strokeWidth="0.04"
          strokeLinejoin="round"
          pointerEvents="none"
        />
      </g>

      {/* 底部箭头：点击逆时针 45°，拖动可自由旋转 */}
      <g
        data-ring-handle="ccw"
        style={{ cursor: interactiveCursor }}
        onPointerDown={(e) => beginRotate(e, -STEP)}
        onPointerEnter={() => !disabled && setHover('ccw')}
        onPointerLeave={() => setHover((h) => (h === 'ccw' ? null : h))}
      >
        <title>{t('逆时针旋转 45°')}</title>
        <circle cx={cx} cy={bottomArrowY} r={ARROW_HIT_RADIUS} fill="transparent" pointerEvents="all" />
        <polygon
          points={bottomArrowPoints}
          fill={accent}
          opacity={arrowOpacity}
          transform={`translate(${cx} ${bottomArrowY}) scale(${arrowScale}) translate(${-cx} ${-bottomArrowY})`}
          stroke={accent}
          strokeWidth="0.04"
          strokeLinejoin="round"
          pointerEvents="none"
        />
      </g>

      {/* 顶部按钮：翻转（拖动时切换为角度提示） */}
      {dragging ? (
        <g data-ring-angle={dragRotation ?? 0} pointerEvents="none">
          <rect x={buttonX - halfW} y={buttonY - halfH} width={BUTTON_WIDTH} height={BUTTON_HEIGHT} rx="0.2" fill="#20242E" filter={`url(#${shadowId})`} />
          <text x={buttonX} y={buttonY + 0.01} textAnchor="middle" dominantBaseline="central" fontSize="0.33" fontWeight="800" fill="#FFFFFF">
            {dragRotation}°
          </text>
        </g>
      ) : (
        <g
          data-ring-handle="flip"
          style={{ cursor: interactiveCursor }}
          onPointerDown={handleFlipPointerDown}
          onPointerEnter={() => !disabled && setHover('flip')}
          onPointerLeave={() => setHover((h) => (h === 'flip' ? null : h))}
        >
          <title>{t('翻转')}</title>
          <rect
            x={buttonX - halfW}
            y={buttonY - halfH}
            width={BUTTON_WIDTH}
            height={BUTTON_HEIGHT}
            rx="0.2"
            fill={hover === 'flip' ? '#343A48' : '#20242E'}
            opacity={disabled ? 0.45 : 1}
            filter={`url(#${shadowId})`}
          />
          <g pointerEvents="none" opacity={disabled ? 0.6 : 1}>
            <line
              x1={buttonX}
              y1={buttonY - 0.18}
              x2={buttonX}
              y2={buttonY + 0.18}
              stroke="#FFFFFF"
              strokeWidth="0.055"
              strokeDasharray="0.075 0.055"
              strokeLinecap="round"
            />
            <polygon
              points={`${buttonX - 0.09},${buttonY - 0.16} ${buttonX - 0.3},${buttonY} ${buttonX - 0.09},${buttonY + 0.16}`}
              fill="#FFFFFF"
            />
            <polygon
              points={`${buttonX + 0.09},${buttonY - 0.16} ${buttonX + 0.3},${buttonY} ${buttonX + 0.09},${buttonY + 0.16}`}
              fill="#FFFFFF"
            />
          </g>
        </g>
      )}
    </g>
  )
}
