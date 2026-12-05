"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DEFAULT_LONG_RUN_MILES, WORKOUT_MIN_QUALITY_MINUTES } from "@/lib/config";
import { INTENSITY } from "@/lib/intensity";
import { buildDays, dayName, round1, summarize, weekSummaries, type RunRecord, type Summary } from "@/lib/stats";
import type { Build, Intensity, Workbook } from "@/lib/types";
import { Card, Stat, Swatch, cx, describe } from "./ui";

const RUN_LEVELS: Intensity[] = ["easiest", "easy", "moderate", "hard"];

export function Dashboard({ workbook, build }: { workbook: Workbook; build: Build }) {
  const [scope, setScope] = useState<"build" | "all">("build");
  const [longMiles, setLongMiles] = useState(DEFAULT_LONG_RUN_MILES);

  const summary = useMemo(
    () => summarize((scope === "build" ? [build] : workbook.builds).flatMap(buildDays), longMiles),
    [scope, build, workbook.builds, longMiles],
  );
  const weeks = useMemo(() => weekSummaries(build), [build]);

  const chartData =
    scope === "build"
      ? weeks.map((w) => ({
          name: `W${w.number}`,
          title: w.week.label.text || `Week ${w.number}`,
          ...w.milesByIntensity,
          planned: w.remainingMiles,
          races: w.races,
        }))
      : [...workbook.builds].reverse().map((b) => {
          const s = summarize(buildDays(b), longMiles);
          const miles = { easiest: 0, easy: 0, moderate: 0, hard: 0, rest: 0 } as Record<Intensity, number>;
          for (const r of s.runs) miles[r.intensity ?? "rest"] += r.activity.miles ?? 0;
          for (const k of Object.keys(miles) as Intensity[]) miles[k] = round1(miles[k]);
          return { name: b.name, title: `${b.name} · ${b.weeks.length} weeks`, ...miles, planned: 0, races: [] as string[] };
        });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{scope === "build" ? build.name : "All builds"}</h1>
          <p className="text-sm text-stone-500">
            {summary.daysLogged} logged days
            {scope === "build" && ` across ${weeks.filter((w) => w.status === "logged" || w.status === "in-progress").length} weeks`}. Stats count logged (coloured) cells only.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <div className="flex rounded-md border border-stone-300 bg-white p-0.5">
            {(["build", "all"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setScope(s)}
                className={cx("rounded px-2.5 py-1", scope === s ? "bg-stone-900 text-white" : "text-stone-600")}
              >
                {s === "build" ? "This build" : "All builds"}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-stone-600">
            Long run ≥
            <input
              type="number"
              min={1}
              step={0.5}
              value={longMiles}
              onChange={(e) => setLongMiles(Math.max(1, Number(e.target.value) || DEFAULT_LONG_RUN_MILES))}
              className="w-16 rounded-md border border-stone-300 px-2 py-1"
            />
            mi
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Easy runs"
          value={summary.easyPct == null ? "—" : `${Math.round(summary.easyPct * 100)}%`}
          hint={`${summary.runsByIntensity.easiest + summary.runsByIntensity.easy} of ${RUN_LEVELS.reduce((a, k) => a + summary.runsByIntensity[k], 0)} runs`}
        />
        <Stat
          label={`Runs ≥ ${longMiles} mi`}
          value={summary.longRuns.length}
          hint={summary.longRuns.length ? `longest ${Math.max(...summary.longRuns.map((r) => r.activity.miles ?? 0))} mi` : undefined}
        />
        <Stat label="Workouts" value={summary.workouts.length} hint={`runs with ≥ ${WORKOUT_MIN_QUALITY_MINUTES}′ of intervals`} />
        <Stat
          label="Miles run"
          value={summary.totalMiles}
          hint={summary.estimatedMiles ? `≈${summary.estimatedMiles} estimated from time` : `${summary.runs.length} runs`}
        />
        <Stat label="Runs" value={summary.runs.length} hint={`${summary.stridesRuns} with strides/hills`} />
        <Stat
          label="Cross-training"
          value={summary.xtrainSessions}
          hint={`${round1(summary.xtrainMinutes / 60)} h · ${summary.otherSportSessions} other sport`}
        />
        <Stat label="Strength days" value={summary.strengthDays} hint="Mountain Legs, Core Snack, routines" />
        <Stat label="Days without training" value={summary.restDays} hint="rest, travel, sick, walking" />
      </div>

      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-medium">{scope === "build" ? "Weekly miles by day intensity" : "Miles per build by day intensity"}</h2>
          <Legend extra={scope === "build"} />
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 4, right: 4, left: -16, bottom: 0 }} barCategoryGap="20%">
              <CartesianGrid vertical={false} stroke="#e7e5e4" />
              <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: "#d6d3d1" }} tick={{ fontSize: 12, fill: "#78716c" }} />
              <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#78716c" }} allowDecimals={false} />
              <Tooltip cursor={{ fill: "#f5f5f4" }} content={<ChartTooltip />} />
              {(["easiest", "easy", "moderate", "hard", "rest"] as Intensity[]).map((k) => (
                <Bar key={k} dataKey={k} stackId="m" fill={INTENSITY[k].chart} stroke="#fff" strokeWidth={1} name={INTENSITY[k].label} />
              ))}
              <Bar
                dataKey="planned"
                stackId="m"
                fill="#fff"
                stroke="#a8a29e"
                strokeDasharray="3 2"
                name="Planned (not yet logged)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-3 font-medium">How runs felt</h2>
          <MixBar counts={summary.runsByIntensity} levels={RUN_LEVELS} />
          <h2 className="mb-3 mt-6 font-medium">How all logged days felt</h2>
          <MixBar counts={summary.daysByIntensity} levels={[...RUN_LEVELS, "rest"]} />
        </Card>
        <RunList
          title="Workouts"
          runs={summary.workouts}
          empty="No workouts logged."
          detail={(r) => `${r.activity.qualityMinutes}′ quality`}
          tooltip={(r) => r.activity.qualityParts.join("\n")}
        />
        <RunList
          title={`Long runs (≥ ${longMiles} mi)`}
          runs={[...summary.longRuns].sort((a, b) => (b.activity.miles ?? 0) - (a.activity.miles ?? 0))}
          empty="No long runs yet."
          detail={(r) => `${r.activity.miles} mi`}
        />
        <RunList title="Races" runs={summary.races} empty="No races logged." detail={(r) => (r.activity.miles ? `${r.activity.miles} mi` : "")} />
      </div>

      <AuditTable summary={summary} />
    </div>
  );
}

