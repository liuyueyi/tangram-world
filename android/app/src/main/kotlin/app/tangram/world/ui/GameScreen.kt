package app.tangram.world.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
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
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.tangram.world.data.Chapter
import app.tangram.world.data.Level
import app.tangram.world.data.ProgressStore
import app.tangram.world.game.GameSession
import app.tangram.world.game.GameSound
import app.tangram.world.game.PieceState
import app.tangram.world.i18n.LocalStrings
import app.tangram.world.sound.SoundFx
import app.tangram.world.ui.components.CircleIconButton
import app.tangram.world.ui.components.CompletedFigure
import app.tangram.world.ui.components.ConfettiBurst
import app.tangram.world.ui.components.PrimaryButton
import app.tangram.world.ui.components.SoftButton
import app.tangram.world.ui.components.TwIcon
import app.tangram.world.ui.components.TwIconKind
import app.tangram.world.ui.components.formatTime
import app.tangram.world.ui.theme.Tw
import kotlinx.coroutines.delay

/**
 * 关卡页：极简 HUD（返回 / 标题 / 计时 / 提示）+ 舞台与托盘 + 完成弹窗。
 * 没有大段说明文字：剪影 + 拼块 + 手势即为全部引导。
 * custom = true 时用于挑战「我的剪影」作品：不写入主线进度、不显示首次引导。
 */
@Composable
fun GameScreen(
    level: Level,
    chapter: Chapter,
    progress: ProgressStore,
    sound: SoundFx,
    nextLevel: Level?,
    onBack: () -> Unit,
    onPlayLevel: (Level) -> Unit,
    custom: Boolean = false,
    onCompleted: (() -> Unit)? = null,
) {
    val s = LocalStrings.current
    val accent = Tw.colorOf(chapter.colorHex)
    val session = remember(level.id) {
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
    val showGuide = !progress.guideSeen && !custom
    var notice by remember { mutableStateOf<String?>(null) }
    var reward by remember { mutableIntStateOf(0) }

    LaunchedEffect(notice) {
        if (notice != null) {
            delay(2000)
            notice = null
        }
    }

    LaunchedEffect(session.completed) {
        if (session.completed) {
            reward = if (!custom) {
                progress.recordLevel(
                    level.id,
                    session.stars,
                    session.elapsed,
                    session.moves,
                    session.boardPlacements(),
                )
            } else {
                0
            }
            progress.markGuideSeen()
            onCompleted?.invoke()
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
            CircleIconButton(TwIconKind.BACK, onBack, size = 44.dp)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    text = level.titleFor(s.en),
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                    maxLines = 1,
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(6.dp)
                            .clip(CircleShape)
                            .background(accent),
                    )
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = if (custom) {
                            s.t("我的剪影 · 自由创作", "My Silhouette · Free Create")
                        } else {
                            s.tf(
                                "{0} · 第 {1} 关",
                                "{0} · Level {1}",
                                chapter.titleFor(s.en),
                                level.chapterIndex,
                            )
                        },
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = Tw.Muted,
                    )
                }
            }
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
                    text = formatTime(session.elapsed),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Tw.Ink,
                )
            }
            Spacer(Modifier.width(8.dp))
            HintButton(
                hintLevel = session.hintLevel,
                hintsLeft = progress.hints,
                enabled = !session.completed,
            ) {
                when {
                    progress.hints <= 0 -> {
                        notice = s.t("提示次数用完了，闯关可以获得更多", "Out of hints — clear levels to earn more")
                    }
                    session.hintLevel >= 3 -> Unit
                    else -> if (progress.consumeHint()) session.useHint()
                }
            }
        }

        Box(Modifier.weight(1f)) {
            GameStage(
                session = session,
                accent = accent,
                modifier = Modifier.fillMaxSize(),
                showGuide = showGuide,
                onFirstTouch = { progress.markGuideSeen() },
                hapticEnabled = progress.hapticOn,
            )
            if (notice != null) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = 8.dp)
                        .clip(RoundedCornerShape(50))
                        .background(Tw.Ink.copy(alpha = 0.92f))
                        .padding(horizontal = 16.dp, vertical = 9.dp),
                ) {
                    Text(
                        text = notice ?: "",
                        color = Color.White,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }
    }

    if (session.completed) {
        CompletionDialog(
            level = level,
            stars = session.stars,
            elapsed = session.elapsed,
            moves = session.moves,
            accent = accent,
            tint = Tw.colorOf(chapter.tintHex),
            pieces = session.pieces.filter { it.onBoard },
            hasNext = nextLevel != null,
            custom = custom,
            reward = reward,
            onNext = {
                if (nextLevel != null) onPlayLevel(nextLevel) else onBack()
            },
            onReplay = { session.reset() },
            onBack = onBack,
        )
    }
}

