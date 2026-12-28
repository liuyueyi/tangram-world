package app.tangram.world.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.tangram.world.data.Chapter
import app.tangram.world.data.Level
import app.tangram.world.data.LevelBook
import app.tangram.world.data.PiecePlacement
import app.tangram.world.data.ProgressStore
import app.tangram.world.i18n.LocalStrings
import app.tangram.world.ui.components.CircleIconButton
import app.tangram.world.ui.components.CompletedFigure
import app.tangram.world.ui.components.PrimaryButton
import app.tangram.world.ui.components.StarRow
import app.tangram.world.ui.components.TwIcon
import app.tangram.world.ui.components.TwIconKind
import app.tangram.world.ui.components.formatTime
import app.tangram.world.ui.theme.Tw
import app.tangram.world.game.PieceState

/**
 * 「已拼」列表：按章节展示所有通关关卡，缩略图按玩家通关时的实际摆放重绘，
 * 点击可重新挑战该关。旧记录没有保存摆放时回退到参考解。
 */
@Composable
fun CompletedScreen(
    book: LevelBook,
    progress: ProgressStore,
    onBack: () -> Unit,
    onPlay: (Level) -> Unit,
) {
    val s = LocalStrings.current
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Tw.Paper)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircleIconButton(TwIconKind.BACK, onBack, size = 44.dp)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    text = s.t("已拼", "Solved"),
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                )
                Text(
                    text = s.tf(
                        "已完成 {0} / {1} 关",
                        "{0} of {1} levels solved",
                        progress.totalCompleted,
                        book.levels.size,
                    ),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Tw.Muted,
                )
            }
        }

        if (progress.totalCompleted == 0) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 36.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Box(
                    modifier = Modifier
                        .size(96.dp)
                        .clip(CircleShape)
                        .background(Tw.Blue.copy(alpha = 0.12f)),
                    contentAlignment = Alignment.Center,
                ) {
                    TwIcon(TwIconKind.TROPHY, Tw.Blue, 44.dp)
                }
                Spacer(Modifier.height(20.dp))
                Text(
                    text = s.t("还没有拼好的图形", "Nothing solved yet"),
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = s.t(
                        "每拼好一关，你的拼接方案都会收藏在这里",
                        "Every solved puzzle keeps your arrangement here",
                    ),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Tw.Muted,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(22.dp))
                PrimaryButton(
                    text = s.t("去闯关", "Start Playing"),
                    onClick = { onPlay(progress.nextLevel(book)) },
                    modifier = Modifier.fillMaxWidth(),
                    color = Tw.Blue,
                )
            }
        } else {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = androidx.compose.foundation.layout.PaddingValues(
                    start = 16.dp,
                    end = 16.dp,
                    top = 4.dp,
                    bottom = 24.dp,
                ),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                for (chapter in book.chapters) {
                    val done = book.levelsOf(chapter.id).filter { progress.starsOf(it.id) > 0 }
                    if (done.isEmpty()) continue
                    item(key = "h-${chapter.id}") {
                        ChapterHeader(chapter = chapter, count = done.size)
                    }
                    items(done, key = { it.id }) { level ->
                        CompletedCard(
                            level = level,
                            chapter = chapter,
                            progress = progress,
                            onClick = { onPlay(level) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ChapterHeader(chapter: Chapter, count: Int) {
    val s = LocalStrings.current
    val accent = Tw.colorOf(chapter.colorHex)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 8.dp, bottom = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(8.dp)
                .clip(CircleShape)
                .background(accent),
        )
        Spacer(Modifier.width(8.dp))
        Text(
            text = chapter.titleFor(s.en),
            fontSize = 15.sp,
            fontWeight = FontWeight.ExtraBold,
            color = Tw.Ink,
        )
        Spacer(Modifier.weight(1f))
        Text(
            text = s.tf("{0} 关", "{0} levels", count),
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            color = Tw.Muted,
        )
    }
}

@Composable
private fun CompletedCard(
    level: Level,
    chapter: Chapter,
    progress: ProgressStore,
    onClick: () -> Unit,
) {
    val s = LocalStrings.current
    val accent = Tw.colorOf(chapter.colorHex)
    val tint = Tw.colorOf(chapter.tintHex)
    val stars = progress.starsOf(level.id)
    val time = progress.bestTimeOf(level.id)
    val moves = progress.bestMovesOf(level.id)
    val placements: List<PiecePlacement> = remember(level.id, stars) {
        progress.placementsOf(level.id) ?: level.solution
    }
    val pieces = remember(placements) {
        placements.map {
            PieceState(
                id = it.id,
                type = it.type,
                x = it.x,
                y = it.y,
                rotation = it.rotation,
                flipped = it.flipped,
                onBoard = true,
            )
        }
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Color.White)
            .border(1.dp, Tw.Line, RoundedCornerShape(22.dp))
            .clickable(onClick = onClick)
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CompletedFigure(
            pieces = pieces,
            tint = tint,
            modifier = Modifier.size(84.dp),
            padding = 11.dp,
        )
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(
                text = level.titleFor(s.en),
                fontSize = 16.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Tw.Ink,
                maxLines = 1,
            )
            Spacer(Modifier.height(4.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                StarRow(stars = stars, size = 12.dp)
                Spacer(Modifier.width(8.dp))
                Text(
                    text = s.tf("第 {0} 关", "Level {0}", level.chapterIndex),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = accent,
                )
            }
            Spacer(Modifier.height(5.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                TwIcon(TwIconKind.CLOCK, Tw.Muted, 12.dp)
                Spacer(Modifier.width(3.dp))
                Text(
                    text = if (time > 0) formatTime(time) else "--:--",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Tw.Muted,
                )
                Spacer(Modifier.width(10.dp))
                TwIcon(TwIconKind.CHECK, Tw.Muted, 12.dp)
                Spacer(Modifier.width(3.dp))
                Text(
                    text = s.tf("{0} 步", "{0} moves", moves),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Tw.Muted,
                )
            }
        }
        Spacer(Modifier.width(8.dp))
        TwIcon(TwIconKind.CHEVRON, Tw.Muted, 20.dp)
    }
}
