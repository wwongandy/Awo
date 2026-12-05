"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { INTENSITIES, INTENSITY } from "@/lib/intensity";
import { KIND_LABEL, type Activity } from "@/lib/parse";
import type { Intensity } from "@/lib/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Button({
  variant = "secondary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" }) {
  return (
    <button
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-stone-900 text-white hover:bg-stone-700",
        variant === "secondary" && "border border-stone-300 bg-white text-stone-800 hover:bg-stone-100",
        variant === "ghost" && "text-stone-600 hover:bg-stone-200/60 hover:text-stone-900",
        className,
      )}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-xl border border-stone-200 bg-white", className)}>{children}</div>;
}

export function Swatch({ color, className }: { color: string | null; className?: string }) {
  return (
    <span
      className={cx("inline-block size-3 shrink-0 rounded-sm border border-black/10", className)}
      style={{ background: color ?? "transparent" }}
    />
  );
}

/** Choose how a day felt. Shows the sheet's own tint plus a label so colour is never the only cue. */
export function IntensityPicker({
  value,
  onChange,
  suggested,
  allowNone,
}: {
  value: Intensity | null;
  onChange: (v: Intensity | null) => void;
  suggested?: Intensity;
  allowNone?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Intensity">
      {INTENSITIES.map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={value === k}
          onClick={() => onChange(k)}
          className={cx(
            "flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm",
            value === k ? "border-stone-900 ring-1 ring-stone-900" : "border-stone-300 hover:border-stone-500",
          )}
          style={{ background: INTENSITY[k].sheet }}
        >
          {INTENSITY[k].label}
          {suggested === k && value !== k && <span className="text-[10px] uppercase text-stone-500">suggested</span>}
        </button>
      ))}
      {allowNone && (
        <button
          type="button"
          role="radio"
          aria-checked={value === null}
          onClick={() => onChange(null)}
          className={cx(
            "rounded-md border border-dashed px-2.5 py-1 text-sm text-stone-600",
            value === null ? "border-stone-900 ring-1 ring-stone-900" : "border-stone-300",
          )}
        >
          No colour (planned)
        </button>
      )}
    </div>
  );
}

export function describe(a: Activity): string {
  const bits: string[] = [KIND_LABEL[a.kind]];
  if (a.miles != null) bits.push(`${a.milesEstimated ? "≈" : ""}${a.miles} mi`);
  else if (a.minutes) bits.push(`${a.minutes} min`);
  if (a.workout) bits.push(`workout · ${a.qualityMinutes}′ quality`);
  else if (a.qualityMinutes && a.kind !== "run") bits.push(`${a.qualityMinutes}′ efforts`);
  else if (a.strides) bits.push("strides");
  return bits.join(" · ");
}

/** What the parser made of a cell, so mis-reads are visible right where you type. */
export function ActivityChips({ activities, empty }: { activities: Activity[]; empty?: string }) {
  const shown = activities.filter((a) => a.kind !== "other");
  if (!shown.length) return empty ? <p className="text-xs text-stone-400">{empty}</p> : null;
  return (
    <div className="flex flex-wrap gap-1">
      {shown.map((a, i) => (
        <span
          key={i}
          title={a.qualityParts.join("\n") || a.text}
          className={cx(
            "rounded px-1.5 py-0.5 text-[11px] leading-4",
            a.optional && "opacity-50 line-through",
            a.workout ? "bg-amber-100 text-amber-900" : a.kind === "run" || a.kind === "race" ? "bg-sky-50 text-sky-900" : "bg-stone-100 text-stone-700",
          )}
        >
          {describe(a)}
        </span>
      ))}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <Card className="p-4">
      <div className="text-xs font-medium text-stone-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">{value}</div>
      {hint && <div className="mt-1 text-xs text-stone-500">{hint}</div>}
    </Card>
  );
}
