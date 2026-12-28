package app.tangram.world.ui

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathFillType
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.AwaitPointerEventScope
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import app.tangram.world.data.Bounds
import app.tangram.world.data.Level
import app.tangram.world.data.PieceId
import app.tangram.world.data.Pt
import app.tangram.world.engine.Geometry
import app.tangram.world.engine.Pieces
import app.tangram.world.game.DragSource
import app.tangram.world.game.GameSession
import app.tangram.world.game.PieceState
import app.tangram.world.ui.theme.Tw
import kotlin.math.min
import kotlin.math.sin

/** 世界坐标 ↔ 屏幕坐标映射（剪影与拼块共用同一比例）。 */
class WorldMapper(val bounds: Bounds, val center: Offset, val scale: Float) {
    fun toScreen(x: Double, y: Double): Offset = Offset(
        center.x + ((x - bounds.cx) * scale).toFloat(),
        center.y + ((y - bounds.cy) * scale).toFloat(),
    )

    fun toScreen(p: Pt): Offset = toScreen(p.x, p.y)

    fun toWorld(o: Offset): Pt = Pt(
        bounds.cx + (o.x - center.x) / scale,
        bounds.cy + (o.y - center.y) / scale,
    )
}

/** 画布布局：舞台卡片 + 世界映射 + 底部托盘格子。 */
class BoardLayout(
    val width: Float,
    val height: Float,
    val trayTop: Float,
    val card: Rect,
    val mapper: WorldMapper,
    val trayCells: Map<PieceId, Rect>,
    val trayGlyphScale: Float,
) {
    /** 替换世界映射后的布局副本（缩放/平移视口用，其余几何不变）。 */
    fun withMapper(mapper: WorldMapper): BoardLayout =
        BoardLayout(width, height, trayTop, card, mapper, trayCells, trayGlyphScale)

    companion object {
        fun compute(
            width: Float,
            height: Float,
            level: Level,
            trayPad: Float,
            trayGap: Float,
            cellH: Float,
            cardMargin: Float,
            cardTop: Float,
            cardBottom: Float,
            contentPad: Float,
            showTray: Boolean = true,
        ): BoardLayout {
            val trayH = if (showTray) trayPad * 2f + cellH * 2f + trayGap else 0f
            val trayTop = height - trayH
            val card = Rect(cardMargin, cardTop, width - cardMargin, trayTop - cardBottom)
            val contentW = (card.width - contentPad * 2f).coerceAtLeast(1f)
            val contentH = (card.height - contentPad * 2f).coerceAtLeast(1f)
            val b = level.bounds
            val scale = min(
                contentW / (b.width + 2.4).toFloat(),
                contentH / (b.height + 2.4).toFloat(),
            ).coerceAtLeast(1f)
            val mapper = WorldMapper(b, Offset(card.center.x, card.center.y), scale)
            val cellW = (width - trayPad * 2f - trayGap * 3f) / 4f
            val cells = LinkedHashMap<PieceId, Rect>()
            if (showTray) {
                for ((row, ids) in Pieces.TRAY_ROWS.withIndex()) {
                    for ((col, id) in ids.withIndex()) {
                        val left = trayPad + col * (cellW + trayGap)
                        val top = trayTop + trayPad + row * (cellH + trayGap)
                        cells[id] = Rect(left, top, left + cellW, top + cellH)
                    }
                }
            }
            val glyphScale = min(cellW, cellH) * 0.62f / 4.9f
            return BoardLayout(width, height, trayTop, card, mapper, cells, glyphScale)
        }
    }
}

/**
 * 画布缩放/平移视口（自由创作使用）：
 * 记录相对基准（fit 画布）的缩放倍数与屏幕偏移，绘制与命中检测都通过 mapper(base) 取得映射，
 * 因此拼块的拖动、吸附、点击选中都会自动跟着视口变换。
 */
