# Awo (running log)

Two apps on top of one personal training Google Sheet. The sheet is the source of truth; both apps only
read and write cells in it. See README.md for setup.

- `desktop/`: Next.js 16 web app (dashboard, planning, logging), run always-on in Docker. See
  `desktop/CLAUDE.md`.
- `android/`: Kotlin/Compose phone app (Awo) for viewing and logging a week, with offline sync. See
  `android/CLAUDE.md`.

Never read, print or commit `desktop/service-account.json` or `desktop/.env.local`; they give write access
to the user's live sheet.

## Sheet conventions both apps depend on

- One tab per build, newest first; row 1 is a header, each later row is a week. Column A is the week name,
  B–H are Monday–Sunday (`col` 0 = label, 1..7 = days).
- An uncoloured cell with text is a plan; a coloured cell is logged. Colour is the intensity, read by hue
  (any yellow is moderate, any red is hard, light vs dark green is a lightness cut-off), because the user's
  existing shades vary. Writes use canonical colours, and keep the existing shade when the intensity
  doesn't change.
- A day that went differently is stored as `actual /\n\nplan`.
- A cell's note is its comment.
- Every write checks the cell's text is still what the app loaded, and refuses it otherwise, so edits made
  directly in the sheet are never silently overwritten. Keep that on any new write path.

The Android app ports the desktop's sheet logic to Kotlin: `intensityOf`/`colorFor`
(`desktop/src/lib/intensity.ts` → `android/.../data/Intensity.kt`), `dayStatus`/`currentWeekRow`
(`desktop/src/lib/stats.ts` → `data/Week.kt`), `gridToWeeks` (`desktop/src/lib/store/xlsx.ts` →
`data/Week.kt`) and the Google write path (`desktop/src/lib/store/google.ts` → `data/SheetsApi.kt`).
When you change one side, change the other and its tests too.
