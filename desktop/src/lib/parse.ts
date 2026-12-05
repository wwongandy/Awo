import { PACE, WORKOUT_MIN_QUALITY_MINUTES } from "./config";

/**
 * Turns free-text cells like
 *   "13 miles easy with 20 min mod\n\n(1 post-warmup H5 gel)\n\nMountain Legs & Core Snack"
 * into structured activities. It is heuristic by design: the sheet stays free text,
 * and the UI always shows what was detected so mis-reads are easy to spot.
 */

export type ActivityKind =
  | "run"
  | "race"
  | "xtrain"
  | "strength"
  | "walk"
  | "sport"
  | "recovery"
  | "rest"
  | "travel"
  | "sick"
  | "other";

export interface Activity {
  kind: ActivityKind;
  text: string;
  miles: number | null;
  /** True when miles were estimated from time (no distance written). */
  milesEstimated: boolean;
  minutes: number | null;
  /** Minutes spent in intervals / efforts above easy. */
  qualityMinutes: number;
  qualityParts: string[];
  strides: boolean;
  /** Run with at least WORKOUT_MIN_QUALITY_MINUTES of intervals (or a fartlek). */
  workout: boolean;
  /** "Optional ..." blocks in a plan; never counted. */
  optional: boolean;
}

export interface ParsedCell {
  /** What was done (or, for an unlogged cell, the whole plan). */
  actual: string;
  /** Original plan kept after the "actual /\n\nplan" separator, if any. */
  plan: string | null;
  activities: Activity[];
}

const PLAN_SEPARATOR = /\s+\/\s*\n/;

export function splitPlan(text: string): { actual: string; plan: string | null } {
  const m = PLAN_SEPARATOR.exec(text);
  if (!m) return { actual: text.trim(), plan: null };
  return { actual: text.slice(0, m.index).trim(), plan: text.slice(m.index + m[0].length).trim() };
}

/** Inverse of splitPlan: the convention already used in the sheet ("actual /\n\nplan"). */
export function joinPlan(actual: string, plan: string | null): string {
  const a = actual.trim();
  if (!plan || plan.trim() === a) return a;
  return `${a} /\n\n${plan.trim()}`;
}

export function parseCell(text: string): ParsedCell {
  const { actual, plan } = splitPlan(text);
  return { actual, plan, activities: parseActivities(actual) };
}