class CanvasViewport(initialZoom: Float = DEFAULT_ZOOM) {
    var zoom by mutableFloatStateOf(initialZoom.coerceIn(MIN_ZOOM, MAX_ZOOM))
        private set
    var panX by mutableFloatStateOf(0f)
        private set
    var panY by mutableFloatStateOf(0f)
        private set

    private var base: BoardLayout? = null

    /** BoardCanvas 布局就绪后调用，供按钮缩放/重置使用。 */
    fun attach(layout: BoardLayout) {
        base = layout
        clamp(layout)
    }

    fun mapper(base: BoardLayout): WorldMapper {
        val m = base.mapper
        return WorldMapper(m.bounds, Offset(m.center.x + panX, m.center.y + panY), m.scale * zoom)
    }

    /** 以屏幕坐标 centroid 为中心缩放 factor 倍（双指捏合或按钮缩放）。 */
    fun zoomAround(factor: Float, centroid: Offset, base: BoardLayout) {
        val next = (zoom * factor).coerceIn(MIN_ZOOM, MAX_ZOOM)
        if (next == zoom) return
        val f = next / zoom
        val m = base.mapper
        val c = Offset(m.center.x + panX, m.center.y + panY)
        val nc = Offset(centroid.x + (c.x - centroid.x) * f, centroid.y + (c.y - centroid.y) * f)
        zoom = next
        panX = nc.x - m.center.x
        panY = nc.y - m.center.y
        clamp(base)
    }

    fun panBy(dx: Float, dy: Float, base: BoardLayout) {
        panX += dx
        panY += dy
        clamp(base)
    }

    /** 按钮缩放：以舞台卡片中心为锚点。 */
    fun zoomStep(factor: Float) {
        val b = base ?: return
        zoomAround(factor, b.card.center, b)
    }

    /** 重置为默认放大倍数并居中。 */
    fun resetView() {
        zoom = DEFAULT_ZOOM
        panX = 0f
        panY = 0f
        base?.let { clamp(it) }
    }

    /** 限制平移范围：小画布时可将整个图形移到卡片上/下/左/右贴边，放大超出卡片时可继续平移查看任意边缘，但不会把画布完全拖出卡片。 */
    private fun clamp(base: BoardLayout) {
        val m = base.mapper
        val b = m.bounds
        val worldHalfW = (b.width / 2.0 * m.scale * zoom).toFloat()
        val worldHalfH = (b.height / 2.0 * m.scale * zoom).toFloat()
        val maxPanX = maxOf(
            (base.card.width / 2f - worldHalfW).coerceAtLeast(0f) + base.card.width * 0.04f,
            (worldHalfW - base.card.width / 2f).coerceAtLeast(0f) + base.card.width * 0.12f,
        )
        val maxPanY = maxOf(
            (base.card.height / 2f - worldHalfH).coerceAtLeast(0f) + base.card.height * 0.04f,
            (worldHalfH - base.card.height / 2f).coerceAtLeast(0f) + base.card.height * 0.12f,
        )
        panX = panX.coerceIn(-maxPanX, maxPanX)
        panY = panY.coerceIn(-maxPanY, maxPanY)
    }

    companion object {
        const val MIN_ZOOM = 0.7f
        const val MAX_ZOOM = 4.0f
        const val DEFAULT_ZOOM = 1.8f
        const val ZOOM_STEP = 1.25f
    }
}

/**
 * 关卡核心画布（舞台 + 托盘一体化，单手势循环）：
 *   - 舞台：白色圆角卡片、点阵底纹、深色剪影、已放置拼块、提示幽灵、吸附参考线；
 *   - 托盘：两行大格子，从托盘拖出拼块会以 1:1 尺寸跟随手指并实时吸附；
 *   - 手势：拖动、轻点选中、空白取消；支持 45° 旋转与平行四边形翻转（由外层工具条触发）。
 */
