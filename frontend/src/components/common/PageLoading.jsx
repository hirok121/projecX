import { Box, CircularProgress } from "@mui/material";
import { colors } from "../../theme/tokens";

/** Shown while a page's code or the sign-in check is loading. */
function PageLoading() {
  return (
    <Box role="status" aria-label="Loading" sx={{ minHeight: "100vh", display: "grid", placeItems: "center", backgroundColor: colors.surface }}>
      <CircularProgress />
    </Box>
  );
}

export default PageLoading;
