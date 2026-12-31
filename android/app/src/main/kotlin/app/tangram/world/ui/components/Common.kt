package app.tangram.world.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.tangram.world.ui.theme.Tw
import kotlin.math.cos
import kotlin.math.sin
import kotlin.random.Random

fun formatTime(sec: Int): String {
    val s = sec.coerceAtLeast(0)
    return "%02d:%02d".format(s / 60, s % 60)
}

enum class TwIconKind {
    BACK, CHEVRON, CLOSE, GEAR, BULB, ROTATE, FLIP, RETURN, STAR, STAR_OUTLINE,
    LOCK, PLAY, CHECK, CLOCK, SOUND, VIBRATE, RESET, HOME, TROPHY, TRASH, PLUS, EDIT, SHIELD,
}

/** 自绘线条图标：统一 2.2dp 圆头描边，避免引入图标库。 */
@Composable
fun TwIcon(kind: TwIconKind, tint: Color, size: Dp = 22.dp, modifier: Modifier = Modifier) {
    Canvas(modifier.size(size)) {
        val s = this.size.minDimension
        val w = s * 0.105f
        val stroke = Stroke(width = w, cap = StrokeCap.Round, join = StrokeJoin.Round)
        val c = Offset(s / 2f, s / 2f)
        when (kind) {
            TwIconKind.BACK -> {
                val p = Path().apply {
                    moveTo(s * 0.62f, s * 0.2f); lineTo(s * 0.32f, s * 0.5f); lineTo(s * 0.62f, s * 0.8f)
                }
                drawPath(p, tint, style = stroke)
            }
            TwIconKind.CHEVRON -> {
                val p = Path().apply {
                    moveTo(s * 0.38f, s * 0.2f); lineTo(s * 0.68f, s * 0.5f); lineTo(s * 0.38f, s * 0.8f)
                }
                drawPath(p, tint, style = stroke)
            }
            TwIconKind.CLOSE -> {
                drawLine(tint, Offset(s * 0.24f, s * 0.24f), Offset(s * 0.76f, s * 0.76f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.76f, s * 0.24f), Offset(s * 0.24f, s * 0.76f), w, StrokeCap.Round)
            }
            TwIconKind.GEAR -> {
                drawCircle(tint, radius = s * 0.2f, center = c, style = Stroke(w))
                for (i in 0 until 8) {
                    val a = i * Math.PI / 4
                    val r1 = s * 0.3f
                    val r2 = s * 0.43f
                    drawLine(
                        tint,
                        Offset(c.x + (cos(a) * r1).toFloat(), c.y + (sin(a) * r1).toFloat()),
                        Offset(c.x + (cos(a) * r2).toFloat(), c.y + (sin(a) * r2).toFloat()),
                        w, StrokeCap.Round,
                    )
                }
            }
            TwIconKind.BULB -> {
                drawCircle(tint, radius = s * 0.23f, center = Offset(s * 0.5f, s * 0.42f), style = Stroke(w))
                drawLine(tint, Offset(s * 0.4f, s * 0.7f), Offset(s * 0.6f, s * 0.7f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.43f, s * 0.82f), Offset(s * 0.57f, s * 0.82f), w, StrokeCap.Round)
            }
            TwIconKind.ROTATE -> drawRotateArrow(tint, w, flip = false)
            TwIconKind.RESET -> drawRotateArrow(tint, w, flip = false)
            TwIconKind.FLIP -> {
                val left = Path().apply {
                    moveTo(s * 0.42f, s * 0.28f); lineTo(s * 0.42f, s * 0.72f); lineTo(s * 0.14f, s * 0.5f); close()
                }
                val right = Path().apply {
                    moveTo(s * 0.58f, s * 0.28f); lineTo(s * 0.58f, s * 0.72f); lineTo(s * 0.86f, s * 0.5f); close()
                }
                drawPath(left, tint, style = Stroke(w, join = StrokeJoin.Round))
                drawPath(right, tint, style = Stroke(w, join = StrokeJoin.Round))
            }
            TwIconKind.RETURN -> {
                drawLine(tint, Offset(s * 0.5f, s * 0.14f), Offset(s * 0.5f, s * 0.66f), w, StrokeCap.Round)
                val p = Path().apply {
                    moveTo(s * 0.3f, s * 0.48f); lineTo(s * 0.5f, s * 0.68f); lineTo(s * 0.7f, s * 0.48f)
                }
                drawPath(p, tint, style = stroke)
                drawLine(tint, Offset(s * 0.16f, s * 0.86f), Offset(s * 0.84f, s * 0.86f), w, StrokeCap.Round)
            }
            TwIconKind.STAR -> drawStar(c, s * 0.46f, s * 0.2f, tint, filled = true)
            TwIconKind.STAR_OUTLINE -> drawStar(c, s * 0.46f, s * 0.2f, tint, filled = false, strokeWidth = w)
            TwIconKind.LOCK -> {
                drawRoundRect(
                    tint, topLeft = Offset(s * 0.24f, s * 0.44f), size = Size(s * 0.52f, s * 0.4f),
                    cornerRadius = CornerRadius(s * 0.08f), style = Stroke(w),
                )
                drawArc(
                    tint, startAngle = 180f, sweepAngle = 180f, useCenter = false,
                    topLeft = Offset(s * 0.33f, s * 0.14f), size = Size(s * 0.34f, s * 0.5f),
                    style = Stroke(w, cap = StrokeCap.Round),
                )
            }
            TwIconKind.PLAY -> {
                val p = Path().apply {
                    moveTo(s * 0.32f, s * 0.2f); lineTo(s * 0.82f, s * 0.5f); lineTo(s * 0.32f, s * 0.8f); close()
                }
                drawPath(p, tint)
            }
            TwIconKind.CHECK -> {
                val p = Path().apply {
                    moveTo(s * 0.18f, s * 0.52f); lineTo(s * 0.42f, s * 0.74f); lineTo(s * 0.84f, s * 0.26f)
                }
                drawPath(p, tint, style = stroke)
            }
            TwIconKind.CLOCK -> {
                drawCircle(tint, radius = s * 0.38f, center = c, style = Stroke(w))
                drawLine(tint, c, Offset(c.x, c.y - s * 0.2f), w, StrokeCap.Round)
                drawLine(tint, c, Offset(c.x + s * 0.15f, c.y + s * 0.08f), w, StrokeCap.Round)
            }
            TwIconKind.SOUND -> {
                val p = Path().apply {
                    moveTo(s * 0.14f, s * 0.4f); lineTo(s * 0.32f, s * 0.4f); lineTo(s * 0.52f, s * 0.22f)
                    lineTo(s * 0.52f, s * 0.78f); lineTo(s * 0.32f, s * 0.6f); lineTo(s * 0.14f, s * 0.6f); close()
                }
                drawPath(p, tint, style = Stroke(w, join = StrokeJoin.Round))
                drawArc(tint, -50f, 100f, false, Offset(s * 0.4f, s * 0.28f), Size(s * 0.4f, s * 0.44f), style = Stroke(w, cap = StrokeCap.Round))
            }
            TwIconKind.VIBRATE -> {
                drawRoundRect(
                    tint, topLeft = Offset(s * 0.32f, s * 0.2f), size = Size(s * 0.36f, s * 0.6f),
                    cornerRadius = CornerRadius(s * 0.07f), style = Stroke(w),
                )
                drawLine(tint, Offset(s * 0.14f, s * 0.36f), Offset(s * 0.14f, s * 0.64f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.86f, s * 0.36f), Offset(s * 0.86f, s * 0.64f), w, StrokeCap.Round)
            }
            TwIconKind.HOME -> {
                val p = Path().apply {
                    moveTo(s * 0.14f, s * 0.5f); lineTo(s * 0.5f, s * 0.16f); lineTo(s * 0.86f, s * 0.5f)
                    moveTo(s * 0.26f, s * 0.46f); lineTo(s * 0.26f, s * 0.84f); lineTo(s * 0.74f, s * 0.84f); lineTo(s * 0.74f, s * 0.46f)
                }
                drawPath(p, tint, style = stroke)
            }
            TwIconKind.TROPHY -> {
                val p = Path().apply {
                    moveTo(s * 0.3f, s * 0.14f); lineTo(s * 0.7f, s * 0.14f); lineTo(s * 0.66f, s * 0.48f)
                    lineTo(s * 0.5f, s * 0.62f); lineTo(s * 0.34f, s * 0.48f); close()
                }
                drawPath(p, tint, style = stroke)
                drawLine(tint, Offset(s * 0.5f, s * 0.62f), Offset(s * 0.5f, s * 0.82f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.32f, s * 0.84f), Offset(s * 0.68f, s * 0.84f), w, StrokeCap.Round)
            }
            TwIconKind.TRASH -> {
                drawLine(tint, Offset(s * 0.18f, s * 0.28f), Offset(s * 0.82f, s * 0.28f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.38f, s * 0.28f), Offset(s * 0.42f, s * 0.16f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.62f, s * 0.28f), Offset(s * 0.58f, s * 0.16f), w, StrokeCap.Round)
                val p = Path().apply {
                    moveTo(s * 0.27f, s * 0.28f); lineTo(s * 0.34f, s * 0.86f); lineTo(s * 0.66f, s * 0.86f); lineTo(s * 0.73f, s * 0.28f)
                }
                drawPath(p, tint, style = stroke)
                drawLine(tint, Offset(s * 0.43f, s * 0.44f), Offset(s * 0.44f, s * 0.7f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.57f, s * 0.44f), Offset(s * 0.56f, s * 0.7f), w, StrokeCap.Round)
            }
            TwIconKind.PLUS -> {
                drawLine(tint, Offset(s * 0.5f, s * 0.2f), Offset(s * 0.5f, s * 0.8f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.2f, s * 0.5f), Offset(s * 0.8f, s * 0.5f), w, StrokeCap.Round)
            }
            TwIconKind.EDIT -> {
                val p = Path().apply {
                    moveTo(s * 0.2f, s * 0.8f); lineTo(s * 0.26f, s * 0.58f); lineTo(s * 0.66f, s * 0.18f)
                    lineTo(s * 0.82f, s * 0.34f); lineTo(s * 0.42f, s * 0.74f); close()
                }
                drawPath(p, tint, style = stroke)
                drawLine(tint, Offset(s * 0.58f, s * 0.26f), Offset(s * 0.74f, s * 0.42f), w, StrokeCap.Round)
            }
            TwIconKind.SHIELD -> {
                val p = Path().apply {
                    moveTo(s * 0.5f, s * 0.16f); lineTo(s * 0.8f, s * 0.28f)
                    lineTo(s * 0.8f, s * 0.54f)
                    quadraticTo(s * 0.8f, s * 0.74f, s * 0.5f, s * 0.86f)
                    quadraticTo(s * 0.2f, s * 0.74f, s * 0.2f, s * 0.54f)
                    lineTo(s * 0.2f, s * 0.28f); close()
                }
                drawPath(p, tint, style = stroke)
                drawLine(tint, Offset(s * 0.38f, s * 0.51f), Offset(s * 0.47f, s * 0.6f), w, StrokeCap.Round)
                drawLine(tint, Offset(s * 0.47f, s * 0.6f), Offset(s * 0.64f, s * 0.41f), w, StrokeCap.Round)
            }
        }
    }
}