@Composable
fun BoardCanvas(
    session: GameSession,
    accent: Color,
    modifier: Modifier = Modifier,
    showGuide: Boolean = false,
    onFirstTouch: () -> Unit = {},
    showTray: Boolean = true,
    viewport: CanvasViewport? = null,
) {
    val density = LocalDensity.current
    val trayPadPx = with(density) { 12.dp.toPx() }
    val trayGapPx = with(density) { 8.dp.toPx() }
    val cellHPx = with(density) { 66.dp.toPx() }
    val cardMarginPx = with(density) { 12.dp.toPx() }
    val cardTopPx = with(density) { 6.dp.toPx() }
    val cardBottomPx = with(density) { 10.dp.toPx() }
    val contentPadPx = with(density) { 22.dp.toPx() }
    val touchSlop = with(density) { 8.dp.toPx() }

    var canvasSize by remember { mutableStateOf(IntSize.Zero) }
    val level = session.level

    val layout = remember(canvasSize, level.id, density, showTray) {
        if (canvasSize.width <= 0 || canvasSize.height <= 0) {
            null
        } else {
            BoardLayout.compute(
                width = canvasSize.width.toFloat(),
                height = canvasSize.height.toFloat(),
                level = level,
                trayPad = trayPadPx,
                trayGap = trayGapPx,
                cellH = cellHPx,
                cardMargin = cardMarginPx,
                cardTop = cardTopPx,
                cardBottom = cardBottomPx,
                contentPad = contentPadPx,
                showTray = showTray,
            )
        }
    }

    val infinite = rememberInfiniteTransition(label = "board")
    val pulse by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1500, easing = LinearEasing), RepeatMode.Restart),
        label = "pulse",
    )
    val guideT by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1800, easing = FastOutSlowInEasing), RepeatMode.Restart),
        label = "guide",
    )

    SideEffect {
        if (viewport != null && layout != null) viewport.attach(layout)
    }

    Canvas(
        modifier = modifier
            .fillMaxSize()
            .onSizeChanged { canvasSize = it }
            .pointerInput(session, layout, viewport != null) {
                val l = layout ?: return@pointerInput
                if (viewport != null) {
                    // 自由创作：单指拖拼块 / 空白处平移，双指捏合缩放
                    awaitEachGesture {
                        val down = awaitFirstDown(requireUnconsumed = false)
                        viewportGestureLoop(session, l, viewport, down, touchSlop, onFirstTouch)
                    }
                    return@pointerInput
                }
                awaitEachGesture {
                    val down = awaitFirstDown(requireUnconsumed = false)
                    val pos = down.position
                    val trayHit = l.trayCells.entries.firstOrNull { it.value.contains(pos) }?.key
                    if (trayHit != null) {
                        val piece = session.pieces.firstOrNull { it.id == trayHit }
                        if (piece != null && !piece.onBoard) {
                            onFirstTouch()
                            session.beginDrag(trayHit, DragSource.TRAY, l.mapper.toWorld(pos))
                            dragLoop(session, l, down, touchSlop)
                            return@awaitEachGesture
                        }
                    }
                    if (l.card.contains(pos)) {
                        val hit = hitTestPiece(session, l, pos)
                        if (hit != null) {
                            onFirstTouch()
                            session.beginDrag(hit, DragSource.BOARD, l.mapper.toWorld(pos))
                            dragLoop(session, l, down, touchSlop)
                            return@awaitEachGesture
                        }
                    }
                    session.select(null)
                    waitForUpOrCancellation()
                }
            }
    ) {
        val l = layout ?: return@Canvas
        drawStageCard(l)
        val worldLayout = if (viewport != null) l.withMapper(viewport.mapper(l)) else l
        val drawWorld: DrawScope.() -> Unit = {
            drawSilhouette(level, worldLayout)
            drawHints(session, worldLayout, accent, pulse)
            val ordered = session.pieces
                .filter { it.onBoard && it.id != session.draggingId }
                .sortedBy { it.z }
            for (p in ordered) {
                drawPieceOnBoard(p, worldLayout, selected = p.id == session.selectedId)
            }
            val dragging = session.draggingId?.let { id -> session.pieces.firstOrNull { it.id == id } }
            if (dragging != null) {
                drawPieceOnBoard(dragging, worldLayout, selected = true, dragging = true)
            }
            drawGuides(session, worldLayout, accent)
        }
        if (viewport != null) {
            // 缩放后拼块可能超出舞台卡片，裁剪到卡片圆角内
            val cardPath = Path().apply { addRoundRect(RoundRect(l.card, CornerRadius(24.dp.toPx()))) }
            clipPath(cardPath) { drawWorld() }
        } else {
            drawWorld()
        }
        if (showTray) drawTray(session, l)
        if (showGuide && showTray) drawGuide(l, guideT)
    }
}

