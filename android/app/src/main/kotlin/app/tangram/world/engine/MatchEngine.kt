package app.tangram.world.engine

import app.tangram.world.data.Level
import app.tangram.world.data.PiecePlacement
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max

data class RasterBox(val minX: Double, val minY: Double, val cell: Double)

class SilhouetteRaster(val grid: Int, val box: RasterBox, val mask: BooleanArray, val count: Int)

data class MatchResult(
    val valid: Boolean,
    val coverage: Double,
    val overlap: Double,
    val excess: Double,
    /** 七块板中「落在剪影内比例」最低的一块（0~1），用于拦截把某块丢在剪影外的假通关。 */
    val worstPieceInside: Double = 1.0,
)

/**
 * 通关判定（与 scripts/export-android-levels.ts 的校验一致）：
 * 把剪影与七块拼块栅格化到 64×64 网格上，统计
 *   coverage = 目标剪影被覆盖的比例
 *   overlap  = 被两块及以上拼块同时覆盖的格子比例（重叠）
 *   excess   = 拼块盖到剪影之外的格子比例（超出）
 * 另外要求每一块拼块都基本落在剪影内（worstPieceInside ≥ 0.6）：
 * 否则「六块拼好、最后一块丢在舞台空白处」会因为只缺一小块（覆盖率 0.9375）被误判通过。
 * 同时提供参考解槽位快路径，保证正确解稳定通过。
 */
object MatchEngine {
    const val GRID = 64
    const val MIN_COVERAGE = 0.97
    const val MAX_OVERLAP = 0.08
    const val MAX_EXCESS = 0.16
    const val MIN_PIECE_INSIDE = 0.6
    private const val SLOT_TOLERANCE = 0.35

    fun buildRaster(level: Level, grid: Int = GRID): SilhouetteRaster {
        val b = level.bounds
        val side = max(b.width, b.height) + 1.0
        val minX = b.cx - side / 2.0
        val minY = b.cy - side / 2.0
        val cell = side / grid
        val box = RasterBox(minX, minY, cell)
        val mask = BooleanArray(grid * grid)
        var count = 0
        if (level.silhouettePieces.isNotEmpty()) {
            // 玩家自由创作的剪影：直接以作品的七块板并集为靶心
            val polys = level.silhouettePieces.map { Geometry.piecePolygon(it) }
            for (gy in 0 until grid) {
                val py = box.minY + (gy + 0.5) * box.cell
                for (gx in 0 until grid) {
                    val px = box.minX + (gx + 0.5) * box.cell
                    val pt = app.tangram.world.data.Pt(px, py)
                    if (polys.any { Geometry.pointInPolygon(pt, it) }) {
                        mask[gy * grid + gx] = true
                        count++
                    }
                }
            }
        } else {
            for (gy in 0 until grid) {
                val py = box.minY + (gy + 0.5) * box.cell
                for (gx in 0 until grid) {
                    val px = box.minX + (gx + 0.5) * box.cell
                    if (Geometry.pointInSilhouette(px, py, level.silhouette)) {
                        mask[gy * grid + gx] = true
                        count++
                    }
                }
            }
        }
        return SilhouetteRaster(grid, box, mask, count)
    }

    fun validate(pieces: List<PiecePlacement>, raster: SilhouetteRaster): MatchResult {
        val grid = raster.grid
        val box = raster.box
        val cover = ByteArray(grid * grid)
        var worstPieceInside = 1.0
        for (piece in pieces) {
            val poly = Geometry.piecePolygon(piece)
            if (poly.size < 3) continue
            var minX = Double.MAX_VALUE
            var minY = Double.MAX_VALUE
            var maxX = -Double.MAX_VALUE
            var maxY = -Double.MAX_VALUE
            for (p in poly) {
                minX = kotlin.math.min(minX, p.x); maxX = max(maxX, p.x)
                minY = kotlin.math.min(minY, p.y); maxY = max(maxY, p.y)
            }
            val gx0 = max(0, floor((minX - box.minX) / box.cell).toInt() - 1)
            val gx1 = kotlin.math.min(grid - 1, ceil((maxX - box.minX) / box.cell).toInt() + 1)
            val gy0 = max(0, floor((minY - box.minY) / box.cell).toInt() - 1)
            val gy1 = kotlin.math.min(grid - 1, ceil((maxY - box.minY) / box.cell).toInt() + 1)
            var pieceCells = 0
            var pieceInside = 0
            for (gy in gy0..gy1) {
                val py = box.minY + (gy + 0.5) * box.cell
                for (gx in gx0..gx1) {
                    val px = box.minX + (gx + 0.5) * box.cell
                    if (Geometry.pointInPolygon(app.tangram.world.data.Pt(px, py), poly)) {
                        val idx = gy * grid + gx
                        if (cover[idx] < 2.toByte()) cover[idx] = (cover[idx] + 1).toByte()
                        pieceCells++
                        if (raster.mask[idx]) pieceInside++
                    }
                }
            }
            val insideRatio = if (pieceCells > 0) pieceInside.toDouble() / pieceCells else 0.0
            if (insideRatio < worstPieceInside) worstPieceInside = insideRatio
        }
        var coveredTarget = 0
        var overlapCells = 0
        var excessCells = 0
        for (i in 0 until grid * grid) {
            val c = cover[i].toInt()
            if (c >= 2) overlapCells++
            if (c >= 1 && !raster.mask[i]) excessCells++
            if (c >= 1 && raster.mask[i]) coveredTarget++
        }
        val total = if (raster.count > 0) raster.count.toDouble() else 1.0
        val coverage = coveredTarget / total
        val overlap = overlapCells / total
        val excess = excessCells / total
        val valid = coverage >= MIN_COVERAGE && overlap <= MAX_OVERLAP && excess <= MAX_EXCESS &&
            worstPieceInside >= MIN_PIECE_INSIDE
        return MatchResult(valid, coverage, overlap, excess, worstPieceInside)
    }

    /** 槽位快路径：每块都落在参考解的同朝向槽位附近（自动处理两块同形状拼块互换）。 */
    fun matchesSolution(pieces: List<PiecePlacement>, solution: List<PiecePlacement>): Boolean {
        if (pieces.size < solution.size) return false
        val used = BooleanArray(solution.size)
        for (p in pieces) {
            var found = -1
            for (i in solution.indices) {
                if (used[i]) continue
                val s = solution[i]
                if (!Geometry.orientationMatches(p, s)) continue
                if (hypot(p.x - s.x, p.y - s.y) > SLOT_TOLERANCE) continue
                found = i
                break
            }
            if (found < 0) return false
            used[found] = true
        }
        return true
    }
}
