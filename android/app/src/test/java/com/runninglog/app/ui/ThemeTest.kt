package com.runninglog.app.ui

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalTime

class ThemeTest {
    @Test
    fun darkFromFivePmUntilSevenAm() {
        assertFalse(isEvening(LocalTime.of(16, 59)))
        assertTrue(isEvening(LocalTime.of(17, 0)))
        assertTrue(isEvening(LocalTime.of(23, 30)))
        assertTrue(isEvening(LocalTime.of(6, 59)))
        assertFalse(isEvening(LocalTime.of(7, 0)))
    }
}
