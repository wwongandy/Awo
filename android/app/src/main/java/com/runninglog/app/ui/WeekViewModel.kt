package com.runninglog.app.ui

import android.app.Application
import android.app.PendingIntent
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.runninglog.app.auth.ConsentRequired
import com.runninglog.app.data.Build
import com.runninglog.app.data.BuildCache
import com.runninglog.app.data.BuildInfo
import com.runninglog.app.data.Intensity
import com.runninglog.app.data.PendingEdit
import com.runninglog.app.data.Sync
import com.runninglog.app.data.currentWeekRow
import com.runninglog.app.data.withPending
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.io.IOException

data class UiState(
    val loading: Boolean = true,
    /** Every build in the sheet, newest first, for the switcher. */
    val builds: List<BuildInfo> = emptyList(),
    /** The build as last read from the sheet (or the offline copy), without unsynced edits. */
    val build: Build? = null,
    /** Edits saved on the phone that haven't reached the sheet yet. */
    val pending: List<PendingEdit> = emptyList(),
    /** True when showing the offline copy because the sheet couldn't be reached. */
    val offline: Boolean = false,
    /** When the copy on screen was read from the sheet (epoch millis). */
    val loadedAt: Long? = null,
    /** The row of the week on screen. */
    val row: Int = 2,
    /** The row of the week being lived, for the "this week" and "today" marks. */
    val currentRow: Int = 2,
    val error: String? = null,
    /** Set when Google needs the user to choose an account or approve access. */
    val consent: PendingIntent? = null,
    val saving: Boolean = false,
    /** One-off message for the snackbar. */
    val message: String? = null,
) {
    /** What to show: the sheet with unsynced edits applied. */
    val view: Build? get() = build?.withPending(pending)

    fun pendingFor(row: Int, col: Int) = build?.let { b -> pending.find { it.isFor(b.title, row, col) } }
}

class WeekViewModel(app: Application) : AndroidViewModel(app) {
    private val sync = Sync.get(app)
    private val api = sync.api
    private val cache = BuildCache(File(app.filesDir, "cache.json"))
    /** The last viewed build, and the last viewed week of each build, so the app reopens where you left it. */
    private val prefs = app.getSharedPreferences("view", Context.MODE_PRIVATE)
    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state

    init {
        viewModelScope.launch {
            var ids = emptySet<String>()
            sync.pending.edits.collect { list ->
                _state.update { it.copy(pending = list) }
                // An edit synced in the background: re-read the sheet so the screen shows the written cell.
                val now = list.map { it.id }.toSet()
                if ((ids - now).isNotEmpty() && !_state.value.loading) load()
                ids = now
            }
        }
        load()
    }

