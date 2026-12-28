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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.tangram.world.data.FreeCreate
import app.tangram.world.data.PiecePlacement
import app.tangram.world.data.ProgressStore
import app.tangram.world.data.Work
import app.tangram.world.data.WorkStore
import app.tangram.world.engine.Geometry
import app.tangram.world.game.GameSession
import app.tangram.world.game.GameSound
import app.tangram.world.i18n.LocalStrings
import app.tangram.world.sound.SoundFx
import app.tangram.world.ui.components.CircleIconButton
import app.tangram.world.ui.components.PrimaryButton
import app.tangram.world.ui.components.SilhouettePreview
import app.tangram.world.ui.components.SoftButton
import app.tangram.world.ui.components.TwIcon
import app.tangram.world.ui.components.TwIconKind
import app.tangram.world.ui.theme.Tw
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/** 拼块之间允许的最大重叠面积（超过则提示先调整，避免生成无解的剪影）。 */
private const val MAX_CREATE_OVERLAP = 0.05

/**
 * 自由创作：没有目标剪影，七块板在整块画布上自由摆放、旋转、翻转与吸附；
 * 点右上角「完成」生成剪影预览，可保存为「我的剪影」并直接发起挑战。
 */
@Composable
fun CreateScreen(
    progress: ProgressStore,
    sound: SoundFx,
    workStore: WorkStore,
    onBack: () -> Unit,
    onPlayWork: (Work) -> Unit,
    onOpenWorks: () -> Unit,
) {
    val s = LocalStrings.current
    val accent = Tw.Blue
    val session = remember {
        GameSession(
            level = FreeCreate.createLevel(),
            freeMode = true,
            initialPlacements = FreeCreate.defaultPieces,
        ) { event ->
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

    var notice by remember { mutableStateOf<String?>(null) }
    var preview by remember { mutableStateOf<List<PiecePlacement>?>(null) }
    val viewport = remember { CanvasViewport() }

    LaunchedEffect(notice) {
        if (notice != null) {
            delay(2200)
            notice = null
        }
    }

    val allOnBoard = session.pieces.all { it.onBoard }

    fun saveAnd(placements: List<PiecePlacement>, then: (Work) -> Unit) {
        val work = Work(
            id = "w" + System.currentTimeMillis().toString(36),
            index = workStore.nextIndex(),
            pieces = placements,
            createdAt = System.currentTimeMillis(),
        )
        workStore.add(work)
        then(work)
    }

    fun generate() {
        val placements = session.boardPlacements()
        if (placements.size < 7) {
            notice = s.t("七块板都要放到画布上", "Place all seven pieces first")
            return
        }
        var overlap = 0.0
        for (i in placements.indices) {
            val a = Geometry.piecePolygon(placements[i])
            for (j in i + 1 until placements.size) {
                overlap += Geometry.intersectionArea(a, Geometry.piecePolygon(placements[j]))
            }
        }
        if (overlap > MAX_CREATE_OVERLAP) {
            notice = s.t("拼块有重叠，先调整一下", "Pieces overlap — adjust them first")
            return
        }
        preview = placements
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
                    text = s.t("自由创作", "Free Create"),
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                    maxLines = 1,
                )
                Text(
                    text = s.t("自由摆放七块板，拼出你的剪影", "Arrange the seven pieces freely"),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    color = Tw.Muted,
                    maxLines = 1,
                )
            }
            CircleIconButton(
                kind = TwIconKind.RESET,
                onClick = {
                    session.loadPlacements(FreeCreate.defaultPieces)
                    viewport.resetView()
                    preview = null
                },
                size = 44.dp,
                tint = Tw.InkSoft,
            )
            Spacer(Modifier.width(8.dp))
            Box(
                modifier = Modifier
                    .size(46.dp)
                    .clip(CircleShape)
                    .background(if (allOnBoard) accent else accent.copy(alpha = 0.35f))
                    .clickable(enabled = allOnBoard, onClick = { generate() }),
                contentAlignment = Alignment.Center,
            ) {
                TwIcon(TwIconKind.CHECK, Color.White, 22.dp)
            }
        }

        Box(Modifier.weight(1f)) {
            GameStage(
                session = session,
                accent = accent,
                modifier = Modifier.fillMaxSize(),
                showGuide = false,
                hapticEnabled = progress.hapticOn,
                showTray = false,
                viewport = viewport,
            )
            ZoomControl(
                viewport = viewport,
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .padding(end = 14.dp, bottom = 14.dp),
            )
            if (notice != null) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .padding(top = 10.dp)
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

    val shown = preview
    if (shown != null) {
        CreatePreviewDialog(
            placements = shown,
            onSaveOnly = {
                preview = null
                saveAnd(shown) { onOpenWorks() }
            },
            onSaveAndPlay = {
                preview = null
                saveAnd(shown) { onPlayWork(it) }
            },
            onEdit = { preview = null },
        )
    }
}

/** 画布缩放控件：− / 百分比（点击回到默认视图）/ +，与双指捏合、单指平移共用同一个视口。 */
@Composable
private fun ZoomControl(viewport: CanvasViewport, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .shadow(8.dp, RoundedCornerShape(24.dp), clip = false)
            .clip(RoundedCornerShape(24.dp))
            .background(Color.White)
            .border(1.dp, Tw.Line, RoundedCornerShape(24.dp))
            .padding(horizontal = 4.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        ZoomButton("−") { viewport.zoomStep(1f / CanvasViewport.ZOOM_STEP) }
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(18.dp))
                .clickable { viewport.resetView() }
                .padding(horizontal = 8.dp, vertical = 9.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "${(viewport.zoom * 100).roundToInt()}%",
                fontSize = 12.sp,
                fontWeight = FontWeight.Black,
                color = Tw.Ink,
            )
        }
        ZoomButton("+") { viewport.zoomStep(CanvasViewport.ZOOM_STEP) }
    }
}

