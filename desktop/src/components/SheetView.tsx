"use client";

import { useState } from "react";
import { intensityOf } from "@/lib/intensity";
import { parseActivities, splitPlan } from "@/lib/parse";
import { DAYS, type Build, type Cell, type Intensity } from "@/lib/types";
import type { Save } from "./App";
import { ActivityChips, Button, IntensityPicker } from "./ui";

interface Target {
  row: number;
  col: number;
  cell: Cell;
}

/** The sheet as-is, for edits that don't fit the plan/log flows. */
export function SheetView({ build, save, saving }: { build: Build; save: Save; saving: boolean }) {
  const [target, setTarget] = useState<Target | null>(null);
  const nextRow = (build.weeks.at(-1)?.row ?? 1) + 1;
  const rows = [...build.weeks, { row: nextRow, label: { text: "", color: null }, days: Array(7).fill({ text: "", color: null }) }];

  return (
    <div className="space-y-3">
      <p className="text-sm text-stone-500">Click any cell to edit it. Colours are exactly what&apos;s in the sheet.</p>
      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full min-w-[1100px] table-fixed border-collapse text-xs">
          <thead>
            <tr className="text-left text-stone-500">
              <th className="w-32 border-b border-stone-200 px-2 py-2 font-medium">Week</th>
              {DAYS.map((d) => (
                <th key={d} className="border-b border-l border-stone-200 px-2 py-2 font-medium">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.row} className="align-top">
                {[w.label, ...w.days].map((c: Cell, col) => (
                  <td
                    key={col}
                    className="relative border-b border-l border-stone-200 p-0 first:border-l-0"
                    style={{ background: c.color ?? undefined }}
                  >
                    {c.note && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute right-0 top-0 h-0 w-0 border-l-[8px] border-t-[8px] border-l-transparent border-t-amber-500"
                      />
                    )}
                    <button
                      onClick={() => setTarget({ row: w.row, col, cell: c })}
                      title={c.note ? `Comment: ${c.note}` : undefined}
                      aria-label={c.note ? `${c.text || "Empty cell"}. Has a comment.` : undefined}
                      className="block h-full min-h-12 w-full whitespace-pre-wrap break-words px-2 py-1.5 text-left leading-snug hover:bg-black/5"
                    >
                      {col === 0 && <span className="mr-1 text-stone-400">{w.row - 1}</span>}
                      {c.text || (w.row === nextRow && col === 0 ? <span className="text-stone-400">+ new week</span> : "")}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {target && (
        <CellEditor
          key={`${target.row}-${target.col}`}
          title={`Week ${target.row - 1} · ${target.col === 0 ? "Week name" : DAYS[target.col - 1]}`}
          cell={target.cell}
          saving={saving}
          onClose={() => setTarget(null)}
          onSave={async (text, intensity, note) => {
            const ok = await save([
              { build: build.name, row: target.row, col: target.col, text, intensity, note, expectedText: target.cell.text },
            ]);
            if (ok) setTarget(null);
          }}
        />
      )}
    </div>
  );
}

function CellEditor({
  title,
  cell,
  saving,
  onClose,
  onSave,
}: {
  title: string;
  cell: Cell;
  saving: boolean;
  onClose: () => void;
  onSave: (text: string, intensity: Intensity | null, note: string) => void;
}) {
  const [text, setText] = useState(cell.text);
  const [intensity, setIntensity] = useState<Intensity | null>(intensityOf(cell.color));
  const [note, setNote] = useState(cell.note ?? "");
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-4 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-label={title}
        className="w-full max-w-lg space-y-3 rounded-xl bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
      >
        <h2 className="font-medium">{title}</h2>
        <textarea
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          className="w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm"
        />
        <ActivityChips activities={parseActivities(splitPlan(text).actual)} />
        <IntensityPicker value={intensity} onChange={setIntensity} allowNone />
        <div>
          <label htmlFor="cell-note" className="mb-1 block text-xs font-medium text-stone-500">
            Comment <span className="font-normal">(saved as the cell&apos;s note)</span>
          </label>
          <textarea
            id="cell-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="w-full rounded-md border border-stone-300 px-2 py-1.5 text-sm"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={saving} onClick={() => onSave(text, intensity, note)}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </div>
      </div>
    </div>
  );
}
