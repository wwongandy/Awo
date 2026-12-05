"use client";

import { useMemo, useState } from "react";
import { INTENSITY } from "@/lib/intensity";
import { parseActivities, splitPlan } from "@/lib/parse";
import {
  checkPlan,
  currentWeekRow,
  dayStatus,
  frequentSnippets,
  milesOf,
  round1,
  weekSummaries,
} from "@/lib/stats";
import { DAYS, type Build, type CellEdit, type Week, type Workbook } from "@/lib/types";
import type { Save } from "./App";
import { ActivityChips, Button, Card, cx } from "./ui";

const EMPTY_WEEK = (row: number): Week => ({
  row,
  label: { text: "", color: null },
  days: Array.from({ length: 7 }, () => ({ text: "", color: null })),
});

/** Plan the next week: if the current week is fully written already, jump to the one after. */
function defaultRow(build: Build) {
  const row = currentWeekRow(build);
  const week = build.weeks.find((w) => w.row === row);
  if (week && week.days.every((d) => d.text.trim())) return row + 1;
  return row;
}

export function Planner({ workbook, build, save, saving }: { workbook: Workbook; build: Build; save: Save; saving: boolean }) {
  const [row, setRow] = useState(() => defaultRow(build));
  const week = useMemo(() => build.weeks.find((w) => w.row === row) ?? EMPTY_WEEK(row), [build, row]);
  const [label, setLabel] = useState(week.label.text);
  const [texts, setTexts] = useState(() => week.days.map((d) => d.text));
  const [copyFrom, setCopyFrom] = useState("");

  const snippets = useMemo(() => ["Rest", ...frequentSnippets(workbook).filter((s) => s !== "Rest")], [workbook]);
  const summaries = useMemo(() => weekSummaries(build), [build]);
  const lastRow = build.weeks.at(-1)?.row ?? 1;

  const logged = week.days.map((d) => dayStatus(d) === "logged");
  const dirty = label !== week.label.text || texts.some((t, i) => t !== week.days[i].text);

  // Reset drafts when the sheet data for this week changes underneath us (after a save or reload).
  const [seen, setSeen] = useState(week);
  if (seen !== week && !dirty) {
    setSeen(week);
    setLabel(week.label.text);
    setTexts(week.days.map((d) => d.text));
  }

  const selectWeek = (r: number) => {
    if (dirty && !confirm("Discard unsaved changes to this week?")) return;
    const w = build.weeks.find((x) => x.row === r) ?? EMPTY_WEEK(r);
    setRow(r);
    setSeen(w);
    setLabel(w.label.text);
    setTexts(w.days.map((d) => d.text));
  };

  const parsed = texts.map((t) => parseActivities(splitPlan(t).actual).filter((a) => !a.optional));
  const totalMiles = round1(parsed.reduce((a, acts) => a + milesOf(acts), 0));
  const runs = parsed.flat().filter((a) => a.kind === "run" || a.kind === "race").length;
  const workouts = parsed.flat().filter((a) => a.workout).length;
  const longest = Math.max(0, ...parsed.map(milesOf));
  const checks = checkPlan(build, row, texts);
  const prior = summaries.filter((w) => w.week.row < row && w.loggedMiles > 0).slice(-4);
  const maxBar = Math.max(totalMiles, ...prior.map((w) => w.loggedMiles), 1);

  const setDay = (i: number, v: string) => setTexts((t) => t.map((x, j) => (j === i ? v : x)));
  const addSnippet = (i: number, s: string) => setDay(i, texts[i].trim() ? `${texts[i].trim()}\n\n${s}` : s);

  const applyTemplate = (r: number) => {
    const src = build.weeks.find((w) => w.row === r);
    if (!src) return;
    const overwrite = texts.some((t, i) => !logged[i] && t.trim());
    if (overwrite && !confirm("Replace this week's unlogged days with that week?")) return;
    setTexts(texts.map((t, i) => (logged[i] ? t : splitPlan(src.days[i].text).actual)));
  };

  const onSave = async () => {
    const edits: CellEdit[] = [];
    if (label !== week.label.text)
      edits.push({ build: build.name, row, col: 0, text: label, expectedText: week.label.text });
    texts.forEach((t, i) => {
      if (!logged[i] && t !== week.days[i].text)
        edits.push({ build: build.name, row, col: i + 1, text: t, expectedText: week.days[i].text });
    });
    if (edits.length) await save(edits);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="week" className="block text-xs font-medium text-stone-500">
            Week
          </label>
          <select
            id="week"
            value={row}
            onChange={(e) => selectWeek(Number(e.target.value))}
            className="mt-1 rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
          >
            {summaries.map((w) => (
              <option key={w.week.row} value={w.week.row}>
                Week {w.number}
                {w.week.label.text ? ` — ${w.week.label.text.split("\n")[0]}` : ""} ({w.status})
              </option>
            ))}
            <option value={lastRow + 1}>Week {lastRow} — new week</option>
          </select>
        </div>
        <div className="min-w-48 flex-1">
          <label htmlFor="label" className="block text-xs font-medium text-stone-500">
            Week name
          </label>
          <input
            id="label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. First Peak Week"
            className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div>
          <label htmlFor="copy" className="block text-xs font-medium text-stone-500">
            Start from
          </label>
          <select
            id="copy"
            value={copyFrom}
            onChange={(e) => {
              applyTemplate(Number(e.target.value));
              setCopyFrom("");
            }}
            className="mt-1 rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
          >
            <option value="">Copy a previous week…</option>
            {build.weeks
              .filter((w) => w.row !== row && w.days.some((d) => d.text.trim()))
              .map((w) => (
                <option key={w.row} value={w.row}>
                  Week {w.row - 1} {w.label.text ? `— ${w.label.text.split("\n")[0]}` : ""}
                </option>
              ))}
          </select>
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            disabled={!dirty || saving}
            onClick={() => {
              setLabel(week.label.text);
              setTexts(week.days.map((d) => d.text));
            }}
          >
            Discard
          </Button>
          <Button variant="primary" disabled={!dirty || saving} onClick={onSave}>
            {saving ? "Saving…" : "Save plan"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {DAYS.map((day, i) => (
            <Card key={day} className={cx("flex flex-col p-3", logged[i] && "bg-stone-50")}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-medium">{day}</span>
                {logged[i] ? (
                  <span
                    className="rounded px-1.5 py-0.5 text-[11px] text-stone-700"
                    style={{ background: week.days[i].color ?? undefined }}
                  >
                    Logged
                  </span>
                ) : (
                  <span className="text-xs tabular-nums text-stone-400">{milesOf(parsed[i]) || ""}{milesOf(parsed[i]) ? " mi" : ""}</span>
                )}
              </div>
              {logged[i] ? (
                <p className="whitespace-pre-wrap text-sm text-stone-600">{splitPlan(texts[i]).actual}</p>
              ) : (
                <>
                  <textarea
                    aria-label={`${day} plan`}
                    value={texts[i]}
                    onChange={(e) => setDay(i, e.target.value)}
                    rows={Math.min(10, Math.max(3, texts[i].split("\n").length + 1))}
                    placeholder="e.g. 10 mi easy with 3 x 1 mile at threshold"
                    className="w-full resize-y rounded-md border border-stone-300 px-2 py-1.5 text-sm leading-snug"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {snippets.slice(0, 6).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => addSnippet(i, s)}
                        className="rounded-full border border-stone-200 px-2 py-0.5 text-[11px] text-stone-600 hover:border-stone-400"
                      >
                        + {s}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="mt-2">
                <ActivityChips activities={parsed[i]} />
              </div>
            </Card>
          ))}
        </div>

        <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
          <Card className="p-4">
            <h2 className="text-sm font-medium">This week</h2>
            <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-stone-500">Miles</dt>
              <dd className="text-right tabular-nums">{totalMiles}</dd>
              <dt className="text-stone-500">Runs</dt>
              <dd className="text-right tabular-nums">{runs}</dd>
              <dt className="text-stone-500">Workouts</dt>
              <dd className="text-right tabular-nums">{workouts}</dd>
              <dt className="text-stone-500">Longest</dt>
              <dd className="text-right tabular-nums">{longest ? `${longest} mi` : "—"}</dd>
            </dl>
            {prior.length > 0 && (
              <div className="mt-4 space-y-1">
                <div className="text-xs text-stone-500">Compared with recent weeks (logged miles)</div>
                {[...prior.map((w) => ({ name: `W${w.number}`, miles: w.loggedMiles, now: false })), { name: "Plan", miles: totalMiles, now: true }].map(
                  (b) => (
                    <div key={b.name} className="flex items-center gap-2 text-xs">
                      <span className="w-8 text-stone-500">{b.name}</span>
                      <div className="h-3 flex-1 rounded-sm bg-stone-100">
                        <div
                          className="h-3 rounded-sm"
                          style={{
                            width: `${(b.miles / maxBar) * 100}%`,
                            background: b.now ? "#1c1917" : INTENSITY.easy.chart,
                          }}
                        />
                      </div>
                      <span className="w-10 text-right tabular-nums">{b.miles}</span>
                    </div>
                  ),
                )}
              </div>
            )}
          </Card>
          {checks.length > 0 && (
            <Card className="p-4">
              <h2 className="text-sm font-medium">Checks</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {checks.map((c, i) => (
                  <li key={i} className="flex gap-2">
                    <span aria-hidden className={c.level === "warn" ? "text-amber-600" : c.level === "ok" ? "text-emerald-600" : "text-stone-400"}>
                      {c.level === "warn" ? "▲" : c.level === "ok" ? "✓" : "•"}
                    </span>
                    <span className="text-stone-700">
                      <span className="sr-only">{c.level}: </span>
                      {c.message}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <p className="px-1 text-xs text-stone-500">
            Plans are saved as uncoloured cells. Colour a day when you log it — that&apos;s what marks it as done.
          </p>
        </div>
      </div>
    </div>
  );
}
