import { intensityOf } from "./intensity";
import { parseActivities, parseCell, type Activity, type ParsedCell } from "./parse";
import type { Build, Cell, Intensity, Week, Workbook } from "./types";

export type DayStatus = "empty" | "planned" | "logged";

export interface DayInfo {
  build: string;
  week: Week;
  weekNumber: number;
  dayIndex: number;
  cell: Cell;
  status: DayStatus;
  intensity: Intensity | null;
  parsed: ParsedCell;
  /** Activities that count: everything except "Optional ..." blocks. */
  activities: Activity[];
}

/** A cell with a fill has been logged; text without a fill is still a plan. */
export function dayStatus(cell: Cell): DayStatus {
  if (cell.color && intensityOf(cell.color)) return "logged";
  return cell.text.trim() ? "planned" : "empty";
}

export function dayInfo(build: string, week: Week, dayIndex: number): DayInfo {
  const cell = week.days[dayIndex];
  const parsed = parseCell(cell.text);
  return {
    build,
    week,
    weekNumber: week.row - 1,
    dayIndex,
    cell,
    status: dayStatus(cell),
    intensity: intensityOf(cell.color),
    parsed,
    activities: parsed.activities.filter((a) => !a.optional),
  };
}

export function buildDays(build: Build): DayInfo[] {
  return build.weeks.flatMap((w) => w.days.map((_, i) => dayInfo(build.name, w, i)));
}

export interface RunRecord {
  day: DayInfo;
  activity: Activity;
  intensity: Intensity | null;
}

export interface Summary {
  daysLogged: number;
  runs: RunRecord[];
  totalMiles: number;
  estimatedMiles: number;
  runsByIntensity: Record<Intensity, number>;
  /** Share of runs on easiest/easy days, among runs with a colour. */
  easyPct: number | null;
  longRuns: RunRecord[];
  workouts: RunRecord[];
  races: RunRecord[];
  stridesRuns: number;
  xtrainSessions: number;
  xtrainMinutes: number;
  otherSportSessions: number;
  strengthDays: number;
  restDays: number;
  daysByIntensity: Record<Intensity, number>;
}

const zero = (): Record<Intensity, number> => ({ easiest: 0, easy: 0, moderate: 0, hard: 0, rest: 0 });

export function summarize(days: DayInfo[], longRunMiles: number): Summary {
  const s: Summary = {
    daysLogged: 0,
    runs: [],
    totalMiles: 0,
    estimatedMiles: 0,
    runsByIntensity: zero(),
    easyPct: null,
    longRuns: [],
    workouts: [],
    races: [],
    stridesRuns: 0,
    xtrainSessions: 0,
    xtrainMinutes: 0,
    otherSportSessions: 0,
    strengthDays: 0,
    restDays: 0,
    daysByIntensity: zero(),
  };
  for (const d of days) {
    if (d.status !== "logged") continue;
    s.daysLogged++;
    if (d.intensity) s.daysByIntensity[d.intensity]++;
    let trained = false;
    for (const a of d.activities) {
      if (a.kind === "run" || a.kind === "race") {
        trained = true;
        const r: RunRecord = { day: d, activity: a, intensity: d.intensity };
        s.runs.push(r);
        if (a.miles) {
          s.totalMiles += a.miles;
          if (a.milesEstimated) s.estimatedMiles += a.miles;
        }
        if (d.intensity) s.runsByIntensity[d.intensity]++;
        if (a.kind === "race") s.races.push(r);
        if ((a.miles ?? 0) >= longRunMiles) s.longRuns.push(r);
        if (a.workout) s.workouts.push(r);
        if (a.strides && !a.workout) s.stridesRuns++;
      } else if (a.kind === "xtrain") {
        trained = true;
        s.xtrainSessions++;
        s.xtrainMinutes += a.minutes ?? 0;
      } else if (a.kind === "sport") {
        trained = true;
        s.otherSportSessions++;
      }
    }
    if (d.activities.some((a) => a.kind === "strength")) s.strengthDays++;
    if (!trained) s.restDays++;
  }
  const colored = s.runs.filter((r) => r.intensity && r.intensity !== "rest").length;
  s.easyPct = colored ? (s.runsByIntensity.easiest + s.runsByIntensity.easy) / colored : null;
  s.totalMiles = round1(s.totalMiles);
  s.estimatedMiles = round1(s.estimatedMiles);
  return s;
}

export interface WeekSummary {
  week: Week;
  number: number;
  status: "empty" | "planned" | "in-progress" | "logged";
  milesByIntensity: Record<Intensity, number>;
  loggedMiles: number;
  /** Miles in the week's plan: logged cells' original plan where kept, otherwise their text. */
  plannedMiles: number;
  /** Miles in days that are planned but not logged yet. */
  remainingMiles: number;
  runs: number;
  workouts: number;
  longest: number;
  races: string[];
}

