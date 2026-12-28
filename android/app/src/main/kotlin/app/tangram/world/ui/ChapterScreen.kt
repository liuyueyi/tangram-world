package app.tangram.world.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.tangram.world.data.Chapter
import app.tangram.world.data.Level
import app.tangram.world.data.ProgressStore
import app.tangram.world.i18n.LocalStrings
import app.tangram.world.ui.components.CircleIconButton
import app.tangram.world.ui.components.StarRow
import app.tangram.world.ui.components.TwIcon
import app.tangram.world.ui.components.TwIconKind
import app.tangram.world.ui.theme.Tw
import kotlinx.coroutines.delay

/**
 * 章节关卡地图：蛇形路径 + 圆形关卡节点。
 * 已通关节点显示章节色与星级，当前关卡带呼吸光环，未解锁显示锁。
 */
@Composable
fun ChapterScreen(
    chapter: Chapter,
    levels: List<Level>,
    progress: ProgressStore,
    onBack: () -> Unit,
    onPlay: (Level) -> Unit,
) {
    val s = LocalStrings.current
    val accent = Tw.colorOf(chapter.colorHex)
    val tint = Tw.colorOf(chapter.tintHex)
    val haptic = LocalHapticFeedback.current
    val density = LocalDensity.current
    val scroll = rememberScrollState()

    val done = progress.chapterCompleted(levels)
    val stars = progress.chapterStars(levels)
    val total = levels.size.coerceAtLeast(1)
    val firstUnfinished = levels.indexOfFirst { progress.starsOf(it.id) <= 0 }
    val currentIndex = if (firstUnfinished < 0) levels.size - 1 else firstUnfinished
    val rows = (levels.size + 3) / 4
    val rowH = 104.dp
    val sidePad = 24.dp
    val mapHeight = rowH * rows + 28.dp

    LaunchedEffect(chapter.id) {
        delay(80)
        val targetPx = with(density) { (rowH * (currentIndex / 4)).toPx() }.toInt()
        scroll.animateScrollTo(targetPx.coerceAtLeast(0))
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Tw.Paper)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        // 顶部栏
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircleIconButton(TwIconKind.BACK, onBack, size = 44.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(chapter.titleFor(s.en), fontSize = 22.sp, fontWeight = FontWeight.Black, color = Tw.Ink)
                Text(
                    text = s.tf(
                        "{0} · {1} 关",
                        "{0} · {1} levels",
                        difficultyLabel(chapter.difficulty, s.en),
                        chapter.count,
                    ),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Tw.Muted,
                )
            }
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(Color.White)
                    .border(1.dp, Tw.Line, RoundedCornerShape(50))
                    .padding(horizontal = 12.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                TwIcon(TwIconKind.STAR, Tw.Gold, 15.dp)
                Spacer(Modifier.width(5.dp))
                Text("$stars", fontSize = 14.sp, fontWeight = FontWeight.Black, color = Tw.Ink)
            }
        }

        // 章节进度条
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .weight(1f)
                    .height(10.dp)
                    .clip(RoundedCornerShape(50))
                    .background(tint),
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(done.toFloat() / total)
                        .height(10.dp)
                        .clip(RoundedCornerShape(50))
                        .background(accent),
                )
            }
            Spacer(Modifier.width(10.dp))
            Text("$done/$total", fontSize = 13.sp, fontWeight = FontWeight.ExtraBold, color = accent)
        }
        Spacer(Modifier.height(12.dp))

        // 蛇形关卡地图
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .verticalScroll(scroll),
        ) {
            val cellW = (maxWidth - sidePad * 2) / 4
            val rowsCount = rows
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(mapHeight),
            ) {
                Canvas(Modifier.fillMaxSize()) {
                    val cellWpx = (size.width - sidePad.toPx() * 2) / 4f
                    val rowHpx = rowH.toPx()
                    fun nodeCenter(index: Int): Offset {
                        val row = index / 4
                        val pos = index % 4
                        val col = if (row % 2 == 0) pos else 3 - pos
                        return Offset(
                            x = sidePad.toPx() + col * cellWpx + cellWpx / 2f,
                            y = rowHpx / 2f + row * rowHpx,
                        )
                    }
                    // 连接线：已通关段用章节色，未解锁段用浅灰
                    for (i in 0 until levels.size - 1) {
                        val a = nodeCenter(i)
                        val b = nodeCenter(i + 1)
                        val unlockedSeg = progress.starsOf(levels[i].id) > 0
                        drawLine(
                            color = if (unlockedSeg) accent.copy(alpha = 0.45f) else Tw.LineStrong,
                            start = a,
                            end = b,
                            strokeWidth = 6.dp.toPx(),
                            cap = StrokeCap.Round,
                        )
                    }
                    // 未解锁段上叠加虚线，增加节奏感
                    for (i in 0 until levels.size - 1) {
                        if (progress.starsOf(levels[i].id) > 0) continue
                        val a = nodeCenter(i)
                        val b = nodeCenter(i + 1)
                        drawLine(
                            color = Tw.Paper.copy(alpha = 0.7f),
                            start = a,
                            end = b,
                            strokeWidth = 2.dp.toPx(),
                            cap = StrokeCap.Round,
                            pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(
                                floatArrayOf(8.dp.toPx(), 10.dp.toPx()),
                                0f,
                            ),
                        )
                    }
                }

                for (index in 0 until levels.size) {
                    val level = levels[index]
                    val row = index / 4
                    val pos = index % 4
                    val col = if (row % 2 == 0) pos else 3 - pos
                    val centerX = sidePad + cellW * col + cellW / 2
                    val centerY = rowH * row + rowH / 2
                    val levelStars = progress.starsOf(level.id)
                    val unlocked = progress.isUnlocked(level, levels)
                    val isCurrent = unlocked && levelStars <= 0 && index == currentIndex
                    val isLast = index == levels.size - 1

                    Box(
                        modifier = Modifier
                            .offset(x = centerX - 40.dp, y = centerY - 36.dp)
                            .size(80.dp, 92.dp)
                            .clip(RoundedCornerShape(22.dp))
                            .clickable {
                                if (unlocked) {
                                    onPlay(level)
                                } else {
                                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                                }
                            },
                        contentAlignment = Alignment.TopCenter,
                    ) {
                        if (isCurrent) {
                            Box(
                                modifier = Modifier
                                    .size(76.dp)
                                    .clip(CircleShape)
                                    .background(accent.copy(alpha = 0.2f)),
                            )
                        }
                        Box(
                            modifier = Modifier
                                .padding(top = 4.dp)
                                .size(if (isCurrent) 68.dp else 62.dp)
                                .clip(CircleShape)
                                .background(
                                    when {
                                        unlocked -> accent
                                        else -> Tw.PaperDeep
                                    }
                                )
                                .then(
                                    if (isLast && unlocked) {
                                        Modifier.border(3.dp, Tw.Gold, CircleShape)
                                    } else {
                                        Modifier.border(3.dp, Color.White, CircleShape)
                                    }
                                ),
                            contentAlignment = Alignment.Center,
                        ) {
                            if (unlocked) {
                                Text(
                                    text = "${level.chapterIndex}",
                                    fontSize = 19.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color.White,
                                )
                            } else {
                                TwIcon(TwIconKind.LOCK, Tw.Muted, 22.dp)
                            }
                        }
                        if (unlocked) {
                            StarRow(
                                stars = levelStars,
                                modifier = Modifier
                                    .align(Alignment.TopCenter)
                                    .padding(top = 72.dp),
                                size = 11.dp,
                            )
                        }
                    }
                }
            }
        }
    }
}
