package app.tangram.world

import app.tangram.world.data.FreeCreate
import app.tangram.world.data.LevelBook
import app.tangram.world.data.LevelRepository
import app.tangram.world.data.PieceId
import app.tangram.world.data.ProgressStore
import app.tangram.world.data.Pt
import app.tangram.world.data.Work
import app.tangram.world.data.WorkStore
import app.tangram.world.engine.Geometry
import app.tangram.world.engine.MatchEngine
import app.tangram.world.engine.SnapEngine
import app.tangram.world.engine.SnapKind
import app.tangram.world.game.DragSource
import app.tangram.world.game.GameSession
import app.tangram.world.i18n.AppLang
import app.tangram.world.i18n.Strings
import app.tangram.world.ui.BoardLayout
import app.tangram.world.ui.CanvasViewport
import app.tangram.world.ui.KnowledgeTips
import app.tangram.world.ui.WorldMapper
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** 引擎与关卡数据回归：全部关卡参考解可通关、吸附、旋转/翻转、提示与错误布局拦截。 */
class EngineTest {
    private val book: LevelBook by lazy {
        LevelRepository.parse(File("src/main/assets/levels.json").readText())
    }

    @Test
    fun loadsAllLevels() {
        assertEquals(7, book.chapters.size)
        assertEquals(807, book.levels.size)
        assertTrue(book.levels.all { it.solution.size == 7 })
        assertTrue(book.levels.all { it.silhouette.isNotEmpty() })
    }

    @Test
    fun everySolutionPassesMatchValidation() {
        var failed = 0
        for (level in book.levels) {
            val raster = MatchEngine.buildRaster(level)
            val result = MatchEngine.validate(level.solution, raster)
            if (!result.valid) {
                failed++
                println("FAIL ${level.id} ${level.title} cov=${result.coverage} ovl=${result.overlap} exc=${result.excess}")
            }
            assertTrue(MatchEngine.matchesSolution(level.solution, level.solution))
        }
        assertEquals(0, failed)
    }

    @Test
    fun snapToSlotNearby() {
        val level = book.byId["geo-01"]!!
        val slot = level.solution.first()
        val piece = slot.copy(x = slot.x + 0.3, y = slot.y + 0.25)
        val res = SnapEngine.snap(piece, others = emptyList(), silhouette = level.silhouette, solution = level.solution)
        assertEquals(SnapKind.SLOT, res.kind)
        assertEquals(slot.x, res.x, 1e-6)
        assertEquals(slot.y, res.y, 1e-6)
    }

    @Test
    fun snapToVertexOfSilhouetteWhenNoSlot() {
        val level = book.byId["geo-01"]!!
        val slot = level.solution.first()
        // 去掉参考解，只靠剪影顶点吸附：把拼块放到某顶点附近，应吸附到 VERTEX 或 EDGE
        val res = SnapEngine.snap(
            piece = slot.copy(x = slot.x + 0.2, y = slot.y + 0.15, rotation = 180.0),
            others = emptyList(),
            silhouette = level.silhouette,
            solution = emptyList(),
        )
        assertTrue(res.kind == SnapKind.VERTEX || res.kind == SnapKind.EDGE || res.kind == SnapKind.GRID)
    }

    @Test
    fun completeLevelByDraggingPieces() {
        val level = book.byId["geo-01"]!!
        val session = GameSession(level)
        for (slot in level.solution) {
            // 模拟玩家先把拼块转到正确朝向，再从托盘拖到槽位附近
            val idx = session.pieces.indexOfFirst { it.id == slot.id }
            session.pieces[idx] = session.pieces[idx].copy(rotation = slot.rotation, flipped = slot.flipped)
            session.beginDrag(slot.id, DragSource.TRAY, Pt(slot.x, slot.y))
            session.dragMove(Pt(slot.x + 0.05, slot.y + 0.05))
            session.endDrag(true)
            assertTrue("piece ${slot.id} should be on board", session.pieces.first { it.id == slot.id }.onBoard)
        }
        assertTrue(session.completed)
        assertEquals(3, session.stars)
        assertEquals(0, session.hintsUsed)
        session.dispose()
    }

