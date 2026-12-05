import { useRef, useState } from "react";
import PropTypes from "prop-types";
import {
  Alert, Box, Button, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, MenuItem, TextField, Typography,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import { MODALITY_OPTIONS } from "../../../const/disease";
import { classifierAPI } from "../../../services/classifierAPI";
import {
  apiErrorMessage, formFromModel, formProblems, metricFields, modelExtensions,
  parseModelConfig, toChanges, toNewModel,
} from "../../../utils/modelForm";
import { colors, radius, type } from "../../../theme/tokens";

const CONFIG_EXAMPLES = {
  tabular: '{"features": ["age", "glucose"], "class_names": {"0": "Healthy", "1": "Sick"}}',
  image: '{"framework": "onnx", "input": {"height": 224, "width": 224, "channels": 3}, "preprocessing": {"type": "scale"}, "output": {"class_names": ["normal", "abnormal"]}}',
};

const twoColumns = {
  display: "grid",
  gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
  gap: 2,
};

/**
 * Add or edit a model on one page. Mount it only while open, so its state starts fresh.
 * onClose(changed) tells the page whether anything was saved; onSaved reports success.
 */
function ModelDialog({ model, diseases, onClose, onSaved }) {
  const [form, setForm] = useState(() => formFromModel(model));
  const [modelFile, setModelFile] = useState(null);
  const [configFile, setConfigFile] = useState(null);
  const [configError, setConfigError] = useState("");
  const [exampleImage, setExampleImage] = useState(null);
  // Set once the classifier exists, so retrying after a failed upload doesn't create a second one.
  const [savedId, setSavedId] = useState(model?.id ?? null);
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isTabular = form.modality === "Tabular";
  const locked = savedId !== null; // disease and data type can't change after creation
  const problems = formProblems(form, { modelFile, configFile });
  const shown = touched ? problems : {};

  const update = (changes) => setForm((f) => ({ ...f, ...changes }));
  const field = (key, { helperText, ...props }) => (
    <TextField
      size="small"
      value={form[key]}
      onChange={(e) => update({ [key]: e.target.value })}
      error={Boolean(shown[key])}
      helperText={shown[key] || helperText}
      {...props}
    />
  );

  const chooseModality = (event) => {
    update({ modality: event.target.value, required_features: [] });
    setModelFile(null);
    setConfigFile(null);
    setConfigError("");
  };

  const chooseConfig = async (file) => {
    setConfigError("");
    setConfigFile(null);
    if (!file) return;
    try {
      const { features } = parseModelConfig(await file.text(), form.modality);
      setConfigFile(file);
      if (features.length) update({ required_features: features });
    } catch (e) {
      setConfigError(e.message);
    }
  };

  const setFeature = (name, key, value) =>
    update({
      feature_metadata: {
        ...form.feature_metadata,
        [name]: { ...form.feature_metadata[name], [key]: value },
      },
    });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setTouched(true);
    setError("");
    if (Object.keys(problems).length || configError) {
      setError("Fix the highlighted fields, then save again.");
      return;
    }
    setSaving(true);
    try {
      let id = savedId;
      if (id === null) {
        id = (await classifierAPI.createClassifier(toNewModel(form))).id;
        setSavedId(id);
      }
      await classifierAPI.updateClassifier(id, toChanges(form));
      let warnings = [];
      if (modelFile) {
        // The backend test-predicts the model and answers 400 if that fails.
        const result = await classifierAPI.uploadModel(id, modelFile, configFile);
        warnings = result.smoke_test?.warnings || [];
      }
      if (exampleImage && !isTabular) await classifierAPI.uploadExampleImage(id, exampleImage);
      onSaved({ created: !model, warnings });
    } catch (e) {
      setError(apiErrorMessage(e, "The classifier couldn't be saved. Try again."));
      setSaving(false);
    }
  };

  const close = () => {
    if (!saving) onClose(savedId !== null);
  };

  return (
    <Dialog open onClose={close} maxWidth="md" fullWidth>
      <Box component="form" onSubmit={handleSubmit} noValidate sx={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
        <DialogTitle sx={{ fontWeight: 700, color: colors.ink }}>
          {model ? "Edit classifier" : "Add classifier"}
        </DialogTitle>

        <DialogContent dividers>
          <Section title="About the model">
            <Box sx={twoColumns}>
              {field("name", { label: "Name", required: true, autoFocus: true, inputProps: { maxLength: 200 } })}
              {field("disease_id", {
                label: "Disease", required: true, select: true, disabled: locked,
                children: diseases.map((d) => <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>),
              })}
              <TextField
                select size="small" label="Data type" required disabled={locked} value={form.modality}
                onChange={chooseModality} error={Boolean(shown.modality)} helperText={shown.modality}
              >
                {MODALITY_OPTIONS.map((m) => <MenuItem key={m} value={m}>{m}</MenuItem>)}
              </TextField>
              {field("model_type", { label: "Model type", placeholder: "e.g. RandomForest, ResNet50" })}
              {field("authors", { label: "Authors", inputProps: { maxLength: 255 } })}
              {field("origin", { label: "Model origin", placeholder: "e.g. our lab, a published paper", inputProps: { maxLength: 255 } })}
              <Box sx={{ display: "grid", gridColumn: "1 / -1" }}>
                {field("paper_link", { label: "Paper link", type: "url", placeholder: "https://" })}
              </Box>
              {field("description", { label: "Description", multiline: true, minRows: 2, sx: { gridColumn: "1 / -1" } })}
            </Box>
          </Section>

          <Section
            title="Model files"
            note={
              model
                ? "Choose both files to replace the model, or leave them empty to keep it."
                : "The model is switched on once a test prediction passes. Without files it is saved switched off."
            }
          >
            {!form.modality ? (
              <Typography sx={{ color: colors.muted, fontSize: type.sm }}>Choose the data type first.</Typography>
            ) : (
              <>
                <Box sx={twoColumns}>
                  <FileField
                    label={isTabular ? "Model (sklearn Pipeline)" : "Model"}
                    hint={modelExtensions(form.modality).join(", ")}
                    accept={modelExtensions(form.modality).join(",")}
                    file={modelFile}
                    onChoose={setModelFile}
                  />
                  <FileField label="config.json" hint=".json" accept=".json" file={configFile} onChoose={chooseConfig} />
                </Box>
                {(configError || shown.files) && (
                  <Alert severity="error" sx={{ mt: 1.5 }}>{configError || shown.files}</Alert>
                )}
                <Box component="details" sx={{ mt: 1.5, fontSize: type.sm, color: colors.muted }}>
                  <Box component="summary" sx={{ cursor: "pointer" }}>Example config.json</Box>
                  <Box component="code" sx={{ display: "block", mt: 1, p: 1, backgroundColor: colors.surface, borderRadius: `${radius.control}px`, overflowWrap: "anywhere", color: colors.ink }}>
                    {isTabular ? CONFIG_EXAMPLES.tabular : CONFIG_EXAMPLES.image}
                  </Box>
                </Box>
                {!isTabular && (
                  <Box sx={{ mt: 2, display: "grid" }}>
                    <FileField
                      label="Example image (optional)" hint="jpg, png, webp" accept="image/*"
                      file={exampleImage} onChoose={setExampleImage}
                    />
                  </Box>
                )}
              </>
            )}
          </Section>

          {isTabular && form.required_features.length > 0 && (
            <Section
              title={`Inputs (${form.required_features.length})`}
              note="Patients see these next to each input. A range lets the form point out values that look mistyped."
            >
              <Box sx={{ display: "grid", gap: 1.5 }}>
                {form.required_features.map((name) => (
                  <Box
                    key={name} role="group" aria-label={name}
                    sx={{ display: "grid", gap: 1, alignItems: "center", gridTemplateColumns: { xs: "minmax(0, 1fr) minmax(0, 1fr)", md: "minmax(0, 1fr) 6rem 9rem minmax(0, 2fr)" } }}
                  >
                    <Typography sx={{ fontSize: type.sm, fontWeight: 700, color: colors.ink, overflowWrap: "anywhere", gridColumn: { xs: "1 / -1", md: "auto" } }}>
                      {name}
                    </Typography>
                    {FEATURE_FIELDS.map(([key, label, placeholder]) => (
                      <TextField
                        key={key} size="small" label={label} placeholder={placeholder}
                        value={form.feature_metadata[name]?.[key] || ""}
                        onChange={(e) => setFeature(name, key, e.target.value)}
                        sx={key === "description" ? { gridColumn: { xs: "1 / -1", md: "auto" } } : undefined}
                      />
                    ))}
                  </Box>
                ))}
              </Box>
            </Section>
          )}

          <Section title="Performance" note="Optional. Enter only figures you measured; patients see them." last>
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(3, minmax(0, 1fr))", md: "repeat(5, minmax(0, 1fr))" }, gap: 2, alignItems: "start" }}>
              {metricFields(form.modality).map(([key, label]) => (
                <Box key={key} sx={{ display: "grid" }}>
                  {field(key, { label, type: "number", placeholder: "0 to 1", inputProps: { min: 0, max: 1, step: "any" } })}
                </Box>
              ))}
              {field("training_samples", { label: "Training cases", type: "number", inputProps: { min: 0, step: 1 } })}
            </Box>
          </Section>
        </DialogContent>

        {error && <Alert severity="error" sx={{ mx: 3, mt: 2 }}>{error}</Alert>}
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={close} disabled={saving} sx={{ color: colors.muted }}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? (
              <>
                <CircularProgress size={18} color="inherit" sx={{ mr: 1 }} />
                {modelFile ? "Saving and testing…" : "Saving…"}
              </>
            ) : model ? "Save changes" : "Create classifier"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

const FEATURE_FIELDS = [
  ["unit", "Unit", "mg/dL"],
  ["range", "Range", "70-200"],
  ["description", "Description", "One plain sentence"],
];

function Section({ title, note, last, children }) {
  return (
    <Box component="section" sx={{ pb: last ? 0 : 2.5, mb: last ? 0 : 2.5, borderBottom: last ? 0 : `1px solid ${colors.line}` }}>
      <Typography component="h3" sx={{ fontWeight: 700, color: colors.ink, mb: note ? 0.25 : 1.5 }}>{title}</Typography>
      {note && <Typography sx={{ color: colors.muted, fontSize: type.sm, mb: 1.5 }}>{note}</Typography>}
      {children}
    </Box>
  );
}

function FileField({ label, hint, accept, file, onChoose }) {
  const input = useRef(null);
  return (
    <>
    <Button
      variant="outlined"
      onClick={() => input.current?.click()}
      startIcon={<UploadFileIcon />}
      sx={{ justifyContent: "flex-start", textAlign: "left", py: 1, minWidth: 0, borderStyle: file ? "solid" : "dashed", backgroundColor: file ? colors.primarySoft : "transparent" }}
    >
      <Box component="span" sx={{ minWidth: 0 }}>
        <Box component="span" sx={{ display: "block", fontWeight: 700 }}>{label}</Box>
        <Box component="span" sx={{ display: "block", fontSize: type.xs, color: colors.muted, overflowWrap: "anywhere" }}>
          {file ? file.name : hint}
        </Box>
      </Box>
    </Button>
    <input
      ref={input} type="file" accept={accept} hidden
      onChange={(e) => {
        onChoose(e.target.files[0] || null);
        e.target.value = ""; // allow choosing the same file again after fixing it
      }}
    />
    </>
  );
}

Section.propTypes = {
  title: PropTypes.string.isRequired,
  note: PropTypes.string,
  last: PropTypes.bool,
  children: PropTypes.node,
};
FileField.propTypes = {
  label: PropTypes.string.isRequired,
  hint: PropTypes.string.isRequired,
  accept: PropTypes.string.isRequired,
  file: PropTypes.object,
  onChoose: PropTypes.func.isRequired,
};
ModelDialog.propTypes = {
  model: PropTypes.object,
  diseases: PropTypes.array.isRequired,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};

export default ModelDialog;
