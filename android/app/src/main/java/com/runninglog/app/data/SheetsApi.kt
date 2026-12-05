package com.runninglog.app.data

import com.runninglog.app.auth.SheetsAuth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject

class ConflictException(row: Int, val currentText: String) :
    Exception("Week ${row - 1} was changed in the sheet since you loaded it. The latest version is loaded — check it, then save again.")

/** Mirror of GoogleSheetsStore (desktop/src/lib/store/google.ts), reading and writing as the signed-in user. */
class SheetsApi(private val auth: SheetsAuth, private val spreadsheetId: String) {
    private val http = OkHttpClient()
    private val base = "https://sheets.googleapis.com/v4/spreadsheets/$spreadsheetId"
    private val cellFields = "formattedValue,note,effectiveFormat.backgroundColor"

    /** All builds, in tab order: the newest build is the first tab. */
    suspend fun listBuilds(): List<BuildInfo> {
        val props = call(url("") { addQueryParameter("fields", "sheets.properties(sheetId,title,index,gridProperties.rowCount)") })
            .getJSONArray("sheets")
        return (0 until props.length()).map { props.getJSONObject(it).getJSONObject("properties") }
            .sortedBy { it.optInt("index") }
            .map {
                BuildInfo(
                    title = it.getString("title"),
                    sheetId = it.getInt("sheetId"),
                    rowCount = it.optJSONObject("gridProperties")?.optInt("rowCount") ?: 0,
                )
            }
    }

    suspend fun loadBuild(info: BuildInfo): Build {
        val title = info.title
        val data = call(url("") {
            addQueryParameter("includeGridData", "true")
            addQueryParameter("ranges", "${quote(title)}!A1:H")
            addQueryParameter("fields", "sheets(data(rowData(values($cellFields))))")
        })
        val rows = data.getJSONArray("sheets").getJSONObject(0).optJSONArray("data")?.optJSONObject(0)
            ?.optJSONArray("rowData") ?: JSONArray()
        val grid = (0 until rows.length()).map { r ->
            val values = rows.getJSONObject(r).optJSONArray("values")
            List(8) { c -> toCell(values?.optJSONObject(c)) }
        }
        return Build(title = title, sheetId = info.sheetId, rowCount = info.rowCount, weeks = gridToWeeks(grid))
    }

    /**
     * Writes one cell: text, note, and fill (null intensity clears it, so the day counts as planned).
     * Refused with [ConflictException] if the cell's text changed since [expectedText] was loaded.
     */
    suspend fun writeCell(build: BuildInfo, row: Int, col: Int, text: String, intensity: Intensity?, note: String, expectedText: String) {
        if (row > build.rowCount) {
            batchUpdate(JSONObject().put("appendDimension", JSONObject()
                .put("sheetId", build.sheetId).put("dimension", "ROWS").put("length", row - build.rowCount + 20)))
        }
        val a1 = "${quote(build.title)}!${'A' + col}$row"
        val current = call(url("") {
            addQueryParameter("includeGridData", "true")
            addQueryParameter("ranges", a1)
            addQueryParameter("fields", "sheets(data(rowData(values($cellFields))))")
        }).getJSONArray("sheets").getJSONObject(0).optJSONArray("data")?.optJSONObject(0)
            ?.optJSONArray("rowData")?.optJSONObject(0)?.optJSONArray("values")?.optJSONObject(0)
        val existing = toCell(current)
        if (norm(existing.text) != norm(expectedText)) throw ConflictException(row, existing.text)

        val value = JSONObject()
        if (text.isNotEmpty()) value.put("userEnteredValue", JSONObject().put("stringValue", text))
        if (note.isNotBlank()) value.put("note", note.trim())
        if (intensity != null)
            value.put("userEnteredFormat", JSONObject().put("backgroundColor", toColor(colorFor(intensity, existing.color))))
        batchUpdate(JSONObject().put("updateCells", JSONObject()
            .put("range", JSONObject()
                .put("sheetId", build.sheetId)
                .put("startRowIndex", row - 1).put("endRowIndex", row)
                .put("startColumnIndex", col).put("endColumnIndex", col + 1))
            .put("rows", JSONArray().put(JSONObject().put("values", JSONArray().put(value))))
            .put("fields", "userEnteredValue,note,userEnteredFormat.backgroundColor")))
    }

    private suspend fun batchUpdate(request: JSONObject) {
        call(url(":batchUpdate") {}, JSONObject().put("requests", JSONArray().put(request)))
    }

    private fun url(path: String, block: HttpUrl.Builder.() -> Unit): HttpUrl =
        "$base$path".toHttpUrl().newBuilder().apply(block).build()

    private suspend fun call(url: HttpUrl, body: JSONObject? = null, retry: Boolean = true): JSONObject {
        val token = auth.token()
        val (code, text) = withContext(Dispatchers.IO) {
            val req = Request.Builder().url(url).header("Authorization", "Bearer $token")
                .apply { if (body != null) post(body.toString().toRequestBody("application/json".toMediaType())) }
                .build()
            http.newCall(req).execute().use { it.code to it.body?.string().orEmpty() }
        }
        if (code == 401 && retry) {
            auth.invalidate(token)
            return call(url, body, retry = false)
        }
        if (code == 403) throw Exception("Google denied access (403). Is this account allowed to edit the sheet? ${text.take(200)}")
        if (code !in 200..299) throw Exception("Google Sheets API $code: ${text.take(300)}")
        return JSONObject(text)
    }

    private fun quote(title: String) = "'${title.replace("'", "''")}'"
    private fun norm(s: String) = s.replace("\r\n", "\n").trim()

    private fun toCell(v: JSONObject?): Cell {
        if (v == null) return Cell()
        val bg = v.optJSONObject("effectiveFormat")?.optJSONObject("backgroundColor")
        return Cell(
            text = v.optString("formattedValue", ""),
            color = bg?.let(::toHex),
            note = v.optString("note", "").ifBlank { null },
        )
    }

    private fun toHex(c: JSONObject): String? {
        val hex = listOf("red", "green", "blue").joinToString("") {
            "%02x".format(Math.round(c.optDouble(it, 0.0) * 255).toInt())
        }
        return if (hex == "ffffff") null else "#$hex"
    }

    private fun toColor(hex: String): JSONObject {
        val h = hex.removePrefix("#")
        return JSONObject()
            .put("red", h.substring(0, 2).toInt(16) / 255.0)
            .put("green", h.substring(2, 4).toInt(16) / 255.0)
            .put("blue", h.substring(4, 6).toInt(16) / 255.0)
    }
}
