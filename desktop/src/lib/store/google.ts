import "server-only";
import { JWT } from "google-auth-library";
import { colorFor } from "../intensity";
import type { Build, Cell, CellEdit } from "../types";
import { gridToWeeks } from "./xlsx";
import { ConflictError, type Store } from "./store";

const API = "https://sheets.googleapis.com/v4/spreadsheets";

interface Color {
  red?: number;
  green?: number;
  blue?: number;
}
interface CellData {
  formattedValue?: string;
  note?: string;
  effectiveFormat?: { backgroundColor?: Color };
}
interface SheetData {
  properties: { sheetId: number; title: string; index: number; gridProperties: { rowCount: number } };
  data?: { startRow?: number; startColumn?: number; rowData?: { values?: CellData[] }[] }[];
}

function toHex(c?: Color): string | null {
  if (!c) return null;
  const hex = [c.red ?? 0, c.green ?? 0, c.blue ?? 0]
    .map((v) => Math.round(v * 255).toString(16).padStart(2, "0"))
    .join("");
  return hex === "ffffff" ? null : `#${hex}`;
}

function toColor(hex: string): Color {
  const h = hex.replace("#", "");
  return {
    red: parseInt(h.slice(0, 2), 16) / 255,
    green: parseInt(h.slice(2, 4), 16) / 255,
    blue: parseInt(h.slice(4, 6), 16) / 255,
  };
}

function toCell(v?: CellData): Cell {
  const cell: Cell = { text: v?.formattedValue ?? "", color: toHex(v?.effectiveFormat?.backgroundColor) };
  if (v?.note) cell.note = v.note;
  return cell;
}

const norm = (s: string) => s.replace(/\r\n/g, "\n").trim();
const a1 = (title: string, row: number, col: number) =>
  `'${title.replace(/'/g, "''")}'!${String.fromCharCode(65 + col)}${row}`;

export class GoogleSheetsStore implements Store {
  readonly source = "google" as const;
  private client: JWT;

  constructor(
    private spreadsheetId: string,
    email: string,
    privateKey: string,
  ) {
    this.client = new JWT({
      email,
      key: privateKey.replace(/\\n/g, "\n"),
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
  }

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const { token } = await this.client.getAccessToken();
    const res = await fetch(`${API}/${this.spreadsheetId}${path}`, {
      ...init,
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...init?.headers },
    });
    if (!res.ok) {
      const body = await res.text();
      if (res.status === 403)
        throw new Error(
          `Google denied access (403). Share the sheet with ${this.client.email} as an Editor. ${body.slice(0, 200)}`,
        );
      throw new Error(`Google Sheets API ${res.status}: ${body.slice(0, 300)}`);
    }
    return res.json() as Promise<T>;
  }

  private batchUpdate(requests: unknown[]) {
    return this.call<{ replies: Record<string, unknown>[] }>(":batchUpdate", {
      method: "POST",
      body: JSON.stringify({ requests }),
    });
  }

  private async sheetProps() {
    const r = await this.call<{ sheets: SheetData[] }>("?fields=sheets.properties");
    return r.sheets.map((s) => s.properties);
  }

  async load(): Promise<Build[]> {
    const fields =
      "sheets(properties(sheetId,title,index,gridProperties.rowCount),data.rowData.values(formattedValue,note,effectiveFormat.backgroundColor))";
    const r = await this.call<{ sheets: SheetData[] }>(
      `?includeGridData=true&fields=${encodeURIComponent(fields)}`,
    );
    return r.sheets
      .sort((a, b) => a.properties.index - b.properties.index)
      .map((s) => {
        const rows = s.data?.[0]?.rowData ?? [];
        const grid = rows.map((row) => Array.from({ length: 8 }, (_, c) => toCell(row.values?.[c])));
        return { name: s.properties.title, sheetId: s.properties.sheetId, weeks: gridToWeeks(grid) };
      });
  }