function Legend({ extra }: { extra: boolean }) {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600">
      {(["easiest", "easy", "moderate", "hard", "rest"] as Intensity[]).map((k) => (
        <span key={k} className="flex items-center gap-1">
          <Swatch color={INTENSITY[k].chart} />
          {INTENSITY[k].label}
        </span>
      ))}
      {extra && (
        <span className="flex items-center gap-1">
          <span className="inline-block size-3 rounded-sm border border-dashed border-stone-400" />
          Planned
        </span>
      )}
    </div>
  );
}

interface TooltipEntry {
  dataKey?: string | number;
  value?: number;
  payload?: { title: string; races: string[] };
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: TooltipEntry[] }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload!;
  const rows = payload.filter((p) => (p.value ?? 0) > 0);
  const total = round1(rows.filter((p) => p.dataKey !== "planned").reduce((a, p) => a + (p.value ?? 0), 0));
  return (
    <div className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-md">
      <div className="mb-1 font-medium text-stone-900">{row.title}</div>
      {rows.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center justify-between gap-4 text-stone-600">
          <span className="flex items-center gap-1.5">
            {p.dataKey === "planned" ? (
              <span className="inline-block size-2.5 rounded-sm border border-dashed border-stone-400" />
            ) : (
              <Swatch color={INTENSITY[p.dataKey as Intensity].chart} className="size-2.5" />
            )}
            {p.dataKey === "planned" ? "Still planned" : INTENSITY[p.dataKey as Intensity].label}
          </span>
          <span className="tabular-nums text-stone-900">{p.value} mi</span>
        </div>
      ))}
      <div className="mt-1 border-t border-stone-100 pt-1 text-stone-900">Logged: {total} mi</div>
      {row.races.map((r) => (
        <div key={r} className="text-stone-500">🏁 {r}</div>
      ))}
    </div>
  );
}

