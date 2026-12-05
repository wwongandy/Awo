# Awo

A running log that keeps your training in a Google Sheet you already own, with two apps on top of it:

| Folder | What |
| --- | --- |
| [`desktop/`](desktop) | Next.js web app: dashboard, week planning, logging. Runs locally or always-on in Docker. |
| [`android/`](android) | Phone app: the week at a glance, log a day, works offline. |

See [DEMO.md](DEMO.md) for screenshots of both apps.

The sheet stays the source of truth: both apps only read and write its cells, so you can keep editing it
directly in Google Sheets too.

## The sheet

Start from [`sample/awo-sample.xlsx`](sample/awo-sample.xlsx): in Google Sheets, **File → Import →
Upload**, and choose *Replace spreadsheet* (or create a new one from it). It has two made-up builds that
show every convention below.

- **One tab per build** (a block of weeks aimed at one race), **newest tab first**. The apps treat the first
  tab as the current build.
- **Row 1 is a header**; every row after it is a week. **Column A** is the week's name, **columns B–H** are
  Monday to Sunday.
- **Each cell is free text** describing the day: `5 mi easy`, `45 min easy x-train`,
  `1.5 mi warm-up, 6 x 3 min at 10K effort with 2 min jog, 1.5 mi cooldown`, `Rest`.
- **An uncoloured cell is a plan; a coloured cell is logged.** The colour is how the day felt:

  | Fill | Meaning |
  | --- | --- |
  | light green | easiest |
  | darker green | easy |
  | yellow (any shade) | moderate |
  | red (any shade) | hard |
  | grey | rest / other |

  Colours are read by hue, so any shade of yellow or red works.
- **When a day went differently**, the cell becomes `what you did /` + blank line + `original plan`, so
  plan-vs-actual stays visible. The apps write this for you.
- **A cell's note is its comment** (how it went, splits, niggles…).
- **The week name's colour** is how the week felt overall.
- Rows after the last logged week can hold future plans and race markers.

## Desktop

### Screens

- **Dashboard**: % easy runs, runs ≥ N miles (adjustable), workouts (runs with ≥ 10 min of intervals),
  miles, cross-training, strength days, weekly miles stacked by intensity with still-planned miles dashed,
  and an audit table showing exactly how each cell was read.
- **Plan week**: edit a whole week at once, with snippets taken from your most-used phrases,
  "copy a previous week", a live read of each day (miles, workout, strides), and checks: mileage vs
  the last 3 logged weeks, back-to-back hard days, too many workouts, no rest day.
- **Log**: per day, *done as planned*, *did something different* (optionally keeping the plan in the cell),
  or *skipped*; intensity is pre-selected from the wording for you to confirm, and you can add a comment.
  A week wrap-up shows planned vs actual miles and lets you name and colour the week.
- **Sheet**: the raw grid with its colours; click any cell to edit it. Cells with a comment are marked.

Saves are refused if the cell changed in Google Sheets since the app loaded it, so edits made directly
in the sheet aren't overwritten silently.

### Run it

```bash
cd desktop
cp .env.example .env.local   # then set GOOGLE_SHEET_ID to your sheet's ID
npm install
npm run dev
```

Your sheet's ID is the long part of its URL: `docs.google.com/spreadsheets/d/<ID>/edit`.

