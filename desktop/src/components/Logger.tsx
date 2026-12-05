"use client";

import { useEffect, useMemo, useState } from "react";
import { INTENSITY, intensityOf, suggestIntensity } from "@/lib/intensity";
import { joinPlan, parseActivities } from "@/lib/parse";
import { currentWeekRow, dayInfo, milesOf, round1, weekSummaries, type DayInfo } from "@/lib/stats";
import { DAYS, type Build, type Intensity, type Week } from "@/lib/types";
import type { Save } from "./App";
import { ActivityChips, Button, Card, IntensityPicker, cx } from "./ui";

export function Logger({ build, save, saving, onPlan }: { build: Build; save: Save; saving: boolean; onPlan: () => void }) {
  const current = currentWeekRow(build);
  const [row, setRow] = useState(() => (build.weeks.some((w) => w.row === current) ? current : build.weeks.at(-1)?.row ?? 2));
  const [todayIdx, setTodayIdx] = useState<number | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the client's own clock decides "today"
  useEffect(() => setTodayIdx((new Date().getDay() + 6) % 7), []);

  const week = build.weeks.find((w) => w.row === row);
  const summary = useMemo(() => weekSummaries(build).find((w) => w.week.row === row), [build, row]);
  if (!week || !summary) return <p className="text-sm text-stone-500">This build has no weeks yet.</p>;

  const days = week.days.map((_, i) => dayInfo(build.name, week, i));
  const isCurrent = row === current;
  const loggedCount = days.filter((d) => d.status === "logged").length;
  const plannedWorkouts = days.reduce((a, d) => a + planActivities(d).filter((x) => x.workout).length, 0);
  const doneWorkouts = days.reduce((a, d) => a + (d.status === "logged" ? d.activities.filter((x) => x.workout).length : 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="logweek" className="block text-xs font-medium text-stone-500">
            Week
          </label>
          <select
            id="logweek"
            value={row}
            onChange={(e) => setRow(Number(e.target.value))}
            className="mt-1 rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
          >
            {build.weeks.map((w) => (
              <option key={w.row} value={w.row}>
                Week {w.row - 1}
                {w.label.text ? ` — ${w.label.text.split("\n")[0]}` : ""}
                {w.row === current ? " (current)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <h1 className="text-xl font-semibold tracking-tight">{week.label.text || `Week ${row - 1}`}</h1>
          <p className="text-sm text-stone-500">
            {loggedCount} of 7 days logged · {summary.loggedMiles} of {summary.plannedMiles} planned mi · {doneWorkouts} of{" "}
            {plannedWorkouts} planned workouts
          </p>
        </div>
      </div>

      {days.every((d) => d.status === "empty") && (
        <Card className="flex items-center justify-between gap-3 p-4 text-sm">
          <span className="text-stone-600">Nothing planned for this week yet.</span>
          <Button onClick={onPlan}>Plan it</Button>
        </Card>
      )}

      <div className="space-y-2">
        {days.map((d) => (
          <DayLog
            key={`${row}-${d.dayIndex}-${d.cell.text}-${d.cell.color}-${d.cell.note}`}
            day={d}
            today={isCurrent && todayIdx === d.dayIndex}
            overdue={isCurrent && todayIdx != null && d.dayIndex < todayIdx && d.status === "planned"}
            save={save}
            saving={saving}
          />
        ))}
      </div>

      <WeekWrapUp key={`${row}-${week.label.text}-${week.label.color}`} build={build} week={week} complete={loggedCount === 7} save={save} saving={saving} />
    </div>
  );
}

/** What was planned for a day: the kept plan for logged days, otherwise the cell itself. */
function planText(d: DayInfo) {
  return d.status === "logged" ? (d.parsed.plan ?? d.parsed.actual) : d.cell.text;
}
function planActivities(d: DayInfo) {
  return parseActivities(planText(d)).filter((a) => !a.optional);
}

type Outcome = "planned" | "changed" | "skipped";

function DayLog({ day, today, overdue, save, saving }: { day: DayInfo; today: boolean; overdue: boolean; save: Save; saving: boolean }) {
  const logged = day.status === "logged";
  const plan = planText(day).trim();
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(logged ? (day.parsed.plan ? "changed" : "planned") : plan ? "planned" : "changed");
  const [text, setText] = useState(logged ? day.parsed.actual : plan);
  const [keepPlan, setKeepPlan] = useState(logged ? !!day.parsed.plan : true);
  const suggestion = suggestIntensity(outcome === "planned" ? plan : text);
  const [intensity, setIntensity] = useState<Intensity | null>(logged ? day.intensity : null);
  const [note, setNote] = useState(day.cell.note ?? "");

  const actual = outcome === "planned" ? plan : text;
  const finalText = outcome !== "planned" && keepPlan && plan ? joinPlan(actual, plan) : actual;
  const chosen = intensity ?? suggestion;
  const preview = parseActivities(actual).filter((a) => !a.optional);

  const pick = (o: Outcome) => {
    setOutcome(o);
    if (o === "skipped") {
      setText("Rest");
      setIntensity("rest");
    } else if (o === "changed" && (text === "Rest" || !text)) setText(plan);
  };

  const onSave = async () => {
    const ok = await save([
      { build: day.build, row: day.week.row, col: day.dayIndex + 1, text: finalText, intensity: chosen, note, expectedText: day.cell.text },
    ]);
    if (ok) setOpen(false);
  };

  return (
    <Card
      className={cx(
        "overflow-hidden",
        today && "ring-2 ring-stone-900",
        overdue && !open && "border-amber-300",
      )}
    >
      <div className="flex items-start gap-3 p-3">
        <div
          className="mt-0.5 w-24 shrink-0 rounded-md px-2 py-1 text-sm font-medium"
          style={{ background: logged ? (day.cell.color ?? undefined) : "#f5f5f4" }}
        >
          {DAYS[day.dayIndex].slice(0, 3)}
          <div className="text-[11px] font-normal text-stone-600">
            {logged ? INTENSITY[day.intensity!].label : today ? "Today" : overdue ? "Not logged" : day.status === "planned" ? "Planned" : "—"}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          {logged ? (
            <>
              <p className="whitespace-pre-wrap text-sm text-stone-800">{day.parsed.actual}</p>
              {day.parsed.plan && (
                <details className="mt-1 text-xs text-stone-500">
                  <summary className="cursor-pointer">Original plan</summary>
                  <p className="mt-1 whitespace-pre-wrap">{day.parsed.plan}</p>
                </details>
              )}
            </>
          ) : (
            <p className={cx("whitespace-pre-wrap text-sm", plan ? "text-stone-600" : "text-stone-400")}>{plan || "Nothing planned"}</p>
          )}
          {day.cell.note && <NoteText note={day.cell.note} />}
          <div className="mt-1.5">
            <ActivityChips activities={logged ? day.activities : planActivities(day)} />
          </div>
        </div>
        {!open && (
          <Button variant={logged ? "ghost" : "primary"} onClick={() => setOpen(true)} className="shrink-0">
            {logged ? "Edit" : "Log"}
          </Button>
        )}
      </div>

      {open && (
        <div className="space-y-3 border-t border-stone-100 bg-stone-50 p-3">
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Outcome">
            {(
              [
                ["planned", "Done as planned", !plan],
                ["changed", plan ? "Did something different" : "What did you do?", false],
                ["skipped", "Skipped / rest", false],
              ] as const
            ).map(([o, label, disabled]) => (
              <button
                key={o}
                role="radio"
                aria-checked={outcome === o}
                disabled={disabled}
                onClick={() => pick(o)}
                className={cx(
                  "rounded-md border px-2.5 py-1 text-sm disabled:opacity-40",
                  outcome === o ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {outcome !== "planned" && (
            <div>
              <textarea
                aria-label="What you actually did"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={Math.min(8, Math.max(3, text.split("\n").length + 1))}
                className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
              />
              {plan && (
                <label className="mt-1 flex items-center gap-2 text-xs text-stone-600">
                  <input type="checkbox" checked={keepPlan} onChange={(e) => setKeepPlan(e.target.checked)} />
                  Keep the original plan in the cell (saved as “actual / plan”)
                </label>
              )}
            </div>
          )}

          <div>
            <div className="mb-1 text-xs font-medium text-stone-500">How did it feel?</div>
            <IntensityPicker value={chosen} onChange={(v) => setIntensity(v)} suggested={intensity ? undefined : suggestion} />
            {!intensity && <p className="mt-1 text-xs text-stone-500">Pre-selected from the wording — change it if the day felt different.</p>}
          </div>

          <div>
            <label htmlFor={`note-${day.dayIndex}`} className="mb-1 block text-xs font-medium text-stone-500">
              Comment <span className="font-normal">(optional, saved as the cell&apos;s note)</span>
            </label>
            <textarea
              id={`note-${day.dayIndex}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="How it went, splits, niggles, weather…"
              className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <ActivityChips activities={preview} empty="No run or session detected." />
            <div className="flex gap-2">
              {logged && (
                <Button
                  variant="ghost"
                  disabled={saving}
                  title="Remove the colour so the day counts as planned again"
                  onClick={async () => {
                    const ok = await save([
                      { build: day.build, row: day.week.row, col: day.dayIndex + 1, text: plan, intensity: null, expectedText: day.cell.text },
                    ]);
                    if (ok) setOpen(false);
                  }}
                >
                  Un-log
                </Button>
              )}
              <Button variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={saving || !actual.trim()} onClick={onSave}>
                {saving ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function NoteText({ note }: { note: string }) {
  return (
    <p className="mt-1 whitespace-pre-wrap border-l-2 border-amber-300 pl-2 text-xs text-stone-600">
      <span className="sr-only">Comment: </span>
      {note}
    </p>
  );
}

function WeekWrapUp({ build, week, complete, save, saving }: { build: Build; week: Week; complete: boolean; save: Save; saving: boolean }) {
  const [label, setLabel] = useState(week.label.text);
  const [intensity, setIntensity] = useState<Intensity | null>(intensityOf(week.label.color));
  const dirty = label !== week.label.text || intensity !== intensityOf(week.label.color);

  const days = week.days.map((_, i) => dayInfo(build.name, week, i));
  const rows = days.map((d) => ({
    day: DAYS[d.dayIndex].slice(0, 3),
    planned: milesOf(planActivities(d)),
    actual: d.status === "logged" ? milesOf(d.activities) : null,
  }));
  const plannedTotal = round1(rows.reduce((a, r) => a + r.planned, 0));
  const actualTotal = round1(rows.reduce((a, r) => a + (r.actual ?? 0), 0));

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-medium">Week wrap-up</h2>
        {!complete && <span className="text-xs text-stone-500">Usually done once every day is logged</span>}
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div>
            <label htmlFor="wlabel" className="block text-xs font-medium text-stone-500">
              Week name
            </label>
            <input
              id="wlabel"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="mt-1 w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm"
            />
          </div>
          <div>
            <div className="mb-1 text-xs font-medium text-stone-500">How did the week feel overall?</div>
            <IntensityPicker value={intensity} onChange={setIntensity} allowNone />
          </div>
          <Button
            variant="primary"
            disabled={!dirty || saving}
            onClick={() =>
              save([{ build: build.name, row: week.row, col: 0, text: label, intensity, expectedText: week.label.text }])
            }
          >
            Save week
          </Button>
        </div>
        <div>
          <table className="w-full text-sm">
            <thead className="text-xs text-stone-500">
              <tr>
                <th className="py-1 text-left font-medium">Day</th>
                <th className="py-1 text-right font-medium">Planned mi</th>
                <th className="py-1 text-right font-medium">Actual mi</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {rows.map((r) => (
                <tr key={r.day} className="border-t border-stone-100">
                  <td className="py-1">{r.day}</td>
                  <td className="py-1 text-right text-stone-600">{r.planned || "—"}</td>
                  <td
                    className={cx(
                      "py-1 text-right",
                      r.actual != null && r.actual < r.planned && "text-amber-700",
                      r.actual == null && "text-stone-400",
                    )}
                  >
                    {r.actual == null ? "not logged" : r.actual || "—"}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-stone-300 font-medium">
                <td className="py-1">Total</td>
                <td className="py-1 text-right">{plannedTotal}</td>
                <td className="py-1 text-right">{actualTotal}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  );
}
