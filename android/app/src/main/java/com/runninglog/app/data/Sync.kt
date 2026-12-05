package com.runninglog.app.data

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.runninglog.app.BuildConfig
import com.runninglog.app.auth.SheetsAuth
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit

/** Pushes the outbox to the sheet. One per process, so the app and the background worker never race. */
class Sync private constructor(private val context: Context) {
    val api = SheetsApi(SheetsAuth(context), BuildConfig.SPREADSHEET_ID)
    val pending = PendingStore(File(context.filesDir, "pending.json"))
    private val mutex = Mutex()

    /**
     * Writes every pending edit it can. Throws IOException when offline (what's left stays queued);
     * a cell that changed in the sheet is marked as a conflict for the user to resolve.
     */
    suspend fun sync() = mutex.withLock {
        var builds: List<BuildInfo>? = null
        while (true) {
            val e = pending.next() ?: break
            val info = (builds ?: api.listBuilds().also { builds = it }).find { it.title == e.build }
            if (info == null) {
                pending.markConflict(e, null, "The build “${e.build}” isn't in the sheet any more.")
                continue
            }
            try {
                api.writeCell(info, e.row, e.col, e.text, e.intensity, e.note, e.expectedText)
                pending.completed(e)
                if (e.row > info.rowCount) builds = null // the sheet grew; re-read its size
            } catch (c: ConflictException) {
                pending.markConflict(e, c.currentText)
            }
        }
    }

    /** Has Android run [sync] once there's a connection, even if the app is closed by then. */
    fun schedule() {
        val request = OneTimeWorkRequestBuilder<SyncWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork("sync", ExistingWorkPolicy.KEEP, request)
    }

    companion object {
        @Volatile private var instance: Sync? = null
        fun get(context: Context): Sync =
            instance ?: synchronized(this) { instance ?: Sync(context.applicationContext).also { instance = it } }
    }
}

class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = try {
        Sync.get(applicationContext).sync()
        Result.success()
    } catch (e: IOException) {
        Result.retry()
    } catch (e: com.runninglog.app.auth.ConsentRequired) {
        // Needs the app open to re-approve access; it syncs again on the next launch.
        Result.failure()
    } catch (e: Exception) {
        Result.retry()
    }
}
