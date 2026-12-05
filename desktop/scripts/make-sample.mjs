// Writes sample/awo-sample.xlsx: a made-up training sheet laid out the way both Awo apps expect.
// Import it into Google Sheets (File → Import → Upload) to get a sheet to point the apps at.
// Run from desktop/: node scripts/make-sample.mjs
import ExcelJS from "exceljs";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

// Same sheet colours the apps write (INTENSITY in src/lib/intensity.ts).
const C = { easiest: "D9EAD3", easy: "B6D7A8", moderate: "FFE599", hard: "E6B8AF", rest: "EFEFEF" };
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// A cell: plain text = planned (no colour); [text, intensity] = logged; [text, intensity, note] adds a comment.
// "actual /\n\nplan" records a day that went differently from the plan.
const builds = [
  {
    // Newest build first: the apps treat the first tab as the current build.
    name: "Spring 10K",
    weeks: [
      [["Base Rebuild", "easy"],
        ["Rest", "rest"], ["5 mi easy", "easy"], ["6 mi easy plus 4 x 20 second strides", "easiest"],
        ["45 min easy x-train\n\nCore strength routine", "easy"], ["Rest", "rest"], ["8 mi easy", "easy"], ["5 mi very easy", "easiest"]],
      [["Getting Going", "moderate"],
        ["Rest", "rest"],
        ["1.5 mi easy warm-up, 6 x 3 min at 10K effort with 2 min jog, 1.5 mi easy cooldown", "hard", "Felt smooth. Last rep was the fastest."],
        ["5 mi easy", "easy"], ["40 min easy x-train\n\nFull strength routine", "easy"], ["Rest", "rest"],
        ["10 mi easy with 15 min mod", "moderate"], ["4 mi very easy", "easiest"]],
      [["Head Cold", "moderate"],
        ["Rest", "rest"],
        ["Rest /\n\n1.5 mi easy warm-up, 5 x 4 min at 10K effort with 2 min jog, 1.5 mi easy cooldown", "rest", "Woke up with a sore throat."],
        ["Sick /\n\n6 mi easy", "rest"], ["4 mi very easy", "easiest"], ["Rest", "rest"],
        ["7 mi easy /\n\n11 mi easy", "easy", "Cut short, still not 100%."], ["5 mi easy", "easy"]],
      // The week in progress: the first half is logged, the rest is still the plan.
      [["Back On Track", null],
        ["Rest", "rest"],
        ["2 mi easy warm-up, 3 x 8 min at threshold with 2 min jog, 2 mi easy cooldown", "hard", "Windy on the back straight."],
        ["6 mi easy plus 4 x 20 second hills", "easy"],
        "45 min easy x-train\n\nFull strength routine", "Rest", "12 mi easy with last 2 mi steady", "5 mi very easy"],
      [["Peak Week", null],
        "Rest", "1.5 mi easy warm-up, 8 x 2 min at 5K effort with 90 sec jog, 1.5 mi easy cooldown", "6 mi easy",
        "40 min easy x-train\n\nCore strength routine", "Rest", "13 miles easy", "5 mi very easy"],
      [["Race Week", null],
        "Rest", "5 mi easy plus 4 x 20 second strides", "1.5 mi easy warm-up, 3 x 3 min at 10K effort, 1.5 mi easy cooldown",
        "Rest", "3 mi very easy", "Spring 10K Championship", "Rest"],
    ],
  },
  {
    name: "Winter Half",
    weeks: [
      [["Foundations", "easy"],
        ["Rest", "rest"], ["5 mi easy", "easy"], ["6 mi easy", "easy"], ["40 min easy x-train", "easiest"],
        ["Rest", "rest"], ["10 mi easy", "easy"], ["4 mi very easy", "easiest"]],
      [["Hills", "moderate"],
        ["Rest", "rest"], ["5 mi easy with 6 x 60 second uphill", "moderate"], ["6 mi easy", "easy"],
        ["45 min easy x-train\n\nFull strength routine", "easy"], ["Rest", "rest"],
        ["11 miles easy/mod with 2 x 2 miles at half marathon effort", "hard", "Second rep felt hard. Need gels."],
        ["5 mi very easy", "easiest"]],
      [["Sharpening", "moderate"],
        ["Rest", "rest"], ["1.5 mi easy warm-up, 4 x 5 min at threshold with 90 sec jog, 1.5 mi easy cooldown", "hard"],
        ["6 mi easy", "easy"], ["Travel Day", "rest"], ["Rest", "rest"], ["8 mi easy", "easy"], ["4 mi very easy", "easiest"]],
      [["Race Week", "hard"],
        ["Rest", "rest"], ["5 mi easy plus 4 x 20 second strides", "easiest"], ["Rest", "rest"],
        ["3 mi easy with 3 x 2 min at half marathon effort", "easy"], ["Rest", "rest"], ["2 mi very easy", "easiest"],
        ["Winter Half Marathon", "hard", "1:38:12, a PB! Even splits."]],
    ],
  },
];

const wb = new ExcelJS.Workbook();
for (const b of builds) {
  const ws = wb.addWorksheet(b.name, { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
  ws.columns = [{ width: 18 }, ...DAYS.map(() => ({ width: 30 }))];
  const header = ws.addRow(["Week", ...DAYS]);
  header.font = { bold: true };
  for (const cells of b.weeks) {
    const row = ws.addRow(cells.map((c) => (Array.isArray(c) ? c[0] : c)));
    cells.forEach((c, i) => {
      const cell = row.getCell(i + 1);
      cell.alignment = { wrapText: true, vertical: "top" };
      if (!Array.isArray(c)) return;
      const [, intensity, note] = c;
      if (intensity) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: `FF${C[intensity]}` } };
      if (note) cell.note = note;
    });
  }
}

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../sample/awo-sample.xlsx");
mkdirSync(path.dirname(out), { recursive: true });
await wb.xlsx.writeFile(out);
console.log(`Wrote ${path.relative(process.cwd(), out)}`);
