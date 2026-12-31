package app.tangram.world

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.tangram.world.data.FreeCreate
import app.tangram.world.data.LevelBook
import app.tangram.world.data.ProgressStore
import app.tangram.world.data.WorkStore
import app.tangram.world.i18n.LocalStrings
import app.tangram.world.i18n.Strings
import app.tangram.world.sound.SoundFx
import app.tangram.world.ui.ChallengeScreen
import app.tangram.world.ui.ChapterScreen
import app.tangram.world.ui.CompletedScreen
import app.tangram.world.ui.CreateScreen
import app.tangram.world.ui.GameScreen
import app.tangram.world.ui.HomeScreen
import app.tangram.world.ui.SettingsDialog
import app.tangram.world.ui.WorksScreen
import app.tangram.world.ui.theme.Tw

sealed interface Screen {
    data object Home : Screen
    data class Chapter(val chapterId: String) : Screen
    data class Game(val levelId: String) : Screen
    data object Challenge : Screen
    data object Create : Screen
    data object Works : Screen
    data object Completed : Screen
    data class CustomGame(val workId: String) : Screen
}

/**
 * 主界面根组件：题库、进度、音效与作品存储均由 MainActivity 在原生启动页展示期间准备好后传入，
 * 这里只负责语言注入与页面栈；启动页的淡出由 MainActivity 在首帧上屏后完成。
 */
@Composable
fun TangramApp(book: LevelBook, progress: ProgressStore, sound: SoundFx, workStore: WorkStore) {
    val strings = remember(progress.lang) { Strings(progress.lang.resolve()) }
    CompositionLocalProvider(LocalStrings provides strings) {
        LoadedApp(book = book, progress = progress, sound = sound, workStore = workStore)
    }
}

/** 主界面：首页 → 章节地图 → 关卡 / 剪影挑战 / 自由创作 / 我的剪影 / 已拼。 */
@Composable
private fun LoadedApp(book: LevelBook, progress: ProgressStore, sound: SoundFx, workStore: WorkStore) {
    DisposableEffect(sound) {
        onDispose { sound.release() }
    }

    var screen by remember { mutableStateOf<Screen>(Screen.Home) }
    var showSettings by remember { mutableStateOf(false) }

    BackHandler(enabled = screen != Screen.Home) {
        screen = when (val s = screen) {
            is Screen.Chapter -> Screen.Home
            is Screen.Game -> Screen.Chapter(book.byId[s.levelId]?.chapterId ?: book.chapters.first().id)
            is Screen.Challenge -> Screen.Home
            Screen.Create -> Screen.Home
            Screen.Works -> Screen.Home
            Screen.Completed -> Screen.Home
            is Screen.CustomGame -> Screen.Works
            Screen.Home -> Screen.Home
        }
    }
    BackHandler(enabled = showSettings) {
        showSettings = false
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Tw.Paper),
    ) {
        // Android 17（targetSdk 37）在大屏上会忽略竖屏锁定，这里把内容约束在手机宽度内居中，
        // 避免平板/折叠屏展开时画布被拉伸变形，同时保持边缘留白一致。
        Box(
            modifier = Modifier
                .align(Alignment.Center)
                .fillMaxHeight()
                .widthIn(max = 600.dp),
        ) {
        when (val s = screen) {
            Screen.Home -> HomeScreen(
                book = book,
                progress = progress,
                workCount = workStore.works.size,
                onOpenChapter = { screen = Screen.Chapter(it) },
                onPlayLevel = { screen = Screen.Game(it.id) },
                onOpenChallenge = { screen = Screen.Challenge },
                onOpenCreate = { screen = Screen.Create },
                onOpenWorks = { screen = Screen.Works },
                onOpenCompleted = { screen = Screen.Completed },
                onOpenSettings = { showSettings = true },
            )

            is Screen.Chapter -> {
                val chapter = book.chapterById[s.chapterId] ?: book.chapters.first()
                ChapterScreen(
                    chapter = chapter,
                    levels = book.levelsOf(chapter.id),
                    progress = progress,
                    onBack = { screen = Screen.Home },
                    onPlay = { screen = Screen.Game(it.id) },
                )
            }

            is Screen.Game -> {
                val level = book.byId[s.levelId]
                if (level == null) {
                    LaunchedEffect(Unit) { screen = Screen.Home }
                } else {
                    val chapter = book.chapterOf(level)
                    val siblings = book.levelsOf(chapter.id)
                    val idx = siblings.indexOfFirst { it.id == level.id }
                    val next = siblings.getOrNull(idx + 1)
                    GameScreen(
                        level = level,
                        chapter = chapter,
                        progress = progress,
                        sound = sound,
                        nextLevel = next,
                        onBack = { screen = Screen.Chapter(chapter.id) },
                        onPlayLevel = { screen = Screen.Game(it.id) },
                    )
                }
            }

            Screen.Challenge -> ChallengeScreen(
                book = book,
                progress = progress,
                sound = sound,
                onExit = { screen = Screen.Home },
            )

            Screen.Create -> CreateScreen(
                progress = progress,
                sound = sound,
                workStore = workStore,
                onBack = { screen = Screen.Home },
                onPlayWork = { screen = Screen.CustomGame(it.id) },
                onOpenWorks = { screen = Screen.Works },
            )

            Screen.Works -> WorksScreen(
                workStore = workStore,
                onBack = { screen = Screen.Home },
                onPlay = { screen = Screen.CustomGame(it.id) },
                onCreate = { screen = Screen.Create },
            )

            Screen.Completed -> CompletedScreen(
                book = book,
                progress = progress,
                onBack = { screen = Screen.Home },
                onPlay = { screen = Screen.Game(it.id) },
            )

            is Screen.CustomGame -> {
                val work = workStore.byId(s.workId)
                if (work == null) {
                    LaunchedEffect(Unit) { screen = Screen.Works }
                } else {
                    GameScreen(
                        level = FreeCreate.levelOf(work),
                        chapter = FreeCreate.chapter(),
                        progress = progress,
                        sound = sound,
                        nextLevel = null,
                        onBack = { screen = Screen.Works },
                        onPlayLevel = {},
                        custom = true,
                        onCompleted = { workStore.incrementPlays(work.id) },
                    )
                }
            }
        }
        }

        if (showSettings) {
            SettingsDialog(progress = progress, onDismiss = { showSettings = false })
        }
    }
}