private suspend fun AwaitPointerEventScope.dragLoop(
    session: GameSession,
    layout: BoardLayout,
    down: PointerInputChange,
    touchSlop: Float,
) {
    var dragging = false
    var total = 0f
    var lastPos = down.position
    while (true) {
        val event = awaitPointerEvent()
        val change = event.changes.firstOrNull { it.id == down.id } ?: break
        lastPos = change.position
        if (!change.pressed) {
            change.consume()
            break
        }
        val delta = change.position - change.previousPosition
        total += delta.getDistance()
        if (!dragging && total > touchSlop) dragging = true
        if (dragging) session.dragMove(layout.mapper.toWorld(change.position))
        change.consume()
    }
    session.endDrag(layout.card.contains(lastPos), layout.mapper.toWorld(lastPos))
}

/**
 * 自由创作的画布手势：命中拼块则单指拖动（第二根手指落下会取消拖动并转为缩放/平移）；
 * 空白处单指平移、双指捏合缩放。拼块与视口都在世界坐标下处理，缩放后拖动依然跟手。
 */
private suspend fun AwaitPointerEventScope.viewportGestureLoop(
    session: GameSession,
    base: BoardLayout,
    viewport: CanvasViewport,
    down: PointerInputChange,
    touchSlop: Float,
    onFirstTouch: () -> Unit,
) {
    val hit = hitTestPiece(session, base.withMapper(viewport.mapper(base)), down.position)
    var draggingMode = hit != null
    if (hit != null) {
        onFirstTouch()
        session.beginDrag(hit, DragSource.BOARD, viewport.mapper(base).toWorld(down.position))
    }
    var dragging = false
    var total = 0f
    var lastPos = down.position
    var prevCentroid: Offset? = null
    var prevSpan = 0f

    while (true) {
        val event = awaitPointerEvent()
        val pressed = event.changes.filter { it.pressed }
        if (pressed.isEmpty()) {
            if (draggingMode) {
                val m = viewport.mapper(base)
                session.endDrag(base.card.contains(lastPos), m.toWorld(lastPos))
            }
            event.changes.forEach { it.consume() }
            break
        }
        if (draggingMode && pressed.size >= 2) {
            // 第二根手指落下：取消拖动（拼块回到拖动前的位置），进入缩放/平移
            val m = viewport.mapper(base)
            session.endDrag(false, m.toWorld(lastPos))
            dragging = false
            prevCentroid = null
            prevSpan = 0f
            draggingMode = false
        }
        if (draggingMode) {
            val change = event.changes.firstOrNull { it.id == down.id }
            if (change == null || !change.pressed) {
                val m = viewport.mapper(base)
                session.endDrag(base.card.contains(lastPos), m.toWorld(lastPos))
                event.changes.forEach { it.consume() }
                break
            }
            lastPos = change.position
            val delta = change.position - change.previousPosition
            total += delta.getDistance()
            if (!dragging && total > touchSlop) dragging = true
            if (dragging) {
                val m = viewport.mapper(base)
                session.dragMove(m.toWorld(change.position))
            }
            change.consume()
        } else {
            val centroid = pressed.fold(Offset.Zero) { acc, c -> acc + c.position } / pressed.size.toFloat()
            val span = if (pressed.size >= 2) {
                var sum = 0f
                var pairs = 0
                for (i in pressed.indices) {
                    for (j in i + 1 until pressed.size) {
                        sum += (pressed[i].position - pressed[j].position).getDistance()
                        pairs++
                    }
                }
                if (pairs > 0) sum / pairs else 0f
            } else {
                0f
            }
            val prev = prevCentroid
            if (prev != null) {
                if (pressed.size >= 2 && prevSpan > 1f && span > 1f) {
                    viewport.zoomAround(span / prevSpan, centroid, base)
                }
                viewport.panBy(centroid.x - prev.x, centroid.y - prev.y, base)
            }
            prevCentroid = centroid
            prevSpan = span
            pressed.forEach { it.consume() }
        }
    }
}

