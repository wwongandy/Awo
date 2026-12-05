package com.runninglog.app.data

// Port of desktop/src/lib/intensity.ts. Keep the two in step.

private fun hsl(hex: String): Triple<Double, Double, Double> {
    val h = hex.removePrefix("#")
    val r = h.substring(0, 2).toInt(16) / 255.0
    val g = h.substring(2, 4).toInt(16) / 255.0
    val b = h.substring(4, 6).toInt(16) / 255.0
    val max = maxOf(r, g, b)
    val min = minOf(r, g, b)
    val l = (max + min) / 2
    val d = max - min
    if (d < 0.04) return Triple(0.0, 0.0, l)
    val raw = when (max) {
        r -> ((g - b) / d) % 6
        g -> (b - r) / d + 2
        else -> (r - g) / d + 4
    }
    return Triple((raw * 60 + 360) % 360, d, l)
}

/** Reads intensity from the cell's fill by hue, since the existing shades in the sheet vary. */
fun intensityOf(color: String?): Intensity? {
    if (color == null) return null
    val c = color.lowercase()
    if (c == "#ffffff") return null
    val (h, s, l) = hsl(c)
    return when {
        s == 0.0 -> Intensity.REST
        h >= 75 && h < 170 -> if (l >= 0.85) Intensity.EASIEST else Intensity.EASY
        h >= 30 && h < 75 -> Intensity.MODERATE
        h < 30 || h >= 300 -> Intensity.HARD
        else -> Intensity.REST
    }
}

/** Keep the user's exact shade when the intensity is unchanged, otherwise use the canonical one. */
fun colorFor(intensity: Intensity, existing: String?): String =
    if (existing != null && intensityOf(existing) == intensity) existing else intensity.sheet