With no credentials the app runs in **sandbox mode**: it copies the sheet (through its "anyone with the
link" export, so turn link sharing on for this) into `desktop/.data/workbook.json`, and all edits go
there. Use "Reset from Google Sheet" in the banner to start over.

### Connect to Google Sheets (read + write)

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the
   **Google Sheets API**.
2. Create a **service account** (IAM & Admin → Service accounts), then *Keys → Add key → JSON*.
   Save it as `desktop/service-account.json` (gitignored; never commit it).
3. Open your spreadsheet → **Share** → add the service account's `client_email` as an **Editor**. Link
   sharing can then go back to *Restricted*.
4. In `desktop/.env.local`:

   ```
   GOOGLE_SHEET_ID=<your sheet's ID>
   GOOGLE_SERVICE_ACCOUNT_KEY_FILE=./service-account.json
   ```

   or, for hosts without a filesystem, `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_PRIVATE_KEY` (with `\n`
   for newlines) instead of the key file.
5. Restart `npm run dev`. The badge in the header switches from "Local sandbox" to "Google Sheets".

### Always-on with Docker

```bash
cd desktop
docker compose up -d --build
```

Runs a production build at <http://localhost:4000> (bound to 127.0.0.1 only) with
`restart: unless-stopped`, so it comes back after crashes and whenever Docker starts. For it to survive
a reboot, have Docker start when you log in (Docker Desktop → Settings → General).

- Reads `.env.local` and mounts `./service-account.json` read-only (the compose file expects that file
  to exist; remove the mount to run in sandbox mode).
- Shares `.data/` with `npm run dev`, so both see the same sandbox copy.
- After changing code: `docker compose up -d --build`. Logs: `docker compose logs -f`. Stop for good:
  `docker compose down`.

**Before deploying anywhere public, set `APP_PASSWORD`** (HTTP Basic auth for the whole app). The service
account can edit the sheet, so without a password anyone with the URL could too.

## Android

`android/` is a Kotlin/Compose app: it lists a week Mon–Sun and lets you edit a day's text, intensity and
comment. Switch builds from the title at the top left; it reopens on the build and week you last viewed,
and "This week" jumps back. It talks to the Sheets API directly with your own Google account, so it doesn't
need the desktop app running. Light, dark, or automatic (dark from 5pm to 7am) in Settings.

One-time setup:

1. Install [Android Studio](https://developer.android.com/studio) and open it once to finish the SDK setup.
2. Point the app at your sheet: add `spreadsheetId=<your sheet's ID>` to `~/.gradle/gradle.properties`
   (or pass `-PspreadsheetId=…` when building).
3. In Google Cloud Console (the same project as above, with the Sheets API enabled):
   - **OAuth consent screen**: External, publishing status *Testing*, add your Google account as a test
     user.
   - **Credentials → Create credentials → OAuth client ID → Android**: package name
     `com.runninglog.app`, and the SHA-1 of your debug key:

     ```bash
     keytool -list -v -keystore ~/.android/debug.keystore -storepass android | grep SHA1
     ```

     (`keytool` ships with Android Studio's JDK; the debug key is created the first time Android Studio
     builds something.) Nothing from this goes in the code: Google matches the package name and signature.
4. On the phone: Settings → About phone → tap *Build number* 7 times, then turn on *USB debugging* (or
   *Wireless debugging*) in Developer options.
5. Open `android/` in Android Studio and press Run with the phone selected.

The first launch asks you to pick your Google account and allow access to your spreadsheets; that account
needs edit access to the sheet. While the consent screen is in *Testing*, Google may ask again from time to
time.

**Offline:** the app keeps a copy of every build you've viewed, so it opens without a connection. Saves
always land on the phone first and are pushed to the sheet straight away when online, or by Android in the
background once a connection is back, even if the app is closed. Days with an unsynced change say "Not
synced yet". If the cell was changed in the sheet before your edit synced, it's held as a conflict: open
the day to see what the sheet says, then "Save mine" or "Use the sheet's version".

Saving uses the same rules as the desktop: no colour = planned, a colour = logged (your existing shade is
kept if the intensity doesn't change), the comment is the cell's note, and a save is refused if the cell's
text changed in the sheet since the app loaded it.

## How cells are read

The desktop's stats come from `desktop/src/lib/parse.ts`, which turns free text into activities:

| Cell text | Read as |
| --- | --- |
| `12 mi easy with last 2 mi steady` | run · 12 mi · workout · long run |
| `2 mi warm-up, 3 x 8 min at threshold with 2 min jog, 2 mi cooldown` | run · ≈7.7 mi · workout (24′) |
| `3 x 3/2/1 min fast`, `8/6/4/2/1 min`, `2 x (4 x 300 fast)` | sets, ladders, track reps |
| `6 mi easy plus 4 x 20 second hills` | run · 6 mi · strides (not a workout) |
| `45 min easy x-train`, `2 hours easy pickleball` | cross-training / other sport |
| `Full strength routine`, `(1 gel at 45 min)` | strength / fuelling note (ignored) |
| `Optional easy double …` | ignored |

Time-only runs (`50 min very easy`) are converted to miles at the paces in `desktop/src/lib/config.ts`
(shown as ≈). Adjust them, and the 10-minute workout threshold, there.

`sample/awo-sample.xlsx` is generated by `desktop/scripts/make-sample.mjs`; edit and rerun it
(`cd desktop && node scripts/make-sample.mjs`) to change the sample.
