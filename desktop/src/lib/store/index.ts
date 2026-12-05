import "server-only";
import { readFileSync } from "node:fs";
import { DEFAULT_SPREADSHEET_ID } from "../config";
import { GoogleSheetsStore } from "./google";
import { LocalStore } from "./local";
import type { Store } from "./store";

export const spreadsheetId = process.env.GOOGLE_SHEET_ID || DEFAULT_SPREADSHEET_ID;
export const spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

function serviceAccount(): { email: string; key: string } | null {
  const file = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE;
  if (file) {
    const json = JSON.parse(readFileSync(file, "utf8"));
    return { email: json.client_email, key: json.private_key };
  }
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY;
  return email && key ? { email, key } : null;
}

let store: Store | undefined;

/** Google Sheets when service-account credentials are configured (or DATA_SOURCE=google), else the local sandbox. */
export function getStore(): Store {
  if (store) return store;
  const sa = serviceAccount();
  const wantGoogle = process.env.DATA_SOURCE ? process.env.DATA_SOURCE === "google" : !!sa;
  if (wantGoogle) {
    if (!sa)
      throw new Error(
        "DATA_SOURCE=google but no credentials: set GOOGLE_SERVICE_ACCOUNT_KEY_FILE, or GOOGLE_SERVICE_ACCOUNT_EMAIL + GOOGLE_PRIVATE_KEY.",
      );
    store = new GoogleSheetsStore(spreadsheetId, sa.email, sa.key);
  } else {
    store = new LocalStore(spreadsheetId);
  }
  return store;
}
