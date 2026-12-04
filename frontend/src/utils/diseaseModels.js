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
