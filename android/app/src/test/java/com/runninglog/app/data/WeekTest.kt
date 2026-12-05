package com.runninglog.app.data

import org.junit.Assert.assertEquals
import org.junit.Test

class WeekTest {
    private val logged = Cell("5 mi easy", "#b6d7a8")
    private val planned = Cell("5 mi easy")
    private val empty = Cell()

    private fun week(row: Int, vararg days: Cell) = Week(row, Cell("Week"), List(7) { days.getOrElse(it) { days.last() } })

    @Test
    fun dayStatusFollowsTheFill() {
        assertEquals(DayStatus.LOGGED, dayStatus(logged))
        assertEquals(DayStatus.PLANNED, dayStatus(planned))
        assertEquals(DayStatus.EMPTY, dayStatus(empty))
        assertEquals(DayStatus.PLANNED, dayStatus(Cell("Rest", "#ffffff")))
    }

    @Test
    fun currentWeekIsTheOneInProgress() {
        val weeks = listOf(week(2, logged), week(3, logged, logged, planned), week(4, planned))
        assertEquals(3, currentWeekRow(weeks))
    }

    @Test
    fun currentWeekIsFirstUnloggedAfterLastLogged() {
        val weeks = listOf(week(2, logged), week(3, empty), week(4, planned))
        assertEquals(3, currentWeekRow(weeks))
    }

    @Test
    fun currentWeekIsNewRowWhenEverythingIsLogged() {
        assertEquals(4, currentWeekRow(listOf(week(2, logged), week(3, logged))))
        assertEquals(2, currentWeekRow(emptyList()))
    }

    @Test
    fun gridStopsAtLastRowWithText() {
        val header = List(8) { Cell("h") }
        val row = listOf(Cell("Week 1")) + List(7) { planned }
        val weeks = gridToWeeks(listOf(header, row, null, listOf(Cell(""), Cell("Race"))))
        assertEquals(listOf(2, 3, 4), weeks.map { it.row })
        assertEquals("Race", weeks[2].days[0].text)
        assertEquals("", weeks[1].label.text)
    }

    @Test
    fun actualTextDropsTheKeptPlan() {
        assertEquals("3 mi easy", actualText("3 mi easy /\n\n5 mi easy"))
        assertEquals("Rest", actualText(" Rest "))
    }
}
