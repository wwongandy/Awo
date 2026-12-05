import "server-only";
import { getStore, spreadsheetUrl } from "./store";
import type { Workbook } from "./types";

export async function getWorkbook(): Promise<Workbook> {
  const store = getStore();
  return {
    source: store.source,
    spreadsheetUrl,
    builds: await store.load(),
    loadedAt: new Date().toISOString(),
  };
}
