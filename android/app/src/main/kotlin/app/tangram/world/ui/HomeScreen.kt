package app.tangram.world.ui

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.Canvas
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.tangram.world.BuildConfig
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.tangram.world.data.Chapter
import app.tangram.world.data.Level
import app.tangram.world.data.LevelBook
import app.tangram.world.data.ProgressStore
import app.tangram.world.i18n.AppLang
import app.tangram.world.i18n.LocalStrings
import app.tangram.world.ui.components.CircleIconButton
import app.tangram.world.ui.components.PrimaryButton
import app.tangram.world.ui.components.TwIcon
import app.tangram.world.ui.components.TwIconKind
import app.tangram.world.ui.components.formatTime
import app.tangram.world.ui.theme.Tw

fun difficultyLabel(d: Int, en: Boolean = false): String = when {
    d <= 1 -> if (en) "Beginner" else "入门"
    d == 2 -> if (en) "Easy" else "简单"
    d == 3 -> if (en) "Medium" else "中等"
    d == 4 -> if (en) "Hard" else "较难"
    else -> if (en) "Expert" else "困难"
}

/** 首页：极简标题 + 三项统计 + 剪影挑战入口 + 继续闯关 + 创作入口 + 六章卡片。 */
@Composable
fun HomeScreen(
    book: LevelBook,
    progress: ProgressStore,
    workCount: Int = 0,
    onOpenChapter: (String) -> Unit,
    onPlayLevel: (Level) -> Unit,
    onOpenChallenge: () -> Unit,
    onOpenCreate: () -> Unit,
    onOpenWorks: () -> Unit,
    onOpenCompleted: () -> Unit,
    onOpenSettings: () -> Unit,
) {
    val s = LocalStrings.current
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Tw.Paper)
            .verticalScroll(rememberScrollState())
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 20.dp),
    ) {
        Spacer(Modifier.height(12.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    text = s.t("七巧世界", "Tangram World"),
                    fontSize = 30.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                    letterSpacing = 1.sp,
                )
                Text(
                    text = s.t("拼出无限可能", "Endless shapes, endless play"),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Tw.Muted,
                    letterSpacing = if (s.en) 0.4.sp else 1.5.sp,
                )
            }
            CircleIconButton(TwIconKind.GEAR, onClick = onOpenSettings, size = 46.dp)
        }
        Spacer(Modifier.height(18.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            StatCard(
                "${progress.totalCompleted}",
                s.t("已拼", "Solved"),
                TwIconKind.TROPHY,
                Tw.Blue,
                Modifier.weight(1f),
                onClick = onOpenCompleted,
            )
            StatCard("${progress.totalStars}", s.t("星星", "Stars"), TwIconKind.STAR, Tw.Gold, Modifier.weight(1f))
            StatCard(
                if (progress.challengeBest > 0) formatTime(progress.challengeBest) else "--:--",
                s.t("连闯最佳", "Best Run"),
                TwIconKind.CLOCK,
                Tw.Purple,
                Modifier.weight(1.2f),
            )
        }
        Spacer(Modifier.height(16.dp))

        ChallengeCard(best = progress.challengeBest, onClick = onOpenChallenge)
        Spacer(Modifier.height(12.dp))

        val next = progress.nextLevel(book)
        ContinueCard(level = next, chapter = book.chapterOf(next), onClick = { onPlayLevel(next) })
        Spacer(Modifier.height(12.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            EntryCard(
                title = s.t("自由创作", "Free Create"),
                subtitle = s.t("摆出你的剪影", "Build your own shape"),
                icon = TwIconKind.EDIT,
                accent = Tw.Green,
                tint = Color(0xFFE8F7EE),
                modifier = Modifier.weight(1f),
                onClick = onOpenCreate,
            )
            EntryCard(
                title = s.t("我的剪影", "My Silhouettes"),
                subtitle = if (workCount > 0) {
                    s.tf("{0} 个作品", "{0} works", workCount)
                } else {
                    s.t("还没有作品", "No works yet")
                },
                icon = TwIconKind.PLAY,
                accent = Tw.Blue,
                tint = Color(0xFFEAF1FE),
                modifier = Modifier.weight(1f),
                onClick = onOpenWorks,
            )
        }
        Spacer(Modifier.height(22.dp))

        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(s.t("章节", "Chapters"), fontSize = 18.sp, fontWeight = FontWeight.ExtraBold, color = Tw.Ink)
            Spacer(Modifier.weight(1f))
            Text(
                s.tf("{0} 关", "{0} levels", book.levels.size),
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = Tw.Muted,
            )
        }
        Spacer(Modifier.height(10.dp))

        book.chapters.forEachIndexed { idx, chapter ->
            ChapterCard(
                chapter = chapter,
                number = idx + 1,
                levels = book.levelsOf(chapter.id),
                progress = progress,
                onClick = { onOpenChapter(chapter.id) },
            )
            Spacer(Modifier.height(10.dp))
        }
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
private fun StatCard(
    value: String,
    label: String,
    icon: TwIconKind,
    tint: Color,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(18.dp))
            .background(Color.White)
            .border(1.dp, Tw.Line, RoundedCornerShape(18.dp))
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            TwIcon(icon, tint, 14.dp)
            Spacer(Modifier.width(5.dp))
            Text(
                label,
                Modifier.weight(1f),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Tw.Muted,
                maxLines = 1,
            )
            if (onClick != null) TwIcon(TwIconKind.CHEVRON, Tw.Muted, 12.dp)
        }
        Spacer(Modifier.height(4.dp))
        Text(value, fontSize = 20.sp, fontWeight = FontWeight.Black, color = Tw.Ink)
    }
}

