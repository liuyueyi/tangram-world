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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.tangram.world.data.Level
import app.tangram.world.data.LevelBook
import app.tangram.world.data.ProgressStore
import app.tangram.world.game.GameSession
import app.tangram.world.i18n.LocalStrings
import app.tangram.world.game.GameSound
import app.tangram.world.game.PieceState
import app.tangram.world.sound.SoundFx
import app.tangram.world.ui.components.CircleIconButton
import app.tangram.world.ui.components.CompletedFigure
import app.tangram.world.ui.components.ConfettiBurst
import app.tangram.world.ui.components.PrimaryButton
import app.tangram.world.ui.components.SoftButton
import app.tangram.world.ui.components.StarRow
import app.tangram.world.ui.components.TwIcon
import app.tangram.world.ui.components.TwIconKind
import app.tangram.world.ui.components.formatTime
import app.tangram.world.ui.theme.Tw
import kotlin.random.Random

private const val CHALLENGE_ROUNDS = 5
private const val HINT_PENALTY_SECONDS = 15

/** 从不同章节各抽一关，拼成一轮 5 关的随机剪影挑战。 */
private fun pickChallengeLevels(book: LevelBook): List<Level> {
    val rnd = Random(System.currentTimeMillis())
    val chapters = book.chapters.shuffled(rnd).take(CHALLENGE_ROUNDS)
    val picked = ArrayList<Level>()
    for (ch in chapters) {
        val all = book.levelsOf(ch.id)
        if (all.isEmpty()) continue
        // 从章节前 75% 中抽题：避免一上来就是最难的图形
        val pool = all.take(maxOf(1, all.size * 3 / 4))
        picked.add(pool[rnd.nextInt(pool.size)])
    }
    var guard = 0
    while (picked.size < CHALLENGE_ROUNDS && guard < 60) {
        guard++
        val candidate = book.levels[rnd.nextInt(book.levels.size)]
        if (picked.none { it.id == candidate.id }) picked.add(candidate)
    }
    return picked.shuffled(rnd)
}

/**
 * 剪影挑战：随机 5 个剪影连闯，累计用时越短越好。
 * 每关可点一次灯泡提示，每次提示罚时 15 秒；成绩只记录总用时，不消耗主线进度。
 */
@Composable
fun ChallengeScreen(
    book: LevelBook,
    progress: ProgressStore,
    sound: SoundFx,
    onExit: () -> Unit,
) {
    val s = LocalStrings.current
    var attempt by remember { mutableIntStateOf(0) }
    val levels = remember(attempt) { pickChallengeLevels(book) }
    var index by remember(attempt) { mutableIntStateOf(0) }
    var totalElapsed by remember(attempt) { mutableIntStateOf(0) }
    var finished by remember(attempt) { mutableStateOf(false) }
    var showRoundDialog by remember(attempt) { mutableStateOf(false) }

    if (levels.isEmpty()) {
        onExit()
        return
    }
    val level = levels[index.coerceIn(0, levels.lastIndex)]
    val chapter = book.chapterOf(level)
    val accent = Tw.colorOf(chapter.colorHex)
    val tint = Tw.colorOf(chapter.tintHex)

    val session = remember(attempt, index) {
        GameSession(level) { event ->
            sound.enabled = progress.soundOn
            when (event) {
                GameSound.SELECT -> sound.select()
                GameSound.SNAP -> sound.snap()
                GameSound.ROTATE -> sound.rotate()
                GameSound.HINT -> sound.hint()
                GameSound.SUCCESS -> sound.success()
            }
        }
    }
    DisposableEffect(session) {
        onDispose { session.dispose() }
    }

    LaunchedEffect(session.completed) {
        if (session.completed) {
            totalElapsed += session.elapsed
            if (index >= levels.lastIndex) {
                progress.recordChallenge(totalElapsed)
                finished = true
            } else {
                showRoundDialog = true
            }
        }
    }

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
            CircleIconButton(TwIconKind.CLOSE, onExit, size = 44.dp)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    text = s.t("剪影挑战", "Silhouette Rush"),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Tw.Muted,
                    letterSpacing = 1.sp,
                )
                Text(
                    text = level.titleFor(s.en),
                    fontSize = 17.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                    maxLines = 1,
                )
            }
            Row(
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                for (i in 0 until CHALLENGE_ROUNDS) {
                    val done = i < index || finished
                    val current = i == index && !finished
                    Box(
                        modifier = Modifier
                            .size(width = if (current) 18.dp else 8.dp, height = 8.dp)
                            .clip(RoundedCornerShape(50))
                            .background(if (done || current) accent else Tw.LineStrong),
                    )
                }
            }
            Spacer(Modifier.width(10.dp))
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(50))
                    .background(Color.White)
                    .border(1.dp, Tw.Line, RoundedCornerShape(50))
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                TwIcon(TwIconKind.CLOCK, Tw.InkSoft, 14.dp)
                Spacer(Modifier.width(4.dp))
                Text(
                    text = formatTime(totalElapsed + session.elapsed),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Tw.Ink,
                )
            }
            Spacer(Modifier.width(8.dp))
            Box(
                modifier = Modifier
                    .size(46.dp)
                    .clip(CircleShape)
                    .background(Color.White)
                    .border(1.dp, Tw.Line, CircleShape)
                    .clickable(enabled = !session.completed && session.hintLevel < 3) {
                        session.useHint(penaltySeconds = HINT_PENALTY_SECONDS)
                    },
                contentAlignment = Alignment.Center,
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    TwIcon(TwIconKind.BULB, Tw.Ink, 17.dp)
                    Text("+15", fontSize = 9.sp, fontWeight = FontWeight.Black, color = Tw.Muted)
                }
            }
        }

        GameStage(
            session = session,
            accent = accent,
            modifier = Modifier.weight(1f),
            showGuide = false,
            hapticEnabled = progress.hapticOn,
        )
    }

    if (showRoundDialog && !finished) {
        RoundDialog(
            round = index + 1,
            total = CHALLENGE_ROUNDS,
            level = level,
            stars = session.stars,
            elapsed = session.elapsed,
            accent = accent,
            tint = tint,
            pieces = session.pieces.filter { it.onBoard },
            onNext = {
                showRoundDialog = false
                index += 1
            },
        )
    }

    if (finished) {
        FinishDialog(
            totalElapsed = totalElapsed,
            best = progress.challengeBest,
            isNewBest = totalElapsed <= progress.challengeBest && totalElapsed > 0,
            onRestart = { attempt += 1 },
            onExit = onExit,
        )
    }
}

