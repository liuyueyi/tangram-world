package app.tangram.world.data

import android.content.Context
import androidx.compose.runtime.mutableStateListOf
import org.json.JSONArray
import org.json.JSONObject

/** 玩家自由创作的作品（剪影）：本地持久化，支持保存 / 删除 / 记录挑战次数。 */
class WorkStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("tangram_works", Context.MODE_PRIVATE)
    val works = mutableStateListOf<Work>()

    init {
        works.addAll(parse(prefs.getString("works", null)))
    }

    fun nextIndex(): Int = (works.maxOfOrNull { it.index } ?: 0) + 1

    fun add(work: Work) {
        works.add(0, work)
        persist()
    }

    fun remove(id: String) {
        if (works.removeAll { it.id == id }) persist()
    }

    fun incrementPlays(id: String) {
        val idx = works.indexOfFirst { it.id == id }
        if (idx < 0) return
        works[idx] = works[idx].copy(plays = works[idx].plays + 1)
        persist()
    }

    fun byId(id: String): Work? = works.firstOrNull { it.id == id }

    private fun persist() {
        prefs.edit().putString("works", encode(works)).apply()
    }

    companion object {
        internal fun encode(list: List<Work>): String {
            val arr = JSONArray()
            for (w in list) {
                val ps = JSONArray()
                for (p in w.pieces) {
                    ps.put(
                        JSONArray()
                            .put(p.id.key)
                            .put(p.type.key)
                            .put(p.x)
                            .put(p.y)
                            .put(p.rotation)
                            .put(if (p.flipped) 1 else 0)
                    )
                }
                arr.put(
                    JSONObject()
                        .put("id", w.id)
                        .put("i", w.index)
                        .put("t", w.title)
                        .put("c", w.createdAt)
                        .put("p", w.plays)
                        .put("s", ps)
                )
            }
            return arr.toString()
        }

        internal fun parse(raw: String?): List<Work> {
            if (raw.isNullOrEmpty()) return emptyList()
            val out = ArrayList<Work>()
            try {
                val arr = JSONArray(raw)
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    val ps = o.optJSONArray("s") ?: JSONArray()
                    val pieces = ArrayList<PiecePlacement>(ps.length())
                    for (j in 0 until ps.length()) {
                        val a = ps.getJSONArray(j)
                        pieces.add(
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
                    if (pieces.size == 7) {
                        out.add(
                            Work(
                                id = o.getString("id"),
                                index = o.optInt("i", i + 1),
                                pieces = pieces,
                                createdAt = o.optLong("c", 0L),
                                plays = o.optInt("p", 0),
                                title = o.optString("t", ""),
                            )
                        )
                    }
                }
            } catch (_: Exception) {
                return emptyList()
            }
            return out
        }
    }
}