@Composable
private fun EntryCard(
    title: String,
    subtitle: String,
    icon: TwIconKind,
    accent: Color,
    tint: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(22.dp))
            .background(Color.White)
            .border(1.dp, Tw.Line, RoundedCornerShape(22.dp))
            .clickable(onClick = onClick)
            .padding(14.dp),
    ) {
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(tint),
            contentAlignment = Alignment.Center,
        ) {
            TwIcon(icon, accent, 19.dp)
        }
        Spacer(Modifier.height(10.dp))
        Text(title, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold, color = Tw.Ink, maxLines = 1)
        Spacer(Modifier.height(2.dp))
        Text(subtitle, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, color = Tw.Muted, maxLines = 1)
    }
}

@Composable
private fun ChallengeCard(best: Int, onClick: () -> Unit) {
    val s = LocalStrings.current
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(112.dp)
            .clip(RoundedCornerShape(26.dp))
            .background(Brush.horizontalGradient(listOf(Tw.Blue, Tw.Purple)))
            .clickable(onClick = onClick),
    ) {
        Canvas(Modifier.matchParentSize()) {
            val w = size.width
            val h = size.height
            val p1 = Path().apply {
                moveTo(w * 0.80f, h * 0.04f); lineTo(w * 1.04f, h * 0.5f); lineTo(w * 0.64f, h * 0.62f); close()
            }
            drawPath(p1, Color.White.copy(alpha = 0.13f))
            val p2 = Path().apply {
                moveTo(w * 0.94f, h * 0.98f); lineTo(w * 0.62f, h * 0.82f); lineTo(w * 0.84f, h * 0.56f); close()
            }
            drawPath(p2, Color.White.copy(alpha = 0.1f))
            val p3 = Path().apply {
                moveTo(w * 0.70f, h * 0.9f); lineTo(w * 0.56f, h * 1.0f); lineTo(w * 0.56f, h * 0.78f); close()
            }
            drawPath(p3, Color.White.copy(alpha = 0.08f))
        }
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 20.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(
                    s.t("剪影挑战", "Silhouette Rush"),
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Black,
                    color = Color.White,
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    s.t("随机剪影 · 连闯 5 关", "5 random silhouettes, one run"),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White.copy(alpha = 0.88f),
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    if (best > 0) {
                        s.tf("最佳 {0}", "Best {0}", formatTime(best))
                    } else {
                        s.t("开始第一轮", "Start your first run")
                    },
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White.copy(alpha = 0.96f),
                )
            }
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(Color.White),
                contentAlignment = Alignment.Center,
            ) {
                TwIcon(TwIconKind.PLAY, Tw.Purple, 24.dp)
            }
        }
    }
}

@Composable
private fun ContinueCard(level: Level, chapter: Chapter, onClick: () -> Unit) {
    val s = LocalStrings.current
    val accent = Tw.colorOf(chapter.colorHex)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Color.White)
            .border(1.dp, Tw.Line, RoundedCornerShape(22.dp))
            .clickable(onClick = onClick)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(50.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(accent),
            contentAlignment = Alignment.Center,
        ) {
            TwIcon(TwIconKind.PLAY, Color.White, 24.dp)
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(
                if (level.index == 1) s.t("开始闯关", "Start") else s.t("继续闯关", "Continue"),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = Tw.Muted,
                letterSpacing = 1.sp,
            )
            Text(
                level.titleFor(s.en),
                fontSize = 17.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Tw.Ink,
                maxLines = 1,
            )
            Text(
                s.tf(
                    "{0} · 第 {1} 关",
                    "{0} · Level {1}",
                    chapter.titleFor(s.en),
                    level.chapterIndex,
                ),
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = accent,
            )
        }
        TwIcon(TwIconKind.CHEVRON, Tw.Muted, 20.dp)
    }
}

