package app.tangram.world.data

import app.tangram.world.engine.Geometry

/**
 * 自由创作画布与「我的剪影」自定义关卡：
 *  - 创作画布 12×9（世界坐标 x 6..18, y 3..12），默认七块板摆成居中的正方形；
 *  - 生成的作品以七块板摆放表示剪影（并集即剪影），可直接作为挑战关卡。
 */
object FreeCreate {
    val bounds: Bounds = Bounds(6.0, 3.0, 18.0, 12.0)

    val defaultPieces: List<PiecePlacement> = listOf(
        PiecePlacement(PieceId.L1, PieceType.LARGE_TRIANGLE, 12.0, 6.0, 0.0, false),
        PiecePlacement(PieceId.L2, PieceType.LARGE_TRIANGLE, 10.0, 8.0, 270.0, false),
        PiecePlacement(PieceId.P1, PieceType.PARALLELOGRAM, 11.5, 9.5, 0.0, true),
        PiecePlacement(PieceId.S1, PieceType.SMALL_TRIANGLE, 12.0, 9.0, 180.0, false),
        PiecePlacement(PieceId.M1, PieceType.MEDIUM_TRIANGLE, 13.0, 9.0, 90.0, true),
        PiecePlacement(PieceId.S2, PieceType.SMALL_TRIANGLE, 14.0, 7.0, 90.0, false),
        PiecePlacement(PieceId.Q1, PieceType.SQUARE, 13.0, 8.0, 0.0, false),
    )

    /** 创作页使用的空白关卡：没有剪影、没有参考解、不判定通关。 */
    fun createLevel(): Level = Level(
        id = "free-create",
        index = 0,
        chapterIndex = 0,
        chapterId = "create",
        title = "自由创作",
        difficulty = 0,
        solution = emptyList(),
        silhouette = emptyList(),
        bounds = bounds,
        titleEn = "Free Create",
    )

    /** 把玩家作品包装成可挑战的关卡：剪影与参考解都是作品本身的七块板。 */
    fun levelOf(work: Work): Level {
        var minX = Double.MAX_VALUE
        var minY = Double.MAX_VALUE
        var maxX = -Double.MAX_VALUE
        var maxY = -Double.MAX_VALUE
        for (p in work.pieces) {
            for (v in Geometry.piecePolygon(p)) {
                if (v.x < minX) minX = v.x
                if (v.x > maxX) maxX = v.x
                if (v.y < minY) minY = v.y
                if (v.y > maxY) maxY = v.y
            }
        }
        if (minX > maxX) {
            minX = 4.0; minY = 2.0; maxX = 20.0; maxY = 14.0
        }
        return Level(
            id = "work-${work.id}",
            index = 0,
            chapterIndex = 0,
            chapterId = "works",
            title = work.displayTitle(false),
            difficulty = 0,
            solution = work.pieces,
            silhouette = emptyList(),
            bounds = Bounds(minX, minY, maxX, maxY),
            titleEn = work.displayTitle(true),
            silhouettePieces = work.pieces,
        )
    }

    /** 作品列表/预览用的占位章节（配色取主色蓝）。 */
    fun chapter(): Chapter = Chapter(
        id = "works",
        title = "我的剪影",
        colorHex = "#5B8DEF",
        tintHex = "#EAF1FE",
        difficulty = 1,
        count = 0,
        titleEn = "My Silhouettes",
    )
}