    /** Reloads the build on screen, or the last viewed one on first load (the newest if it's gone). */
    fun load(title: String? = _state.value.build?.title ?: prefs.getString("build", null)) {
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                // Push offline edits first so the fresh copy includes them. Offline is fine here: the load
                // below falls back to the saved copy.
                runCatching { sync.sync() }.exceptionOrNull()?.let { if (it is ConsentRequired) throw it }
                val builds = api.listBuilds()
                val info = builds.find { it.title == title } ?: builds.firstOrNull() ?: error("The spreadsheet has no sheets.")
                val build = api.loadBuild(info)
                cache.save(builds, build)
                show(builds, build, offline = false, loadedAt = System.currentTimeMillis())
            } catch (e: IOException) {
                val cached = cache.load(title) ?: cache.load(null)
                when {
                    cached != null && (title == null || cached.build.title == title || _state.value.build == null) ->
                        show(cached.builds, cached.build, offline = true, loadedAt = cached.savedAt)
                    _state.value.build != null ->
                        _state.update { it.copy(offline = true, message = "You're offline, and “$title” isn't saved on this phone yet.") }
                    else -> _state.update { it.copy(error = "You're offline, and nothing from the sheet is saved on this phone yet.") }
                }
            } catch (e: ConsentRequired) {
                _state.update { it.copy(consent = e.intent) }
            } catch (e: Exception) {
                _state.update { it.copy(error = e.message ?: e.toString()) }
            } finally {
                _state.update { it.copy(loading = false) }
                if (sync.pending.next() != null) sync.schedule()
            }
        }
    }

    private fun show(builds: List<BuildInfo>, build: Build, offline: Boolean, loadedAt: Long) {
        val current = currentWeekRow(build.withPending(sync.pending.edits.value).weeks)
        val switched = _state.value.build?.title != build.title
        val last = (build.weeks.lastOrNull()?.row ?: 1) + 1
        val row = if (switched) prefs.getInt(rowKey(build.title), current).coerceIn(2, last) else _state.value.row
        _state.update {
            it.copy(builds = builds, build = build, currentRow = current, row = row, consent = null, offline = offline, loadedAt = loadedAt)
        }
        saveView(build.title, row)
    }

    fun selectBuild(title: String) {
        if (title != _state.value.build?.title) load(title)
    }

    fun onConsentFinished(approved: Boolean) {
        if (approved) load() else _state.update { it.copy(error = "Access to the sheet wasn't approved.", consent = null) }
    }

    fun moveWeek(delta: Int) {
        val build = _state.value.view ?: return
        val row = (_state.value.row + delta).coerceIn(2, (build.weeks.lastOrNull()?.row ?: 1) + 1)
        _state.update { it.copy(row = row) }
        saveView(build.title, row)
    }

    /** Back to the week being lived, since the app reopens on the last viewed week. */
    fun goToCurrentWeek() = moveWeek(_state.value.currentRow - _state.value.row)

    fun messageShown() = _state.update { it.copy(message = null) }

    /**
     * Saves to the phone first, then tries the sheet. Offline, the edit waits in the outbox and Android
     * syncs it once there's a connection — even if the app is closed.
     */
    fun save(row: Int, col: Int, text: String, intensity: Intensity?, note: String) {
        val build = _state.value.build ?: return
        val earlier = sync.pending.find(build.title, row, col)
        val sheetText = build.week(row).let { if (col == 0) it.label else it.days[col - 1] }.text
        val expected = when {
            earlier == null -> sheetText
            // Saving over a conflict means "keep mine": overwrite what the sheet says now.
            earlier.conflict -> earlier.sheetText ?: earlier.expectedText
            else -> earlier.expectedText
        }
        val edit = PendingEdit(build = build.title, row = row, col = col, text = text, intensity = intensity, note = note, expectedText = expected)
        sync.pending.put(edit)
        pushNow(edit)
    }

    /** Drops an unsynced edit, going back to what the sheet says. */
    fun discard(edit: PendingEdit) {
        sync.pending.discard(edit.id)
        _state.update { it.copy(message = "Change discarded") }
    }

    private fun pushNow(edit: PendingEdit) {
        _state.update { it.copy(saving = true) }
        viewModelScope.launch {
            try {
                sync.sync()
                val after = sync.pending.edits.value.find { it.id == edit.id }
                _state.update {
                    it.copy(message = if (after?.conflict == true) "Changed in the sheet meanwhile — open the day to choose which to keep." else "Saved")
                }
            } catch (e: IOException) {
                sync.schedule()
                _state.update { it.copy(offline = true, message = "Saved on your phone. It'll sync when you're back online.") }
            } catch (e: ConsentRequired) {
                _state.update { it.copy(consent = e.intent) }
            } catch (e: Exception) {
                sync.schedule()
                _state.update { it.copy(message = "Saved on your phone; the sheet said: ${e.message}. Retrying later.") }
            } finally {
                _state.update { it.copy(saving = false) }
            }
        }
    }

    private fun rowKey(title: String) = "row:$title"
    private fun saveView(title: String, row: Int) =
        prefs.edit().putString("build", title).putInt(rowKey(title), row).apply()
}
