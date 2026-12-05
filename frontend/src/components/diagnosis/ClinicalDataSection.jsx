import { useRef } from "react";
import PropTypes from "prop-types";
import { Box, InputBase, Typography } from "@mui/material";
import { colors, radius, type, tabularNums } from "../../theme/tokens";
import { displayUnit, flagValue } from "../../utils/resultFormat";
import RangeGauge from "./RangeGauge";

/**
 * Lab values entered as a lab report: test | your value | reference range (with gauge).
 * Pressing Enter moves to the next value, like a spreadsheet.
 */
function ClinicalDataSection({ requiredFeatures, featureMetadata, inputData, handleFieldChange }) {
  const inputs = useRef([]);

  if (requiredFeatures.length === 0) {
    return (
      <Typography sx={{ color: colors.muted, py: 4 }}>
        This model has no input fields set up yet. Ask an administrator to add them.
      </Typography>
    );
  }

  const focusNext = (index) => {
    const next = inputs.current[index + 1];
    if (next) next.focus();
  };

  return (
    <Box role="table" aria-label="Lab values" sx={{ fontSize: type.base }}>
      {/* Column headings (hidden on phones, where each row stacks) */}
      <Box
        role="row"
        sx={{
          display: { xs: "none", sm: "grid" },
          gridTemplateColumns: COLUMNS,
          columnGap: 3,
          pb: 1,
          borderBottom: `2px solid ${colors.ink}`,
          color: colors.muted,
          fontSize: type.sm,
          fontWeight: 700,
        }}
      >
        <Box role="columnheader">Test</Box>
        <Box role="columnheader" sx={{ textAlign: "right" }}>
          Your value
        </Box>
        <Box role="columnheader">Reference range</Box>
      </Box>

      {requiredFeatures.map((feature, index) => {
        const meta = featureMetadata[feature] || {};
        const value = inputData[feature] ?? "";
        const flag = flagValue(value, meta.range);
        const unit = displayUnit(meta.unit);
        const id = `field-${feature.replace(/\W+/g, "-")}`;
        const noteId = `${id}-note`;

        return (
          <Box
            role="row"
            key={feature}
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr 1fr", sm: COLUMNS },
              gridTemplateAreas: {
                xs: `"label label" "value range" "note note"`,
                sm: `"label value range" "note note note"`,
              },
              columnGap: { xs: 2, sm: 3 },
              rowGap: 0.75,
              alignItems: "center",
              py: 1.5,
              borderBottom: `1px solid ${colors.line}`,
              backgroundColor: flag ? colors.cautionSoft : "transparent",
              mx: { xs: -1, sm: -1.5 },
              px: { xs: 1, sm: 1.5 },
              transition: "background-color 150ms",
            }}
          >
            {/* Test name and plain description */}
            <Box role="rowheader" sx={{ gridArea: "label", minWidth: 0 }}>
              <Box
                component="label"
                htmlFor={id}
                sx={{ display: "block", fontWeight: 700, color: colors.ink, lineHeight: 1.3 }}
              >
                {sentenceCase(feature)}
              </Box>
              {meta.description && (
                <Box sx={{ color: colors.muted, fontSize: type.sm, lineHeight: 1.4 }}>
                  {meta.description}
                </Box>
              )}
            </Box>

            {/* Value input with unit */}
            <Box role="cell" sx={{ gridArea: "value" }}>
              <Box
                // the whole box, unit included, puts the cursor in the field
                onClick={() => inputs.current[index]?.focus()}
                sx={{
                  cursor: "text",
                  display: "flex",
                  alignItems: "center",
                  height: 44,
                  px: 1.5,
                  gap: 1,
                  backgroundColor: colors.paper,
                  border: `1px solid ${flag ? colors.caution : colors.fieldBorder}`,
                  borderRadius: `${radius.control}px`,
                  "&:focus-within": {
                    borderColor: colors.primary,
                    boxShadow: `0 0 0 2px ${colors.primary}`,
                  },
                }}
              >
                <InputBase
                  id={id}
                  value={value}
                  onChange={(e) => handleFieldChange(feature, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      focusNext(index);
                    }
                  }}
                  inputRef={(el) => (inputs.current[index] = el)}
                  type="number"
                  fullWidth
                  inputProps={{
                    inputMode: "decimal",
                    step: "any",
                    enterKeyHint: index === requiredFeatures.length - 1 ? "done" : "next",
                    "aria-describedby": flag ? noteId : undefined,
                    "aria-invalid": flag ? "true" : undefined,
                    style: { textAlign: "right", fontWeight: 700, ...tabularNums },
                  }}
                  sx={{
                    // the number always keeps room to be typed and read, however long the unit
                    flex: "1 0 5rem",
                    minWidth: 0,
                    color: colors.ink,
                    // no spinner arrows: lab values are typed, not stepped
                    "& input::-webkit-outer-spin-button, & input::-webkit-inner-spin-button": {
                      WebkitAppearance: "none",
                      margin: 0,
                    },
                    "& input[type=number]": { MozAppearance: "textfield" },
                  }}
                />
                {unit && (
                  <Box component="span" title={unit} sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: colors.muted, fontSize: type.sm }}>
                    {unit}
                  </Box>
                )}
              </Box>
            </Box>

            {/* Reference range: text plus gauge */}
            <Box role="cell" sx={{ gridArea: "range", minWidth: 0 }}>
              {meta.range ? (
                <>
                  <Box
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: type.sm,
                      color: colors.muted,
                      mb: 0.5,
                      ...tabularNums,
                    }}
                  >
                    <span>{meta.range}</span>
                    {flag && (
                      <Box
                        component="abbr"
                        title={flag === "H" ? "Above the reference range" : "Below the reference range"}
                        sx={{ color: colors.caution, fontWeight: 700, textDecoration: "none" }}
                      >
                        {flag}
                      </Box>
                    )}
                  </Box>
                  <RangeGauge value={value} range={meta.range} />
                </>
              ) : (
                <Box sx={{ fontSize: type.sm, color: colors.subtle }}>No range given</Box>
              )}
            </Box>

            {/* Out-of-range note */}
            {flag && (
              <Box
                id={noteId}
                sx={{ gridArea: "note", fontSize: type.sm, color: colors.caution, fontWeight: 700 }}
              >
                {flag === "H" ? "Higher" : "Lower"} than the reference range. Check the number and
                its unit on your lab report. You can still continue.
              </Box>
            )}
          </Box>
        );
      })}
    </Box>
  );
}

const COLUMNS = "minmax(0, 1fr) 10rem 11rem";

function sentenceCase(text) {
  const s = String(text).replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

ClinicalDataSection.propTypes = {
  requiredFeatures: PropTypes.arrayOf(PropTypes.string).isRequired,
  featureMetadata: PropTypes.object.isRequired,
  inputData: PropTypes.object.isRequired,
  handleFieldChange: PropTypes.func.isRequired,
};

export default ClinicalDataSection;
