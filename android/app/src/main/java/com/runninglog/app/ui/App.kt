package com.runninglog.app.ui

import android.app.Activity
import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel

@Composable
fun RunningLogApp(vm: WeekViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val consent = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) {
        vm.onConsentFinished(it.resultCode == Activity.RESULT_OK)
    }
    // Column (1..7) of the day being edited, in the week on screen.
    var openDay by rememberSaveable { mutableStateOf<Int?>(null) }
    var settingsOpen by rememberSaveable { mutableStateOf(false) }
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("settings", Context.MODE_PRIVATE) }
    var themeMode by remember {
        mutableStateOf(runCatching { ThemeMode.valueOf(prefs.getString("theme", null)!!) }.getOrDefault(ThemeMode.AUTO))
    }
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(state.message) {
        state.message?.let {
            vm.messageShown()
            snackbar.showSnackbar(it)
        }
    }

    RunningLogTheme(themeMode) {
        val build = state.view
        val day = openDay
        when {
            build == null -> Surface(Modifier.fillMaxSize()) {
                Column(
                    Modifier.padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (state.loading) CircularProgressIndicator()
                    state.error?.let {
                        Text(it, style = MaterialTheme.typography.bodyMedium)
                        Button(onClick = { vm.load() }) { Text("Try again") }
                    }
                }
            }
            settingsOpen -> {
                BackHandler { settingsOpen = false }
                SettingsScreen(
                    mode = themeMode,
                    onMode = {
                        themeMode = it
                        prefs.edit().putString("theme", it.name).apply()
                    },
                    onBack = { settingsOpen = false },
                )
            }
            day != null -> {
                BackHandler { openDay = null }
                DayScreen(
                    state = state,
                    build = build,
                    col = day,
                    snackbar = snackbar,
                    onBack = { openDay = null },
                    pending = state.pendingFor(state.row, day),
                    onSave = { text, intensity, note ->
                        // Saved on the phone straight away; syncing carries on in the background.
                        vm.save(state.row, day, text, intensity, note)
                        openDay = null
                    },
                    onDiscard = {
                        vm.discard(it)
                        openDay = null
                    },
                )
            }
            else -> WeekScreen(
                state = state,
                build = build,
                snackbar = snackbar,
                onMove = vm::moveWeek,
                onToday = vm::goToCurrentWeek,
                onBuild = vm::selectBuild,
                onRefresh = { vm.load() },
                onOpen = { openDay = it },
                onSettings = { settingsOpen = true },
            )
        }

        // A dialog rather than a screen, so an unsaved edit survives re-approving access.
        state.consent?.let { intent ->
            AlertDialog(
                onDismissRequest = {},
                title = { Text("Connect your Google account") },
                text = { Text("Awo reads and edits your training sheet with your own Google account.") },
                confirmButton = {
                    TextButton(onClick = { consent.launch(IntentSenderRequest.Builder(intent).build()) }) { Text("Continue") }
                },
            )
        }
    }
}
