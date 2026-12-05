@AGENTS.md

# Awo desktop (Next.js)

## Commands (run in `desktop/`)

- `npm run dev` runs on port 3000. `npm run lint`, `npx tsc --noEmit` and `npm run build` are the checks;
  there is no test suite, so run all three before calling a change done.
- `docker compose up -d --build` rebuilds the always-on container at http://localhost:4000. It keeps
  serving the old build until you rebuild, so rebuild after any code change the user expects to see there.

## Don't touch the real sheet while testing

`.env.local` and `service-account.json` point at the user's live training sheet, and both `npm run dev`
and the Docker container write to it. To try edits, run with `DATA_SOURCE=local npm run dev`, which uses
the sandbox copy in `.data/workbook.json` (reset it from the banner, or delete the file).

## Where things live

- `src/lib/intensity.ts` reads intensity from a cell's colour and picks colours to write.
- `src/lib/parse.ts` turns free-text cells into activities (miles, workout minutes, x-train, races…). It is
  heuristic and tuned on the real cells; when changing it, check the dashboard's audit table against real
  data for regressions, not just the case you're fixing. Paces and thresholds are in `src/lib/config.ts`.
  Use `joinPlan`/`splitPlan` for the `actual /\n\nplan` format, never build it by hand.
- `src/lib/stats.ts` has all stats and plan checks; components shouldn't compute their own.
- `src/lib/store/` has two backends behind one `Store` interface: `google.ts` (Sheets REST v4 through a
  service account, plain `fetch`, no googleapis package) and `local.ts` (the sandbox). `getStore()` in
  `index.ts` picks one from env. A feature must work in both. Writes carry `expectedText` and fail with
  `ConflictError` if the cell changed.
- `src/app/actions.ts` holds the Server Actions; each one re-checks auth with `isAuthorized`, as
  `src/proxy.ts` (Next 16's replacement for middleware) only guards page requests.
- `src/components/App.tsx` owns the workbook state and the `save` helper that the tabs (Dashboard, Planner,
  Logger, SheetView) call. The initial tab and build come from server `searchParams`, not a client effect,
  so they survive StrictMode.
- Chart colours are the `chart` values in `INTENSITY` (`src/lib/intensity.ts`), separate from the sheet
  colours, and were checked for contrast. Reuse them rather than adding new ones.
- The pixel-heart logo is `public/awo-heart.svg` and `src/app/icon.svg`; the Android launcher icon is drawn
  from the same grid.
