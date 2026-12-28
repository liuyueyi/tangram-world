package app.tangram.world.data

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.tangram.world.i18n.AppLang
import org.json.JSONArray
import org.json.JSONObject

/**
 * 本地进度：每关星级/最佳用时/最佳步数/通关时的玩家摆放、剪影挑战最佳纪录、
 * 全局提示次数、声音震动开关与语言。使用 SharedPreferences + Compose 可观察状态。
 */
class ProgressStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("tangram_progress", Context.MODE_PRIVATE)

    private val starsMap = mutableStateMapOf<String, Int>()
    private val bestTimeMap = mutableStateMapOf<String, Int>()
    private val bestMovesMap = mutableStateMapOf<String, Int>()
    private val piecesMap = mutableStateMapOf<String, List<PiecePlacement>>()

    var challengeBest by mutableStateOf(prefs.getInt("challenge_best", 0)); private set
    var challengeRuns by mutableStateOf(prefs.getInt("challenge_runs", 0)); private set
    var soundOn by mutableStateOf(prefs.getBoolean("sound_on", true)); private set
    var hapticOn by mutableStateOf(prefs.getBoolean("haptic_on", true)); private set
    var guideSeen by mutableStateOf(prefs.getBoolean("guide_seen", false)); private set
    var lang by mutableStateOf(AppLang.of(prefs.getString("lang", AppLang.AUTO.code))); private set
    /** 全局剩余提示次数：初始赠送，首次通关按星级奖励，重复通关不再奖励。 */
    var hints by mutableIntStateOf(prefs.getInt("hints", DEFAULT_HINTS).coerceIn(0, MAX_HINTS)); private set

    init {
        val raw = prefs.getString("records", null)
        if (!raw.isNullOrEmpty()) {
            try {
                val root = JSONObject(raw)
                for (key in root.keys()) {
                    val o = root.getJSONObject(key)
                    val s = o.optInt("s", 0)
                    if (s > 0) {
                        starsMap[key] = s
                        bestTimeMap[key] = o.optInt("t", 0)
                        bestMovesMap[key] = o.optInt("m", 0)
                        val pieces = decodePieces(o.optString("p", ""))
                        if (pieces.size == 7) piecesMap[key] = pieces
                    }
                }
            } catch (_: Exception) {
                // 损坏数据忽略，重新开始记录
            }
        }
    }

    fun starsOf(levelId: String): Int = starsMap[levelId] ?: 0
    fun bestTimeOf(levelId: String): Int = bestTimeMap[levelId] ?: 0
    fun bestMovesOf(levelId: String): Int = bestMovesMap[levelId] ?: 0

    /** 通关时玩家实际摆放的七块板（旧记录或未保存时返回 null，由调用方回退到参考解）。 */
    fun placementsOf(levelId: String): List<PiecePlacement>? = piecesMap[levelId]

    val totalStars: Int get() = starsMap.values.sum()
    val totalCompleted: Int get() = starsMap.size

    fun chapterCompleted(levels: List<Level>): Int = levels.count { starsOf(it.id) > 0 }
    fun chapterStars(levels: List<Level>): Int = levels.sumOf { starsOf(it.id) }

    /** 章节内线性解锁：第一章始终可玩，其余关卡完成上一关后解锁。 */
    fun isUnlocked(level: Level, siblings: List<Level>): Boolean {
        if (level.chapterIndex <= 1) return true
        val prev = siblings.getOrNull(level.chapterIndex - 2) ?: return true
        return starsOf(prev.id) > 0
    }

    /** 当前推荐继续的关卡：按章节顺序找第一个未完成的关卡。 */
    fun nextLevel(book: LevelBook): Level {
        for (chapter in book.chapters) {
            val siblings = book.levelsOf(chapter.id)
            for (level in siblings) {
                if (starsOf(level.id) <= 0 && isUnlocked(level, siblings)) return level
            }
        }
        return book.levels.first()
    }

    /**
     * 记录通关成绩；首次通关时按星级奖励提示次数并返回本次奖励（重复通关返回 0）。
     * pieces 为玩家通关时画布上的实际摆放，用于「已拼」列表展示玩家的拼接方案。
     */
    fun recordLevel(
        levelId: String,
        stars: Int,
        timeSec: Int,
        moves: Int,
        pieces: List<PiecePlacement> = emptyList(),
    ): Int {
        val oldStars = starsOf(levelId)
        val oldTime = bestTimeOf(levelId)
        val oldMoves = bestMovesOf(levelId)
        val newStars = maxOf(oldStars, stars)
        val newTime = if (oldTime <= 0) timeSec else minOf(oldTime, timeSec)
        val newMoves = if (oldMoves <= 0) moves else minOf(oldMoves, moves)
        starsMap[levelId] = newStars
        bestTimeMap[levelId] = newTime
        bestMovesMap[levelId] = newMoves
        if (pieces.size == 7) piecesMap[levelId] = pieces
        val reward = hintReward(wasCleared = oldStars > 0, stars = newStars)
        if (reward > 0) hints = (hints + reward).coerceAtMost(MAX_HINTS)
        persist()
        return reward
    }

    /** 消耗一次提示；次数不足返回 false。 */
    fun consumeHint(): Boolean {
        if (hints <= 0) return false
        hints -= 1
        prefs.edit().putInt("hints", hints).apply()
        return true
    }

    fun addHints(count: Int) {
        if (count <= 0) return
        hints = (hints + count).coerceAtMost(MAX_HINTS)
        prefs.edit().putInt("hints", hints).apply()
    }

    fun recordChallenge(totalTimeSec: Int) {
        challengeRuns += 1
        if (challengeBest <= 0 || totalTimeSec < challengeBest) {
            challengeBest = totalTimeSec
        }
        prefs.edit()
            .putInt("challenge_best", challengeBest)
            .putInt("challenge_runs", challengeRuns)
            .apply()
    }

    fun setSound(on: Boolean) {
        soundOn = on
        prefs.edit().putBoolean("sound_on", on).apply()
    }

    fun setHaptic(on: Boolean) {
        hapticOn = on
        prefs.edit().putBoolean("haptic_on", on).apply()
    }

    fun updateLang(next: AppLang) {
        if (next == lang) return
        lang = next
        prefs.edit().putString("lang", next.code).apply()
    }

    fun markGuideSeen() {
        if (guideSeen) return
        guideSeen = true
        prefs.edit().putBoolean("guide_seen", true).apply()
    }

    fun resetProgress() {
        starsMap.clear()
        bestTimeMap.clear()
        bestMovesMap.clear()
        piecesMap.clear()
        challengeBest = 0
        challengeRuns = 0
        hints = DEFAULT_HINTS
        prefs.edit()
            .remove("records")
            .remove("challenge_best")
            .remove("challenge_runs")
            .remove("hints")
            .apply()
    }

    private fun persist() {
        try {
            val root = JSONObject()
            for ((id, stars) in starsMap) {
                val o = JSONObject()
                    .put("s", stars)
                    .put("t", bestTimeMap[id] ?: 0)
                    .put("m", bestMovesMap[id] ?: 0)
                piecesMap[id]?.let { o.put("p", encodePieces(it)) }
                root.put(id, o)
            }
            prefs.edit()
                .putString("records", root.toString())
                .putInt("hints", hints)
                .apply()
        } catch (_: Exception) {
            // 忽略写入失败
        }
    }

    companion object {
        const val DEFAULT_HINTS = 3
        const val MAX_HINTS = 9

        /** 首次通关奖励的提示次数：3 星 +2，其余 +1；已通关（重复挑战）不奖励。 */
        fun hintReward(wasCleared: Boolean, stars: Int): Int {
            if (wasCleared) return 0
            return if (stars >= 3) 2 else 1
        }

        internal fun encodePieces(list: List<PiecePlacement>): String {
            val arr = JSONArray()
            for (p in list) {
                arr.put(
                    JSONArray()
                        .put(p.id.key)
                        .put(p.type.key)
                        .put(p.x)
                        .put(p.y)
                        .put(p.rotation)
                        .put(if (p.flipped) 1 else 0)
                )
            }
            return arr.toString()
        }

        internal fun decodePieces(raw: String?): List<PiecePlacement> {
            if (raw.isNullOrEmpty()) return emptyList()
            return try {
                val arr = JSONArray(raw)
                val out = ArrayList<PiecePlacement>(arr.length())
                for (i in 0 until arr.length()) {
                    val a = arr.getJSONArray(i)
                    out.add(
                        PiecePlacement(
                            id = PieceId.fromKey(a.getString(0)),
                            type = PieceType.fromKey(a.getString(1)),
                            x = a.getDouble(2),
                            y = a.getDouble(3),
                            rotation = a.getDouble(4),
                            flipped = a.getInt(5) != 0,
                        )
                    )
                }
                out
            } catch (_: Exception) {
                emptyList()
            }
        }
    }
}