    @Test
    fun wrongLayoutDoesNotComplete() {
        val level = book.byId["geo-01"]!!
        val session = GameSession(level)
        for (slot in level.solution) {
            session.beginDrag(slot.id, DragSource.TRAY, Pt(level.bounds.minX - 3, level.bounds.minY - 3))
            session.dragMove(Pt(level.bounds.minX - 3 + 0.1, level.bounds.minY - 3))
            session.endDrag(true)
        }
        assertFalse(session.completed)
        session.dispose()
    }

    /** 回归：六块拼好、最后一块小三角形丢在剪影外的舞台空白处，不能判定通关。 */
    @Test
    fun strayLastPieceDoesNotComplete() {
        val level = book.byId["geo-01"]!!
        val session = GameSession(level)
        val last = level.solution.first { it.id == PieceId.S2 }
        for (slot in level.solution) {
            if (slot.id == last.id) continue
            val idx = session.pieces.indexOfFirst { it.id == slot.id }
            session.pieces[idx] = session.pieces[idx].copy(rotation = slot.rotation, flipped = slot.flipped)
            session.beginDrag(slot.id, DragSource.TRAY, Pt(slot.x, slot.y))
            session.dragMove(Pt(slot.x + 0.05, slot.y + 0.05))
            session.endDrag(true)
        }
        assertFalse(session.completed)
        // 最后一块丢在舞台左下角的空白处（远离剪影）
        val idx = session.pieces.indexOfFirst { it.id == last.id }
        session.pieces[idx] = session.pieces[idx].copy(rotation = last.rotation, flipped = last.flipped)
        val strayX = level.bounds.minX - 2.0
        val strayY = level.bounds.minY - 1.5
        session.beginDrag(last.id, DragSource.TRAY, Pt(strayX, strayY))
        session.dragMove(Pt(strayX, strayY))
        session.endDrag(true, Pt(strayX, strayY))
        assertTrue(session.pieces.first { it.id == last.id }.onBoard)
        assertFalse("stray last piece must not complete the level", session.completed)

        // 即使把拼块挪到判定框内但仍在剪影外，也应被单块内占比拦截
        val placements = level.solution.filter { it.id != last.id } + last.copy(x = strayX, y = strayY)
        val res = MatchEngine.validate(placements, MatchEngine.buildRaster(level))
        assertFalse(res.valid)
        assertTrue("worstPieceInside=${res.worstPieceInside}", res.worstPieceInside < MatchEngine.MIN_PIECE_INSIDE)
        session.dispose()
    }

    @Test
    fun hintLowersStars() {
        val level = book.byId["geo-01"]!!
        val session = GameSession(level)
        session.useHint()
        for (slot in level.solution) {
            val idx = session.pieces.indexOfFirst { it.id == slot.id }
            session.pieces[idx] = session.pieces[idx].copy(rotation = slot.rotation, flipped = slot.flipped)
            session.beginDrag(slot.id, DragSource.TRAY, Pt(slot.x, slot.y))
            session.dragMove(Pt(slot.x + 0.05, slot.y + 0.05))
            session.endDrag(true)
        }
        assertTrue(session.completed)
        assertEquals(1, session.hintsUsed)
        assertEquals(2, session.stars)
        session.dispose()
    }

    @Test
    fun rotationAndFlip() {
        val level = book.byId["geo-01"]!!
        val session = GameSession(level)
        val slot = level.solution.first { it.id == PieceId.P1 }
        session.beginDrag(PieceId.P1, DragSource.TRAY, Pt(slot.x, slot.y))
        session.dragMove(Pt(slot.x, slot.y))
        session.endDrag(true)
        val before = session.pieces.first { it.id == PieceId.P1 }
        session.select(PieceId.P1)
        session.rotateSelected(45.0)
        val after = session.pieces.first { it.id == PieceId.P1 }
        assertEquals(Geometry.normalizeAngle(before.rotation + 45.0), after.rotation, 1e-6)
        session.flipSelected()
        val flipped = session.pieces.first { it.id == PieceId.P1 }
        assertNotEquals(after.flipped, flipped.flipped)
        session.dispose()
    }