@Composable
private fun ChapterCard(chapter: Chapter, number: Int, levels: List<Level>, progress: ProgressStore, onClick: () -> Unit) {
    val s = LocalStrings.current
    val accent = Tw.colorOf(chapter.colorHex)
    val tint = Tw.colorOf(chapter.tintHex)
    val done = progress.chapterCompleted(levels)
    val stars = progress.chapterStars(levels)
    val total = levels.size.coerceAtLeast(1)
    val complete = done >= total
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Color.White)
            .border(1.dp, Tw.Line, RoundedCornerShape(22.dp))
            .clickable(onClick = onClick)
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(56.dp)
                .clip(RoundedCornerShape(18.dp))
                .background(tint),
            contentAlignment = Alignment.Center,
        ) {
            Text(number.toString(), fontSize = 24.sp, fontWeight = FontWeight.Black, color = accent)
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(chapter.titleFor(s.en), fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, color = Tw.Ink)
                if (complete) {
                    Spacer(Modifier.width(6.dp))
                    Box(
                        modifier = Modifier
                            .size(18.dp)
                            .clip(CircleShape)
                            .background(accent),
                        contentAlignment = Alignment.Center,
                    ) {
                        TwIcon(TwIconKind.CHECK, Color.White, 12.dp)
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(7.dp)
                        .clip(RoundedCornerShape(50))
                        .background(Tw.PaperDeep),
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(done.toFloat() / total)
                            .height(7.dp)
                            .clip(RoundedCornerShape(50))
                            .background(accent),
                    )
                }
                Spacer(Modifier.width(8.dp))
                Text("$done/$total", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Tw.Muted)
            }
            Spacer(Modifier.height(6.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                TwIcon(TwIconKind.STAR, Tw.Gold, 12.dp)
                Spacer(Modifier.width(4.dp))
                Text("$stars", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = Tw.Muted)
                Spacer(Modifier.weight(1f))
                Text(
                    difficultyLabel(chapter.difficulty, s.en),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = accent,
                )
            }
        }
        Spacer(Modifier.width(8.dp))
        TwIcon(TwIconKind.CHEVRON, Tw.Muted, 20.dp)
    }
}

/** 设置弹窗：语言、音效、震动、重置进度。 */
@Composable
fun SettingsDialog(progress: ProgressStore, onDismiss: () -> Unit) {
    val s = LocalStrings.current
    var confirmReset by remember { mutableStateOf(false) }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 28.dp)
                .clip(RoundedCornerShape(28.dp))
                .background(Color.White)
                .verticalScroll(rememberScrollState())
                .padding(22.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(s.t("设置", "Settings"), fontSize = 20.sp, fontWeight = FontWeight.Black, color = Tw.Ink)
                Spacer(Modifier.weight(1f))
                CircleIconButton(TwIconKind.CLOSE, onDismiss, size = 36.dp, iconSize = 16.dp)
            }
            Spacer(Modifier.height(14.dp))
            LanguageRow(current = progress.lang, onPick = { progress.updateLang(it) })
            InfoRow(
                icon = TwIconKind.BULB,
                label = s.t("剩余提示", "Hints left"),
                value = "${progress.hints} / ${ProgressStore.MAX_HINTS}",
            )
            SettingRow(TwIconKind.SOUND, s.t("音效", "Sound"), progress.soundOn) { progress.setSound(it) }
            SettingRow(TwIconKind.VIBRATE, s.t("震动", "Vibration"), progress.hapticOn) { progress.setHaptic(it) }
            PolicyRow(TwIconKind.SHIELD, s.t("隐私政策", "Privacy Policy"), "/privacy")
            PolicyRow(TwIconKind.EDIT, s.t("服务条款", "Terms of Service"), "/terms")
            PolicyRow(TwIconKind.BULB, s.t("帮助与支持", "Help & Support"), "/support")
            Spacer(Modifier.height(8.dp))
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(14.dp))
                    .background(if (confirmReset) Color(0xFFFFE9E4) else Tw.Paper)
                    .clickable {
                        if (confirmReset) {
                            progress.resetProgress()
                            confirmReset = false
                        } else {
                            confirmReset = true
                        }
                    }
                    .padding(vertical = 12.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = if (confirmReset) {
                        s.t("再点一次确认重置", "Tap again to confirm reset")
                    } else {
                        s.t("重置进度", "Reset Progress")
                    },
                    color = if (confirmReset) Color(0xFFD9482B) else Tw.InkSoft,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                )
            }
            Spacer(Modifier.height(16.dp))
            PrimaryButton(s.t("完成", "Done"), onDismiss, Modifier.fillMaxWidth(), color = Tw.Ink)
            Spacer(Modifier.height(10.dp))
            Text(
                text = s.t("七巧世界 · 拼出无限可能", "Tangram World · Endless shapes, endless play"),
                modifier = Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
                fontSize = 11.sp,
                color = Tw.Muted,
            )
        }
    }
}