private fun DrawScope.drawRotateArrow(tint: Color, w: Float, flip: Boolean) {
    val s = size.minDimension
    val c = Offset(s / 2f, s / 2f)
    val r = s * 0.32f
    val block: DrawScope.() -> Unit = {
        // 3/4 圆弧：从左上起顺时针绕到右下
        drawArc(
            color = tint,
            startAngle = -160f,
            sweepAngle = 290f,
            useCenter = false,
            topLeft = Offset(c.x - r, c.y - r),
            size = Size(r * 2, r * 2),
            style = Stroke(width = w, cap = StrokeCap.Round),
        )
        // 箭头位于圆弧末端（角度约 130°），指向切线方向
        val endAngle = Math.toRadians(130.0)
        val ex = c.x + (cos(endAngle) * r).toFloat()
        val ey = c.y + (sin(endAngle) * r).toFloat()
        val tangent = endAngle + Math.PI / 2
        val ax = ex + (cos(tangent) * s * 0.2f).toFloat()
        val ay = ey + (sin(tangent) * s * 0.2f).toFloat()
        val p = Path().apply {
            moveTo(ex + (cos(tangent + 2.4) * s * 0.16f).toFloat(), ey + (sin(tangent + 2.4) * s * 0.16f).toFloat())
            lineTo(ax, ay)
            lineTo(ex + (cos(tangent - 2.4) * s * 0.16f).toFloat(), ey + (sin(tangent - 2.4) * s * 0.16f).toFloat())
        }
        drawPath(p, tint, style = Stroke(width = w, cap = StrokeCap.Round, join = StrokeJoin.Round))
    }
    if (flip) {
        scale(scaleX = -1f, scaleY = 1f, pivot = c) { block() }
    } else {
        block()
    }
}

