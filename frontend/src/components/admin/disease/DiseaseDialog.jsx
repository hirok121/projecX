import PropTypes from "prop-types";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, MenuItem, TextField,
} from "@mui/material";
import { CATEGORY_OPTIONS } from "../../../const/disease";
import { colors } from "../../../theme/tokens";

/** Add or edit a disease. Its data types are not asked for: they come from its models. */
function DiseaseDialog({ open, onClose, disease, formData, onChange, onSubmit, loading, error }) {
  const set = (key) => (event) => onChange({ ...formData, [key]: event.target.value });
  // Keep a category saved earlier that is no longer offered.
  const categories =
    formData.category && !CATEGORY_OPTIONS.includes(formData.category)
      ? [formData.category, ...CATEGORY_OPTIONS]
      : CATEGORY_OPTIONS;
  const canSave = Boolean(formData.name.trim() && formData.category) && !loading;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (canSave) onSubmit();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogTitle sx={{ fontWeight: 700, color: colors.ink }}>
          {disease ? "Edit disease" : "Add disease"}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: "grid", gap: 2, pt: 1 }}>
            <TextField
              label="Name" required size="small" autoFocus value={formData.name} onChange={set("name")}
              inputProps={{ maxLength: 200 }} placeholder="e.g. Breast cancer"
            />
            <TextField
              select label="Category" required size="small" value={formData.category}
              onChange={set("category")} helperText="Patients filter the disease list by this"
            >
              {categories.map((category) => (
                <MenuItem key={category} value={category}>{category}</MenuItem>
              ))}
            </TextField>
            <TextField
              label="Description" size="small" multiline minRows={3} value={formData.description}
              onChange={set("description")} helperText="Shown on the disease list and its page"
            />
            <TextField
              label="Article link" size="small" type="url" value={formData.blog_link}
              onChange={set("blog_link")} inputProps={{ maxLength: 500 }} placeholder="https://"
            />
            {error && <Alert severity="error">{error}</Alert>}
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} sx={{ color: colors.muted }}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={!canSave}>
            {loading ? <CircularProgress size={22} color="inherit" /> : disease ? "Save changes" : "Add disease"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

DiseaseDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  disease: PropTypes.object,
  formData: PropTypes.shape({
    name: PropTypes.string.isRequired,
    category: PropTypes.string.isRequired,
    description: PropTypes.string.isRequired,
    blog_link: PropTypes.string.isRequired,
  }).isRequired,
  onChange: PropTypes.func.isRequired,
  onSubmit: PropTypes.func.isRequired,
  loading: PropTypes.bool,
  error: PropTypes.string,
};

export default DiseaseDialog;
