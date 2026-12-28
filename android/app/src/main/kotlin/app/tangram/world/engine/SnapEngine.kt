package app.tangram.world.engine

import app.tangram.world.data.PiecePlacement
import app.tangram.world.data.Pt
import kotlin.math.abs
import kotlin.math.hypot

enum class SnapKind { SLOT, VERTEX, EDGE, GRID, NONE }

data class SnapSegment(val x1: Double, val y1: Double, val x2: Double, val y2: Double)

data class SnapGuides(
    val vertical: Double? = null,
    val horizontal: Double? = null,
    val segments: List<SnapSegment> = emptyList(),
    val points: List<Pt> = emptyList(),
)

data class SnapResult(val x: Double, val y: Double, val kind: SnapKind, val guides: SnapGuides? = null)

/**
 * 画板吸附引擎（移植自网页版 src/engine/snapping.ts）：
 *   1. 参考解槽位吸附：同形状、同朝向且未被占用的解法槽位，靠近后直接磁吸到位；
 *   2. 相对吸附：拖动拼块的顶点/边与其它拼块、目标剪影的顶点/边对齐（顶点-顶点 > 顶点-边/边-顶点）；
 *   3. 网格兜底：仅 90° 倍数朝向的拼块保留 0.5 格吸附。
 * 所有候选都会做重叠检查（拼块两两凸多边形相交面积），避免吸到与其它拼块重叠的位置。
 */
object SnapEngine {
    const val DEFAULT_GRID = 0.5
    const val GRID_THRESHOLD = 0.2
    const val SNAP_THRESHOLD = 0.55
    const val SLOT_THRESHOLD = 0.75
    const val OVERLAP_TOLERANCE = 0.06
    const val SLOT_OCCUPIED_DISTANCE = 0.12

    private data class Segment(val a: Pt, val b: Pt)

    private class TargetGeometry {
        val vertices = ArrayList<Pt>()
        val segments = ArrayList<Segment>()
    }

    private data class Candidate(
        val x: Double,
        val y: Double,
        val kind: SnapKind,
        val distance: Double,
        val guides: SnapGuides,
    )

    fun isAxisAligned(rotation: Double): Boolean {
        val r = Geometry.normalizeAngle(rotation)
        return abs(r / 90.0 - Math.round(r / 90.0)) < 1e-6
    }

    private fun overlapsOthers(piece: PiecePlacement, others: List<PiecePlacement>): Boolean {
        if (others.isEmpty()) return false
        val poly = Geometry.piecePolygon(piece)
        var total = 0.0
        for (o in others) {
            total += Geometry.intersectionArea(poly, Geometry.piecePolygon(o))
            if (total > OVERLAP_TOLERANCE) return true
        }
        return false
    }

    private fun addRing(ring: DoubleArray, geo: TargetGeometry) {
        val n = ring.size / 2
        if (n < 2) return
        val pts = ArrayList<Pt>(n)
        for (i in 0 until n) pts.add(Pt(ring[i * 2], ring[i * 2 + 1]))
        if (pts.size > 1 && hypot(pts[0].x - pts[pts.size - 1].x, pts[0].y - pts[pts.size - 1].y) < 1e-9) {
            pts.removeAt(pts.size - 1)
        }
        if (pts.size < 2) return
        geo.vertices.addAll(pts)
        for (i in pts.indices) {
            val a = pts[i]
            val b = pts[(i + 1) % pts.size]
            if (hypot(a.x - b.x, a.y - b.y) > 1e-9) geo.segments.add(Segment(a, b))
        }
    }

    private fun addPieceGeometry(pieces: List<PiecePlacement>, geo: TargetGeometry) {
        for (piece in pieces) {
            val poly = Geometry.piecePolygon(piece)
            for (i in poly.indices) {
                val a = poly[i]
                val b = poly[(i + 1) % poly.size]
                geo.vertices.add(a)
                if (hypot(a.x - b.x, a.y - b.y) > 1e-9) geo.segments.add(Segment(a, b))
            }
        }
    }

    private fun addSilhouetteGeometry(silhouette: List<List<DoubleArray>>, geo: TargetGeometry) {
        for (poly in silhouette) {
            for (ring in poly) addRing(ring, geo)
        }
    }

    private fun findSolutionSlot(
        piece: PiecePlacement,
        solution: List<PiecePlacement>,
        others: List<PiecePlacement>,
        threshold: Double,
    ): Pt? {
        var best: Pt? = null
        var bestDistance = Double.MAX_VALUE
        for (slot in solution) {
            if (!Geometry.orientationMatches(piece, slot)) continue
            val distance = hypot(slot.x - piece.x, slot.y - piece.y)
            if (distance > threshold || distance >= bestDistance) continue
            val occupied = others.any { o ->
                Geometry.orientationMatches(o, slot) && hypot(o.x - slot.x, o.y - slot.y) < SLOT_OCCUPIED_DISTANCE
            }
            if (occupied) continue
            if (overlapsOthers(piece.copy(x = slot.x, y = slot.y), others)) continue
            best = Pt(slot.x, slot.y)
            bestDistance = distance
        }
        return best
    }

