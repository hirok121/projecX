import React from "react";
import PropTypes from "prop-types";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { fontFamily as tokenFont } from "./tokens";

// Green theme for website/landing pages
const websiteTheme = createTheme({
  palette: {
    primary: {
      main: "#0E6B66", // Green
      light: "#3F8F89",
      dark: "#0A5450",
      contrastText: "#FFFFFF",
    },
    secondary: {
      main: "#3F8F89",
      light: "#A9D3CF",
      dark: "#0E6B66",
      contrastText: "#FFFFFF",
    },
    background: {
      default: "#F5F8F8",
      paper: "#FFFFFF",
      hero: "#16302F",
      sectionAlternate: "#FFFFFF",
      sectionDefault: "#F5F8F8",
    },
    text: {
      primary: "#16302F",
      secondary: "#4A5E5C",
      heroPrimary: "#16302F",
      heroSecondary: "#4A5E5C",
      disabled: "#5E716F",
    },
    success: {
      main: "#0E6B66",
      light: "#3F8F89",
      dark: "#0A5450",
    },
    error: {
      main: "#B42318",
      light: "#F87171",
      dark: "#B42318",
    },
    warning: {
      main: "#A15C07",
      light: "#FBBF24",
      dark: "#A15C07",
    },
    info: {
      main: "#0E6B66",
      light: "#60A5FA",
      dark: "#0E6B66",
    },
    grey: {
      50: "#F5F8F8",
      100: "#EDF2F2",
      200: "#D5DFDE",
      300: "#C3D0CE",
      400: "#5E716F",
      500: "#4A5E5C",
      600: "#4A5E5C",
      700: "#16302F",
      800: "#16302F",
      900: "#16302F",
    },
    divider: "#D5DFDE",
  },
  typography: {
    fontFamily: tokenFont,
    h1: {
      fontWeight: 600,
      fontSize: "2.5rem",
      lineHeight: 1.3,
      color: "#16302F",
      "@media (min-width:600px)": { fontSize: "3rem" },
      "@media (min-width:900px)": { fontSize: "3.5rem" },
      letterSpacing: "-0.02em",
    },
    h2: {
      fontWeight: 600,
      fontSize: "2rem",
      marginBottom: "1rem",
      color: "#16302F",
      "@media (min-width:600px)": { fontSize: "2.5rem" },
      letterSpacing: "-0.01em",
    },
    h3: {
      fontWeight: 500,
      fontSize: "1.5rem",
      marginBottom: "0.75rem",
      color: "#16302F",
    },
    h4: { fontWeight: 500, fontSize: "1.25rem", color: "#16302F" },

    h5: {
      fontWeight: 600,
      fontSize: "1.25rem",
      lineHeight: 1.5,
      "@media (min-width:600px)": {
        fontSize: "1.5rem",
      },
    },
    h6: {
      fontWeight: 600,
      fontSize: "1rem",
      lineHeight: 1.6,
      "@media (min-width:600px)": {
        fontSize: "1.125rem",
      },
    },
    body1: { fontSize: "1.0625rem", lineHeight: 1.6, color: "#4A5E5C" },
    body2: { fontSize: "0.9375rem", lineHeight: 1.5, color: "#4A5E5C" }, // 6.9:1 on white (was 3.5:1)
    subtitle1: {
      fontSize: "1.125rem",
      color: "#4A5E5C",
      marginBottom: "3rem",
      maxWidth: "70ch",
      marginLeft: "auto",
      marginRight: "auto",
      lineHeight: 1.6,
      "@media (min-width:600px)": { fontSize: "1.1875rem" },
    },
    subtitle2: {
      fontSize: "1rem",
      lineHeight: 1.6,
      fontWeight: 500,
    },
    button: {
      fontWeight: 600,
      textTransform: "none",
      fontSize: "1rem",
    },
    caption: {
      fontSize: "0.75rem",
      lineHeight: 1.5,
      color: "#4A5E5C",
    },
    overline: {
      fontSize: "0.75rem",
      fontWeight: 600,
      lineHeight: 2,
      textTransform: "uppercase",
      letterSpacing: "0.08em",
    },
  },
  shape: {
    borderRadius: 8,
  },
  shadows: [
    "none",
    "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
    "0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06)",
    "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)",
    "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
    "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
    "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
    "0 2px 8px rgba(44, 62, 80, 0.08)",
    "0 4px 16px rgba(44, 62, 80, 0.12)",
    "0 8px 24px rgba(44, 62, 80, 0.15)",
    "0 12px 32px rgba(44, 62, 80, 0.18)",
    "0 16px 40px rgba(44, 62, 80, 0.20)",
    "0 20px 48px rgba(44, 62, 80, 0.22)",
    "0 24px 56px rgba(44, 62, 80, 0.24)",
    "0 28px 64px rgba(44, 62, 80, 0.26)",
    "0 32px 72px rgba(44, 62, 80, 0.28)",
    "0 36px 80px rgba(44, 62, 80, 0.30)",
    "0 40px 88px rgba(44, 62, 80, 0.32)",
    "0 44px 96px rgba(44, 62, 80, 0.34)",
    "0 48px 104px rgba(44, 62, 80, 0.36)",
    "0 52px 112px rgba(44, 62, 80, 0.38)",
    "0 56px 120px rgba(44, 62, 80, 0.40)",
    "0 60px 128px rgba(44, 62, 80, 0.42)",
    "0 64px 136px rgba(44, 62, 80, 0.44)",
    "0 68px 144px rgba(44, 62, 80, 0.46)",
  ],
  components: {
    MuiAppBar: {
      styleOverrides: {
        root: {
          "& .MuiButton-root": {
            fontSize: "1.1rem", // Preserve navbar button font size
          },
          "& .MuiTypography-root": {
            fontSize: "inherit", // Preserve navbar typography
          },
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: "8px",
          textTransform: "none",
          padding: "10px 24px",
          fontWeight: 600,
          fontSize: "1rem",
          boxShadow: "none",
          transition: "all 0.2s ease",
          "&:hover": {
            boxShadow: "none",
          },
        },
        containedPrimary: {
          backgroundColor: "#0E6B66",
          color: "#FFFFFF",
          "&:hover": {
            backgroundColor: "#0A5450",
            transform: "translateY(-1px)",
          },
          "&:active": {
            transform: "translateY(0)",
          },
        },
        outlinedPrimary: {
          borderColor: "#0E6B66",
          color: "#0E6B66",
          borderWidth: "2px",
          "&:hover": {
            backgroundColor: "rgba(14, 107, 102, 0.04)",
            borderColor: "#0A5450",
            borderWidth: "2px",
          },
        },
        textPrimary: {
          color: "#0E6B66",
          "&:hover": {
            backgroundColor: "rgba(14, 107, 102, 0.04)",
          },
        },
        sizeLarge: {
          padding: "12px 32px",
          fontSize: "1.125rem",
        },
        sizeSmall: {
          padding: "6px 16px",
          fontSize: "0.875rem",
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: "8px",
          border: "1px solid #D5DFDE",
          boxShadow: "none",
          transition: "all 0.2s ease",
          "&:hover": {
            transform: "translateY(-2px)",
            boxShadow: "0 2px 8px rgba(44, 62, 80, 0.08)",
            borderColor: "#C3D0CE",
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          borderRadius: "8px",
        },
        elevation1: {
          boxShadow:
            "0 1px 3px 0 rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.06)",
        },
        elevation2: {
          boxShadow:
            "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)",
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: "6px",
          fontWeight: 500,
        },
        colorPrimary: {
          backgroundColor: "#E6F2F0",
          color: "#0E6B66",
          border: "1px solid #CFE6E3",
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-root": {
            borderRadius: "8px",
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: "#0E6B66",
            },
            "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderColor: "#0E6B66",
              borderWidth: "2px",
            },
          },
        },
      },
    },
    MuiLink: {
      styleOverrides: {
        root: {
          color: "#0E6B66",
          textDecoration: "none",
          fontWeight: 500,
          transition: "color 0.2s ease",
          "&:hover": {
            color: "#0A5450",
            textDecoration: "underline",
          },
        },
      },
    },
  },
});

export default function WebsiteTheme({ children }) {
  return (
    <ThemeProvider theme={websiteTheme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}

WebsiteTheme.propTypes = {
  children: PropTypes.node.isRequired,
};
