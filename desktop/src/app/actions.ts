"use server";

import { headers } from "next/headers";
import { isAuthorized } from "@/lib/auth";
import { getStore } from "@/lib/store";
import { LocalStore } from "@/lib/store/local";
import { ConflictError } from "@/lib/store/store";
import type { ActionResult, CellEdit } from "@/lib/types";
import { getWorkbook } from "@/lib/workbook";

async function guard() {
  if (!isAuthorized((await headers()).get("authorization"))) throw new Error("Unauthorized");
}

async function run(fn: () => Promise<void>): Promise<ActionResult> {
  await guard();
  try {
    await fn();
    return { ok: true, workbook: await getWorkbook() };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    // On a conflict, hand back the fresh sheet so the UI shows what changed.
    const workbook = e instanceof ConflictError ? await getWorkbook().catch(() => undefined) : undefined;
    return { ok: false, error, workbook };
  }
}

export async function reloadWorkbook(): Promise<ActionResult> {
  return run(async () => {});
}

export async function saveCells(edits: CellEdit[]): Promise<ActionResult> {
  return run(async () => {
    for (const e of edits) {
      if (!Number.isInteger(e.row) || e.row < 2) throw new Error("Row 1 is the header and can't be edited.");
      if (!Number.isInteger(e.col) || e.col < 0 || e.col > 7) throw new Error("Column out of range.");
      if (e.note !== undefined && (typeof e.note !== "string" || e.note.length > 5000)) throw new Error("Comment is too long.");
    }
    await getStore().write(edits);
  });
}

export async function addBuild(name: string): Promise<ActionResult> {
  return run(async () => {
    const clean = name.trim();
    if (!clean || clean.length > 90 || /[\[\]*?:/\\]/.test(clean)) throw new Error("Use a short sheet name without []*?:/\\.");
    await getStore().addBuild(clean);
  });
}

/** Local sandbox only: throw away local edits and re-copy the Google Sheet. */
export async function resetSandbox(): Promise<ActionResult> {
  return run(async () => {
    const store = getStore();
    if (!(store instanceof LocalStore)) throw new Error("Only the local sandbox can be reset.");
    await store.reset();
  });
}