export function parseActivities(text: string): Activity[] {
  const out: Activity[] = [];
  for (const raw of text.split(/\n\s*\n/)) {
    const block = raw.replace(/\s*\n\s*/g, " ").trim();
    if (!block) continue;
    // "4 miles hard w/ pack & 5 miles easy" is two sessions; "Mountain Legs & Core Snack" is one.
    // Never split inside interval sets ("4 x 2 min uphill & 2 min power down").
    const parts = block.split(/\s+&\s+(?=\d)/).reduce<string[]>((acc, p) => {
      if (acc.length && /\d\s*x\s*[\d(][^,]*$/.test(acc[acc.length - 1])) acc[acc.length - 1] += ` & ${p}`;
      else acc.push(p);
      return acc;
    }, []);
    let prevKind: ActivityKind | null = null;
    for (const part of parts) {
      const a = parseBlock(part, prevKind);
      if (a) {
        out.push(a);
        prevKind = a.kind;
      }
    }
  }
  return out;
}

const NUM = String.raw`(\d+(?:\.\d+)?)`;
const SEC_OR_MIN = String.raw`(sec\w*|min\w*)`;

function toMinutes(value: number, unit: string): number {
  return unit.startsWith("sec") ? value / 60 : value;
}

function durationOf(t: string): number | null {
  const h = new RegExp(String.raw`(?:^|\s)(an|one|${NUM})\s*(?:hours?|hrs?)\b`).exec(t);
  const m = h
    ? new RegExp(String.raw`^\s*(?:and\s+)?${NUM}\s*(?:min|mins|minutes)\b`).exec(t.slice(h.index + h[0].length))
    : new RegExp(String.raw`${NUM}\s*(?:min|mins|minutes)\b`).exec(t);
  let total = 0;
  if (h) total += (h[1] === "an" || h[1] === "one" ? 1 : parseFloat(h[1])) * 60;
  if (m) total += parseFloat(m[1]);
  return total || null;
}

function classify(t: string, prev: ActivityKind | null): ActivityKind {
  const hasMiles = /\d\s*(mi|mile|miles)\b/.test(t);
  // Bullet lines inside a coach's description ("-0.5 miles float") explain the session above.
  if (/^[-•*]/.test(t)) return "other";
  // "6 miles easy or 1-2 hours easy x-train": the run comes first, the x-train is the fallback.
  if (/^\d+(?:\.\d+)?\s*(mi|mile|miles)\b/.test(t)) return "run";
  if (/x-train|cross[- ]?train|\bbike\b|cycl|spin\b|peloton/.test(t)) return "xtrain";
  if (/pickleball|padel|hyrox|tennis|swim|football|climb(ing)?\b(?! ?\d)/.test(t) && !hasMiles) return "sport";
  if (/marathon|championship|impossible dream|\brace\b|parkrun/.test(t) && !/effort/.test(t) && !hasMiles)
    return "race";
  if (/^(rest|massage|sauna)\b|ice plunge|\bsauna\b/.test(t)) return /^rest\b/.test(t) ? "rest" : "recovery";
  if (/travel/.test(t)) return "travel";
  if (/\bsick/.test(t)) return "sick";
  if (/\bhik(e|ing)\b|walk/.test(t) && !hasMiles) return "walk";
  if (/mountain legs|core snack|strength|squat|gym|weights/.test(t) && !hasMiles) return "strength";
  if (hasMiles || /\d\s*(min|mins|minutes|hours?)\b/.test(t) || /\b(an|one) hour\b/.test(t)) {
    if (prev && prev !== "run" && !hasMiles) return prev;
    return "run";
  }
  if (/^(chinese new year|holiday|off)/.test(t)) return "rest";
  return "other";
}

interface Quality {
  minutes: number;
  parts: string[];
  strides: boolean;
  fartlek: boolean;
}

function qualityOf(input: string): Quality {
  let s = ` ${input} `;
  const parts: string[] = [];
  let minutes = 0;
  let strides = false;
  const take = (re: RegExp, fn: (m: RegExpExecArray) => number) => {
    s = s.replace(re, (...args) => {
      const m = args.slice(0, -2) as unknown as RegExpExecArray;
      const mins = fn(m);
      if (mins > 0) {
        minutes += mins;
        parts.push(`${m[0].trim()} ≈ ${round(mins)}′`);
      }
      return " · ";
    });
  };

  // 2 x (3 x 2 min fast)
  take(new RegExp(String.raw`(\d+)\s*x\s*\(\s*(\d+)\s*x\s*${NUM}\s*${SEC_OR_MIN}[^)]*\)`, "g"), (m) =>
    +m[1] * +m[2] * toMinutes(+m[3], m[4]),
  );
  // 2 x (4 x 300 fast)
  take(/(\d+)\s*x\s*\(\s*(\d+)\s*x\s*(\d{3,4})\b[^)]*\)/g, (m) => +m[1] * +m[2] * +m[3] * PACE.trackMinPerMetre);
  // 3 x 3/2/1 min
  take(new RegExp(String.raw`(\d+)\s*x\s*((?:\d+(?:\.\d+)?\/)+\d+(?:\.\d+)?)\s*${SEC_OR_MIN}`, "g"), (m) =>
    +m[1] * m[2].split("/").reduce((a, v) => a + toMinutes(+v, m[3]), 0),
  );
  // 6 x 20 seconds fast, 5 x around 1 min pickups
  take(new RegExp(String.raw`(\d+)\s*x\s*(?:around\s+|about\s+|~)?${NUM}\s*${SEC_OR_MIN}\b`, "g"), (m) => {
    if (m[3].startsWith("sec") && +m[2] <= 60) strides = true;
    return +m[1] * toMinutes(+m[2], m[3]);
  });
  // 2 x 2 miles
  take(new RegExp(String.raw`(\d+)\s*x\s*${NUM}\s*(?:mi|mile|miles)\b`, "g"), (m) => +m[1] * +m[2] * PACE.qualityMinPerMile);
  // 4 x 300 / 4 x 200 fast/slow
  take(/(\d+)\s*x\s*(\d{3,4})\b(?!\s*(?:sec|min|m\b))/g, (m) => +m[1] * +m[2] * PACE.trackMinPerMetre);
  // 8/6/4/2/1 min
  take(new RegExp(String.raw`((?:\d+(?:\.\d+)?\/){2,}\d+(?:\.\d+)?)\s*${SEC_OR_MIN}`, "g"), (m) =>
    m[1].split("/").reduce((a, v) => a + toMinutes(+v, m[2]), 0),
  );
  // 20 30 40 ... 90 seconds / 90 ... 20 seconds
  let lastStep = 10;
  take(new RegExp(String.raw`((?:\d+\s+){1,}\.\.\.\s*\d+)\s*${SEC_OR_MIN}`, "g"), (m) => {
    const nums = m[1].match(/\d+/g)!.map(Number);
    const start = nums[0];
    const end = nums[nums.length - 1];
    if (nums.length >= 3) lastStep = Math.abs(nums[1] - nums[0]) || lastStep;
    const step = (end >= start ? 1 : -1) * lastStep;
    let total = 0;
    for (let v = start; step > 0 ? v <= end : v >= end; v += step) total += v;
    return toMinutes(total, m[2]);
  });
  // 20 min mod, 15 min mod/hard, 10 min at threshold effort
  take(
    new RegExp(
      String.raw`${NUM}(?:-\d+)?\s*(?:min|mins|minutes)\s+(?:of\s+|at\s+|around\s+)?(?:(?!easy\b|very\b)[a-z0-9-]+\s+){0,2}?(mod\/hard|mod|hard|fast|threshold|tempo|steady|harder|power|pickups?|1-hour effort|half m effort)\b`,
      "g",
    ),
    (m) => +m[1],
  );
  // 3 mi fast, 4 miles steady, 1-2 miles steady
  take(
    new RegExp(
      String.raw`${NUM}(?:-(\d+(?:\.\d+)?))?\s*(?:mi|mile|miles)\s+(?:at\s+)?(?:[a-z0-9-]+\s+)?(fast|hard|harder|steady|threshold|tempo)\b`,
      "g",
    ),
    (m) => (m[2] ? (+m[1] + +m[2]) / 2 : +m[1]) * PACE.qualityMinPerMile,
  );

  return { minutes, parts, strides, fartlek: /fartlek/.test(input) };
}

