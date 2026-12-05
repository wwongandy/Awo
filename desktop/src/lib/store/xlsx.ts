import ExcelJS from "exceljs";
import type { Build, Cell, Week } from "../types";

/** Reads the workbook from Google's public xlsx export (works for "anyone with the link" sheets). */
export async function fetchPublicXlsx(spreadsheetId: string): Promise<Build[]> {
  const res = await fetch(`https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=xlsx`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Could not download the sheet export (HTTP ${res.status}). Is link sharing on?`);
  return parseXlsx(await res.arrayBuffer());
}

export async function parseXlsx(data: ArrayBuffer): Promise<Build[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  return wb.worksheets.map((ws, i) => {
    const grid: Cell[][] = [];
    ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const cells: Cell[] = [];
      for (let c = 1; c <= 8; c++) {
        const cell = row.getCell(c);
        const fill = cell.fill as ExcelJS.FillPattern | undefined;
        const argb = fill?.type === "pattern" && fill.pattern !== "none" ? fill.fgColor?.argb : undefined;
        const out: Cell = { text: cellText(cell.value), color: argb ? `#${argb.slice(-6).toLowerCase()}` : null };
        const note = noteText(cell.note);
        if (note) out.note = note;
        cells.push(out);
      }
      grid[rowNumber - 1] = cells;
    });
    return { name: ws.name, sheetId: ws.id ?? i, weeks: gridToWeeks(grid) };
  });
}

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object" && "richText" in v) return v.richText.map((r) => r.text).join("");
  if (typeof v === "object" && "result" in v) return String(v.result ?? "");
  return String(v);
}

function noteText(n: ExcelJS.Cell["note"] | undefined): string {
  if (!n) return "";
  if (typeof n === "string") return n.trim();
  return (n.texts ?? []).map((t) => t.text).join("").trim();
}

const EMPTY: Cell = { text: "", color: null };

/** Rows 2.. become weeks, up to the last row that has any content (future race markers included). */
export function gridToWeeks(grid: (Cell[] | undefined)[]): Week[] {
  let last = 0;
  grid.forEach((r, i) => {
    if (i > 0 && r?.some((c) => c.text.trim())) last = i;
  });
  const weeks: Week[] = [];
  for (let i = 1; i <= last; i++) {
    const r = grid[i] ?? [];
    weeks.push({
      row: i + 1,
      label: r[0] ?? EMPTY,
      days: Array.from({ length: 7 }, (_, d) => r[d + 1] ?? EMPTY),
    });
  }
  return weeks;
}