private fun hitTestPiece(session: GameSession, layout: BoardLayout, pos: Offset): PieceId? {
    val world = layout.mapper.toWorld(pos)
    val candidates = session.pieces.filter { it.onBoard }.sortedByDescending { it.z }
    for (p in candidates) {
        val poly = Geometry.piecePolygon(p.toPlacement())
        if (Geometry.pointInPolygon(world, poly)) return p.id
        for (i in poly.indices) {
            val a = poly[i]
            val b = poly[(i + 1) % poly.size]
            if (Geometry.distanceToSegment(world, a, b) < 0.38) return p.id
        }
    }
    return null
}

private fun DrawScope.drawStageCard(l: BoardLayout) {
    val radius = CornerRadius(24.dp.toPx())
    drawRoundRect(
        color = Color(0x1620242E),
        topLeft = l.card.topLeft + Offset(0f, 4.dp.toPx()),
        size = l.card.size,
        cornerRadius = radius,
    )
    drawRoundRect(
        color = Color.White,
        topLeft = l.card.topLeft,
        size = l.card.size,
        cornerRadius = radius,
    )
    val cardPath = Path().apply { addRoundRect(RoundRect(l.card, radius)) }
    clipPath(cardPath) {
        val step = 14.dp.toPx()
        val r = 0.9.dp.toPx()
        var y = l.card.top + step * 0.5f
        while (y < l.card.bottom) {
            var x = l.card.left + step * 0.5f
            while (x < l.card.right) {
                drawCircle(Color(0x1420242E), radius = r, center = Offset(x, y))
                x += step
            }
            y += step
        }
    }
    drawRoundRect(
        color = Tw.Line,
        topLeft = l.card.topLeft,
        size = l.card.size,
        cornerRadius = radius,
        style = Stroke(width = 1.dp.toPx()),
    )
}

private fun buildSilhouettePath(level: Level, mapper: WorldMapper): Path {
    val path = Path().apply { fillType = PathFillType.EvenOdd }
    for (poly in level.silhouette) {
        for (ring in poly) {
            val n = ring.size / 2
            for (i in 0 until n) {
                val o = mapper.toScreen(ring[i * 2], ring[i * 2 + 1])
                if (i == 0) path.moveTo(o.x, o.y) else path.lineTo(o.x, o.y)
            }
            path.close()
        }
    }
    return path
}

private fun DrawScope.drawSilhouette(level: Level, l: BoardLayout) {
    val shadowDy = 2.dp.toPx()
    if (level.silhouettePieces.isNotEmpty()) {
        // 玩家自由创作的剪影：七块板并集直接画成深色剪影（同色描边消除拼缝）
        val seal = 1.2.dp.toPx()
        for (piece in level.silhouettePieces) {
            val poly = Geometry.piecePolygon(piece)
            val path = Path()
            for (i in poly.indices) {
                val o = l.mapper.toScreen(poly[i])
                if (i == 0) path.moveTo(o.x, o.y) else path.lineTo(o.x, o.y)
            }
            path.close()
            withTransform({ translate(0f, shadowDy) }) {
                drawPath(path, Color(0x1820242E))
                drawPath(path, Color(0x1820242E), style = Stroke(seal, join = StrokeJoin.Round))
            }
            drawPath(path, Tw.Silhouette)
            drawPath(path, Tw.Silhouette, style = Stroke(seal, join = StrokeJoin.Round))
        }
        return
    }
    val path = buildSilhouettePath(level, l.mapper)
    withTransform({ translate(0f, shadowDy) }) {
        drawPath(path, Color(0x1820242E))
    }
    drawPath(path, Tw.Silhouette)
}

