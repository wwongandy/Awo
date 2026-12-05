package com.runninglog.app.data

val DAYS = listOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")

data class Cell(
    val text: String = "",
    /** Background colour as #rrggbb, or null when the cell has no fill. */
    val color: String? = null,
    /** The cell's note in Google Sheets, shown in the web app as a comment. */
    val note: String? = null,
)

data class Week(
    /** 1-based spreadsheet row. Week number in the build is row - 1. */
    val row: Int,
    val label: Cell,
    /** Monday..Sunday, columns B..H. */
    val days: List<Cell>,
)

/** A build's tab, before its cells are loaded. */
data class BuildInfo(val title: String, val sheetId: Int, val rowCount: Int)

data class Build(
    val title: String,
    val sheetId: Int,
    val rowCount: Int,
    val weeks: List<Week>,
) {
    val info get() = BuildInfo(title, sheetId, rowCount)

    fun week(row: Int): Week = weeks.find { it.row == row } ?: Week(row, Cell(), List(7) { Cell() })
}

/** Same labels and colours as INTENSITY in desktop/src/lib/intensity.ts. */
enum class Intensity(val label: String, val sheet: String, val chart: String) {
    EASIEST("Easiest", "#d9ead3", "#7cb562"),
    EASY("Easy", "#b6d7a8", "#3d7a2c"),
    MODERATE("Moderate", "#ffe599", "#d19a00"),
    HARD("Hard", "#e6b8af", "#c4422b"),
    REST("Rest / other", "#efefef", "#a3a3a3"),
}
