package app.tangram.world.game

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.tangram.world.data.Level
import app.tangram.world.data.PieceId
import app.tangram.world.data.PiecePlacement
import app.tangram.world.data.PieceType
import app.tangram.world.data.Pt
import app.tangram.world.engine.Geometry
import app.tangram.world.engine.MatchEngine
import app.tangram.world.engine.Pieces
import app.tangram.world.engine.SilhouetteRaster
import app.tangram.world.engine.SnapEngine
import app.tangram.world.engine.SnapGuides
import app.tangram.world.engine.SnapKind
import app.tangram.world.engine.SnapResult
import kotlin.math.hypot

enum class GameSound { SELECT, SNAP, ROTATE, HINT, SUCCESS }

enum class DragSource { TRAY, BOARD }

/** 旋转/翻转后槽位吸附的放宽阈值：只要朝向正确且离槽位不远，就自动归位。 */
private const val ROTATE_SLOT_THRESHOLD = 1.25

/** 一块拼块在游戏中的状态。onBoard=false 表示仍在托盘里，x/y/rotation 无意义。 */
data class PieceState(
    val id: PieceId,
    val type: PieceType,
    val x: Double = 0.0,
    val y: Double = 0.0,
    val rotation: Double = 0.0,
    val flipped: Boolean = false,
    val onBoard: Boolean = false,
    val z: Int = 0,
) {
    fun toPlacement(): PiecePlacement = PiecePlacement(id, type, x, y, rotation, flipped)
}

/**
 * 单关游戏状态机：拖拽、吸附、旋转/翻转、提示、计时、步数与通关判定。
 * 不依赖 Android View，便于在 UI 与测试中复用。
 */
