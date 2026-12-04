import PropTypes from "prop-types";
import { Box, MenuItem, TextField, Typography } from "@mui/material";
import { colors, type } from "../../theme/tokens";
import { isValidAge } from "../../utils/resultFormat";

/** Patient details at the top of the form. Required; shown on the printed result. */
function PatientInfoSection({
  patientName,
  setPatientName,
  patientAge,
  setPatientAge,
  patientSex,
  setPatientSex,
}) {
  const ageInvalid = patientAge !== "" && !isValidAge(patientAge);

  return (
    <Box
      component="fieldset"
      sx={{ border: 0, p: 0, m: 0, mb: 3, pb: 3, borderBottom: `1px solid ${colors.line}` }}
    >
      <Box component="legend" sx={{ p: 0, mb: 0.5, fontWeight: 700, color: colors.ink }}>
        Patient details
      </Box>
      <Typography sx={{ color: colors.muted, fontSize: type.sm, mb: 2 }}>
        Printed on the result so it can be matched to the right person.
      </Typography>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr 1fr", sm: "minmax(0, 2fr) 7rem 10rem" },
          gap: 2,
        }}
      >
        <TextField
          label="Name"
          required
          size="small"
          value={patientName}
          onChange={(e) => setPatientName(e.target.value)}
          autoComplete="name"
          sx={{ gridColumn: { xs: "1 / -1", sm: "auto" }, backgroundColor: colors.paper }}
        />
        <TextField
          label="Age"
          required
          size="small"
          type="number"
          value={patientAge}
          onChange={(e) => setPatientAge(e.target.value)}
          inputProps={{ min: 0, max: 120, inputMode: "numeric" }}
          error={ageInvalid}
          helperText={ageInvalid ? "Enter an age from 0 to 120" : undefined}
          sx={{ backgroundColor: colors.paper }}
        />
        <TextField
          select
          label="Sex"
          required
          size="small"
          value={patientSex}
          onChange={(e) => setPatientSex(e.target.value)}
          sx={{ backgroundColor: colors.paper }}
        >
          <MenuItem value="Male">Male</MenuItem>
          <MenuItem value="Female">Female</MenuItem>
          <MenuItem value="Other">Other</MenuItem>
        </TextField>
      </Box>
    </Box>
  );
}

PatientInfoSection.propTypes = {
  patientName: PropTypes.string.isRequired,
  setPatientName: PropTypes.func.isRequired,
  patientAge: PropTypes.string.isRequired,
  setPatientAge: PropTypes.func.isRequired,
  patientSex: PropTypes.string.isRequired,
  setPatientSex: PropTypes.func.isRequired,
};

export default PatientInfoSection;
