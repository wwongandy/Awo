package com.runninglog.app.data

// Ports of dayStatus/currentWeekRow (desktop/src/lib/stats.ts) and gridToWeeks (desktop/src/lib/store/xlsx.ts).

enum class DayStatus { EMPTY, PLANNED, LOGGED }

/** A cell with a fill has been logged; text without a fill is still a plan. */
fun dayStatus(cell: Cell): DayStatus = when {
    cell.color != null && intensityOf(cell.color) != null -> DayStatus.LOGGED
    cell.text.isNotBlank() -> DayStatus.PLANNED
    else -> DayStatus.EMPTY
}

enum class WeekStatus { EMPTY, PLANNED, IN_PROGRESS, LOGGED }

fun weekStatus(week: Week): WeekStatus {
    val statuses = week.days.map(::dayStatus)
    val logged = statuses.count { it == DayStatus.LOGGED }
    val planned = statuses.count { it == DayStatus.PLANNED }
    return when {
        logged == 0 -> if (planned == 0) WeekStatus.EMPTY else WeekStatus.PLANNED
        planned == 0 -> WeekStatus.LOGGED
        else -> WeekStatus.IN_PROGRESS
    }
}

/** The week being lived: the one in progress, else the first unlogged week after the last logged one. */
fun currentWeekRow(weeks: List<Week>): Int {
    weeks.find { weekStatus(it) == WeekStatus.IN_PROGRESS }?.let { return it.row }
    val lastLogged = weeks.lastOrNull { weekStatus(it) == WeekStatus.LOGGED }
    weeks.find { weekStatus(it) != WeekStatus.LOGGED && (lastLogged == null || it.row > lastLogged.row) }
        ?.let { return it.row }
    return (weeks.lastOrNull()?.row ?: 1) + 1
}

/** Rows 2.. become weeks, up to the last row that has any content (future race markers included). */
fun gridToWeeks(grid: List<List<Cell>?>): List<Week> {
    val last = grid.indices.lastOrNull { i -> i > 0 && grid[i]?.any { it.text.isNotBlank() } == true } ?: 0
    return (1..last).map { i ->
        val r = grid[i].orEmpty()
        Week(row = i + 1, label = r.getOrElse(0) { Cell() }, days = List(7) { d -> r.getOrElse(d + 1) { Cell() } })
    }
}

private val PLAN_SEPARATOR = Regex("""\s+/\s*\n""")

/** What was actually done: the part before "actual /\n\nplan" (see splitPlan in desktop/src/lib/parse.ts). */
fun actualText(text: String): String =
    PLAN_SEPARATOR.find(text)?.let { text.substring(0, it.range.first) }?.trim() ?: text.trim()
