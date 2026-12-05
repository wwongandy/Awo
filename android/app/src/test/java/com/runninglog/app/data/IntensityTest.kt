package com.runninglog.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class IntensityTest {
    @Test
    fun readsSheetShadesByHue() {
        assertEquals(Intensity.EASIEST, intensityOf("#d9ead3")) // light green 3
        assertEquals(Intensity.EASY, intensityOf("#b6d7a8")) // light green 2
        assertEquals(Intensity.EASY, intensityOf("#93c47d")) // light green 1
        assertEquals(Intensity.MODERATE, intensityOf("#ffe599"))
        assertEquals(Intensity.MODERATE, intensityOf("#fff2cc"))
        assertEquals(Intensity.HARD, intensityOf("#e6b8af"))
        assertEquals(Intensity.HARD, intensityOf("#ea9999"))
        assertEquals(Intensity.REST, intensityOf("#efefef"))
        assertNull(intensityOf("#ffffff"))
        assertNull(intensityOf(null))
    }

    @Test
    fun keepsExistingShadeOnlyWhenIntensityUnchanged() {
        assertEquals("#93c47d", colorFor(Intensity.EASY, "#93c47d"))
        assertEquals(Intensity.HARD.sheet, colorFor(Intensity.HARD, "#93c47d"))
        assertEquals(Intensity.MODERATE.sheet, colorFor(Intensity.MODERATE, null))
    }
}
