// Pure helpers for showing diagnosis results. No React, so they are easy to test.

/** "over 99%" / "under 1%" instead of "100.0%" / "0.0%": a model is never certain. */
export function formatProbability(p) {
  if (p === null || p === undefined || Number.isNaN(Number(p))) return "—";
  const value = Number(p);
  if (value >= 0.995) return "over 99%";
  if (value <= 0.005) return "under 1%";
  return `${(value * 100).toFixed(value >= 0.1 && value <= 0.9 ? 0 : 1)}%`;
}

/** The API sends naive UTC timestamps ("2026-12-04T09:24:45"); read them as UTC. */
export function parseApiDate(value) {
  if (!value) return null;
  const text = String(value);
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(text);
  const date = new Date(hasZone ? text : `${text.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatDateTime(value) {
  const date = parseApiDate(value);
  if (!date) return "";
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Parse an admin-entered reference range like "6-28", "70 – 200", "<5", ">= 1.2". */
export function parseRange(text) {
  if (!text) return null;
  const s = String(text).replace(/,/g, "").trim();
  const num = "(-?\\d+(?:\\.\\d+)?)";
  let m = s.match(new RegExp(`^${num}\\s*(?:-|–|—|to)\\s*${num}`, "i"));
  if (m) {
    const low = Number(m[1]);
    const high = Number(m[2]);
    return low <= high ? { low, high } : { low: high, high: low };
  }
  m = s.match(new RegExp(`^(<=?|≤)\\s*${num}`));
  if (m) return { low: null, high: Number(m[2]) };
  m = s.match(new RegExp(`^(>=?|≥)\\s*${num}`));
  if (m) return { low: Number(m[2]), high: null };
  return null;
}

/** Lab-report flag: "H" above range, "L" below range, "" inside or unknown. */
export function flagValue(value, rangeText) {
  const range = parseRange(rangeText);
  const v = Number(value);
  if (!range || value === "" || value === null || value === undefined || Number.isNaN(v)) {
    return "";
  }
  if (range.high !== null && v > range.high) return "H";
  if (range.low !== null && v < range.low) return "L";
  return "";
}

/**
 * Geometry for a small range gauge: where the reference band sits on a 0–100 track
 * and where the value's dot goes. A two-sided range takes the middle half of the
 * track, so values somewhat outside it are still visible; far-out values are clamped.
 * Returns null when the range can't be parsed.
 */
export function rangePosition(value, rangeText) {
  const range = parseRange(rangeText);
  if (!range) return null;

  let min;
  let max;
  if (range.low !== null && range.high !== null) {
    const span = range.high - range.low || Math.abs(range.high) || 1;
    min = range.low - span / 2;
    max = range.high + span / 2;
  } else if (range.high !== null) {
    min = Math.min(0, range.high);
    max = range.high + Math.abs(range.high - min) || 1;
  } else {
    min = Math.min(0, range.low);
    max = range.low + Math.abs(range.low - min) || 1;
  }

  const pos = (x) => Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100));
  const bandStart = range.low === null ? 0 : pos(range.low);
  const bandEnd = range.high === null ? 100 : pos(range.high);

  const given = !(value === "" || value === null || value === undefined || Number.isNaN(Number(value)));
  return {
    bandStart,
    bandEnd,
    dot: given ? pos(Number(value)) : null,
    outside: given ? flagValue(value, rangeText) : "",
  };
}

/**
 * Whether a class name reads as a reassuring outcome ("Benign", "Negative",
 * "No Heart Disease", "NonDemented", "Blood Donors"). Used only to choose colour:
 * the alert colour is reserved for non-reassuring classes.
 */
export function isReassuringClass(name) {
  if (!name) return false;
  return /\b(benign|negative|normal|healthy|donors?)\b|^no[\s_-]|^non[\s_-]?|^not[\s_-]/i.test(
    String(name).trim()
  );
}

/** Below this top probability the page says the model is uncertain. */
export const UNCERTAIN_BELOW = 0.6;

/** Patient age as entered on the form: a whole number of years, 0–120. */
export function isValidAge(age) {
  const n = Number(age);
  return age !== "" && Number.isInteger(n) && n >= 0 && n <= 120;
}

/** The unit to print beside a value. Words that only say there is none are left out. */
export function displayUnit(unit) {
  const text = String(unit ?? "").trim();
  return /^(dimensionless|unit-?less|none|no unit|n\/?a|-|–|—)?$/i.test(text) ? "" : text;
}
