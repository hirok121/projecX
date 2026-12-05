// DeepMed design tokens — the single source for colours, type and shape.
// Contrast ratios are against white (WCAG 2.1). Text colours must stay >= 4.5:1.
// See context/design-suggestions.md §8 (local notes) for the reasoning.

export const colors = {
  ink: "#16302F", // body text, headings            14.0:1
  muted: "#4A5E5C", // secondary text                  6.9:1
  subtle: "#5E716F", // lightest allowed text colour    5.2:1
  primary: "#0E6B66", // buttons, links, focus, bars      6.3:1
  primaryDark: "#0A5450", // hover / pressed                  8.8:1
  primarySoft: "#E6F2F0", // selected rows, chips (primary text on it 5.5:1)
  primaryTint: "#CFE6E3", // borders on soft backgrounds
  surface: "#F5F8F8", // page background
  paper: "#FFFFFF",
  line: "#D5DFDE", // dividers, empty bar track (decorative)
  fieldBorder: "#768A88", // input borders                    3.7:1 (UI >= 3:1)
  caution: "#A15C07", // out-of-range values, warnings     5.2:1
  cautionSoft: "#FBF1E3",
  risk: "#B42318", // high-risk result, destructive     6.6:1
  riskSoft: "#FBEAE8",
};

export const fontFamily =
  '"Atkinson Hyperlegible Next", "Atkinson Hyperlegible", system-ui, -apple-system, "Segoe UI", sans-serif';

// 1.25 type scale, 16px body
export const type = {
  xs: "0.8rem", // 12.8
  sm: "0.875rem", // 14
  base: "1rem", // 16
  md: "1.25rem", // 20
  lg: "1.5625rem", // 25
  xl: "1.953rem", // 31
  xxl: "2.441rem", // 39
};

export const radius = { control: 6, panel: 10 };

// Numbers in lab values / probabilities line up in columns
export const tabularNums = { fontVariantNumeric: "tabular-nums" };