    @Test
    fun hintsProgressAndPendingSlots() {
        val level = book.byId["geo-01"]!!
        val session = GameSession(level)
        assertEquals(0, session.hintLevel)
        assertEquals(7, session.pendingSlots.size)
        session.useHint()
        assertEquals(1, session.hintLevel)
        assertEquals(1, session.hintSlots().size)
        session.useHint()
        session.useHint()
        assertEquals(3, session.hintLevel)
        assertEquals(7, session.hintSlots().size)
        session.useHint()
        assertEquals(3, session.hintLevel)
        session.dispose()
    }

    @Test
    fun dragOutOfStageRestoresPiece() {
        val level = book.byId["geo-01"]!!
        val session = GameSession(level)
        val slot = level.solution.first()
        session.beginDrag(slot.id, DragSource.TRAY, Pt(slot.x, slot.y))
        session.dragMove(Pt(slot.x + 0.2, slot.y))
        session.endDrag(false)
        val piece = session.pieces.first { it.id == slot.id }
        assertFalse(piece.onBoard)
        assertEquals(0, session.moves)
        session.dispose()
    }

    private fun hasCjk(text: String): Boolean = text.any { it.code in 0x4E00..0x9FFF }

    /** 多语言：章节与关卡的英文标题齐全且不含中文字符。 */
    @Test
    fun englishTitlesAreComplete() {
        val chaptersMissing = book.chapters.filter { it.titleEn.isBlank() || hasCjk(it.titleEn) }
        assertTrue("chapters without English title: ${chaptersMissing.map { it.id }}", chaptersMissing.isEmpty())
        val levelsMissing = book.levels.filter { it.titleEn.isBlank() || hasCjk(it.titleEn) }
        assertTrue("levels without English title: ${levelsMissing.take(5).map { it.title }}", levelsMissing.isEmpty())
        assertFalse(hasCjk(book.byId["geo-01"]!!.titleFor(true)))
        assertEquals("几何启蒙", book.chapters.first().titleFor(false))
        assertTrue(book.chapters.first().titleFor(true).isNotBlank())
    }

    /** 自由创作模式：即使七块板全部归位（默认正方形），也不会自动判定通关。 */
    @Test
    fun freeCreateSessionNeverCompletes() {
        val level = FreeCreate.createLevel()
        val session = GameSession(level, freeMode = true, initialPlacements = FreeCreate.defaultPieces)
        assertTrue(session.pieces.all { it.onBoard })
        assertEquals(7, session.boardPlacements().size)
        session.loadPlacements(FreeCreate.defaultPieces)
        assertFalse(session.completed)
        session.useHint()
        assertEquals(0, session.hintLevel)
        assertEquals(0, session.moves)
        session.dispose()
    }

    /** 自由创作保存的作品：并集剪影自洽（参考解可通关），但乱摆不能通关。 */
    @Test
    fun workSilhouetteCanBeChallenged() {
        val work = Work(id = "w-test", index = 1, pieces = FreeCreate.defaultPieces, createdAt = 1L)
        val level = FreeCreate.levelOf(work)
        assertEquals("我的剪影 1", level.titleFor(false))
        assertEquals("My Silhouette 1", level.titleFor(true))
        assertEquals(7, level.silhouettePieces.size)
        val raster = MatchEngine.buildRaster(level)
        val ok = MatchEngine.validate(work.pieces, raster)
        assertTrue("cov=${ok.coverage} ovl=${ok.overlap} exc=${ok.excess}", ok.valid)
        assertTrue(MatchEngine.matchesSolution(work.pieces, work.pieces))
        // 把所有拼块整体平移出画布范围之外，不应通过判定
        val stray = work.pieces.map { it.copy(x = it.x + 12.0) }
        assertFalse(MatchEngine.validate(stray, raster).valid)

        // 挑战时从托盘把七块拖回原位置可正常通关
        val session = GameSession(level)
        for (slot in level.solution) {
            val idx = session.pieces.indexOfFirst { it.id == slot.id }
            session.pieces[idx] = session.pieces[idx].copy(rotation = slot.rotation, flipped = slot.flipped)
            session.beginDrag(slot.id, DragSource.TRAY, Pt(slot.x, slot.y))
            session.dragMove(Pt(slot.x + 0.05, slot.y + 0.05))
            session.endDrag(true)
        }
        assertTrue(session.completed)
        session.dispose()
    }

