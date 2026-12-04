// Pure helpers for the admin model form. No React, so they are easy to test.

const TABULAR_METRICS = [
  ["accuracy", "Accuracy"],
  ["precision", "Precision"],
  ["recall", "Recall"],
  ["f1_score", "F1 score"],
];
const IMAGE_METRICS = [
  ["accuracy", "Accuracy"],
  ["sensitivity", "Sensitivity"],
  ["specificity", "Specificity"],
  ["auc_roc", "AUC-ROC"],
];
const ALL_METRICS = [...TABULAR_METRICS, ...IMAGE_METRICS.slice(1)];

/** The performance figures the form asks for, by data type. */
export function metricFields(modality) {
  return modality && modality !== "Tabular" ? IMAGE_METRICS : TABULAR_METRICS;
}

// Only what the form shows. Anything else saved on a classifier is never sent, so it is kept.
const TEXT_FIELDS = ["name", "description", "model_type", "authors", "origin", "paper_link"];

const text = (value) => (value === null || value === undefined ? "" : String(value));

/** Form state for an existing classifier, or a blank one for null. */
export function formFromModel(model) {
  const form = {
    disease_id: model?.disease_id ?? "",
    modality: model?.modality ?? "",
    required_features: model?.required_features ?? [],
    feature_metadata: model?.feature_metadata ?? {},
    training_samples: text(model?.training_samples),
  };
  TEXT_FIELDS.forEach((key) => (form[key] = text(model?.[key])));
  ALL_METRICS.forEach(([key]) => (form[key] = text(model?.[key])));
  return form;
}

/** What a new classifier needs; everything else goes through toChanges. */
export function toNewModel(form) {
  return { name: form.name.trim(), disease_id: Number(form.disease_id), modality: form.modality };
}

/** The body of PATCH /classifiers/{id}. Empty fields are null, which clears them. */
export function toChanges(form) {
  const changes = {};
  TEXT_FIELDS.forEach((key) => (changes[key] = form[key].trim() || null));
  metricFields(form.modality).forEach(([key]) => (changes[key] = form[key] === "" ? null : Number(form[key])));
  changes.training_samples = form.training_samples === "" ? null : Number(form.training_samples);
  changes.feature_metadata = form.feature_metadata;
  return changes;
}

export function modelExtensions(modality) {
  return modality === "Tabular" ? [".pkl", ".joblib"] : [".h5", ".keras", ".pt", ".pth", ".onnx"];
}

/** Problems that stop saving, keyed by field. {} means the form is fine. */
export function formProblems(form, { modelFile, configFile }) {
  const problems = {};
  if (!form.name.trim()) problems.name = "Enter a name";
  if (!form.disease_id) problems.disease_id = "Choose a disease";
  if (!form.modality) problems.modality = "Choose the data type";
  metricFields(form.modality).forEach(([key]) => {
    const n = Number(form[key]);
    if (form[key] !== "" && !(n >= 0 && n <= 1)) problems[key] = "From 0 to 1";
  });
  const samples = Number(form.training_samples);
  if (form.training_samples !== "" && !(Number.isInteger(samples) && samples >= 0)) {
    problems.training_samples = "A whole number";
  }
  if (Boolean(modelFile) !== Boolean(configFile)) {
    problems.files = "Choose both the model file and config.json, or neither.";
  } else if (modelFile) {
    const allowed = modelExtensions(form.modality);
    if (!allowed.some((ext) => modelFile.name.toLowerCase().endsWith(ext))) {
      problems.files = `The model file must be ${allowed.join(", ")}.`;
    }
  }
  return problems;
}

/** Check config.json in the browser before uploading. Returns the tabular input names. */
export function parseModelConfig(source, modality) {
  let config;
  try {
    config = JSON.parse(source);
  } catch (error) {
    throw new Error(`config.json is not valid JSON: ${error.message}`);
  }
  if (modality === "Tabular") {
    const features = config?.features;
    if (!Array.isArray(features) || !features.length || !features.every((f) => typeof f === "string")) {
      throw new Error('config.json needs a "features" list of column names.');
    }
    return { features };
  }
  if (!config?.input?.height || !config?.input?.width || !config?.output?.class_names?.length) {
    throw new Error("config.json needs input.height, input.width and output.class_names.");
  }
  return { features: [] };
}

/** FastAPI sends a string, or a list of validation errors. */
export function apiErrorMessage(error, fallback) {
  const detail = error?.response?.data?.detail;
  if (Array.isArray(detail)) {
    return detail.map((e) => `${e.loc?.[e.loc.length - 1] ?? "field"}: ${e.msg}`).join(", ");
  }
  return typeof detail === "string" ? detail : fallback;
}
