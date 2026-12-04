import { useNavigate, useLocation } from "react-router-dom";
import { Fab, useMediaQuery } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import ChatOutlinedIcon from "@mui/icons-material/ChatOutlined";
import { colors } from "../../theme/tokens";

// Pages where the button is not shown
const HIDDEN_ROUTES = [
  "/signin",
  "/signup",
  "/reset-password",
  "/resetpassword",
  "/change-password",
  "/ai-assistant",
  "/verify-email",
];

/**
 * Quiet shortcut to the AI assistant. Sits below MUI dialogs (z-index 1300),
 * so it never covers a dialog's buttons, and is hidden when printing.
 */
const FloatingAIButton = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down("sm"));

  // Also hidden on the diagnosis form, where it would cover the pinned "Get my result" bar.
  if (
    HIDDEN_ROUTES.some((route) => location.pathname.startsWith(route)) ||
    location.pathname.endsWith("/predict")
  ) {
    return null;
  }

  return (
    <Fab
      className="floating-ai-button"
      variant={compact ? "circular" : "extended"}
      onClick={() => navigate("/ai-assistant")}
      aria-label="Ask the AI assistant about a disease"
      sx={{
        position: "fixed",
        right: { xs: 16, sm: 24 },
        bottom: { xs: 16, sm: 24 },
        zIndex: 1200,
        backgroundColor: colors.primary,
        color: "#FFFFFF",
        textTransform: "none",
        fontWeight: 700,
        boxShadow: "0 2px 8px rgba(22, 48, 47, 0.25)",
        "&:hover": { backgroundColor: colors.primaryDark },
      }}
    >
      <ChatOutlinedIcon sx={{ mr: compact ? 0 : 1 }} />
      {!compact && "Ask about a disease"}
    </Fab>
  );
};

export default FloatingAIButton;
