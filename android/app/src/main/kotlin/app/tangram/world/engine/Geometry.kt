package app.tangram.world.engine

import app.tangram.world.data.Bounds
import app.tangram.world.data.PiecePlacement
import app.tangram.world.data.Pt
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import kotlin.math.sin

/** 纯几何工具：变换、面积、点在多边形内、凸多边形裁剪、姿态匹配。全部使用世界坐标（Double）。 */
object Geometry {

    fun clean(v: Double): Double {
        val r = round(v * 1e6) / 1e6
        return if (r == 0.0) 0.0 else r
    }

    fun normalizeAngle(deg: Double): Double {
        val r = deg % 360.0
        return if (r < 0) r + 360.0 else r
    }

    fun rotate(p: Pt, degrees: Double): Pt {
        val rad = Math.toRadians(degrees)
        val c = cos(rad)
        val s = sin(rad)
        return Pt(p.x * c - p.y * s, p.x * s + p.y * c)
    }

    /** 把拼块局部坐标变换到世界坐标（先左右镜像，再旋转，再平移）。 */
    fun localToWorld(piece: PiecePlacement, local: Pt): Pt {
        val mx = if (piece.flipped) -local.x else local.x
        val r = rotate(Pt(mx, local.y), piece.rotation)
        return Pt(piece.x + r.x, piece.y + r.y)
    }

    fun piecePolygon(piece: PiecePlacement): List<Pt> =
        Pieces.local(piece.type).map { localToWorld(piece, it) }

    fun boundsOfPoints(points: List<Pt>): Bounds {
        if (points.isEmpty()) return Bounds(0.0, 0.0, 0.0, 0.0)
        var minX = Double.MAX_VALUE
        var minY = Double.MAX_VALUE
        var maxX = -Double.MAX_VALUE
        var maxY = -Double.MAX_VALUE
        for (p in points) {
            minX = min(minX, p.x); maxX = max(maxX, p.x)
            minY = min(minY, p.y); maxY = max(maxY, p.y)
        }
        return Bounds(minX, minY, maxX, maxY)
    }

    fun boundsOfPieces(pieces: List<PiecePlacement>): Bounds {
        val pts = ArrayList<Pt>(pieces.size * 4)
        for (p in pieces) pts.addAll(piecePolygon(p))
        return boundsOfPoints(pts)
    }

    fun signedArea(poly: List<Pt>): Double {
        if (poly.size < 3) return 0.0
        var sum = 0.0
        for (i in poly.indices) {
            val a = poly[i]
            val b = poly[(i + 1) % poly.size]
            sum += a.x * b.y - b.x * a.y
        }
        return sum / 2.0
    }

    fun polygonArea(poly: List<Pt>): Double = abs(signedArea(poly))

