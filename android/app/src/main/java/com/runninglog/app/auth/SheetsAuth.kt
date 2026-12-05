package com.runninglog.app.auth

import android.app.PendingIntent
import android.content.Context
import com.google.android.gms.auth.GoogleAuthUtil
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.io.IOException

/** Thrown when Google needs the user to pick an account or approve access; launch [intent] to continue. */
class ConsentRequired(val intent: PendingIntent) : Exception("Google needs you to approve access.")

/**
 * Access tokens for the user's own Google account, scoped to Sheets. Play services caches and refreshes
 * them, so asking before every request is cheap and only shows UI the first time (or after revoking).
 */
class SheetsAuth(private val context: Context) {
    private val request = AuthorizationRequest.builder()
        .setRequestedScopes(listOf(Scope("https://www.googleapis.com/auth/spreadsheets")))
        .build()

    suspend fun token(): String {
        val result = try {
            Identity.getAuthorizationClient(context).authorize(request).await()
        } catch (e: ApiException) {
            // No connection: report it like any other network failure, so callers fall back to offline mode.
            if (e.statusCode == CommonStatusCodes.NETWORK_ERROR) throw IOException("No connection", e)
            throw e
        }
        if (result.hasResolution()) throw ConsentRequired(result.pendingIntent!!)
        return result.accessToken ?: error("Google returned no access token.")
    }

    /** Drops a token Google rejected, so the next [token] call fetches a fresh one. */
    suspend fun invalidate(token: String) = withContext(Dispatchers.IO) {
        GoogleAuthUtil.clearToken(context, token)
    }
}
