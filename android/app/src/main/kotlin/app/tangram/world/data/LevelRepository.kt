package app.tangram.world.data

import android.content.Context
import org.json.JSONObject
import kotlin.math.max
import kotlin.math.min

/** 从 assets/levels.json 加载全部章节与关卡（导出脚本见 scripts/export-android-levels.ts）。 */
object LevelRepository {
    @Volatile
    private var cached: LevelBook? = null

    fun load(context: Context): LevelBook {
        cached?.let { return it }
        return synchronized(this) {
            cached ?: parse(
                context.applicationContext.assets.open("levels.json")
                    .bufferedReader(Charsets.UTF_8)
                    .use { it.readText() }
            ).also { cached = it }
        }
    }

    internal fun parse(text: String): LevelBook {
        val root = JSONObject(text)
        val chaptersArr = root.getJSONArray("chapters")
        val chapters = ArrayList<Chapter>(chaptersArr.length())
        for (i in 0 until chaptersArr.length()) {
            val o = chaptersArr.getJSONObject(i)
            chapters.add(
                Chapter(
                    id = o.getString("id"),
                    title = o.getString("title"),
                    colorHex = o.getString("color"),
                    tintHex = o.getString("tint"),
                    difficulty = o.optInt("difficulty", 1),
                    count = o.optInt("count", 0),
                    titleEn = o.optString("titleEn", ""),
                )
            )
        }

        val levelsArr = root.getJSONArray("levels")
        val levels = ArrayList<Level>(levelsArr.length())
        for (i in 0 until levelsArr.length()) {
            val o = levelsArr.getJSONObject(i)
            val solArr = o.getJSONArray("s")
            val solution = ArrayList<PiecePlacement>(solArr.length())
            for (j in 0 until solArr.length()) {
                val s = solArr.getJSONArray(j)
                solution.add(
                    PiecePlacement(
                        id = PieceId.fromKey(s.getString(0)),
                        type = PieceType.fromKey(s.getString(1)),
                        x = s.getDouble(2),
                        y = s.getDouble(3),
                        rotation = s.getDouble(4),
                        flipped = s.getInt(5) != 0,
                    )
                )
            }

            val gArr = o.getJSONArray("g")
            val silhouette = ArrayList<List<DoubleArray>>(gArr.length())
            var minX = Double.MAX_VALUE
            var minY = Double.MAX_VALUE
            var maxX = -Double.MAX_VALUE
            var maxY = -Double.MAX_VALUE
            for (pi in 0 until gArr.length()) {
                val polyArr = gArr.getJSONArray(pi)
                val rings = ArrayList<DoubleArray>(polyArr.length())
                for (ri in 0 until polyArr.length()) {
                    val ringArr = polyArr.getJSONArray(ri)
                    val ring = DoubleArray(ringArr.length()) { ringArr.getDouble(it) }
                    var k = 0
                    while (k + 1 < ring.size) {
                        val x = ring[k]
                        val y = ring[k + 1]
                        minX = min(minX, x); maxX = max(maxX, x)
                        minY = min(minY, y); maxY = max(maxY, y)
                        k += 2
                    }
                    rings.add(ring)
                }
                if (rings.isNotEmpty()) silhouette.add(rings)
            }
            if (minX > maxX) {
                minX = 0.0; minY = 0.0; maxX = 1.0; maxY = 1.0
            }
            levels.add(
                Level(
                    id = o.getString("id"),
                    index = o.getInt("i"),
                    chapterIndex = o.optInt("n", o.getInt("i")),
                    chapterId = o.getString("c"),
                    title = o.getString("t"),
                    difficulty = o.optInt("d", 1),
                    solution = solution,
                    silhouette = silhouette,
                    bounds = Bounds(minX, minY, maxX, maxY),
                    titleEn = o.optString("te", ""),
                )
            )
        }
        return LevelBook(chapters, levels)
    }
}

class LevelBook(val chapters: List<Chapter>, val levels: List<Level>) {
    val byId: Map<String, Level> = levels.associateBy { it.id }
    val byChapter: Map<String, List<Level>> = levels.groupBy { it.chapterId }
    val chapterById: Map<String, Chapter> = chapters.associateBy { it.id }

    fun chapterOf(level: Level): Chapter = chapterById[level.chapterId] ?: chapters.first()
    fun levelsOf(chapterId: String): List<Level> = byChapter[chapterId].orEmpty()
}
