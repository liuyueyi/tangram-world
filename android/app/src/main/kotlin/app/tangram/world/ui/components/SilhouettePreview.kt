package app.tangram.world.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.tangram.world.data.PiecePlacement
import app.tangram.world.engine.Geometry
import app.tangram.world.ui.theme.Tw
import kotlin.math.max
import kotlin.math.min

/**
 * 剪影预览：把一组拼块画成深色剪影（并集效果，同色描边消除拼缝）或彩色方案。
 * 用于自由创作的结果预览与「我的剪影」列表缩略图。
 */
@Composable
fun SilhouettePreview(
    pieces: List<PiecePlacement>,
    modifier: Modifier = Modifier,
    tint: Color = Tw.PaperDeep,
    colored: Boolean = false,
    padding: Dp = 12.dp,
    rounded: Dp = 20.dp,
) {
    val polys = remember(pieces) { pieces.map { Geometry.piecePolygon(it) } }
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(rounded))
            .background(tint),
    ) {
        Canvas(Modifier.fillMaxSize().padding(padding)) {
            if (polys.isEmpty()) return@Canvas
            var minX = Double.MAX_VALUE
            var minY = Double.MAX_VALUE
            var maxX = -Double.MAX_VALUE
            var maxY = -Double.MAX_VALUE
            for (poly in polys) {
                for (p in poly) {
                    minX = min(minX, p.x)
                    maxX = max(maxX, p.x)
                    minY = min(minY, p.y)
                    maxY = max(maxY, p.y)
                }
            }
            val w = max(1e-6, maxX - minX)
            val h = max(1e-6, maxY - minY)
            val scale = min(size.width / w, size.height / h).toFloat()
            val ox = (size.width - w.toFloat() * scale) / 2f - minX.toFloat() * scale
            val oy = (size.height - h.toFloat() * scale) / 2f - minY.toFloat() * scale
            val seal = if (colored) 1.8.dp.toPx() else 1.2.dp.toPx()
            for (i in polys.indices) {
                val poly = polys[i]
                val path = Path()
                for (j in poly.indices) {
                    val p = poly[j]
                    val x = p.x.toFloat() * scale + ox
                    val y = p.y.toFloat() * scale + oy
                    if (j == 0) path.moveTo(x, y) else path.lineTo(x, y)
                }
                path.close()
                if (colored) {
                    val color = Tw.pieceColor(pieces[i].id)
                    drawPath(path, color)
                    drawPath(path, Color.White, style = Stroke(width = seal, join = StrokeJoin.Round))
                } else {
                    drawPath(path, Tw.Silhouette)
                    drawPath(path, Tw.Silhouette, style = Stroke(width = seal, join = StrokeJoin.Round))
                }
            }
        }
    }
}

/** 作品卡片的彩色小缩略图（按玩家配色重绘，不画点阵）。 */
@Composable
fun ColoredThumb(pieces: List<PiecePlacement>, modifier: Modifier = Modifier, tint: Color = Tw.PaperDeep) {
    SilhouettePreview(pieces = pieces, modifier = modifier, tint = tint, colored = true, padding = 10.dp, rounded = 16.dp)
}