private fun DrawScope.drawHints(session: GameSession, l: BoardLayout, accent: Color, pulse: Float) {
    val slots = session.hintSlots()
    if (slots.isEmpty()) return
    val dash = PathEffect.dashPathEffect(floatArrayOf(9.dp.toPx(), 6.dp.toPx()), 0f)
    for (slot in slots) {
        val poly = Geometry.piecePolygon(slot)
        val path = Path()
        for (i in poly.indices) {
            val o = l.mapper.toScreen(poly[i])
            if (i == 0) path.moveTo(o.x, o.y) else path.lineTo(o.x, o.y)
        }
        path.close()
        drawPath(path, Tw.pieceColor(slot.id).copy(alpha = 0.26f))
        drawPath(
            path = path,
            color = accent.copy(alpha = 0.9f),
            style = Stroke(width = 2.dp.toPx(), join = StrokeJoin.Round, pathEffect = dash),
        )
    }
    if (session.hintLevel == 1) {
        val slot = slots.first()
        val c = l.mapper.toScreen(slot.x, slot.y)
        val radius = (1.15f + pulse * 0.85f) * l.mapper.scale
        drawCircle(
            color = accent.copy(alpha = (1f - pulse) * 0.55f),
            radius = radius,
            center = c,
            style = Stroke(width = 2.5.dp.toPx()),
        )
        drawCircle(color = accent.copy(alpha = 0.16f), radius = 0.5f * l.mapper.scale, center = c)
    }
}

private fun DrawScope.drawPieceOnBoard(
    p: PieceState,
    l: BoardLayout,
    selected: Boolean,
    dragging: Boolean = false,
) {
    val poly = Geometry.piecePolygon(p.toPlacement())
    val path = Path()
    for (i in poly.indices) {
        val o = l.mapper.toScreen(poly[i])
        if (i == 0) path.moveTo(o.x, o.y) else path.lineTo(o.x, o.y)
    }
    path.close()
    val lift = if (dragging || selected) 4.dp.toPx() else 2.dp.toPx()
    withTransform({ translate(0f, lift) }) {
        drawPath(path, Color(0x2620242E))
    }
    drawPath(path, Tw.pieceColor(p.id))
    if (selected || dragging) {
        drawPath(
            path = path,
            color = Tw.Ink,
            style = Stroke(width = 2.5.dp.toPx(), join = StrokeJoin.Round),
        )
    } else {
        drawPath(
            path = path,
            color = Color.White,
            style = Stroke(width = 2.dp.toPx(), join = StrokeJoin.Round),
        )
    }
}

private fun DrawScope.drawGuides(session: GameSession, l: BoardLayout, accent: Color) {
    val guides = session.guides ?: return
    val dash = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 6.dp.toPx()), 0f)
    guides.vertical?.let { wx ->
        val x = l.mapper.toScreen(wx, l.mapper.bounds.cy).x
        drawLine(
            color = accent.copy(alpha = 0.45f),
            start = Offset(x, l.card.top),
            end = Offset(x, l.card.bottom),
            strokeWidth = 1.5.dp.toPx(),
            pathEffect = dash,
        )
    }
    guides.horizontal?.let { wy ->
        val y = l.mapper.toScreen(l.mapper.bounds.cx, wy).y
        drawLine(
            color = accent.copy(alpha = 0.45f),
            start = Offset(l.card.left, y),
            end = Offset(l.card.right, y),
            strokeWidth = 1.5.dp.toPx(),
            pathEffect = dash,
        )
    }
    for (seg in guides.segments) {
        val a = l.mapper.toScreen(seg.x1, seg.y1)
        val b = l.mapper.toScreen(seg.x2, seg.y2)
        drawLine(
            color = accent.copy(alpha = 0.9f),
            start = a,
            end = b,
            strokeWidth = 2.5.dp.toPx(),
            cap = StrokeCap.Round,
        )
    }
    for (pt in guides.points) {
        val o = l.mapper.toScreen(pt.x, pt.y)
        drawCircle(color = accent, radius = 4.dp.toPx(), center = o)
        drawCircle(color = Color.White, radius = 2.dp.toPx(), center = o)
    }
}

