package app.tangram.world.ui

/** 启动加载页展示的七巧板小知识（中英双语）。 */
data class KnowledgeTip(
    val titleZh: String,
    val titleEn: String,
    val bodyZh: String,
    val bodyEn: String,
)

object KnowledgeTips {
    val list: List<KnowledgeTip> = listOf(
        KnowledgeTip(
            "七巧板的来历",
            "Where Tangram Comes From",
            "七巧板起源于宋代的「燕几图」——一套可以拼合成不同形状的宴席小桌；明代演变为「蝶翅几」，到清代定型为今天的七块板。",
            "Tangram began with the Song-dynasty \"Yanji Tu\", a set of banquet tables that could be arranged into different shapes. It evolved through the Ming \"Diechi Ji\" and settled into today's seven pieces in the Qing dynasty.",
        ),
        KnowledgeTip(
            "七块板都是什么",
            "Meet the Seven Pieces",
            "一副七巧板由 5 块三角形（2 大、1 中、2 小）、1 块正方形和 1 块平行四边形组成，恰好可以拼成一个正方形。",
            "A tangram set has five triangles (2 large, 1 medium, 2 small), one square and one parallelogram — and they fit together into a perfect square.",
        ),
        KnowledgeTip(
            "面积藏着倍数",
            "The Area Secret",
            "把两块小三角形各看作 1：中三角形、正方形、平行四边形各是 2，每块大三角形是 4，整副七巧板共 16。",
            "Count each small triangle as 1: the medium triangle, square and parallelogram are 2 each, each large triangle is 4, and the whole set is 16.",
        ),
        KnowledgeTip(
            "凸多边形只有 13 种",
            "Exactly 13 Convex Shapes",
            "用七块板拼出的凸多边形只有 13 种，这是 1942 年两位中国数学家王福春与熊全治用穷举法证明的经典结论。",
            "Only 13 convex polygons can be made with all seven pieces — a classic result proved in 1942 by the Chinese mathematicians Fu Traing Wang and Chuan-Chih Hsiung.",
        ),
        KnowledgeTip(
            "风靡世界的谜题",
            "A Puzzle That Conquered the World",
            "七巧板在 19 世纪传入欧美后迅速风靡，据传流放圣赫勒拿岛的拿破仑曾用它与随从消磨时光，安徒生也写过七巧板的故事。",
            "Tangram swept Europe and America in the 19th century. Napoleon is said to have played with it in exile on Saint Helena, and Hans Christian Andersen even wrote a tangram tale.",
        ),
        KnowledgeTip(
            "名字的由来",
            "The Name \"Tangram\"",
            "英文名 tangram 可能来自「唐图」的粤语发音，也可能是「tangle（杂乱的）」与「gram（图形）」的组合，至今没有定论。",
            "The word \"tangram\" may come from Cantonese for \"Tang picture\", or from \"tangle\" plus \"gram\" — nobody knows for sure.",
        ),
        KnowledgeTip(
            "拼图的规则",
            "The Rules of Play",
            "七块板必须全部用上、互不重叠，只能平移、旋转和翻转，让拼出的轮廓与剪影完全吻合。",
            "Use all seven pieces with no overlaps. Only slide, rotate and flip them until the outline matches the silhouette exactly.",
        ),
        KnowledgeTip(
            "为什么平行四边形要翻转",
            "Why the Parallelogram Flips",
            "平行四边形是七块板里唯一不能只靠旋转得到镜像姿态的拼块，所以只有它需要「翻转」。",
            "The parallelogram is the only piece whose mirror image cannot be reached by rotation alone — that's why only it needs flipping.",
        ),
        KnowledgeTip(
            "玩七巧板有什么用",
            "Why Play Tangram",
            "拼七巧板能锻炼空间想象、图形分解与组合能力，许多国家把它当作几何启蒙的教具，也是很好的亲子游戏。",
            "Tangram builds spatial reasoning and the ability to break shapes apart and recombine them. Many countries use it to introduce geometry — and it makes a great family game.",
        ),
    )
}
