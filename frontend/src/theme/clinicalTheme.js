// Global MUI theme built from tokens.js. Pages that define their own theme
// (NavBar, Footer, WebsiteTheme, AppTheme) also read from tokens.js.
import { createTheme } from "@mui/material/styles";
import { colors, fontFamily, radius, type } from "./tokens";

const clinicalTheme = createTheme({
  palette: {
    primary: {
      main: colors.primary,
      dark: colors.primaryDark,
      light: colors.primaryTint,
      contrastText: "#FFFFFF",
    },
    secondary: { main: colors.muted, contrastText: "#FFFFFF" },
    error: { main: colors.risk },
    warning: { main: colors.caution },
    success: { main: colors.primary },
    info: { main: colors.primary },
    text: { primary: colors.ink, secondary: colors.muted },
    background: { default: colors.surface, paper: colors.paper },
    divider: colors.line,
  },
  typography: {
    fontFamily,
    fontSize: 16,
    htmlFontSize: 16,
    h1: { fontSize: type.xxl, fontWeight: 700, lineHeight: 1.15 },
    h2: { fontSize: type.xxl, fontWeight: 700, lineHeight: 1.15 },
    h3: { fontSize: type.xl, fontWeight: 700, lineHeight: 1.2 },
    h4: { fontSize: type.xl, fontWeight: 700, lineHeight: 1.2 },
    h5: { fontSize: type.lg, fontWeight: 700, lineHeight: 1.25 },
    h6: { fontSize: type.md, fontWeight: 700, lineHeight: 1.3 },
    subtitle1: { fontSize: type.base, fontWeight: 700 },
    subtitle2: { fontSize: type.sm, fontWeight: 700 },
    body1: { fontSize: type.base, lineHeight: 1.5 },
    body2: { fontSize: type.sm, lineHeight: 1.5 },
    caption: { fontSize: type.xs, lineHeight: 1.4 },
    button: { textTransform: "none", fontWeight: 700, letterSpacing: 0 },
    overline: { textTransform: "none", letterSpacing: 0, fontWeight: 700 },
  },
  shape: { borderRadius: radius.control },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: radius.control } },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: { borderRadius: radius.panel },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        notchedOutline: { borderColor: colors.fieldBorder },
      },
    },
    MuiChip: {
      styleOverrides: { root: { borderRadius: radius.control } },
    },
    MuiButtonBase: {
      styleOverrides: {
        root: {
          "&.Mui-focusVisible": {
            outline: `3px solid ${colors.primary}`,
            outlineOffset: 2,
          },
        },
      },
    },
  },
});

export default clinicalTheme;
