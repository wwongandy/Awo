package com.runninglog.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class PendingTest {
    @get:Rule val tmp = TemporaryFolder()

    private fun edit(text: String, expected: String = "5 mi easy", col: Int = 2) =
        PendingEdit(build = "Winter", row = 3, col = col, text = text, intensity = Intensity.EASY, note = "felt good", expectedText = expected)

    @Test
    fun survivesRestartAndKeepsOneEditPerCell() {
        val file = tmp.newFile("pending.json")
        val store = PendingStore(file)
        store.put(edit("4 mi easy"))
        store.put(edit("6 mi easy"))
        store.put(edit("Rest", col = 3))
        val reopened = PendingStore(file).edits.value
        assertEquals(listOf("6 mi easy", "Rest"), reopened.map { it.text })
        assertEquals(Intensity.EASY, reopened[0].intensity)
        assertEquals("felt good", reopened[0].note)
    }

    @Test
    fun newerEditBuildsOnOneThatSyncedMeanwhile() {
        val store = PendingStore(tmp.newFile("pending.json"))
        val first = edit("4 mi easy")
        store.put(first)
        // Edited again while the first write was in flight: same original expectation.
        store.put(edit("6 mi easy"))
        store.completed(first)
        assertEquals("4 mi easy", store.edits.value.single().expectedText)
    }

    @Test
    fun conflictsWaitForTheUser() {
        val store = PendingStore(tmp.newFile("pending.json"))
        val e = edit("4 mi easy")
        store.put(e)
        store.markConflict(e, "Rest")
        assertNull(store.next())
        assertTrue(store.edits.value.single().conflict)
        assertEquals("Rest", store.edits.value.single().sheetText)
        store.discard(e.id)
        assertTrue(store.edits.value.isEmpty())
    }

    @Test
    fun unsyncedEditsShowOnTopOfTheSheet() {
        val build = Build("Winter", 1, 100, listOf(Week(2, Cell("Week 1"), List(7) { Cell("5 mi easy", "#93c47d") })))
        val shown = build.withPending(listOf(edit("4 mi easy", col = 2).copy(row = 2), edit("Race", col = 7).copy(row = 4, intensity = null, note = "")))
        assertEquals("4 mi easy", shown.week(2).days[1].text)
        assertEquals("#93c47d", shown.week(2).days[1].color) // same intensity keeps the shade
        assertEquals("felt good", shown.week(2).days[1].note)
        assertEquals(listOf(2, 3, 4), shown.weeks.map { it.row })
        assertEquals("Race", shown.week(4).days[6].text)
        assertNull(shown.week(4).days[6].color)
        assertNull(shown.week(4).days[6].note)
    }

    @Test
    fun cacheRoundTripsBuilds() {
        val cache = BuildCache(tmp.newFile("cache.json"))
        val infos = listOf(BuildInfo("Winter", 1, 100), BuildInfo("Spring", 2, 50))
        val build = Build("Winter", 1, 100, listOf(Week(2, Cell("Week 1", "#ffe599"), List(7) { Cell("Rest", null, if (it == 0) "note" else null) })))
        cache.save(infos, build, now = 42)
        val back = cache.load("Winter")!!
        assertEquals(build, back.build)
        assertEquals(infos, back.builds)
        assertEquals(42, back.savedAt)
        assertNull(cache.load("Spring"))
        assertEquals("Winter", cache.load(null)!!.build.title)
    }
}
