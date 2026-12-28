package app.tangram.world.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import app.tangram.world.data.PieceId
import app.tangram.world.engine.Pieces

/** 七巧世界 Android 端设计令牌：纸感留白 + 六色糖果色环。 */
object Tw {
    val Paper = Color(0xFFFBFAF7)
    val PaperDeep = Color(0xFFF3F0E8)
    val Card = Color(0xFFFFFFFF)
    val Ink = Color(0xFF20242E)
    val InkSoft = Color(0xFF565C6B)
    val Muted = Color(0xFF989DA9)
    val Line = Color(0xFFE9E5DB)
    val LineStrong = Color(0xFFD6D0C2)
    val Silhouette = Color(0xFF232733)
    val Blue = Color(0xFF5B8DEF)
    val Green = Color(0xFF5DBB80)
    val Orange = Color(0xFFEF8A4E)
    val Yellow = Color(0xFFF4CF4B)
    val Purple = Color(0xFFB18CE8)
    val Pink = Color(0xFFEF8FB4)
    val Sky = Color(0xFF7EA9F6)
    val Gold = Color(0xFFF5B63D)

    val SixColors = listOf(Blue, Green, Orange, Yellow, Purple, Pink)

    fun colorOf(hex: String, fallback: Color = Blue): Color = try {
        Color(android.graphics.Color.parseColor(hex))
    } catch (_: Exception) {
        fallback
    }

    fun pieceColor(id: PieceId): Color = Color(Pieces.COLORS[id] ?: 0xFF5B8DEF)

    fun soft(color: Color, alpha: Float = 0.14f): Color = color.copy(alpha = alpha)
}

@Composable
fun TangramTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = lightColorScheme(
            primary = Tw.Blue,
            onPrimary = Color.White,
            secondary = Tw.Purple,
            background = Tw.Paper,
            onBackground = Tw.Ink,
            surface = Tw.Card,
            onSurface = Tw.Ink,
            surfaceVariant = Tw.PaperDeep,
            onSurfaceVariant = Tw.InkSoft,
            outline = Tw.Line,
        ),
        content = content,
    )
}
