package app.tangram.world.engine

import app.tangram.world.data.PieceId
import app.tangram.world.data.PieceType
import app.tangram.world.data.Pt

/** 七块标准板的几何定义：局部顶点以拼块中心（枢轴）为原点，坐标与网页版一致。 */
object Pieces {
    val ORDER: List<PieceId> = listOf(
        PieceId.L1, PieceId.L2, PieceId.M1, PieceId.S1, PieceId.S2, PieceId.Q1, PieceId.P1
    )

    /** 托盘两行排布：上排 4 格，下排 3 格。 */
    val TRAY_ROWS: List<List<PieceId>> = listOf(
        listOf(PieceId.L1, PieceId.L2, PieceId.M1, PieceId.S1),
        listOf(PieceId.S2, PieceId.Q1, PieceId.P1),
    )

    /** ARGB 颜色，与网页版六色环一致。 */
    val COLORS: Map<PieceId, Long> = mapOf(
        PieceId.L1 to 0xFF5B8DEF,
        PieceId.L2 to 0xFFB18CE8,
        PieceId.M1 to 0xFF5DBB80,
        PieceId.S1 to 0xFFF4CF4B,
        PieceId.S2 to 0xFFEF8FB4,
        PieceId.Q1 to 0xFFEF8A4E,
        PieceId.P1 to 0xFF7EA9F6,
    )

    private val LARGE = listOf(Pt(-2.0, 0.0), Pt(2.0, 0.0), Pt(0.0, 2.0))
    private val MEDIUM = listOf(Pt(-1.0, -1.0), Pt(1.0, -1.0), Pt(-1.0, 1.0))
    private val SMALL = listOf(Pt(-1.0, 0.0), Pt(1.0, 0.0), Pt(0.0, 1.0))
    private val SQUARE = listOf(Pt(0.0, -1.0), Pt(1.0, 0.0), Pt(0.0, 1.0), Pt(-1.0, 0.0))
    private val PARALLELOGRAM = listOf(Pt(-1.5, -0.5), Pt(0.5, -0.5), Pt(1.5, 0.5), Pt(-0.5, 0.5))

    fun local(type: PieceType): List<Pt> = when (type) {
        PieceType.LARGE_TRIANGLE -> LARGE
        PieceType.MEDIUM_TRIANGLE -> MEDIUM
        PieceType.SMALL_TRIANGLE -> SMALL
        PieceType.SQUARE -> SQUARE
        PieceType.PARALLELOGRAM -> PARALLELOGRAM
    }

    /** 只有平行四边形翻转后得到不同姿态；其余拼块翻转等价于旋转。 */
    fun canFlip(id: PieceId): Boolean = id == PieceId.P1

    /** 拼块外接半径（用于画布命中测试与圆环提示尺寸）。 */
    fun radius(type: PieceType): Double = local(type).maxOf { kotlin.math.hypot(it.x, it.y) }
}