    /** 射线法：任意简单多边形（凸多边形同样适用）。 */
    fun pointInPolygon(p: Pt, poly: List<Pt>): Boolean {
        if (poly.size < 3) return false
        var inside = false
        var j = poly.size - 1
        for (i in poly.indices) {
            val a = poly[i]
            val b = poly[j]
            if ((a.y > p.y) != (b.y > p.y)) {
                val x = (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x
                if (p.x < x) inside = !inside
            }
            j = i
        }
        return inside
    }

    /** 扁平环（[x0,y0,x1,y1,...]）的奇偶规则点在多边形内判定。 */
    fun pointInRing(px: Double, py: Double, ring: DoubleArray): Boolean {
        var inside = false
        val n = ring.size / 2
        var j = n - 1
        for (i in 0 until n) {
            val xi = ring[i * 2]
            val yi = ring[i * 2 + 1]
            val xj = ring[j * 2]
            val yj = ring[j * 2 + 1]
            if ((yi > py) != (yj > py)) {
                val x = (xj - xi) * (py - yi) / (yj - yi) + xi
                if (px < x) inside = !inside
            }
            j = i
        }
        return inside
    }

    /** 剪影填充规则：所有环一起做奇偶判定（可表达带孔洞的剪影）。 */
    fun pointInSilhouette(px: Double, py: Double, silhouette: List<List<DoubleArray>>): Boolean {
        var inside = false
        for (poly in silhouette) {
            for (ring in poly) {
                if (pointInRing(px, py, ring)) inside = !inside
            }
        }
        return inside
    }

    fun closestPointOnSegment(p: Pt, a: Pt, b: Pt): Pt {
        val abx = b.x - a.x
        val aby = b.y - a.y
        val len2 = abx * abx + aby * aby
        if (len2 < 1e-12) return a
        var t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2
        t = t.coerceIn(0.0, 1.0)
        return Pt(a.x + abx * t, a.y + aby * t)
    }

    fun distanceToSegment(p: Pt, a: Pt, b: Pt): Double {
        val q = closestPointOnSegment(p, a, b)
        return hypot(p.x - q.x, p.y - q.y)
    }

    /** Sutherland–Hodgman：用凸多边形裁剪任意多边形，返回交集多边形顶点。 */
    fun convexClip(subject: List<Pt>, clip: List<Pt>): List<Pt> {
        if (subject.size < 3 || clip.size < 3) return emptyList()
        var output: List<Pt> = subject
        val sign = if (signedArea(clip) >= 0.0) 1.0 else -1.0
        for (i in clip.indices) {
            if (output.isEmpty()) break
            val a = clip[i]
            val b = clip[(i + 1) % clip.size]
            val input = output
            val next = ArrayList<Pt>(input.size + 2)
            var s = input[input.size - 1]
            var sInside = insideEdge(s, a, b, sign)
            for (e in input) {
                val eInside = insideEdge(e, a, b, sign)
                if (eInside) {
                    if (!sInside) next.add(lineIntersection(s, e, a, b))
                    next.add(e)
                } else if (sInside) {
                    next.add(lineIntersection(s, e, a, b))
                }
                s = e
                sInside = eInside
            }
            output = next
        }
        return output
    }

    private fun insideEdge(p: Pt, a: Pt, b: Pt, sign: Double): Boolean {
        val cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
        return sign * cross >= -1e-9
    }

    private fun lineIntersection(s: Pt, e: Pt, a: Pt, b: Pt): Pt {
        val rx = e.x - s.x
        val ry = e.y - s.y
        val dx = b.x - a.x
        val dy = b.y - a.y
        val denom = rx * dy - ry * dx
        if (abs(denom) < 1e-12) return e
        val t = ((a.x - s.x) * dy - (a.y - s.y) * dx) / denom
        return Pt(s.x + rx * t, s.y + ry * t)
    }

    fun intersectionArea(a: List<Pt>, b: List<Pt>): Double {
        if (a.size < 3 || b.size < 3) return 0.0
        val clipped = convexClip(a, b)
        return if (clipped.size < 3) 0.0 else polygonArea(clipped)
    }

    /** 两个同形状拼块在世界中的朝向是否一致（自动兼容旋转对称与翻转等价）。 */
    fun orientationMatches(a: PiecePlacement, b: PiecePlacement, eps: Double = 1e-3): Boolean {
        if (a.type != b.type) return false
        val va = piecePolygon(a.copy(x = 0.0, y = 0.0))
        val vb = piecePolygon(b.copy(x = 0.0, y = 0.0))
        if (va.size != vb.size) return false
        val used = BooleanArray(vb.size)
        for (p in va) {
            var found = -1
            for (i in vb.indices) {
                if (!used[i] && hypot(p.x - vb[i].x, p.y - vb[i].y) <= eps) {
                    found = i
                    break
                }
            }
            if (found < 0) return false
            used[found] = true
        }
        return true
    }

    /** 水平翻转（沿屏幕竖直轴左右镜像）：旋转角取反并切换 flipped 标记。 */
    fun flipHorizontally(piece: PiecePlacement): PiecePlacement =
        piece.copy(rotation = normalizeAngle(-piece.rotation), flipped = !piece.flipped)
}
