"use client";

import { useEffect, useState, useTransition } from "react";
import { addBuild, reloadWorkbook, resetSandbox, saveCells } from "@/app/actions";
import type { ActionResult, CellEdit, Workbook } from "@/lib/types";
import { Dashboard } from "./Dashboard";
import { Logger } from "./Logger";
import { Planner } from "./Planner";
import { SheetView } from "./SheetView";
import { Button, cx } from "./ui";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "plan", label: "Plan week" },
  { id: "log", label: "Log" },
  { id: "sheet", label: "Sheet" },
] as const;
export type Tab = (typeof TABS)[number]["id"];

export type Save = (edits: CellEdit[]) => Promise<boolean>;

export function App({ initial, initialTab, initialBuild }: { initial: Workbook; initialTab: string; initialBuild: string }) {
  const [workbook, setWorkbook] = useState(initial);
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t.id === initialTab)?.id ?? "dashboard");
  const [buildName, setBuildName] = useState(
    () => initial.builds.find((b) => b.name === initialBuild)?.name ?? initial.builds[0]?.name ?? "",
  );
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [newBuild, setNewBuild] = useState<string | null>(null);

  // Keep tab and build in the URL so a refresh lands in the same place.
  useEffect(() => {
    const p = new URLSearchParams({ tab, build: buildName });
    window.history.replaceState(null, "", `?${p}`);
  }, [tab, buildName]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.ok ? 2500 : 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const apply = (r: ActionResult, success: string) => {
    if (r.workbook) setWorkbook(r.workbook);
    setToast(r.ok ? { ok: true, text: success } : { ok: false, text: r.error });
    return r.ok;
  };

  const save: Save = (edits) =>
    new Promise((resolve) =>
      startTransition(async () => {
        const where = workbook.source === "google" ? "Google Sheet" : "local sandbox";
        resolve(apply(await saveCells(edits), `Saved ${edits.length} cell${edits.length > 1 ? "s" : ""} to the ${where}`));
      }),
    );

  const build = workbook.builds.find((b) => b.name === buildName) ?? workbook.builds[0];

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              {/* eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art SVG, no optimisation needed */}
              <img src="/awo-heart.svg" alt="" width={18} height={16} style={{ imageRendering: "pixelated" }} />
              Awo
            </span>
            <a
              href={workbook.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className={cx(
                "rounded-full px-2 py-0.5 text-[11px] font-medium",
                workbook.source === "google" ? "bg-emerald-50 text-emerald-800" : "bg-amber-50 text-amber-800",
              )}
              title={
                workbook.source === "google"
                  ? "Reading and writing your Google Sheet"
                  : "Editing a local copy. Add Google credentials (see README) to save to the sheet."
              }
            >
              {workbook.source === "google" ? "Google Sheets" : "Local sandbox"}
            </a>
          </div>

          <nav className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cx(
                  "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium",
                  tab === t.id ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100",
                )}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {newBuild === null ? (
              <>
                <label className="sr-only" htmlFor="build">
                  Build
                </label>
                <select
                  id="build"
                  value={build?.name}
                  onChange={(e) => (e.target.value === "__new" ? setNewBuild("") : setBuildName(e.target.value))}
                  className="rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
                >
                  {workbook.builds.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                  <option value="__new">+ New build…</option>
                </select>
              </>
            ) : (
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = newBuild;
                  startTransition(async () => {
                    if (apply(await addBuild(name), `Created build “${name}”`)) {
                      setBuildName(name.trim());
                      setNewBuild(null);
                      setTab("plan");
                    }
                  });
                }}
              >
                <input
                  autoFocus
                  value={newBuild}
                  onChange={(e) => setNewBuild(e.target.value)}
                  placeholder="Build name, e.g. Berlin"
                  className="w-44 rounded-md border border-stone-300 px-2 py-1.5 text-sm"
                />
                <Button variant="primary" disabled={!newBuild.trim() || pending}>
                  Create
                </Button>
                <Button type="button" variant="ghost" onClick={() => setNewBuild(null)}>
                  Cancel
                </Button>
              </form>
            )}
            <Button
              variant="ghost"
              disabled={pending}
              title="Reload from the sheet"
              onClick={() => startTransition(async () => void apply(await reloadWorkbook(), "Reloaded"))}
            >
              {pending ? "…" : "↻"}
            </Button>
          </div>
        </div>
      </header>

      {workbook.source === "local" && (
        <div className="border-b border-amber-200 bg-amber-50 text-sm text-amber-900">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2">
            <span>
              <strong>Sandbox mode:</strong> edits go to a local copy (<code>.data/workbook.json</code>), not your Google Sheet. Add a
              service account (README) to save for real.
            </span>
            <button
              className="ml-auto underline underline-offset-2"
              disabled={pending}
              onClick={() => {
                if (confirm("Discard local edits and re-copy the Google Sheet?"))
                  startTransition(async () => void apply(await resetSandbox(), "Sandbox reset from the Google Sheet"));
              }}
            >
              Reset from Google Sheet
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {!build ? (
          <p className="text-sm text-stone-500">No builds yet. Create one from the build menu.</p>
        ) : tab === "dashboard" ? (
          <Dashboard workbook={workbook} build={build} />
        ) : tab === "plan" ? (
          <Planner key={build.name} workbook={workbook} build={build} save={save} saving={pending} />
        ) : tab === "log" ? (
          <Logger key={build.name} build={build} save={save} saving={pending} onPlan={() => setTab("plan")} />
        ) : (
          <SheetView build={build} save={save} saving={pending} />
        )}
      </main>

      {toast && (
        <div
          role="status"
          className={cx(
            "fixed bottom-4 left-1/2 z-50 max-w-[calc(100%-2rem)] -translate-x-1/2 rounded-lg px-4 py-2 text-sm shadow-lg",
            toast.ok ? "bg-stone-900 text-white" : "bg-red-700 text-white",
          )}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