    /**
     * 计算拖动拼块的吸附落点。piece 应已带有原始候选位置（x/y）。
     * 返回的 x/y 为拼块中心的世界坐标；kind 为 NONE 时保持原位置。
     */
    fun snap(
        piece: PiecePlacement,
        others: List<PiecePlacement> = emptyList(),
        silhouette: List<List<DoubleArray>> = emptyList(),
        solution: List<PiecePlacement> = emptyList(),
        grid: Double = DEFAULT_GRID,
        gridThreshold: Double = GRID_THRESHOLD,
        snapThreshold: Double = SNAP_THRESHOLD,
        slotThreshold: Double = SLOT_THRESHOLD,
        useGrid: Boolean = true,
    ): SnapResult {
        val activeOthers = others.filter { it.id != piece.id }

        // 1. 参考解槽位吸附
        if (solution.isNotEmpty()) {
            val slot = findSolutionSlot(piece, solution, activeOthers, slotThreshold)
            if (slot != null) {
                return SnapResult(Geometry.clean(slot.x), Geometry.clean(slot.y), SnapKind.SLOT, null)
            }
        }

        // 2. 相对吸附
        val piecePoly = Geometry.piecePolygon(piece)
        val pieceGeo = TargetGeometry()
        for (i in piecePoly.indices) {
            val a = piecePoly[i]
            val b = piecePoly[(i + 1) % piecePoly.size]
            pieceGeo.vertices.add(a)
            if (hypot(a.x - b.x, a.y - b.y) > 1e-9) pieceGeo.segments.add(Segment(a, b))
        }
        val targetGeo = TargetGeometry()
        addPieceGeometry(activeOthers, targetGeo)
        addSilhouetteGeometry(silhouette, targetGeo)

        var bestVertex: Candidate? = null
        var bestEdge: Candidate? = null

        fun consider(dx: Double, dy: Double, bucket: SnapKind, guides: SnapGuides) {
            val distance = hypot(dx, dy)
            if (distance > snapThreshold) return
            val current = if (bucket == SnapKind.VERTEX) bestVertex else bestEdge
            if (current != null && distance >= current.distance - 1e-9) return
            val x = piece.x + dx
            val y = piece.y + dy
            if (overlapsOthers(piece.copy(x = x, y = y), activeOthers)) return
            val candidate = Candidate(x, y, bucket, distance, guides)
            if (bucket == SnapKind.VERTEX) bestVertex = candidate else bestEdge = candidate
        }

        // 2a. 顶点 - 顶点
        for (v in piecePoly) {
            for (w in targetGeo.vertices) {
                val dx = w.x - v.x
                val dy = w.y - v.y
                if (abs(dx) > snapThreshold || abs(dy) > snapThreshold) continue
                consider(dx, dy, SnapKind.VERTEX, SnapGuides(points = listOf(w)))
            }
        }

        // 2b. 拖动拼块顶点 - 目标边
        for (v in piecePoly) {
            for (seg in targetGeo.segments) {
                val q = Geometry.closestPointOnSegment(v, seg.a, seg.b)
                val dx = q.x - v.x
                val dy = q.y - v.y
                if (abs(dx) > snapThreshold || abs(dy) > snapThreshold) continue
                consider(
                    dx, dy, SnapKind.EDGE,
                    SnapGuides(
                        segments = listOf(SnapSegment(seg.a.x, seg.a.y, seg.b.x, seg.b.y)),
                        points = listOf(q),
                    )
                )
            }
        }

        // 2c. 目标顶点 - 拖动拼块边
        for (seg in pieceGeo.segments) {
            for (w in targetGeo.vertices) {
                val q = Geometry.closestPointOnSegment(w, seg.a, seg.b)
                val dx = w.x - q.x
                val dy = w.y - q.y
                if (abs(dx) > snapThreshold || abs(dy) > snapThreshold) continue
                consider(
                    dx, dy, SnapKind.EDGE,
                    SnapGuides(
                        segments = listOf(SnapSegment(seg.a.x + dx, seg.a.y + dy, seg.b.x + dx, seg.b.y + dy)),
                        points = listOf(w),
                    )
                )
            }
        }

        val best = bestVertex ?: bestEdge
        if (best != null) {
            return SnapResult(Geometry.clean(best.x), Geometry.clean(best.y), best.kind, best.guides)
        }

        // 3. 网格兜底
        if (useGrid && isAxisAligned(piece.rotation)) {
            val nx = Math.round(piece.x / grid) * grid
            val ny = Math.round(piece.y / grid) * grid
            val nearX = abs(nx - piece.x) <= gridThreshold
            val nearY = abs(ny - piece.y) <= gridThreshold
            if (nearX || nearY) {
                return SnapResult(
                    Geometry.clean(if (nearX) nx else piece.x),
                    Geometry.clean(if (nearY) ny else piece.y),
                    SnapKind.GRID,
                    SnapGuides(
                        vertical = if (nearX) nx else null,
                        horizontal = if (nearY) ny else null,
                    ),
                )
            }
        }

        return SnapResult(Geometry.clean(piece.x), Geometry.clean(piece.y), SnapKind.NONE, null)
    }

    /** 松手落位：无吸附且为 90° 朝向时回落到 0.5 网格，避免留下零散坐标。 */
    fun settle(piece: PiecePlacement, snapped: SnapResult, forceGrid: Boolean = true, grid: Double = DEFAULT_GRID): SnapResult {
        if (snapped.kind != SnapKind.NONE || !forceGrid || !isAxisAligned(piece.rotation)) return snapped
        return SnapResult(
            Geometry.clean(Math.round(snapped.x / grid) * grid),
            Geometry.clean(Math.round(snapped.y / grid) * grid),
            SnapKind.NONE,
            null,
        )
    }
}
