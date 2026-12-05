import type { Cell, Intensity } from "./types";

export const INTENSITIES: Intensity[] = ["easiest", "easy", "moderate", "hard", "rest"];

interface IntensityStyle {
  label: string;
  /** Colour written to the sheet. Matches the Google Sheets palette already in use. */
  sheet: string;
  /** Saturated version for charts and small swatches (the sheet tints are too pale). */
  chart: string;
}

export const INTENSITY: Record<Intensity, IntensityStyle> = {
  easiest: { label: "Easiest", sheet: "#d9ead3", chart: "#7cb562" },
  easy: { label: "Easy", sheet: "#b6d7a8", chart: "#3d7a2c" },
  moderate: { label: "Moderate", sheet: "#ffe599", chart: "#d19a00" },
  hard: { label: "Hard", sheet: "#e6b8af", chart: "#c4422b" },
  rest: { label: "Rest / other", sheet: "#efefef", chart: "#a3a3a3" },
};

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function hsl(hex: string) {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d < 0.04) return { h: 0, s: 0, l };
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s: d, l };
}

/**
 * Map any fill to an intensity by hue, so the different shades of yellow/red/green
 * already in the sheet (light yellow 3, light yellow 2, light red berry 2, ...) all
 * classify. Light green (high lightness) is "easiest", darker green is "easy".
 */
export function intensityOf(color: string | null): Intensity | null {
  if (!color) return null;
  const c = color.toLowerCase();
  if (c === "#ffffff") return null;
  const { h, s, l } = hsl(c);
  if (s === 0) return "rest";
  if (h >= 75 && h < 170) return l >= 0.85 ? "easiest" : "easy";
  if (h >= 30 && h < 75) return "moderate";
  if (h < 30 || h >= 300) return "hard";
  return "rest";
}

export function cellIntensity(cell: Cell): Intensity | null {
  return intensityOf(cell.color);
}

/** Keep the user's exact shade when the intensity is unchanged, otherwise use the canonical one. */
export function colorFor(intensity: Intensity, existing: string | null): string {
  if (existing && intensityOf(existing) === intensity) return existing;
  return INTENSITY[intensity].sheet;
}

/** Guess how a planned session will feel from its wording, used to pre-select the picker. */
export function suggestIntensity(text: string): Intensity {
  const t = text.toLowerCase();
  if (!t.trim() || /^(rest|core snack|mountain legs|walking|lots of walking|massage|travel)/.test(t))
    return "rest";
  if (/\bhard\b|threshold|5k effort|10k effort|fast\/|x \(|race|marathon|championship/.test(t)) return "hard";
  if (/\bmod\b|easy\/mod|steady|1-hour effort|tempo/.test(t)) return "moderate";
  if (/very easy/.test(t)) return "easiest";
  return "easy";
}
