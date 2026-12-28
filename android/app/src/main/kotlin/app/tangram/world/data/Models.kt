package app.tangram.world.data

/** 七巧板五种形状。key 与网页版关卡数据保持一致。 */
enum class PieceType(val key: String) {
    LARGE_TRIANGLE("large_triangle"),
    MEDIUM_TRIANGLE("medium_triangle"),
    SMALL_TRIANGLE("small_triangle"),
    SQUARE("square"),
    PARALLELOGRAM("parallelogram");

    companion object {
        fun fromKey(key: String): PieceType =
            entries.firstOrNull { it.key == key } ?: error("unknown piece type: $key")
    }
}

/** 七块标准拼块。id 同时决定颜色与托盘位置。 */
enum class PieceId(val key: String, val type: PieceType) {
    L1("L1", PieceType.LARGE_TRIANGLE),
    L2("L2", PieceType.LARGE_TRIANGLE),
    M1("M1", PieceType.MEDIUM_TRIANGLE),
    S1("S1", PieceType.SMALL_TRIANGLE),
    S2("S2", PieceType.SMALL_TRIANGLE),
    Q1("Q1", PieceType.SQUARE),
    P1("P1", PieceType.PARALLELOGRAM);

    companion object {
        fun fromKey(key: String): PieceId =
            entries.firstOrNull { it.key == key } ?: error("unknown piece id: $key")
    }
}

data class Pt(val x: Double, val y: Double)

data class Bounds(val minX: Double, val minY: Double, val maxX: Double, val maxY: Double) {
    val width: Double get() = maxX - minX
    val height: Double get() = maxY - minY
    val cx: Double get() = (minX + maxX) / 2.0
    val cy: Double get() = (minY + maxY) / 2.0
}

data class Chapter(
    val id: String,
    val title: String,
    val colorHex: String,
    val tintHex: String,
    val difficulty: Int,
    val count: Int,
    val titleEn: String = "",
) {
    fun titleFor(en: Boolean): String = if (en && titleEn.isNotBlank()) titleEn else title
}

/** 参考解里的一块拼块：x/y 为拼块中心（世界坐标），rotation 为角度，flipped 为是否左右镜像。 */
data class PiecePlacement(
    val id: PieceId,
    val type: PieceType,
    val x: Double,
    val y: Double,
    val rotation: Double,
    val flipped: Boolean,
)

data class Level(
    val id: String,
    /** 全局序号（1 起） */
    val index: Int,
    /** 章节内序号（1 起） */
    val chapterIndex: Int,
    val chapterId: String,
    val title: String,
    val difficulty: Int,
    val solution: List<PiecePlacement>,
    /**
     * 剪影：多边形列表 → 环列表 → 扁平坐标 [x0,y0,x1,y1,...]。
     * 多环用奇偶规则（even-odd）填充，可自然表达带孔洞的剪影。
     */
    val silhouette: List<List<DoubleArray>>,
    val bounds: Bounds,
    val titleEn: String = "",
    /**
     * 玩家自由创作生成的剪影：直接以七块板的摆放表示（并集即剪影），
     * 非空时绘制与判定都以这组拼块为准，忽略 silhouette。
     */
    val silhouettePieces: List<PiecePlacement> = emptyList(),
) {
    fun titleFor(en: Boolean): String = if (en && titleEn.isNotBlank()) titleEn else title
}

/** 玩家在自由创作中生成并保存的剪影作品。 */
data class Work(
    val id: String,
    /** 创建序号（1 起），用于默认标题「我的剪影 N」 */
    val index: Int,
    val pieces: List<PiecePlacement>,
    val createdAt: Long = 0L,
    val plays: Int = 0,
    /** 可选自定义标题；为空时使用本地化的默认标题 */
    val title: String = "",
) {
    fun displayTitle(en: Boolean): String {
        if (title.isNotBlank()) return title
        return if (en) "My Silhouette $index" else "我的剪影 $index"
    }
}