@Composable
private fun RoundDialog(
    round: Int,
    total: Int,
    level: Level,
    stars: Int,
    elapsed: Int,
    accent: Color,
    tint: Color,
    pieces: List<PieceState>,
    onNext: () -> Unit,
) {
    val s = LocalStrings.current
    Dialog(
        onDismissRequest = {},
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 28.dp),
            contentAlignment = Alignment.Center,
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(28.dp))
                    .background(Color.White)
                    .padding(top = 24.dp, bottom = 20.dp, start = 22.dp, end = 22.dp),
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = "$round / $total",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Black,
                        color = accent,
                        letterSpacing = 1.sp,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(level.titleFor(s.en), fontSize = 22.sp, fontWeight = FontWeight.Black, color = Tw.Ink)
                    Spacer(Modifier.height(10.dp))
                    CompletedFigure(
                        pieces = pieces,
                        tint = tint,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(118.dp),
                    )
                    Spacer(Modifier.height(10.dp))
                    StarRow(stars = stars, size = 22.dp)
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = formatTime(elapsed),
                        fontSize = 28.sp,
                        fontWeight = FontWeight.Black,
                        color = Tw.Ink,
                    )
                    Spacer(Modifier.height(18.dp))
                    PrimaryButton(s.t("下一关", "Next Level"), onNext, Modifier.fillMaxWidth(), color = accent)
                }
                ConfettiBurst(trigger = round, modifier = Modifier.matchParentSize())
            }
        }
    }
}

@Composable
private fun FinishDialog(
    totalElapsed: Int,
    best: Int,
    isNewBest: Boolean,
    onRestart: () -> Unit,
    onExit: () -> Unit,
) {
    val s = LocalStrings.current
    Dialog(
        onDismissRequest = onExit,
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 28.dp),
            contentAlignment = Alignment.Center,
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(30.dp))
                    .background(Color.White)
                    .padding(top = 26.dp, bottom = 20.dp, start = 22.dp, end = 22.dp),
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(CircleShape)
                            .background(Tw.Purple.copy(alpha = 0.14f)),
                        contentAlignment = Alignment.Center,
                    ) {
                        TwIcon(TwIconKind.TROPHY, Tw.Purple, 32.dp)
                    }
                    Spacer(Modifier.height(12.dp))
                    Text(
                        s.t("挑战完成", "Challenge Complete"),
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Black,
                        color = Tw.Ink,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = formatTime(totalElapsed),
                        fontSize = 42.sp,
                        fontWeight = FontWeight.Black,
                        color = Tw.Purple,
                    )
                    if (isNewBest) {
                        Spacer(Modifier.height(6.dp))
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(Tw.Gold.copy(alpha = 0.18f))
                                .padding(horizontal = 12.dp, vertical = 5.dp),
                        ) {
                            Text(
                                s.t("新纪录", "New Record"),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Black,
                                color = Color(0xFFB27A12),
                            )
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = s.tf("最佳 {0}", "Best {0}", formatTime(best)),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = Tw.Muted,
                        textAlign = TextAlign.Center,
                    )
                    Spacer(Modifier.height(20.dp))
                    PrimaryButton(s.t("再来一轮", "Play Again"), onRestart, Modifier.fillMaxWidth(), color = Tw.Purple)
                    Spacer(Modifier.height(10.dp))
                    SoftButton(s.t("返回首页", "Back to Home"), onExit, Modifier.fillMaxWidth())
                }
                ConfettiBurst(trigger = 3, modifier = Modifier.matchParentSize())
            }
        }
    }
}
