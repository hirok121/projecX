/**
 * Disease and Classifier Constants
 * Shared constants for disease categories and imaging modalities
 */

// Imaging modalities available for diagnosis
export const MODALITY_OPTIONS = ["MRI", "CT", "X-Ray", "Tabular"];

// Disease categories for diagnosis platform (user-facing)
export const DIAGNOSIS_CATEGORIES = [
  "All",
  "Cardiovascular",
  "Hepatic",
  "Neurological",
  "Respiratory",
  "Oncology",
  "Metabolic",
];

// Categories an admin can choose: the same ones patients filter by, plus "Other".
export const CATEGORY_OPTIONS = [...DIAGNOSIS_CATEGORIES.filter((c) => c !== "All"), "Other"];