function distanceOf(t: string): { miles: number | null; estimated: boolean; minutes: number | null } {
  const total = new RegExp(String.raw`${NUM}\s*miles?\s+total`).exec(t);
  if (total) return { miles: +total[1], estimated: false, minutes: null };

  const clauses = t.split(/,\s*/);
  const leadsWithAmount = (c: string) => /^(?:and\s+)?\d+(?:\.\d+)?(?:-\d+)?\s*(?:x\b|mi\b|mile|miles|min|mins|minutes)/.test(c);
  const structured =
    clauses.length >= 3 && (/warm[- ]?up|cool[- ]?down/.test(t) || clauses.filter(leadsWithAmount).length >= 3);
  if (structured) {
    let miles = 0;
    let estimated = false;
    for (const c of clauses) {
      const d = new RegExp(String.raw`^(?:and\s+)?${NUM}(?:-(\d+(?:\.\d+)?))?\s*(?:mi|mile|miles)\b`).exec(c);
      if (d && !/^\d+\s*x/.test(c)) {
        miles += d[2] ? (+d[1] + +d[2]) / 2 : +d[1];
        continue;
      }
      const tm = new RegExp(String.raw`^${NUM}\s*(?:min|mins|minutes)\s+(?:very\s+)?easy`).exec(c);
      if (tm) {
        miles += +tm[1] / PACE.easyMinPerMile;
        estimated = true;
        continue;
      }
      const q = qualityOf(c).minutes;
      if (q) {
        miles += q / PACE.qualityMinPerMile;
        estimated = true;
      }
    }
    return { miles: miles ? round(miles) : null, estimated, minutes: null };
  }

  const lead = new RegExp(String.raw`^(?:[a-z]+\s+){0,2}?${NUM}\s*(?:mi|mile|miles)\b`).exec(t);
  if (lead) {
    // "4 miles steady plus 1.5 miles cooldown"
    const plus = [...t.matchAll(new RegExp(String.raw`\bplus\s+${NUM}\s*(?:mi|mile|miles)\b`, "g"))];
    return { miles: plus.reduce((a, m) => a + +m[1], +lead[1]), estimated: false, minutes: null };
  }

  const minutes = durationOf(t);
  if (minutes) return { miles: round(minutes / PACE.easyMinPerMile), estimated: true, minutes };
  return { miles: null, estimated: false, minutes: null };
}

function parseBlock(original: string, prev: ActivityKind | null): Activity | null {
  let t = original.toLowerCase().trim();
  // Whole-block parentheticals are fuelling notes: "(1 post-warmup H5 gel, 1 SiS every 45 min)".
  if (/^\(.*\)$/.test(t)) return null;
  // Leading location tags: "(Oslo) 3 miles mod".
  t = t.replace(/^\([^)]*\)\s*/, "");
  const optional = /^optional\b/.test(t);
  const kind = classify(t, prev);

  const base: Activity = {
    kind,
    text: original.trim(),
    miles: null,
    milesEstimated: false,
    minutes: null,
    qualityMinutes: 0,
    qualityParts: [],
    strides: false,
    workout: false,
    optional,
  };

  if (kind === "race") {
    base.miles = /half/.test(t) ? 13.1 : /marathon/.test(t) ? 26.2 : null;
    return base;
  }
  if (kind === "xtrain" || kind === "sport" || kind === "walk") {
    base.minutes = durationOf(t);
    const q = qualityOf(t);
    base.qualityMinutes = round(q.minutes);
    base.qualityParts = q.parts;
    return base;
  }
  if (kind !== "run") return base;

  const q = qualityOf(t);
  const d = distanceOf(t);
  base.miles = d.miles;
  base.milesEstimated = d.estimated;
  base.minutes = d.minutes;
  base.qualityMinutes = round(q.minutes);
  base.qualityParts = q.parts;
  base.strides = q.strides;
  base.workout = q.minutes >= WORKOUT_MIN_QUALITY_MINUTES || q.fartlek;
  return base;
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}

export const KIND_LABEL: Record<ActivityKind, string> = {
  run: "Run",
  race: "Race",
  xtrain: "X-train",
  strength: "Strength",
  walk: "Walk / hike",
  sport: "Sport",
  recovery: "Recovery",
  rest: "Rest",
  travel: "Travel",
  sick: "Sick",
  other: "Other",
};
