package app.tangram.world.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.unit.dp
import app.tangram.world.engine.Pieces
import app.tangram.world.game.GameSession
import app.tangram.world.ui.components.CircleIconButton
import app.tangram.world.ui.components.TwIconKind
import app.tangram.world.ui.theme.Tw

/**
 * 关卡游玩区域：舞台画布 + 选中拼块时的悬浮工具条（旋转 / 翻转 / 放回）。
 * GameScreen 与 ChallengeScreen 共用。
 */
@Composable
fun GameStage(
    session: GameSession,
    accent: Color,
    modifier: Modifier = Modifier,
    showGuide: Boolean = false,
    onFirstTouch: () -> Unit = {},
    hapticEnabled: Boolean = true,
    showTray: Boolean = true,
    viewport: CanvasViewport? = null,
) {
    val haptic = LocalHapticFeedback.current
    LaunchedEffect(session.moves) {
        if (session.moves > 0 && hapticEnabled) {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
        }
    }
    Box(modifier) {
        BoardCanvas(
            session = session,
            accent = accent,
            modifier = Modifier.fillMaxSize(),
            showGuide = showGuide,
            onFirstTouch = onFirstTouch,
            showTray = showTray,
            viewport = viewport,
        )
        val selected = session.selectedPiece
        if (selected != null && selected.onBoard && !session.completed) {
            Row(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 172.dp)
                    .shadow(10.dp, RoundedCornerShape(34.dp), clip = false)
                    .clip(RoundedCornerShape(34.dp))
                    .background(Color.White)
                    .border(1.dp, Tw.Line, RoundedCornerShape(34.dp))
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ToolButton(TwIconKind.ROTATE, mirrored = true) { session.rotateSelected(-45.0) }
                ToolButton(TwIconKind.ROTATE, mirrored = false) { session.rotateSelected(45.0) }
                if (Pieces.canFlip(selected.id)) {
                    ToolButton(TwIconKind.FLIP, mirrored = false) { session.flipSelected() }
                }
                if (showTray) {
                    ToolButton(TwIconKind.RETURN, mirrored = false) { session.returnSelectedToTray() }
                }
            }
        }
    }
}

@Composable
private fun ToolButton(kind: TwIconKind, mirrored: Boolean, onClick: () -> Unit) {
    val modifier = if (mirrored) Modifier.graphicsLayer(scaleX = -1f) else Modifier
    CircleIconButton(
        kind = kind,
        onClick = onClick,
        modifier = modifier,
        size = 46.dp,
        background = Tw.Paper,
        borderColor = Tw.Line,
        iconSize = 22.dp,
    )
}
