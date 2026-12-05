package com.runninglog.app.data

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/** A saved edit that hasn't reached the sheet yet: made offline, or waiting on a conflict decision. */
data class PendingEdit(
    val id: String = UUID.randomUUID().toString(),
    val build: String,
    val row: Int,
    val col: Int,
    val text: String,
    val intensity: Intensity?,
    val note: String,
    /** The cell's text in the sheet when the edit was made; the sync is refused if it has changed since. */
    val expectedText: String,
    /** True when the sheet changed underneath the edit; it waits for the user instead of syncing. */
    val conflict: Boolean = false,
    /** What the sheet says now, for a conflict. */
    val sheetText: String? = null,
    /** Why the edit can't sync, when it isn't a text conflict (e.g. the build was renamed). */
    val problem: String? = null,
) {
    fun sameCell(o: PendingEdit) = build == o.build && row == o.row && col == o.col
    fun isFor(build: String, row: Int, col: Int) = this.build == build && this.row == row && this.col == col
}

/**
 * The outbox: edits waiting to be written to the sheet, kept in a file so they survive the app closing.
 * One edit per cell — saving a cell again replaces its pending edit.
 */
class PendingStore(private val file: File) {
    private val _edits = MutableStateFlow(read())
    val edits: StateFlow<List<PendingEdit>> = _edits

    fun find(build: String, row: Int, col: Int) = _edits.value.find { it.isFor(build, row, col) }

    @Synchronized
    fun put(edit: PendingEdit) = write(_edits.value.filterNot { it.sameCell(edit) } + edit)

    /** Next edit that can be synced without asking the user. */
    fun next(): PendingEdit? = _edits.value.firstOrNull { !it.conflict }

    /** [edit] is in the sheet now. A newer edit to the same cell, made meanwhile, builds on it. */
    @Synchronized
    fun completed(edit: PendingEdit) = write(
        _edits.value.filterNot { it.id == edit.id }.map {
            if (it.sameCell(edit) && it.expectedText == edit.expectedText) it.copy(expectedText = edit.text) else it
        },
    )

    @Synchronized
    fun markConflict(edit: PendingEdit, sheetText: String?, problem: String? = null) = write(
        _edits.value.map { if (it.id == edit.id) it.copy(conflict = true, sheetText = sheetText, problem = problem) else it },
    )

    @Synchronized
    fun discard(id: String) = write(_edits.value.filterNot { it.id == id })

    private fun write(list: List<PendingEdit>) {
        _edits.value = list
        val tmp = File(file.parentFile, file.name + ".tmp")
        tmp.writeText(JSONArray(list.map(::toJson)).toString())
        tmp.renameTo(file)
    }

    private fun read(): List<PendingEdit> = try {
        val a = JSONArray(file.readText())
        (0 until a.length()).map { fromJson(a.getJSONObject(it)) }
    } catch (e: Exception) {
        emptyList()
    }

    private fun toJson(e: PendingEdit) = JSONObject()
        .put("id", e.id).put("build", e.build).put("row", e.row).put("col", e.col)
        .put("text", e.text).put("intensity", e.intensity?.name ?: JSONObject.NULL).put("note", e.note)
        .put("expectedText", e.expectedText).put("conflict", e.conflict)
        .put("sheetText", e.sheetText ?: JSONObject.NULL).put("problem", e.problem ?: JSONObject.NULL)

    private fun fromJson(o: JSONObject) = PendingEdit(
        id = o.getString("id"),
        build = o.getString("build"),
        row = o.getInt("row"),
        col = o.getInt("col"),
        text = o.getString("text"),
        intensity = o.optStringOrNull("intensity")?.let { Intensity.valueOf(it) },
        note = o.getString("note"),
        expectedText = o.getString("expectedText"),
        conflict = o.optBoolean("conflict"),
        sheetText = o.optStringOrNull("sheetText"),
        problem = o.optStringOrNull("problem"),
    )
}

internal fun JSONObject.optStringOrNull(key: String): String? = if (isNull(key)) null else optString(key)

/** The build as it will look once pending edits sync, so the app shows what you saved. */
fun Build.withPending(edits: List<PendingEdit>): Build {
    val mine = edits.filter { it.build == title }
    if (mine.isEmpty()) return this
    val byRow = weeks.associateBy { it.row }.toMutableMap()
    for (e in mine) {
        val week = byRow[e.row] ?: week(e.row)
        val old = if (e.col == 0) week.label else week.days[e.col - 1]
        val cell = Cell(e.text, e.intensity?.let { colorFor(it, old.color) }, e.note.trim().ifBlank { null })
        byRow[e.row] = if (e.col == 0) week.copy(label = cell)
        else week.copy(days = week.days.toMutableList().also { it[e.col - 1] = cell })
    }
    // Fill any gap rows so the weeks stay contiguous, as gridToWeeks makes them.
    val last = byRow.keys.max()
    return copy(weeks = (2..last).map { byRow[it] ?: week(it) })
}