@Composable
private fun HintButton(hintLevel: Int, hintsLeft: Int, enabled: Boolean, onClick: () -> Unit) {
    val active = enabled && hintLevel < 3 && hintsLeft > 0
    Box(modifier = Modifier.size(46.dp), contentAlignment = Alignment.Center) {
        Box(
            modifier = Modifier
                .size(46.dp)
                .clip(CircleShape)
                .background(Color.White)
                .border(1.dp, Tw.Line, CircleShape)
                .clickable(enabled = enabled, onClick = onClick),
            contentAlignment = Alignment.Center,
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                TwIcon(TwIconKind.BULB, if (active) Tw.Ink else Tw.Muted, 18.dp)
                Spacer(Modifier.height(2.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    for (i in 0 until 3) {
                        Box(
                            modifier = Modifier
                                .size(4.dp)
                                .clip(CircleShape)
                                .background(if (i < hintLevel) Tw.Gold else Tw.Line),
                        )
                    }
                }
            }
        }
        // 右上角徽标：全局剩余提示次数
        Box(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .size(17.dp)
                .clip(CircleShape)
                .background(if (hintsLeft > 0) Tw.Blue else Color(0xFFBDB7A9))
                .border(1.5.dp, Tw.Paper, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "$hintsLeft",
                fontSize = 9.sp,
                fontWeight = FontWeight.Black,
                color = Color.White,
            )
        }
    }
}

@Composable
private fun CompletionDialog(
    level: Level,
    stars: Int,
    elapsed: Int,
    moves: Int,
    accent: Color,
    tint: Color,
    pieces: List<PieceState>,
    hasNext: Boolean,
    custom: Boolean,
    reward: Int,
    onNext: () -> Unit,
    onReplay: () -> Unit,
    onBack: () -> Unit,
) {
    val s = LocalStrings.current
    Dialog(
        onDismissRequest = onBack,
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 24.dp),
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
                    Text(
                        text = when {
                            custom -> s.t("挑战成功！", "Challenge Complete!")
                            hasNext -> s.t("拼好了！", "Well done!")
                            else -> s.t("章节完成！", "Chapter Complete!")
                        },
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Black,
                        color = Tw.Ink,
                    )
                    Spacer(Modifier.height(2.dp))
                    Text(
                        level.titleFor(s.en),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Tw.Muted,
                    )
                    Spacer(Modifier.height(12.dp))
                    CompletedFigure(
                        pieces = pieces,
                        tint = tint,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(148.dp),
                    )
                    Spacer(Modifier.height(14.dp))
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        for (i in 0 until 3) {
                            val earned = i < stars
                            val scale = remember { Animatable(0f) }
                            LaunchedEffect(stars) {
                                delay(130L * i)
                                scale.animateTo(
                                    1f,
                                    spring(
                                        dampingRatio = Spring.DampingRatioMediumBouncy,
                                        stiffness = Spring.StiffnessLow,
                                    ),
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .size(if (i == 1) 64.dp else 54.dp)
                                    .graphicsLayer {
                                        scaleX = scale.value
                                        scaleY = scale.value
                                    },
                                contentAlignment = Alignment.Center,
                            ) {
                                TwIcon(
                                    kind = if (earned) TwIconKind.STAR else TwIconKind.STAR_OUTLINE,
                                    tint = if (earned) Tw.Gold else Color(0xFFDDD8CC),
                                    size = if (i == 1) 60.dp else 46.dp,
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StatPill(TwIconKind.CLOCK, formatTime(elapsed), Modifier.weight(1f))
                        StatPill(TwIconKind.CHECK, s.tf("{0} 步", "{0} moves", moves), Modifier.weight(1f))
                    }
                    if (reward > 0) {
                        Spacer(Modifier.height(10.dp))
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(50))
                                .background(Tw.Blue.copy(alpha = 0.12f))
                                .padding(horizontal = 12.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            TwIcon(TwIconKind.BULB, Tw.Blue, 14.dp)
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = s.tf("提示 +{0}", "Hints +{0}", reward),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Black,
                                color = Tw.Blue,
                            )
                        }
                    }
                    Spacer(Modifier.height(18.dp))
                    if (custom) {
                        PrimaryButton(
                            text = s.t("完成", "Done"),
                            onClick = onBack,
                            modifier = Modifier.fillMaxWidth(),
                            color = accent,
                        )
                        Spacer(Modifier.height(10.dp))
                        SoftButton(s.t("再玩一次", "Play Again"), onReplay, Modifier.fillMaxWidth())
                    } else {
                        PrimaryButton(
                            text = if (hasNext) s.t("下一关", "Next Level") else s.t("完成章节", "Finish Chapter"),
                            onClick = onNext,
                            modifier = Modifier.fillMaxWidth(),
                            color = accent,
                        )
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            SoftButton(s.t("再玩一次", "Play Again"), onReplay, Modifier.weight(1f))
                            SoftButton(s.t("返回地图", "Back to Map"), onBack, Modifier.weight(1f))
                        }
                    }
                }
                ConfettiBurst(trigger = 1, modifier = Modifier.matchParentSize())
            }
        }
    }
}

@Composable
private fun StatPill(icon: TwIconKind, text: String, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(Tw.Paper)
            .padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        TwIcon(icon, Tw.InkSoft, 15.dp)
        Spacer(Modifier.width(6.dp))
        Text(text, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, color = Tw.Ink)
    }
}
