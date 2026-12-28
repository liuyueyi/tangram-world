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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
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
import app.tangram.world.data.FreeCreate
import app.tangram.world.data.Work
import app.tangram.world.data.WorkStore
import app.tangram.world.i18n.LocalStrings
import app.tangram.world.ui.components.CircleIconButton
import app.tangram.world.ui.components.PrimaryButton
import app.tangram.world.ui.components.SilhouettePreview
import app.tangram.world.ui.components.SoftButton
import app.tangram.world.ui.components.TwIcon
import app.tangram.world.ui.components.TwIconKind
import app.tangram.world.ui.theme.Tw

/** 我的剪影：玩家在自由创作中保存的作品列表，可发起挑战或删除。 */
@Composable
fun WorksScreen(
    workStore: WorkStore,
    onBack: () -> Unit,
    onPlay: (Work) -> Unit,
    onCreate: () -> Unit,
) {
    val s = LocalStrings.current
    val tint = Color(0xFFEAF1FE)
    var pendingDelete by remember { mutableStateOf<Work?>(null) }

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
                    text = s.t("我的剪影", "My Silhouettes"),
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                )
                Text(
                    text = s.tf("{0} 个作品", "{0} creations", workStore.works.size),
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Tw.Muted,
                )
            }
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(Tw.Blue)
                    .clickable(onClick = onCreate),
                contentAlignment = Alignment.Center,
            ) {
                TwIcon(TwIconKind.PLUS, Color.White, 22.dp)
            }
        }

        if (workStore.works.isEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 36.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                SilhouettePreview(
                    pieces = FreeCreate.defaultPieces,
                    modifier = Modifier.size(148.dp),
                    tint = tint,
                    padding = 22.dp,
                    rounded = 28.dp,
                )
                Spacer(Modifier.height(22.dp))
                Text(
                    text = s.t("还没有自己的剪影", "No silhouettes yet"),
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = s.t("把七块板随意摆一摆，就能生成一个专属剪影", "Arrange the seven pieces freely and turn them into your own puzzle"),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Tw.Muted,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(22.dp))
                PrimaryButton(
                    text = s.t("去创作", "Start Creating"),
                    onClick = onCreate,
                    modifier = Modifier.fillMaxWidth(),
                    color = Tw.Blue,
                )
            }
        } else {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
            ) {
                Spacer(Modifier.height(4.dp))
                workStore.works.forEach { work ->
                    WorkCard(
                        work = work,
                        tint = tint,
                        onPlay = { onPlay(work) },
                        onDelete = { pendingDelete = work },
                    )
                    Spacer(Modifier.height(10.dp))
                }
                Spacer(Modifier.height(20.dp))
            }
        }
    }

    val toDelete = pendingDelete
    if (toDelete != null) {
        Dialog(
            onDismissRequest = { pendingDelete = null },
            properties = DialogProperties(usePlatformDefaultWidth = false),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 40.dp)
                    .clip(RoundedCornerShape(26.dp))
                    .background(Color.White)
                    .padding(22.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(
                    text = s.t("删除这个剪影？", "Delete this silhouette?"),
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Black,
                    color = Tw.Ink,
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = toDelete.displayTitle(s.en),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Tw.Muted,
                )
                Spacer(Modifier.height(18.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    SoftButton(
                        s.t("取消", "Cancel"),
                        { pendingDelete = null },
                        Modifier.weight(1f),
                    )
                    PrimaryButton(
                        text = s.t("删除", "Delete"),
                        onClick = {
                            workStore.remove(toDelete.id)
                            pendingDelete = null
                        },
                        modifier = Modifier.weight(1f),
                        color = Color(0xFFE0603F),
                        height = 48.dp,
                    )
                }
            }
        }
    }
}

@Composable
private fun WorkCard(
    work: Work,
    tint: Color,
    onPlay: () -> Unit,
    onDelete: () -> Unit,
) {
    val s = LocalStrings.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Color.White)
            .border(1.dp, Tw.Line, RoundedCornerShape(22.dp))
            .clickable(onClick = onPlay)
            .padding(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SilhouettePreview(
            pieces = work.pieces,
            modifier = Modifier.size(64.dp),
            tint = tint,
            padding = 9.dp,
            rounded = 16.dp,
        )
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(
                text = work.displayTitle(s.en),
                fontSize = 16.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Tw.Ink,
                maxLines = 1,
            )
            Spacer(Modifier.height(3.dp))
            Text(
                text = if (work.plays > 0) {
                    s.tf("已挑战 {0} 次", "Played {0} times", work.plays)
                } else {
                    s.t("还没挑战过", "Not played yet")
                },
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = Tw.Muted,
            )
        }
        Spacer(Modifier.width(8.dp))
        Box(
            modifier = Modifier
                .size(42.dp)
                .clip(CircleShape)
                .background(Tw.Blue)
                .clickable(onClick = onPlay),
            contentAlignment = Alignment.Center,
        ) {
            TwIcon(TwIconKind.PLAY, Color.White, 19.dp)
        }
        Spacer(Modifier.width(8.dp))
        CircleIconButton(
            kind = TwIconKind.TRASH,
            onClick = onDelete,
            size = 42.dp,
            tint = Tw.Muted,
            iconSize = 18.dp,
        )
    }
}
