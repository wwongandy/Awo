/**
 * Assumptions used when the sheet describes a session by time instead of distance.
 * Tune these to your own paces.
 */
export const PACE = {
  /** Minutes per mile for easy running, used to estimate miles of time-based runs. */
  easyMinPerMile: 8,
  /** Minutes per mile for interval/threshold reps given in miles ("2 x 2 miles"). */
  qualityMinPerMile: 6.5,
  /** Minutes per metre for track reps given in metres ("4 x 300"). */
  trackMinPerMetre: 5.5 / 1609,
};

/** A run counts as a workout when it has at least this many minutes of intervals/efforts. */
export const WORKOUT_MIN_QUALITY_MINUTES = 10;

/** Default long-run threshold in miles (adjustable on the dashboard). */
export const DEFAULT_LONG_RUN_MILES = 10;

export const DEFAULT_SPREADSHEET_ID = "1CHTKAUme9bdWqBg5F-mNPJhiXq4q7FbIbBZpbeCcIKQ";
