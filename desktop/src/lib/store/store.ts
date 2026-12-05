import type { Build, CellEdit, DataSource } from "../types";

export interface Store {
  readonly source: DataSource;
  load(): Promise<Build[]>;
  /** Applies all edits, or none if any target cell changed since the client loaded it. */
  write(edits: CellEdit[]): Promise<void>;
  addBuild(name: string): Promise<void>;
}

export class ConflictError extends Error {
  constructor(
    public edit: CellEdit,
    public currentText: string,
  ) {
    super(
      `"${edit.build}" row ${edit.row} was changed in the sheet since you loaded it. The latest version is loaded — check it, then save again.`,
    );
  }
}
