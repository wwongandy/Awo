package com.runninglog.app.ui

import android.app.Activity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import com.runninglog.app.data.Intensity
import kotlinx.coroutines.delay
import java.time.LocalTime

val NoteAmber = Color(0xFFF59E0B)

fun hexColor(hex: String) = Color(android.graphics.Color.parseColor(hex))

/** Colours the screens use directly, on top of the Material scheme. */
data class Palette(
    val dark: Boolean,
    val ink: Color,
    val muted: Color,
    /** Planned (not yet logged) text: a step quieter than ink. */
    val planned: Color,
    val hairline: Color,
    val surface: Color,
    /** Sync conflicts and other things that need the user. */
    val alert: Color,
)

private val LightPalette = Palette(false, Color(0xFF1C1917), Color(0xFF78716C), Color(0xFF57534E), Color(0x14000000), Color.White, Color(0xFFB91C1C))
// Dark mode is a deep navy (slate) rather than pure black.
private val DarkPalette = Palette(true, Color(0xFFF1F5F9), Color(0xFF94A3B8), Color(0xFFCBD5E1), Color(0x1AFFFFFF), Color(0xFF0F172A), Color(0xFFFCA5A5))

val LocalPalette = staticCompositionLocalOf { LightPalette }

/**
 * A logged day's row colour. In light mode it's the sheet's own shade; at night the pale sheet tints would
 * glare, so it's the intensity's chart colour dimmed over the dark background.
 */
fun Palette.dayFill(cellColor: String, intensity: Intensity): Color =
    if (dark) hexColor(intensity.chart).copy(alpha = 0.28f).compositeOver(surface) else hexColor(cellColor)

enum class ThemeMode(val label: String, val detail: String) {
    AUTO("Automatic", "Dark from 5pm to 7am"),
    LIGHT("Light", "Always light"),
    DARK("Dark", "Always dark"),
}

/** Dark from 5pm until 7am. */
fun isEvening(now: LocalTime = LocalTime.now()) = now.hour >= 17 || now.hour < 7

/** Neutral stone palette (matching the web app) instead of Material's default lavender tints. */
private val lightScheme = lightColorScheme(
    primary = LightPalette.ink,
    onPrimary = Color.White,
    secondaryContainer = Color(0xFFE7E5E4),
    onSecondaryContainer = LightPalette.ink,
    background = Color.White,
    onBackground = LightPalette.ink,
    surface = Color.White,
    onSurface = LightPalette.ink,
    surfaceVariant = Color(0xFFF5F5F4),
    onSurfaceVariant = LightPalette.muted,
    surfaceContainer = Color(0xFFF5F5F4),
    surfaceContainerHigh = Color(0xFFF5F5F4),
    surfaceContainerHighest = Color(0xFFF5F5F4),
    outline = Color(0xFFD6D3D1),
    outlineVariant = Color(0xFFE7E5E4),
)

private val darkScheme = darkColorScheme(
    primary = DarkPalette.ink,
    onPrimary = Color(0xFF0F172A),
    secondaryContainer = Color(0xFF334155),
    onSecondaryContainer = DarkPalette.ink,
    background = DarkPalette.surface,
    onBackground = DarkPalette.ink,
    surface = DarkPalette.surface,
    onSurface = DarkPalette.ink,
    surfaceVariant = Color(0xFF1E293B),
    onSurfaceVariant = DarkPalette.muted,
    surfaceContainer = Color(0xFF1E293B),
    surfaceContainerHigh = Color(0xFF1E293B),
    surfaceContainerHighest = Color(0xFF334155),
    outline = Color(0xFF475569),
    outlineVariant = Color(0xFF334155),
)

@Composable
fun RunningLogTheme(mode: ThemeMode, content: @Composable () -> Unit) {
    // Re-checked every minute, so Automatic switches at 5pm while the app is open.
    val evening by produceState(isEvening()) {
        while (true) {
            delay(60_000L - System.currentTimeMillis() % 60_000L)
            value = isEvening()
        }
    }
    val dark = when (mode) {
        ThemeMode.AUTO -> evening
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
    }
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as Activity).window
            WindowCompat.getInsetsController(window, view).apply {
                isAppearanceLightStatusBars = !dark
                isAppearanceLightNavigationBars = !dark
            }
        }
    }
    CompositionLocalProvider(LocalPalette provides if (dark) DarkPalette else LightPalette) {
        MaterialTheme(colorScheme = if (dark) darkScheme else lightScheme, content = content)
    }
}
