package com.runninglog.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.runninglog.app.data.Build
import com.runninglog.app.data.DAYS
import com.runninglog.app.data.DayStatus
import com.runninglog.app.data.Intensity
import com.runninglog.app.data.PendingEdit
import com.runninglog.app.data.dayStatus
import com.runninglog.app.data.intensityOf

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun DayScreen(
    state: UiState,
    build: Build,
    col: Int,
    snackbar: SnackbarHostState,
    onBack: () -> Unit,
    pending: PendingEdit?,
    onSave: (text: String, intensity: Intensity?, note: String) -> Unit,
    onDiscard: (PendingEdit) -> Unit,
) {
    val p = LocalPalette.current
    val cell = build.week(state.row).days[col - 1]
    // Starts from your unsynced version when there is one ([build] already has pending edits applied).
    var text by rememberSaveable(state.row, col) { mutableStateOf(cell.text) }
    var note by rememberSaveable(state.row, col) { mutableStateOf(cell.note.orEmpty()) }
    var intensity by rememberSaveable(state.row, col) { mutableStateOf(intensityOf(cell.color)) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("${DAYS[col - 1]} · Week ${state.row - 1}") },
                navigationIcon = {
                    IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Back") }
                },
            )
        },
        snackbarHost = { SnackbarHost(snackbar) },
    ) { padding ->
        Column(
            Modifier
                .padding(padding)
                .fillMaxSize()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            pending?.let { edit ->
                Column(
                    Modifier
                        .fillMaxWidth()
                        .background(if (edit.conflict) p.alert.copy(alpha = 0.12f) else MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(8.dp))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    if (edit.conflict) {
                        Text("This day changed in the sheet before your edit could sync.", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                        edit.problem?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                        edit.sheetText?.let {
                            Text("The sheet now says:", style = MaterialTheme.typography.bodySmall, color = p.muted)
                            Text(it.ifBlank { "(empty)" }, style = MaterialTheme.typography.bodySmall)
                        }
                        Text("Save to keep your version below, or use the sheet's.", style = MaterialTheme.typography.bodySmall, color = p.muted)
                    } else {
                        Text("Saved on this phone, not synced to the sheet yet.", style = MaterialTheme.typography.bodyMedium)
                    }
                    TextButton(onClick = { onDiscard(edit) }, contentPadding = PaddingValues(0.dp)) {
                        Text(if (edit.conflict) "Use the sheet's version" else "Discard my change")
                    }
                }
            }

            OutlinedTextField(
                value = text,
                onValueChange = { text = it },
                label = { Text("Activity") },
                minLines = 4,
                modifier = Modifier.fillMaxWidth(),
            )

            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("How did it feel?", style = MaterialTheme.typography.labelLarge)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = intensity == null, onClick = { intensity = null }, label = { Text("Planned (no colour)") })
                    Intensity.entries.forEach { i ->
                        FilterChip(
                            selected = intensity == i,
                            onClick = { intensity = i },
                            label = { Text(i.label) },
                            leadingIcon = { Box(Modifier.size(12.dp).background(hexColor(i.chart), CircleShape)) },
                        )
                    }
                }
                if (intensity == null && dayStatus(cell) == DayStatus.LOGGED) {
                    Text(
                        "Saving with no colour marks the day as planned again.",
                        style = MaterialTheme.typography.bodySmall,
                        color = p.muted,
                    )
                }
            }

            OutlinedTextField(
                value = note,
                onValueChange = { note = it },
                label = { Text("Comment") },
                placeholder = { Text("How it went, splits, niggles, weather…") },
                minLines = 2,
                modifier = Modifier.fillMaxWidth(),
            )

            Button(onClick = { onSave(text, intensity, note) }, modifier = Modifier.fillMaxWidth()) {
                Text(if (pending?.conflict == true) "Save mine" else "Save")
            }
        }
    }
}