    /** 作品列表本地持久化：编码 → 解析往返不丢字段。 */
    @Test
    fun workStoreRoundTrip() {
        val work = Work(
            id = "w-abc",
            index = 3,
            pieces = FreeCreate.defaultPieces,
            createdAt = 123456789L,
            plays = 2,
            title = "我的小房子",
        )
        val raw = WorkStore.encode(listOf(work))
        val parsed = WorkStore.parse(raw)
        assertEquals(1, parsed.size)
        val back = parsed.first()
        assertEquals(work.id, back.id)
        assertEquals(work.index, back.index)
        assertEquals(work.createdAt, back.createdAt)
        assertEquals(work.plays, back.plays)
        assertEquals(work.title, back.title)
        assertEquals(7, back.pieces.size)
        for (i in work.pieces.indices) {
            val a = work.pieces[i]
            val b = back.pieces[i]
            assertEquals(a.id, b.id)
            assertEquals(a.type, b.type)
            assertEquals(a.x, b.x, 1e-9)
            assertEquals(a.y, b.y, 1e-9)
            assertEquals(a.rotation, b.rotation, 1e-9)
            assertEquals(a.flipped, b.flipped)
        }
        assertTrue(WorkStore.parse(null).isEmpty())
        assertTrue(WorkStore.parse("not json").isEmpty())
    }

    /** 界面文案：切换语言后 t/tf 返回对应语言并正确替换占位符。 */
    @Test
    fun stringsSwitchLanguage() {
        val zh = Strings(AppLang.ZH)
        val en = Strings(AppLang.EN)
        assertEquals("自由创作", zh.t("自由创作", "Free Create"))
        assertEquals("Free Create", en.t("自由创作", "Free Create"))
        assertEquals("几何启蒙 · 第 3 关", zh.tf("{0} · 第 {1} 关", "{0} · Level {1}", "几何启蒙", 3))
        assertEquals("Geometry · Level 3", en.tf("{0} · 第 {1} 关", "{0} · Level {1}", "Geometry", 3))
        assertEquals(AppLang.EN, AppLang.of("en"))
        assertEquals(AppLang.ZH, AppLang.of("zh"))
        // 默认（含未知/空值）为自动
        assertEquals(AppLang.AUTO, AppLang.of(null))
        assertEquals(AppLang.AUTO, AppLang.of("fr"))
        assertEquals(AppLang.AUTO, AppLang.of(""))
    }

    /** 语言自动模式：系统是中文用中文，其余一律英文；显式选择优先于系统。 */
    @Test
    fun languageAutoFollowsSystem() {
        assertEquals(AppLang.ZH, AppLang.AUTO.resolve("zh"))
        assertEquals(AppLang.ZH, AppLang.AUTO.resolve("zh-CN"))
        assertEquals(AppLang.ZH, AppLang.AUTO.resolve("zh-Hant-TW"))
        assertEquals(AppLang.EN, AppLang.AUTO.resolve("en"))
        assertEquals(AppLang.EN, AppLang.AUTO.resolve("en-US"))
        assertEquals(AppLang.EN, AppLang.AUTO.resolve("ja"))
        assertEquals(AppLang.EN, AppLang.AUTO.resolve(null))
        assertEquals(AppLang.ZH, AppLang.ZH.resolve("en"))
        assertEquals(AppLang.EN, AppLang.EN.resolve("zh"))
        assertTrue(Strings(AppLang.AUTO.resolve("en")).en)
        assertFalse(Strings(AppLang.AUTO.resolve("zh")).en)
    }

    /** 加载页的七巧板小知识：中英标题与正文齐全，英文不含中文。 */
    @Test
    fun loadingTipsAreBilingual() {
        val tips = KnowledgeTips.list
        assertTrue(tips.size >= 6)
        for (tip in tips) {
            assertTrue(tip.titleZh.isNotBlank() && tip.titleEn.isNotBlank())
            assertTrue(tip.bodyZh.isNotBlank() && tip.bodyEn.isNotBlank())
            assertFalse("English title has CJK: ${tip.titleEn}", hasCjk(tip.titleEn))
            assertFalse("English body has CJK: ${tip.bodyEn}", hasCjk(tip.bodyEn))
            assertTrue(tip.bodyZh.length >= 20)
        }
    }