private fun DrawScope.drawStar(center: Offset, outer: Float, inner: Float, color: Color, filled: Boolean, strokeWidth: Float = 0f) {
    val path = Path()
    for (i in 0 until 10) {
        val r = if (i % 2 == 0) outer else inner
        val a = Math.toRadians(-90.0 + i * 36.0)
        val x = center.x + (cos(a) * r).toFloat()
        val y = center.y + (sin(a) * r).toFloat()
        if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
    }
    path.close()
    if (filled) drawPath(path, color) else drawPath(path, color, style = Stroke(width = strokeWidth, join = StrokeJoin.Round))
}

/** 圆形图标按钮（白底 + 细边框 + 可选阴影）。 */
@Composable
fun CircleIconButton(
    kind: TwIconKind,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
    background: Color = Color.White,
    tint: Color = Tw.Ink,
    borderColor: Color = Tw.Line,
    iconSize: Dp = 21.dp,
    enabled: Boolean = true,
) {
    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(if (enabled) background else background.copy(alpha = 0.6f))
            .border(1.dp, borderColor, CircleShape)
            .clickable(
                enabled = enabled,
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        TwIcon(kind, if (enabled) tint else tint.copy(alpha = 0.3f), iconSize)
    }
}

/** 三颗星（用于关卡节点、结算与章节卡片）。 */
@Composable
fun StarRow(
    stars: Int,
    modifier: Modifier = Modifier,
    size: Dp = 14.dp,
    active: Color = Tw.Gold,
    inactive: Color = Color(0xFFDDD8CC),
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(1.dp), verticalAlignment = Alignment.CenterVertically) {
        for (i in 0 until 3) {
            TwIcon(
                kind = if (i < stars) TwIconKind.STAR else TwIconKind.STAR_OUTLINE,
                tint = if (i < stars) active else inactive,
                size = size,
            )
        }
    }
}

