export const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

/** How the day felt, encoded in the sheet as the cell's background colour. */
export type Intensity = "easiest" | "easy" | "moderate" | "hard" | "rest";

export interface Cell {
  text: string;
  /** Background colour as #RRGGBB, or null when the cell has no fill. */
  color: string | null;
  /** The cell's note in Google Sheets (shown there as a corner triangle). */
  note?: string;
}

export interface Week {
  /** 1-based spreadsheet row. Week number in the build is row - 1. */
  row: number;
  label: Cell;
  /** Monday..Sunday, columns B..H. */
  days: Cell[];
}

export interface Build {
  name: string;
  sheetId: number;
  weeks: Week[];
}

export type DataSource = "google" | "local";

export interface Workbook {
  source: DataSource;
  spreadsheetUrl: string;
  builds: Build[];
  loadedAt: string;
}

/** One cell write. `intensity: undefined` leaves the fill alone, `null` clears it. */
export interface CellEdit {
  build: string;
  row: number;
  /** 0 = week label (column A), 1..7 = Monday..Sunday. */
  col: number;
  text: string;
  intensity?: Intensity | null;
  /** `undefined` leaves the note alone, an empty string removes it. */
  note?: string;
  /** Text the client last saw; the write is refused if the sheet has changed since. */
  expectedText?: string;
}

export type ActionResult =
  | { ok: true; workbook: Workbook }
  | { ok: false; error: string; workbook?: Workbook };