    /** 提示次数奖励规则：首次通关 3 星 +2、其余 +1，重复通关不再奖励。 */
    @Test
    fun hintRewardRules() {
        assertEquals(3, ProgressStore.DEFAULT_HINTS)
        assertEquals(2, ProgressStore.hintReward(wasCleared = false, stars = 3))
        assertEquals(1, ProgressStore.hintReward(wasCleared = false, stars = 2))
        assertEquals(1, ProgressStore.hintReward(wasCleared = false, stars = 1))
        assertEquals(0, ProgressStore.hintReward(wasCleared = true, stars = 3))
        assertEquals(0, ProgressStore.hintReward(wasCleared = true, stars = 1))
    }

    /** 通关记录里的玩家摆放：编码 → 解码往返一致。 */
    @Test
    fun completedPiecesRoundTrip() {
        val work = FreeCreate.defaultPieces
        val raw = ProgressStore.encodePieces(work)
        val back = ProgressStore.decodePieces(raw)
        assertEquals(7, back.size)
        for (i in work.indices) {
            assertEquals(work[i].id, back[i].id)
            assertEquals(work[i].type, back[i].type)
            assertEquals(work[i].x, back[i].x, 1e-9)
            assertEquals(work[i].y, back[i].y, 1e-9)
            assertEquals(work[i].rotation, back[i].rotation, 1e-9)
            assertEquals(work[i].flipped, back[i].flipped)
        }
        assertTrue(ProgressStore.decodePieces("").isEmpty())
        assertTrue(ProgressStore.decodePieces(null).isEmpty())
        assertTrue(ProgressStore.decodePieces("[broken").isEmpty())
    }

    /** 自由创作画布视口：默认放大、按钮缩放上下限、平移范围限制与重置。 */
    @Test
    fun canvasViewportZoomAndPan() {
        val bounds = FreeCreate.bounds
        val mapper = WorldMapper(bounds, Offset(540f, 1200f), 30f)
        val card = Rect(36f, 300f, 1044f, 2250f)
        val base = BoardLayout(1080f, 2400f, 2400f, card, mapper, emptyMap(), 1f)
        val viewport = CanvasViewport()
        viewport.attach(base)
        assertEquals(CanvasViewport.DEFAULT_ZOOM, viewport.zoom, 1e-6f)
        assertTrue(viewport.zoom > 1f)
        val zoomed = viewport.mapper(base)
        assertTrue(zoomed.scale > mapper.scale)

        // 连续放大不会超过上限
        repeat(20) { viewport.zoomStep(CanvasViewport.ZOOM_STEP) }
        assertEquals(CanvasViewport.MAX_ZOOM, viewport.zoom, 1e-6f)
        // 连续缩小不会低于下限
        repeat(40) { viewport.zoomStep(1f / CanvasViewport.ZOOM_STEP) }
        assertEquals(CanvasViewport.MIN_ZOOM, viewport.zoom, 1e-6f)

        // 默认缩放下向上平移可越过卡片中线，进入上半部（不再卡在 1/2 高度）
        viewport.resetView()
        viewport.panBy(0f, -100000f, base)
        val upPanned = viewport.mapper(base)
        assertTrue(upPanned.center.y < card.center.y - card.height * 0.4f)
        assertTrue(upPanned.center.y > card.top)
        assertTrue(upPanned.center.y + 243f > card.top + 200f)

        // 平移到极限后仍被限制在范围内
        viewport.resetView()
        viewport.panBy(100000f, 100000f, base)
        val panned = viewport.mapper(base)
        assertTrue(panned.center.x > mapper.center.x)
        assertTrue(panned.center.y > mapper.center.y)
        assertTrue(viewport.panX < 5000f)
        assertTrue(viewport.panY < 5000f)

        // 重置后回到默认倍数并居中
        viewport.resetView()
        assertEquals(CanvasViewport.DEFAULT_ZOOM, viewport.zoom, 1e-6f)
        assertEquals(0f, viewport.panX, 1e-6f)
        assertEquals(0f, viewport.panY, 1e-6f)
    }
}