/** 主按钮：大圆角、饱满填充、按压反馈。 */
@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = Tw.Blue,
    enabled: Boolean = true,
    height: Dp = 54.dp,
) {
    Box(
        modifier = modifier
            .height(height)
            .clip(RoundedCornerShape(18.dp))
            .background(if (enabled) color else color.copy(alpha = 0.4f))
            .clickable(enabled = enabled, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            color = Color.White,
            fontSize = 17.sp,
            fontWeight = FontWeight.ExtraBold,
            textAlign = TextAlign.Center,
        )
    }
}

/** 次级按钮：浅底描边。 */
@Composable
fun SoftButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = Tw.Ink,
    background: Color = Color.White,
    height: Dp = 48.dp,
) {
    Box(
        modifier = modifier
            .height(height)
            .clip(RoundedCornerShape(16.dp))
            .background(background)
            .border(1.dp, Tw.Line, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(text = text, color = color, fontSize = 15.sp, fontWeight = FontWeight.Bold)
    }
}

/** 小胶囊标签。 */
@Composable
fun Pill(
    text: String,
    modifier: Modifier = Modifier,
    background: Color = Color.White,
    color: Color = Tw.InkSoft,
    fontSize: Int = 12,
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(background)
            .padding(horizontal = 10.dp, vertical = 5.dp),
    ) {
        Text(text = text, color = color, fontSize = fontSize.sp, fontWeight = FontWeight.Bold)
    }
}

private data class ConfettiParticle(
    val vx: Float,
    val vy: Float,
    val color: Color,
    val size: Float,
    val rotation: Float,
    val spin: Float,
    val shape: Int,
)

/** 通关彩带：从上方中心喷出后受重力下落，自动播放一次。 */
@Composable
fun ConfettiBurst(trigger: Int, modifier: Modifier = Modifier) {
    val progress = remember { Animatable(0f) }
    LaunchedEffect(trigger) {
        progress.snapTo(0f)
        progress.animateTo(1f, animationSpec = tween(1800, easing = LinearEasing))
    }
    val particles = remember(trigger) {
        val rnd = Random(trigger * 7919 + 13)
        val colors = listOf(Tw.Blue, Tw.Green, Tw.Orange, Tw.Yellow, Tw.Purple, Tw.Pink)
        List(80) {
            val angle = (-160f + rnd.nextFloat() * 140f) * (Math.PI / 180.0)
            val speed = 420f + rnd.nextFloat() * 560f
            ConfettiParticle(
                vx = (cos(angle) * speed).toFloat(),
                vy = (sin(angle) * speed).toFloat(),
                color = colors[rnd.nextInt(colors.size)],
                size = 12f + rnd.nextFloat() * 14f,
                rotation = rnd.nextFloat() * 360f,
                spin = -420f + rnd.nextFloat() * 840f,
                shape = rnd.nextInt(3),
            )
        }
    }
    Canvas(modifier) {
        val t = progress.value
        if (t <= 0f || t >= 1f) return@Canvas
        val origin = Offset(size.width / 2f, size.height * 0.26f)
        val gravity = 1400f
        for (p in particles) {
            val x = origin.x + p.vx * t
            val y = origin.y + p.vy * t + 0.5f * gravity * t * t
            val alpha = if (t > 0.72f) ((1f - t) / 0.28f).coerceIn(0f, 1f) else 1f
            rotate(degrees = p.rotation + p.spin * t, pivot = Offset(x, y)) {
                when (p.shape) {
                    0 -> drawRoundRect(
                        color = p.color.copy(alpha = alpha),
                        topLeft = Offset(x - p.size / 2f, y - p.size / 4f),
                        size = Size(p.size, p.size / 2f),
                        cornerRadius = CornerRadius(p.size / 6f),
                    )
                    1 -> drawCircle(p.color.copy(alpha = alpha), radius = p.size / 3f, center = Offset(x, y))
                    else -> drawRect(
                        color = p.color.copy(alpha = alpha),
                        topLeft = Offset(x - p.size / 3f, y - p.size / 3f),
                        size = Size(p.size * 0.66f, p.size * 0.66f),
                    )
                }
            }
        }
    }
}
