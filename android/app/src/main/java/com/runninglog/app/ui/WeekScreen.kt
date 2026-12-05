package com.runninglog.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.runninglog.app.data.Build
import com.runninglog.app.data.Cell
import com.runninglog.app.data.PendingEdit
import com.runninglog.app.data.DAYS
import com.runninglog.app.data.DayStatus
import com.runninglog.app.data.actualText
import com.runninglog.app.data.dayStatus
import com.runninglog.app.data.intensityOf
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.abs

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WeekScreen(
    state: UiState,
    build: Build,
    snackbar: SnackbarHostState,
    onMove: (Int) -> Unit,
    onToday: () -> Unit,
    onBuild: (String) -> Unit,
    onRefresh: () -> Unit,
    onOpen: (Int) -> Unit,
    onSettings: () -> Unit,
) {
    val week = build.week(state.row)
    val isCurrent = state.row == state.currentRow
    val today = remember { LocalDate.now().dayOfWeek.value - 1 }
    val lastRow = (build.weeks.lastOrNull()?.row ?: 1) + 1
    val logged = week.days.count { dayStatus(it) == DayStatus.LOGGED }
    val unsynced = state.pending.count { !it.conflict }
    val conflicts = state.pending.count { it.conflict }
    val syncLine = listOfNotNull(
        if (state.offline) "Offline" + (state.loadedAt?.let { " · copy from ${timeOf(it)}" } ?: "") else null,
        if (unsynced > 0) "$unsynced ${if (unsynced == 1) "change" else "changes"} waiting to sync" else null,
        if (conflicts > 0) "$conflicts need${if (conflicts == 1) "s" else ""} your attention" else null,
    ).joinToString(" · ")
    val move by rememberUpdatedState(onMove)
    val p = LocalPalette.current

    Scaffold(
        topBar = {
            TopAppBar(
                title = { BuildSwitcher(state.builds.map { it.title }, build.title, onBuild) },
                actions = {
                    if (!isCurrent) TextButton(onClick = onToday) { Text("This week") }
                    IconButton(onClick = onRefresh) { Icon(Icons.Default.Refresh, "Reload") }
                    IconButton(onClick = onSettings) { Icon(Icons.Default.Settings, "Settings") }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        PullToRefreshBox(isRefreshing = state.loading, onRefresh = onRefresh, modifier = Modifier.padding(padding).fillMaxSize()) {
            LazyColumn(
                Modifier
                    .fillMaxSize()
                    // Swipe sideways to change week.
                    .pointerInput(Unit) {
                        var dx = 0f
                        detectHorizontalDragGestures(
                            onDragStart = { dx = 0f },
                            onDragEnd = { if (abs(dx) > 120f) move(if (dx < 0) 1 else -1) },
                        ) { _, amount -> dx += amount }
                    },
            ) {
                item {
                    Row(
                        Modifier.padding(start = 20.dp, end = 8.dp, top = 8.dp, bottom = 16.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                ("Week ${state.row - 1}" + if (isCurrent) " · This week" else "").uppercase(),
                                style = MaterialTheme.typography.labelMedium,
                                letterSpacing = 1.sp,
                                color = p.muted,
                            )
                            Text(
                                week.label.text.lineSequence().firstOrNull().orEmpty().ifBlank { "Untitled week" },
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.SemiBold,
                            )
                            Text("$logged of 7 days logged", style = MaterialTheme.typography.bodySmall, color = p.muted)
                            if (syncLine.isNotEmpty()) {
                                Text(
                                    syncLine,
                                    style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Medium,
                                    color = if (conflicts > 0) p.alert else p.muted,
                                )
                            }
                        }
                        IconButton(onClick = { onMove(-1) }, enabled = state.row > 2) {
                            Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, "Previous week")
                        }
                        IconButton(onClick = { onMove(1) }, enabled = state.row < lastRow) {
                            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, "Next week")
                        }
                    }
                    HorizontalDivider(color = p.hairline)
                }
                items(7) { i ->
                    DayRow(
                        i,
                        week.days[i],
                        today = isCurrent && today == i,
                        pending = state.pendingFor(state.row, i + 1),
                        onClick = { onOpen(i + 1) },
                    )
                    HorizontalDivider(color = p.hairline)
                }
            }
        }
    }
}

@Composable
private fun BuildSwitcher(titles: List<String>, selected: String, onSelect: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier
                .clickable(onClickLabel = "Change build") { open = true }
                .padding(vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(selected, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            Icon(Icons.Default.ArrowDropDown, null)
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            titles.forEach { title ->
                DropdownMenuItem(
                    text = { Text(title, fontWeight = if (title == selected) FontWeight.SemiBold else FontWeight.Normal) },
                    onClick = {
                        open = false
                        onSelect(title)
                    },
                )
            }
        }
    }
}

/** One day as a full-width row; a logged day is filled edge to edge with its intensity colour. */
@Composable
private fun DayRow(index: Int, cell: Cell, today: Boolean, pending: PendingEdit?, onClick: () -> Unit) {
    val status = dayStatus(cell)
    val intensity = if (status == DayStatus.LOGGED) intensityOf(cell.color) else null
    val p = LocalPalette.current
    // Text on a filled row: always dark on the pale sheet tints, light on the dimmed night fills.
    val onFill = p.ink
    Box(
        Modifier
            .fillMaxWidth()
            .background(if (intensity != null) p.dayFill(cell.color!!, intensity) else p.surface)
            .clickable(onClick = onClick),
    ) {
        // A list item's height is unbounded, so size the today bar from the row with matchParentSize.
        if (today) Box(Modifier.matchParentSize()) { Box(Modifier.width(4.dp).fillMaxHeight().background(p.ink)) }
        Row(
            Modifier.heightIn(min = 72.dp).padding(horizontal = 20.dp, vertical = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Column(Modifier.width(64.dp)) {
                Text(DAYS[index].take(3), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold, color = onFill)
                Text(
                    when {
                        intensity != null -> intensity.label
                        today -> "Today"
                        status == DayStatus.PLANNED -> "Planned"
                        else -> ""
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = if (intensity != null) onFill.copy(alpha = 0.6f) else p.muted,
                )
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    actualText(cell.text).ifBlank { "Nothing planned" },
                    style = MaterialTheme.typography.bodyLarge,
                    color = when {
                        cell.text.isBlank() -> p.muted
                        intensity != null -> onFill
                        else -> p.planned
                    },
                    maxLines = 4,
                    overflow = TextOverflow.Ellipsis,
                )
                cell.note?.let { note ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            Modifier
                                .padding(top = 2.dp)
                                .width(3.dp)
                                .height(16.dp)
                                .background(NoteAmber, RoundedCornerShape(2.dp)),
                        )
                        Text(
                            note,
                            style = MaterialTheme.typography.bodySmall,
                            color = if (intensity != null) onFill.copy(alpha = 0.7f) else p.muted,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
                pending?.let {
                    Text(
                        if (it.conflict) "Sync conflict — tap to choose" else "Not synced yet",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Medium,
                        color = if (it.conflict) p.alert else if (intensity != null) onFill.copy(alpha = 0.6f) else p.muted,
                    )
                }
            }
        }
    }
}

/** "14:32" today, "Thu 14:32" on another day. */
private fun timeOf(epochMillis: Long): String {
    val t = Instant.ofEpochMilli(epochMillis).atZone(ZoneId.systemDefault())
    val pattern = if (t.toLocalDate() == LocalDate.now()) "HH:mm" else "EEE HH:mm"
    return t.format(DateTimeFormatter.ofPattern(pattern))
}