function MixBar({ counts, levels }: { counts: Record<Intensity, number>; levels: Intensity[] }) {
  const total = levels.reduce((a, k) => a + counts[k], 0);
  if (!total) return <p className="text-sm text-stone-500">Nothing logged yet.</p>;
  return (
    <div>
      <div className="flex h-7 gap-0.5 overflow-hidden rounded-md">
        {levels
          .filter((k) => counts[k])
          .map((k) => (
            <div
              key={k}
              title={`${INTENSITY[k].label}: ${counts[k]} (${Math.round((counts[k] / total) * 100)}%)`}
              style={{ width: `${(counts[k] / total) * 100}%`, background: INTENSITY[k].chart }}
            />
          ))}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
        {levels.map((k) => (
          <div key={k} className="flex items-center gap-1.5">
            <Swatch color={INTENSITY[k].chart} />
            <span className="text-stone-600">{INTENSITY[k].label}</span>
            <span className="ml-auto tabular-nums sm:ml-0">
              {counts[k]} <span className="text-stone-400">{Math.round((counts[k] / total) * 100)}%</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function where(r: RunRecord) {
  return `W${r.day.weekNumber} ${dayName(r.day.dayIndex)}`;
}

function RunList({
  title,
  runs,
  empty,
  detail,
  tooltip,
}: {
  title: string;
  runs: RunRecord[];
  empty: string;
  detail: (r: RunRecord) => string;
  tooltip?: (r: RunRecord) => string;
}) {
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-medium">
        {title} <span className="text-stone-400">{runs.length}</span>
      </h2>
      {!runs.length ? (
        <p className="text-sm text-stone-500">{empty}</p>
      ) : (
        <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto text-sm">
          {runs.map((r, i) => (
            <li key={i} className="flex items-start gap-3 py-2" title={tooltip?.(r)}>
              <Swatch color={r.intensity ? INTENSITY[r.intensity].chart : null} className="mt-1" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-stone-800">{r.activity.text}</div>
                <div className="text-xs text-stone-500">
                  {r.day.build} · {where(r)} · {r.day.week.label.text || "untitled week"}
                </div>
              </div>
              <span className="shrink-0 tabular-nums text-stone-600">{detail(r)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Every run the parser found, so the numbers above can be checked against the sheet. */
function AuditTable({ summary }: { summary: Summary }) {
  return (
    <details className="rounded-xl border border-stone-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
        How these numbers were counted <span className="text-stone-400">({summary.runs.length} runs)</span>
      </summary>
      <div className="overflow-x-auto border-t border-stone-100">
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-stone-500">
            <tr>
              <th className="px-4 py-2 font-medium">When</th>
              <th className="px-2 py-2 font-medium">Text in sheet</th>
              <th className="px-2 py-2 font-medium">Detected</th>
              <th className="px-4 py-2 font-medium">Intervals</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {summary.runs.map((r, i) => (
              <tr key={i} className="align-top">
                <td className="whitespace-nowrap px-4 py-2 text-stone-600">
                  <span className="flex items-center gap-1.5">
                    <Swatch color={r.intensity ? INTENSITY[r.intensity].chart : null} />
                    {r.day.build} {where(r)}
                  </span>
                </td>
                <td className="max-w-md px-2 py-2 text-stone-800">{r.activity.text}</td>
                <td className="whitespace-nowrap px-2 py-2 text-stone-600">{describe(r.activity)}</td>
                <td className="px-4 py-2 text-xs text-stone-500">{r.activity.qualityParts.join(" + ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
