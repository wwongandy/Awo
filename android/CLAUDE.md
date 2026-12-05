# Awo Android

Kotlin + Compose. Build and test from `android/`: `./gradlew test assembleDebug` with
`JAVA_HOME=~/Library/Java/JavaVirtualMachines/jbr-21.0.11/Contents/Home` (Android Studio's own bundled JBR
is Java 25, which Gradle 8.11 can't run on). Install on the user's phone (paired over wireless adb) with
`~/Library/Android/sdk/platform-tools/adb install -r app/build/outputs/apk/debug/app-debug.apk`.

- It authenticates as the user (OAuth Android client matched on package `com.runninglog.app` + the debug
  key's SHA-1), not the service account. Don't rename the package: sign-in would break.
- Every save goes through the outbox (`data/Pending.kt`, synced by `data/Sync.kt` and a WorkManager
  `SyncWorker`); the UI shows `UiState.view`, the sheet with unsynced edits applied. Don't add a write path
  that bypasses it. `data/Cache.kt` keeps the last copy of each viewed build for offline use.
- You can't test offline over wireless adb (turning the network off drops adb), so test offline by hand on
  the phone.
- Theme colours live in `ui/Theme.kt` (`Palette` / `LocalPalette`); screens shouldn't hard-code colours.
