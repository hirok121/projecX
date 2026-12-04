import { useState } from "react";
import { classifierAPI } from "../services/classifierAPI";
import { apiErrorMessage } from "../utils/modelForm";

export function useClassifierManagement() {
  const [classifiers, setClassifiers] = useState([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingClassifier, setEditingClassifier] = useState(null);

  const loadClassifiers = async () => {
    try {
      // The admin page lists every classifier, switched on or off.
      const data = await classifierAPI.getClassifiers();
      setClassifiers(Array.isArray(data) ? data : []);
      return { success: true };
    } catch (err) {
      console.error("Failed to load classifiers:", err);
      return { success: false, error: apiErrorMessage(err, "Failed to load classifiers") };
    }
  };

  const openDialog = async (classifier = null) => {
    try {
      // The list is a summary; editing needs every field, or saving would clear some.
      setEditingClassifier(classifier ? await classifierAPI.getClassifier(classifier.id) : null);
      setDialogOpen(true);
      return { success: true };
    } catch (err) {
      return { success: false, error: apiErrorMessage(err, "This classifier couldn't be opened. Try again.") };
    }
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingClassifier(null);
  };

  const deleteClassifier = async (classifierId) => {
    if (!window.confirm("Delete this classifier and its model files?")) {
      return { success: false, cancelled: true };
    }
    try {
      await classifierAPI.deleteClassifier(classifierId);
      await loadClassifiers();
      return { success: true, message: "Classifier deleted" };
    } catch (err) {
      return { success: false, error: apiErrorMessage(err, "Failed to delete classifier") };
    }
  };

  const toggleActive = async (classifierId) => {
    const current = classifiers.find((c) => c.id === classifierId);
    try {
      const updated = await classifierAPI.updateClassifier(classifierId, { is_active: !current?.is_active });
      await loadClassifiers();
      return { success: true, message: `Classifier switched ${updated.is_active ? "on" : "off"}` };
    } catch (err) {
      return { success: false, error: apiErrorMessage(err, "Failed to change the classifier's status") };
    }
  };

  return {
    classifiers,
    dialogOpen,
    editingClassifier,
    loadClassifiers,
    openDialog,
    closeDialog,
    deleteClassifier,
    toggleActive,
  };
}
