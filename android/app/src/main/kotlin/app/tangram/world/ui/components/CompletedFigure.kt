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
import app.tangram.world.engine.Geometry
import app.tangram.world.game.PieceState
import app.tangram.world.ui.theme.Tw
import kotlin.math.max
import kotlin.math.min

/**
 * 通关弹窗里的「我的拼接方案」：按玩家实际摆放的位置、旋转与配色重绘七块板，
 * 保留拼块之间的白色分隔线，让玩家一眼看到自己的拼法（而不是只看参考解剪影）。
 */
@Composable
fun CompletedFigure(
    pieces: List<PieceState>,
    tint: Color,
    modifier: Modifier = Modifier,
    padding: Dp = 16.dp,
) {
    val placed = remember(pieces) { pieces.filter { it.onBoard } }
    val polys = remember(placed) { placed.map { Geometry.piecePolygon(it.toPlacement()) } }
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(22.dp))
            .background(tint),
    ) {
        Canvas(Modifier.fillMaxSize().padding(padding)) {
            // 纸感点阵底纹（先画，避免盖住拼块）
            val dotColor = Color(0x1420242E)
            val dotR = 1.3.dp.toPx()
            val step = 14.dp.toPx()
            var gy = step
            while (gy < size.height) {
                var gx = step
                while (gx < size.width) {
                    drawCircle(dotColor, radius = dotR, center = Offset(gx, gy))
                    gx += step
                }
                gy += step
            }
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
            val ox = ((size.width - w.toFloat() * scale) / 2f - minX.toFloat() * scale)
            val oy = ((size.height - h.toFloat() * scale) / 2f - minY.toFloat() * scale)
            val stroke = 1.8.dp.toPx()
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
                val color = Tw.pieceColor(placed[i].id)
                drawPath(path, color)
                drawPath(
                    path = path,
                    color = Color.White,
                    style = Stroke(width = stroke, join = StrokeJoin.Round),
                )
            }
        }
    }
}
