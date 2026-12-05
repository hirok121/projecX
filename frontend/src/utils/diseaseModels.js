// Pure helpers for listing a disease's models. No React, so they are easy to test.

/** "X-Ray" -> "xray", "Tabular" -> "tabular". */
export function modalityKey(modality) {
  return String(modality || "").toLowerCase().replace(/[^a-z]/g, "");
}

const METRICS = [
  ["accuracy", "Accuracy"],
  ["precision", "Precision"],
  ["recall", "Recall"],
  ["f1_score", "F1 score"],
  ["sensitivity", "Sensitivity"],
  ["specificity", "Specificity"],
  ["auc_roc", "AUC-ROC"],
];

/** The performance figures recorded for a model. Missing ones are left out, never filled in. */
export function reportedMetrics(model) {
  return METRICS.filter(([key]) => model[key] !== null && model[key] !== undefined).map(
    ([key, label]) => ({
      label,
      value: key === "auc_roc" ? String(Math.round(model[key] * 1000) / 1000) : `${Math.round(model[key] * 1000) / 10}%`,
    })
  );
}

const CARD_FIGURES = {
  lab: ["Accuracy", "Precision", "Recall", "F1 score"],
  image: ["Accuracy", "Sensitivity", "Specificity", "AUC-ROC"],
};

/** Up to four figures for a model card, which has room for one line of them. */
export function cardMetrics(model) {
  const preferred = CARD_FIGURES[modalityKey(model.modality) === "tabular" ? "lab" : "image"];
  const rank = ({ label }) => (preferred.includes(label) ? preferred.indexOf(label) : preferred.length);
  return reportedMetrics(model).sort((a, b) => rank(a) - rank(b)).slice(0, 4);
}

const DATA_TYPE_LABELS = { tabular: "Lab values", mri: "MRI image", ct: "CT image", xray: "X-ray image" };
const DATA_TYPE_ORDER = Object.keys(DATA_TYPE_LABELS);

/**
 * The disease list: diseases with at least one active model (with how many and which kinds
 * of data they read), and diseases that have none yet. `models` are active models.
 */
export function diseaseDirectory(diseases, models, { search = "", category = "" } = {}) {
  const byDisease = new Map();
  for (const model of models) {
    const list = byDisease.get(model.disease_id) || [];
    list.push(modalityKey(model.modality));
    byDisease.set(model.disease_id, list);
  }
  const withCategory = (d) => ({ ...d, category: d.category || "Other" });
  const usable = diseases
    .filter((d) => byDisease.has(d.id))
    .map((d) => {
      const kinds = byDisease.get(d.id);
      const dataTypes = DATA_TYPE_ORDER.filter((k) => kinds.includes(k)).map((k) => DATA_TYPE_LABELS[k]);
      return { ...withCategory(d), modelCount: kinds.length, dataTypes };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const query = search.trim().toLowerCase();
  const matches = (d) =>
    (!category || d.category === category) &&
    (!query || d.name.toLowerCase().includes(query) || (d.description || "").toLowerCase().includes(query));

  return {
    categories: [...new Set(usable.map((d) => d.category))].sort(),
    available: usable.filter(matches),
    unavailable: diseases.filter((d) => !byDisease.has(d.id)).sort((a, b) => a.name.localeCompare(b.name)),
  };
}
