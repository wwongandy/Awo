package com.runninglog.app.data

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** What was last loaded from the sheet, so the app opens offline. */
data class Cached(val builds: List<BuildInfo>, val build: Build, val savedAt: Long)

/** Keeps the build list and every build viewed, in one file. */
class BuildCache(private val file: File) {
    @Synchronized
    fun save(builds: List<BuildInfo>, build: Build, now: Long = System.currentTimeMillis()) {
        val root = read() ?: JSONObject().put("data", JSONObject())
        root.put("savedAt", now)
        root.put("builds", JSONArray(builds.map { JSONObject().put("title", it.title).put("sheetId", it.sheetId).put("rowCount", it.rowCount) }))
        root.getJSONObject("data").put(build.title, buildToJson(build).put("savedAt", now))
        val tmp = File(file.parentFile, file.name + ".tmp")
        tmp.writeText(root.toString())
        tmp.renameTo(file)
    }

    /** The cached [title], or the first cached build when [title] is null. */
    @Synchronized
    fun load(title: String?): Cached? {
        val root = read() ?: return null
        val list = root.getJSONArray("builds")
        val builds = (0 until list.length()).map {
            val o = list.getJSONObject(it)
            BuildInfo(o.getString("title"), o.getInt("sheetId"), o.getInt("rowCount"))
        }
        val data = root.getJSONObject("data")
        val key = title ?: builds.map { it.title }.firstOrNull { data.has(it) } ?: return null
        if (!data.has(key)) return null
        val b = data.getJSONObject(key)
        return Cached(builds, buildFromJson(b), b.getLong("savedAt"))
    }

    private fun read(): JSONObject? = try {
        JSONObject(file.readText())
    } catch (e: Exception) {
        null
    }

    private fun cellToJson(c: Cell) = JSONObject().put("text", c.text)
        .put("color", c.color ?: JSONObject.NULL).put("note", c.note ?: JSONObject.NULL)

    private fun cellFromJson(o: JSONObject) = Cell(o.getString("text"), o.optStringOrNull("color"), o.optStringOrNull("note"))

    private fun buildToJson(b: Build) = JSONObject()
        .put("title", b.title).put("sheetId", b.sheetId).put("rowCount", b.rowCount)
        .put("weeks", JSONArray(b.weeks.map { w ->
            JSONObject().put("row", w.row).put("label", cellToJson(w.label)).put("days", JSONArray(w.days.map(::cellToJson)))
        }))

    private fun buildFromJson(o: JSONObject): Build {
        val weeks = o.getJSONArray("weeks")
        return Build(
            title = o.getString("title"),
            sheetId = o.getInt("sheetId"),
            rowCount = o.getInt("rowCount"),
            weeks = (0 until weeks.length()).map { i ->
                val w = weeks.getJSONObject(i)
                val days = w.getJSONArray("days")
                Week(w.getInt("row"), cellFromJson(w.getJSONObject("label")), (0 until days.length()).map { cellFromJson(days.getJSONObject(it)) })
            },
        )
    }
}
