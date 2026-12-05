import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { colorFor } from "../intensity";
import type { Build, CellEdit, Week } from "../types";
import { ConflictError, type Store } from "./store";
import { fetchPublicXlsx } from "./xlsx";

const FILE = path.join(process.cwd(), ".data", "workbook.json");
const norm = (s: string) => s.replace(/\r\n/g, "\n").trim();

/**
 * Sandbox store: a JSON copy of the sheet on disk, seeded from the public export.
 * Lets you try planning/logging without Google credentials and without touching the real sheet.
 */
export class LocalStore implements Store {
  readonly source = "local" as const;

  constructor(private spreadsheetId: string) {}

  async load(): Promise<Build[]> {
    try {
      return JSON.parse(await readFile(FILE, "utf8")) as Build[];
    } catch {
      return this.reset();
    }
  }

  async reset(): Promise<Build[]> {
    const builds = await fetchPublicXlsx(this.spreadsheetId);
    await this.save(builds);
    return builds;
  }

  private async save(builds: Build[]) {
    await mkdir(path.dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(builds, null, 1));
  }

  async write(edits: CellEdit[]): Promise<void> {
    const builds = await this.load();
    for (const e of edits) {
      const b = builds.find((x) => x.name === e.build);
      if (!b) throw new Error(`No sheet named "${e.build}".`);
      let week = b.weeks.find((w) => w.row === e.row);
      while (!week) {
        const row = (b.weeks.at(-1)?.row ?? 1) + 1;
        const w: Week = {
          row,
          label: { text: "", color: null },
          days: Array.from({ length: 7 }, () => ({ text: "", color: null })),
        };
        b.weeks.push(w);
        if (row === e.row) week = w;
      }
      const cell = e.col === 0 ? week.label : week.days[e.col - 1];
      if (e.expectedText !== undefined && norm(cell.text) !== norm(e.expectedText)) throw new ConflictError(e, cell.text);
      cell.text = e.text;
      if (e.intensity !== undefined) cell.color = e.intensity ? colorFor(e.intensity, cell.color) : null;
      if (e.note !== undefined) {
        if (e.note.trim()) cell.note = e.note.trim();
        else delete cell.note;
      }
    }
    await this.save(builds);
  }

  async addBuild(name: string): Promise<void> {
    const builds = await this.load();
    if (builds.some((b) => b.name === name)) throw new Error(`A sheet named "${name}" already exists.`);
    builds.unshift({ name, sheetId: Date.now(), weeks: [] });
    await this.save(builds);
  }
}