@Composable
private fun ZoomButton(label: String, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .size(34.dp)
            .clip(CircleShape)
            .background(Tw.Paper)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Text(label, fontSize = 18.sp, fontWeight = FontWeight.Bold, color = Tw.Ink)
    }
}

@Composable
private fun CreatePreviewDialog(
    placements: List<PiecePlacement>,
    onSaveOnly: () -> Unit,
    onSaveAndPlay: () -> Unit,
    onEdit: () -> Unit,
) {
    val s = LocalStrings.current
    Dialog(
        onDismissRequest = onEdit,
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnClickOutside = false),
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 26.dp),
            contentAlignment = Alignment.Center,
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(30.dp))
                    .background(Color.White)
                    .padding(top = 24.dp, bottom = 20.dp, start = 22.dp, end = 22.dp),
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = s.t("你的剪影", "Your Silhouette"),
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Black,
                        color = Tw.Ink,
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = s.t("七块板合成的剪影，可以拿去考考别人", "A silhouette made of seven pieces — challenge your friends"),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = Tw.Muted,
                        textAlign = TextAlign.Center,
                    )
                    Spacer(Modifier.height(14.dp))
                    SilhouettePreview(
                        pieces = placements,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(196.dp),
                        tint = Color(0xFFEAF1FE),
                        padding = 20.dp,
                        rounded = 22.dp,
                    )
                    Spacer(Modifier.height(18.dp))
                    PrimaryButton(
                        text = s.t("保存并挑战", "Save & Play"),
                        onClick = onSaveAndPlay,
                        modifier = Modifier.fillMaxWidth(),
                        color = Tw.Blue,
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        SoftButton(s.t("仅保存", "Save Only"), onSaveOnly, Modifier.weight(1f))
                        SoftButton(s.t("继续修改", "Keep Editing"), onEdit, Modifier.weight(1f))
                    }
                }
            }
        }
    }
}