class GameSession(
    val level: Level,
    /** 自由创作模式：不计时、不提示、不判定通关，只保留拖拽 / 吸附 / 旋转 / 翻转。 */
    val freeMode: Boolean = false,
    /** 初始就摆在画布上的拼块（自由创作默认摆放为正方形）。 */
    initialPlacements: List<PiecePlacement>? = null,
    private val onSound: (GameSound) -> Unit = {},
) {
    val pieces = mutableStateListOf<PieceState>().apply {
        addAll(Pieces.ORDER.map { PieceState(id = it, type = it.type) })
    }
    val raster: SilhouetteRaster = MatchEngine.buildRaster(level)

    var selectedId by mutableStateOf<PieceId?>(null)
        private set
    var draggingId by mutableStateOf<PieceId?>(null)
        private set
    var guides by mutableStateOf<SnapGuides?>(null)
        private set
    var hintLevel by mutableIntStateOf(0)
        private set
    var hintsUsed by mutableIntStateOf(0)
        private set
    var moves by mutableIntStateOf(0)
        private set
    var elapsed by mutableIntStateOf(0)
        private set
    var started by mutableStateOf(false)
        private set
    var completed by mutableStateOf(false)
        private set
    var stars by mutableIntStateOf(0)
        private set
    var hintPenalty by mutableIntStateOf(0)
        private set

    private val handler: Handler? = try {
        Handler(Looper.getMainLooper())
    } catch (_: Throwable) {
        null
    }
    private var startedAt = 0L
    private var zCounter = 0
    private var dragSource: DragSource? = null
    private var dragOffsetX = 0.0
    private var dragOffsetY = 0.0
    private var dragBefore: List<PieceState>? = null
    private var dragging = false

    init {
        if (initialPlacements != null) {
            val byId = initialPlacements.associateBy { it.id }
            for (i in pieces.indices) {
                val p = byId[pieces[i].id] ?: continue
                pieces[i] = pieces[i].copy(
                    x = p.x,
                    y = p.y,
                    rotation = p.rotation,
                    flipped = p.flipped,
                    onBoard = true,
                    z = i,
                )
            }
            zCounter = pieces.size
        }
    }

    /** 当前画布上的拼块（按 id 顺序），用于生成剪影与保存作品。 */
    fun boardPlacements(): List<PiecePlacement> =
        Pieces.ORDER.mapNotNull { id -> pieces.firstOrNull { it.id == id && it.onBoard }?.toPlacement() }

    /** 把画布重置为给定摆放（自由创作的「清空」回到默认正方形）。 */
    fun loadPlacements(list: List<PiecePlacement>) {
        reset()
        val byId = list.associateBy { it.id }
        for (i in pieces.indices) {
            val p = byId[pieces[i].id] ?: continue
            pieces[i] = pieces[i].copy(
                x = p.x,
                y = p.y,
                rotation = p.rotation,
                flipped = p.flipped,
                onBoard = true,
                z = i,
            )
        }
        zCounter = pieces.size
    }

    private fun now(): Long = try {
        SystemClock.elapsedRealtime()
    } catch (_: Throwable) {
        0L
    }

    private val ticker = object : Runnable {
        override fun run() {
            if (completed || !started) return
            elapsed = ((now() - startedAt) / 1000L).toInt() + hintPenalty
            handler?.postDelayed(this, 200)
        }
    }

    val selectedPiece: PieceState?
        get() = selectedId?.let { id -> pieces.firstOrNull { it.id == id } }

    /** 参考解中还没有同朝向拼块到位的槽位（提示用）。 */
    val pendingSlots: List<PiecePlacement>
        get() {
            val board = pieces.filter { it.onBoard }.map { it.toPlacement() }
            return level.solution.filter { slot ->
                board.none { p ->
                    Geometry.orientationMatches(p, slot) && hypot(p.x - slot.x, p.y - slot.y) < 0.35
                }
            }
        }

    /** 当前提示等级下应显示的幽灵槽位。 */
    fun hintSlots(): List<PiecePlacement> {
        if (hintLevel <= 0) return emptyList()
        val pending = pendingSlots
        return when (hintLevel) {
            1 -> pending.take(1)
            2 -> pending.take(2)
            else -> pending
        }
    }

    fun startTimerIfNeeded() {
        if (freeMode || started || completed) return
        started = true
        startedAt = now()
        handler?.post(ticker)
    }

    fun select(id: PieceId?) {
        if (completed) return
        selectedId = id
    }

    fun beginDrag(id: PieceId, source: DragSource, world: Pt) {
        if (completed) return
        startTimerIfNeeded()
        val piece = pieces.firstOrNull { it.id == id } ?: return
        dragBefore = pieces.toList()
        dragSource = source
        selectedId = id
        dragging = false
        if (source == DragSource.BOARD) {
            dragOffsetX = world.x - piece.x
            dragOffsetY = world.y - piece.y
        } else {
            dragOffsetX = 0.0
            dragOffsetY = 0.0
        }
        onSound(GameSound.SELECT)
    }

    fun dragMove(world: Pt) {
        if (completed) return
        val id = selectedId ?: return
        val idx = pieces.indexOfFirst { it.id == id }
        if (idx < 0) return
        if (!dragging) {
            dragging = true
            draggingId = id
            zCounter = pieces.maxOf { it.z } + 1
            val p = pieces[idx]
            pieces[idx] = p.copy(onBoard = true, z = zCounter)
        }
        val rawX = (world.x - dragOffsetX).coerceIn(level.bounds.minX - 10.0, level.bounds.maxX + 10.0)
        val rawY = (world.y - dragOffsetY).coerceIn(level.bounds.minY - 10.0, level.bounds.maxY + 10.0)
        val current = pieces[idx]
        val candidate = current.copy(x = rawX, y = rawY)
        val others = pieces.filter { it.id != id && it.onBoard }.map { it.toPlacement() }
        val result = SnapEngine.snap(
            piece = candidate.toPlacement(),
            others = others,
            silhouette = level.silhouette,
            solution = level.solution,
        )
        guides = result.guides
        pieces[idx] = current.copy(x = result.x, y = result.y)
    }

    /**
     * 松手落位。world 为松手时的世界坐标：用它重新吸附一次，避免最后一帧移动事件
     * 与抬手位置有偏差时落到「差一点」的位置。
     */
    fun endDrag(inStage: Boolean, world: Pt? = null) {
        val id = selectedId
        val source = dragSource
        val before = dragBefore
        val offsetX = dragOffsetX
        val offsetY = dragOffsetY
        guides = null
        draggingId = null
        dragSource = null
        dragBefore = null
        val wasDragging = dragging
        dragging = false
        if (id == null || source == null || before == null) return

        if (!wasDragging) {
            // 轻点：画布上的拼块保持选中；托盘里的拼块不发生变化
            if (source == DragSource.TRAY) {
                restore(before)
                selectedId = null
            }
            return
        }
        if (!inStage) {
            // 没放到舞台上：恢复拖动前的状态
            restore(before)
            if (source == DragSource.TRAY) selectedId = null
            return
        }
        val idx = pieces.indexOfFirst { it.id == id }
        if (idx < 0) return
        val current = pieces[idx]
        val base = if (world != null) {
            val rawX = (world.x - offsetX).coerceIn(level.bounds.minX - 10.0, level.bounds.maxX + 10.0)
            val rawY = (world.y - offsetY).coerceIn(level.bounds.minY - 10.0, level.bounds.maxY + 10.0)
            val candidate = current.copy(x = rawX, y = rawY)
            val others = pieces.filter { it.id != id && it.onBoard }.map { it.toPlacement() }
            val res = SnapEngine.snap(
                piece = candidate.toPlacement(),
                others = others,
                silhouette = level.silhouette,
                solution = level.solution,
            )
            candidate.copy(x = res.x, y = res.y)
        } else {
            current
        }
        val settled = SnapEngine.settle(
            base.toPlacement(),
            SnapResult(base.x, base.y, SnapKind.NONE, null),
            forceGrid = true,
        )
        pieces[idx] = base.copy(x = settled.x, y = settled.y, onBoard = true, z = zCounter)
        val origin = before.firstOrNull { it.id == id }
        val changed = origin == null || !origin.onBoard ||
            hypot(origin.x - settled.x, origin.y - settled.y) > 1e-6
        if (changed) {
            moves++
            onSound(GameSound.SNAP)
        }
        checkCompletion()
    }

    private fun restore(before: List<PieceState>) {
        pieces.clear()
        pieces.addAll(before)
    }

    fun rotateSelected(delta: Double) {
        if (completed) return
        val id = selectedId ?: return
        val idx = pieces.indexOfFirst { it.id == id }
        if (idx < 0) return
        val p = pieces[idx]
        if (!p.onBoard) return
        startTimerIfNeeded()
        val rotated = p.copy(rotation = Geometry.normalizeAngle(p.rotation + delta))
        val others = pieces.filter { it.id != id && it.onBoard }.map { it.toPlacement() }
        val res = SnapEngine.snap(
            piece = rotated.toPlacement(),
            others = others,
            silhouette = level.silhouette,
            solution = level.solution,
            slotThreshold = ROTATE_SLOT_THRESHOLD,
        )
        val final = if (res.kind == SnapKind.SLOT || res.kind == SnapKind.VERTEX || res.kind == SnapKind.EDGE) {
            rotated.copy(x = res.x, y = res.y)
        } else {
            rotated
        }
        pieces[idx] = final
        moves++
        onSound(GameSound.ROTATE)
        checkCompletion()
    }

    fun flipSelected() {
        if (completed) return
        val id = selectedId ?: return
        if (!Pieces.canFlip(id)) return
        val idx = pieces.indexOfFirst { it.id == id }
        if (idx < 0) return
        val p = pieces[idx]
        if (!p.onBoard) return
        startTimerIfNeeded()
        val flipped = Geometry.flipHorizontally(p.toPlacement())
        val others = pieces.filter { it.id != id && it.onBoard }.map { it.toPlacement() }
        val res = SnapEngine.snap(
            piece = flipped,
            others = others,
            silhouette = level.silhouette,
            solution = level.solution,
            slotThreshold = ROTATE_SLOT_THRESHOLD,
        )
        var next = p.copy(rotation = flipped.rotation, flipped = flipped.flipped)
        if (res.kind == SnapKind.SLOT || res.kind == SnapKind.VERTEX || res.kind == SnapKind.EDGE) {
            next = next.copy(x = res.x, y = res.y)
        }
        pieces[idx] = next
        moves++
        onSound(GameSound.ROTATE)
        checkCompletion()
    }

    fun returnSelectedToTray() {
        if (completed) return
        val id = selectedId ?: return
        val idx = pieces.indexOfFirst { it.id == id }
        if (idx < 0) return
        val p = pieces[idx]
        if (!p.onBoard) return
        pieces[idx] = p.copy(onBoard = false, x = 0.0, y = 0.0, rotation = 0.0, flipped = false)
        selectedId = null
        moves++
        onSound(GameSound.SELECT)
    }

    fun useHint(penaltySeconds: Int = 0) {
        if (freeMode || completed || hintLevel >= 3) return
        startTimerIfNeeded()
        hintLevel++
        hintsUsed++
        if (penaltySeconds > 0) {
            hintPenalty += penaltySeconds
            elapsed = ((now() - startedAt) / 1000L).toInt() + hintPenalty
        }
        onSound(GameSound.HINT)
    }

    private fun checkCompletion() {
        if (freeMode || completed) return
        val board = pieces.filter { it.onBoard }
        if (board.size < Pieces.ORDER.size) return
        val placements = board.map { it.toPlacement() }
        val ok = MatchEngine.matchesSolution(placements, level.solution) ||
            MatchEngine.validate(placements, raster).valid
        if (!ok) return
        completed = true
        handler?.removeCallbacks(ticker)
        if (started) {
            elapsed = ((now() - startedAt) / 1000L).toInt() + hintPenalty
        }
        stars = when {
            hintsUsed == 0 -> 3
            hintsUsed <= 2 -> 2
            else -> 1
        }
        onSound(GameSound.SUCCESS)
    }

    fun reset() {
        handler?.removeCallbacks(ticker)
        pieces.clear()
        pieces.addAll(Pieces.ORDER.map { PieceState(id = it, type = it.type) })
        selectedId = null
        draggingId = null
        guides = null
        hintLevel = 0
        hintsUsed = 0
        hintPenalty = 0
        moves = 0
        elapsed = 0
        started = false
        completed = false
        stars = 0
        zCounter = 0
        startedAt = 0L
        dragSource = null
        dragBefore = null
        dragging = false
    }

    fun dispose() {
        handler?.removeCallbacksAndMessages(null)
    }
}
