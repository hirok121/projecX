import PropTypes from "prop-types";
import { Box } from "@mui/material";
import { colors } from "../../theme/tokens";
import { rangePosition } from "../../utils/resultFormat";

/**
 * Lab-report style gauge: the shaded band is the reference range, the dot is the value.
 * The dot turns amber when the value falls outside the range. Decorative for screen
 * readers — the range and the H/L flag are always given as text next to it.
 */
function RangeGauge({ value, range, width = "100%" }) {
  const g = rangePosition(value, range);
  if (!g) return null;
  const color = g.outside ? colors.caution : colors.primary;

  return (
    <Box aria-hidden="true" sx={{ position: "relative", width, height: 12 }}>
      {/* track */}
      <Box
        sx={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 5,
          height: 2,
          backgroundColor: colors.line,
        }}
      />
      {/* reference band */}
      <Box
        sx={{
          position: "absolute",
          top: 3,
          height: 6,
          left: `${g.bandStart}%`,
          width: `${Math.max(1, g.bandEnd - g.bandStart)}%`,
          backgroundColor: colors.primaryTint,
          borderRadius: "3px",
        }}
      />
      {/* value */}
      {g.dot !== null && (
        <Box
          sx={{
            position: "absolute",
            top: 0,
            left: `calc(${g.dot}% - 6px)`,
            width: 12,
            height: 12,
            borderRadius: "50%",
            backgroundColor: color,
            border: `2px solid ${colors.paper}`,
            boxShadow: `0 0 0 1px ${color}`,
            transition: "left 150ms ease-out",
          }}
        />
      )}
    </Box>
  );
}

RangeGauge.propTypes = {
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  range: PropTypes.string,
  width: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
};

export default RangeGauge;