@Composable
private fun LanguageRow(current: AppLang, onPick: (AppLang) -> Unit) {
    val s = LocalStrings.current
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Tw.Paper),
                contentAlignment = Alignment.Center,
            ) {
                TwIcon(TwIconKind.EDIT, Tw.InkSoft, 19.dp)
            }
            Spacer(Modifier.width(12.dp))
            Text(
                s.t("语言", "Language"),
                Modifier.weight(1f),
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                color = Tw.Ink,
            )
            Text(
                text = when (current) {
                    AppLang.AUTO -> s.t("跟随系统", "System default")
                    else -> if (current.resolve() == AppLang.ZH) "中文" else "English"
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                color = Tw.Muted,
            )
        }
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(50))
                .background(Tw.Paper)
                .padding(3.dp),
            horizontalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            LangPill(s.t("自动", "Auto"), current == AppLang.AUTO, Modifier.weight(1f)) { onPick(AppLang.AUTO) }
            LangPill("中文", current == AppLang.ZH, Modifier.weight(1f)) { onPick(AppLang.ZH) }
            LangPill("English", current == AppLang.EN, Modifier.weight(1f)) { onPick(AppLang.EN) }
        }
    }
}

@Composable
private fun LangPill(
    label: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(50))
            .background(if (selected) Tw.Blue else Color.Transparent)
            .clickable(onClick = onClick)
            .padding(horizontal = 8.dp, vertical = 7.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            label,
            fontSize = 12.sp,
            fontWeight = FontWeight.Black,
            color = if (selected) Color.White else Tw.Muted,
            maxLines = 1,
        )
    }
}

@Composable
private fun InfoRow(icon: TwIconKind, label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Tw.Paper),
            contentAlignment = Alignment.Center,
        ) {
            TwIcon(icon, Tw.InkSoft, 19.dp)
        }
        Spacer(Modifier.width(12.dp))
        Text(label, Modifier.weight(1f), fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Tw.Ink)
        Text(value, fontSize = 14.sp, fontWeight = FontWeight.Black, color = Tw.Blue)
    }
}

/** 合规文档入口：通过系统浏览器打开官网对应页面，应用自身无需网络权限 */
@Composable
private fun PolicyRow(icon: TwIconKind, label: String, path: String) {
    val context = LocalContext.current
    val s = LocalStrings.current
    val url = BuildConfig.SITE_URL + (if (s.en) "/en$path" else path)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(48.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable {
                try {
                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                } catch (_: ActivityNotFoundException) {
                    // 设备无浏览器时忽略，不影响设置弹窗
                }
            },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Tw.Paper),
            contentAlignment = Alignment.Center,
        ) {
            TwIcon(icon, Tw.InkSoft, 19.dp)
        }
        Spacer(Modifier.width(12.dp))
        Text(label, Modifier.weight(1f), fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Tw.Ink)
        TwIcon(TwIconKind.CHEVRON, Tw.Muted, 18.dp)
    }
}

@Composable
private fun SettingRow(icon: TwIconKind, label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Tw.Paper),
            contentAlignment = Alignment.Center,
        ) {
            TwIcon(icon, Tw.InkSoft, 19.dp)
        }
        Spacer(Modifier.width(12.dp))
        Text(label, Modifier.weight(1f), fontSize = 15.sp, fontWeight = FontWeight.Bold, color = Tw.Ink)
        Switch(
            checked = checked,
            onCheckedChange = onChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = Color.White,
                checkedTrackColor = Tw.Blue,
                uncheckedThumbColor = Color.White,
                uncheckedTrackColor = Color(0xFFD9D4C8),
                uncheckedBorderColor = Color.Transparent,
            ),
        )
    }
}