  async write(edits: CellEdit[]): Promise<void> {
    if (!edits.length) return;
    const props = await this.sheetProps();
    const byTitle = new Map(props.map((p) => [p.title, p]));

    // Make sure the grid is tall enough for new weeks.
    const grow: unknown[] = [];
    for (const [title, p] of byTitle) {
      const maxRow = Math.max(0, ...edits.filter((e) => e.build === title).map((e) => e.row));
      if (maxRow > p.gridProperties.rowCount)
        grow.push({
          appendDimension: { sheetId: p.sheetId, dimension: "ROWS", length: maxRow - p.gridProperties.rowCount + 20 },
        });
    }
    for (const e of edits) if (!byTitle.has(e.build)) throw new Error(`No sheet named "${e.build}".`);
    if (grow.length) await this.batchUpdate(grow);

    // Read the current state of every target cell: for conflict detection and to keep existing shades.
    const ranges = edits.map((e) => `ranges=${encodeURIComponent(a1(e.build, e.row, e.col))}`).join("&");
    const fields = "sheets(properties.title,data(startRow,startColumn,rowData.values(formattedValue,effectiveFormat.backgroundColor)))";
    const current = await this.call<{ sheets: SheetData[] }>(
      `?includeGridData=true&${ranges}&fields=${encodeURIComponent(fields)}`,
    );
    const lookup = new Map<string, Cell>();
    for (const s of current.sheets)
      for (const d of s.data ?? []) {
        const v = d.rowData?.[0]?.values?.[0];
        lookup.set(`${s.properties.title}|${(d.startRow ?? 0) + 1}|${d.startColumn ?? 0}`, toCell(v));
      }

    const requests = edits.map((e) => {
      const existing = lookup.get(`${e.build}|${e.row}|${e.col}`) ?? { text: "", color: null };
      if (e.expectedText !== undefined && norm(existing.text) !== norm(e.expectedText))
        throw new ConflictError(e, existing.text);
      const value: Record<string, unknown> = {};
      const fields = ["userEnteredValue"];
      if (e.text) value.userEnteredValue = { stringValue: e.text };
      if (e.intensity !== undefined) {
        fields.push("userEnteredFormat.backgroundColor");
        if (e.intensity) value.userEnteredFormat = { backgroundColor: toColor(colorFor(e.intensity, existing.color)) };
      }
      if (e.note !== undefined) {
        fields.push("note");
        if (e.note.trim()) value.note = e.note.trim();
      }
      return {
        updateCells: {
          range: {
            sheetId: byTitle.get(e.build)!.sheetId,
            startRowIndex: e.row - 1,
            endRowIndex: e.row,
            startColumnIndex: e.col,
            endColumnIndex: e.col + 1,
          },
          rows: [{ values: [value] }],
          fields: fields.join(","),
        },
      };
    });
    await this.batchUpdate(requests);
  }

  /** New builds copy the newest build's sheet (keeping its column widths and formatting) and clear it. */
  async addBuild(name: string): Promise<void> {
    const props = await this.sheetProps();
    if (props.some((p) => p.title === name)) throw new Error(`A sheet named "${name}" already exists.`);
    const template = [...props].sort((a, b) => a.index - b.index)[0];
    if (!template) {
      await this.batchUpdate([{ addSheet: { properties: { title: name, index: 0 } } }]);
      return;
    }
    const r = await this.batchUpdate([
      { duplicateSheet: { sourceSheetId: template.sheetId, insertSheetIndex: 0, newSheetName: name } },
    ]);
    const newId = (r.replies[0].duplicateSheet as { properties: { sheetId: number } }).properties.sheetId;
    await this.batchUpdate([
      {
        updateCells: {
          range: { sheetId: newId, startRowIndex: 1, startColumnIndex: 0, endColumnIndex: 8 },
          fields: "userEnteredValue,note,userEnteredFormat.backgroundColor",
        },
      },
    ]);
  }
}
