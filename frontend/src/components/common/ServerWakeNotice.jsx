import { useEffect, useState } from "react";
import { Box, CircularProgress, Typography } from "@mui/material";
import { subscribeToSlowRequests } from "../../services/serverStatus";
import { colors, radius, type } from "../../theme/tokens";

/** Shown while a request is slow, which usually means the server is waking up. */
function ServerWakeNotice() {
  const [slow, setSlow] = useState(false);
  useEffect(() => subscribeToSlowRequests(setSlow), []);
  if (!slow) return null;

  return (
    <Box
      role="status"
      className="no-print"
      sx={{
        position: "fixed",
        left: "50%",
        top: 88, // under the navigation bar, clear of the dark footer and the chat button
        transform: "translateX(-50%)",
        zIndex: 1400,
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        maxWidth: "calc(100vw - 32px)",
        px: 2,
        py: 1.25,
        color: colors.paper,
        backgroundColor: colors.ink,
        borderRadius: `${radius.panel}px`,
        boxShadow: "0 6px 20px rgba(22, 48, 47, 0.3)",
      }}
    >
      <CircularProgress size={18} sx={{ color: colors.paper, flexShrink: 0 }} />
      <Typography sx={{ fontSize: type.sm }}>
        The server is starting. After a quiet period this can take up to a minute.
      </Typography>
    </Box>
  );
}

export default ServerWakeNotice;