export function weekSummaries(build: Build): WeekSummary[] {
  return build.weeks.map((w) => {
    const days = w.days.map((_, i) => dayInfo(build.name, w, i));
    const milesByIntensity = zero();
    let loggedMiles = 0;
    let plannedMiles = 0;
    let remainingMiles = 0;
    let runs = 0;
    let workouts = 0;
    let longest = 0;
    const races: string[] = [];
    for (const d of days) {
      const planText = d.status === "logged" ? (d.parsed.plan ?? d.parsed.actual) : d.parsed.actual;
      const planMiles = milesOf(parseActivities(planText).filter((a) => !a.optional));
      plannedMiles += planMiles;
      if (d.status === "planned") remainingMiles += planMiles;
      for (const a of d.activities) {
        if (a.kind === "race") races.push(a.text);
        if (d.status !== "logged" || (a.kind !== "run" && a.kind !== "race")) continue;
        runs++;
        if (a.workout) workouts++;
        const m = a.miles ?? 0;
        loggedMiles += m;
        longest = Math.max(longest, m);
        milesByIntensity[d.intensity ?? "rest"] += m;
      }
    }
    const logged = days.filter((d) => d.status === "logged").length;
    const planned = days.filter((d) => d.status === "planned").length;
    const status: WeekSummary["status"] =
      logged === 0 ? (planned === 0 ? "empty" : "planned") : planned === 0 ? "logged" : "in-progress";
    for (const k of Object.keys(milesByIntensity) as Intensity[]) milesByIntensity[k] = round1(milesByIntensity[k]);
    return {
      week: w,
      number: w.row - 1,
      status,
      milesByIntensity,
      loggedMiles: round1(loggedMiles),
      plannedMiles: round1(plannedMiles),
      remainingMiles: round1(remainingMiles),
      runs,
      workouts,
      longest,
      races,
    };
  });
}

export function milesOf(activities: Activity[]): number {
  return round1(
    activities.filter((a) => a.kind === "run" || a.kind === "race").reduce((acc, a) => acc + (a.miles ?? 0), 0),
  );
}

/**
 * The week you are most likely working on: one with both logged and unlogged days,
 * else the first fully planned week, else the week after the last logged one.
 */
export function currentWeekRow(build: Build): number {
  const ws = weekSummaries(build);
  const inProgress = ws.find((w) => w.status === "in-progress");
  if (inProgress) return inProgress.week.row;
  const lastLogged = [...ws].reverse().find((w) => w.status === "logged");
  const after = ws.find((w) => w.status !== "logged" && (!lastLogged || w.week.row > lastLogged.week.row));
  if (after) return after.week.row;
  return (ws.at(-1)?.week.row ?? 1) + 1;
}

/** Most frequently written blocks (other than runs), offered as one-click snippets in the planner. */
export function frequentSnippets(workbook: Workbook, limit = 10): string[] {
  const counts = new Map<string, number>();
  for (const b of workbook.builds)
    for (const d of buildDays(b))
      for (const a of d.activities) {
        if (a.kind === "run" || a.kind === "race" || a.kind === "other" || a.kind === "travel") continue;
        const key = a.text.replace(/\s+/g, " ").trim();
        if (key.length > 40) continue;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
  return [...counts.entries()]
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

export interface PlanCheck {
  level: "warn" | "info" | "ok";
  message: string;
}

/** Sanity checks for a week being planned, against the weeks logged before it. */
export function checkPlan(build: Build, row: number, texts: string[]): PlanCheck[] {
  const checks: PlanCheck[] = [];
  const parsed = texts.map((t) => parseActivities(splitActual(t)).filter((a) => !a.optional));
  const miles = parsed.map(milesOf);
  const total = round1(miles.reduce((a, b) => a + b, 0));
  const prior = weekSummaries(build)
    .filter((w) => w.week.row < row && w.status === "logged" && w.loggedMiles > 0)
    .slice(-3);
  if (prior.length) {
    const avg = prior.reduce((a, w) => a + w.loggedMiles, 0) / prior.length;
    const change = avg ? (total - avg) / avg : 0;
    const msg = `${total} mi planned vs ${round1(avg)} mi average over the last ${prior.length} logged week${prior.length > 1 ? "s" : ""} (${change >= 0 ? "+" : ""}${Math.round(change * 100)}%).`;
    checks.push({ level: change > 0.15 ? "warn" : "ok", message: msg });
  }
  const hard = parsed.map((acts) =>
    acts.some((a) => a.workout || a.kind === "race" || (a.miles ?? 0) >= 13),
  );
  for (let i = 1; i < 7; i++)
    if (hard[i] && hard[i - 1])
      checks.push({
        level: "warn",
        message: `Back-to-back hard days: ${dayName(i - 1)} and ${dayName(i)} (workout, race or 13+ mi).`,
      });
  const workouts = parsed.flat().filter((a) => a.workout).length;
  if (workouts >= 3) checks.push({ level: "warn", message: `${workouts} workouts planned — that's a lot for one week.` });
  const longest = Math.max(0, ...miles);
  if (total > 0 && longest / total > 0.35)
    checks.push({ level: "info", message: `Long day is ${Math.round((longest / total) * 100)}% of the week's miles.` });
  const restDays = parsed.filter((acts) => !acts.some((a) => ["run", "race", "xtrain", "sport"].includes(a.kind))).length;
  if (restDays === 0) checks.push({ level: "info", message: "No rest day planned." });
  return checks;
}

function splitActual(t: string) {
  return parseCell(t).actual;
}

export function dayName(i: number) {
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i];
}

export function round1(n: number) {
  return Math.round(n * 10) / 10;
}