private fun DrawScope.drawTray(session: GameSession, l: BoardLayout) {
    drawRect(
        color = Tw.PaperDeep,
        topLeft = Offset(0f, l.trayTop),
        size = Size(l.width, l.height - l.trayTop),
    )
    drawLine(
        color = Tw.Line,
        start = Offset(0f, l.trayTop),
        end = Offset(l.width, l.trayTop),
        strokeWidth = 1.dp.toPx(),
    )
    val radius = CornerRadius(16.dp.toPx())
    val dash = PathEffect.dashPathEffect(floatArrayOf(7.dp.toPx(), 5.dp.toPx()), 0f)
    for ((id, rect) in l.trayCells) {
        val piece = session.pieces.firstOrNull { it.id == id } ?: continue
        if (piece.onBoard) {
            drawRoundRect(Color(0x66FFFFFF), rect.topLeft, rect.size, radius)
            drawRoundRect(
                color = Color(0xFFCFC9BC),
                topLeft = rect.topLeft,
                size = rect.size,
                cornerRadius = radius,
                style = Stroke(width = 1.5.dp.toPx(), pathEffect = dash),
            )
            val c = rect.center
            val s = 7.dp.toPx()
            val check = Path().apply {
                moveTo(c.x - s, c.y)
                lineTo(c.x - s * 0.2f, c.y + s * 0.75f)
                lineTo(c.x + s, c.y - s * 0.7f)
            }
            drawPath(
                path = check,
                color = Color(0xFFB7B1A4),
                style = Stroke(width = 2.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
            )
            continue
        }
        drawRoundRect(
            color = Color(0x1420242E),
            topLeft = rect.topLeft + Offset(0f, 3.dp.toPx()),
            size = rect.size,
            cornerRadius = radius,
        )
        drawRoundRect(Color.White, rect.topLeft, rect.size, radius)
        drawRoundRect(
            color = Color(0xFFEDE9DF),
            topLeft = rect.topLeft,
            size = rect.size,
            cornerRadius = radius,
            style = Stroke(width = 1.dp.toPx()),
        )
        if (session.draggingId == id) continue
        val local = Pieces.local(piece.type)
        val c = rect.center
        val s = l.trayGlyphScale
        val path = Path()
        for (i in local.indices) {
            val o = Offset(c.x + (local[i].x * s).toFloat(), c.y + (local[i].y * s).toFloat())
            if (i == 0) path.moveTo(o.x, o.y) else path.lineTo(o.x, o.y)
        }
        path.close()
        drawPath(path, Tw.pieceColor(id))
        drawPath(
            path = path,
            color = Color.White,
            style = Stroke(width = 1.8.dp.toPx(), join = StrokeJoin.Round),
        )
    }
}

private fun DrawScope.drawGuide(l: BoardLayout, t: Float) {
    val from = l.trayCells[PieceId.L1]?.center ?: return
    val to = l.mapper.toScreen(l.mapper.bounds.cx, l.mapper.bounds.cy)
    val arc = (sin(t * Math.PI) * 26.dp.toPx()).toFloat()
    val p = Offset(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - arc)
    drawCircle(color = Color(0x3320242E), radius = 14.dp.toPx(), center = p + Offset(0f, 3.dp.toPx()))
    drawCircle(color = Color.White, radius = 13.dp.toPx(), center = p)
    drawCircle(color = Tw.Blue, radius = 5.dp.toPx(), center = p)
}
