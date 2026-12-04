import { useState } from "react";
import { diseaseAPI } from "../services/diseaseAPI";
import { apiErrorMessage } from "../utils/modelForm";

const EMPTY_FORM = { name: "", description: "", category: "", blog_link: "" };

export function useDiseaseManagement() {
  const [diseases, setDiseases] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDisease, setEditingDisease] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");

  const loadDiseases = async () => {
    try {
      setLoading(true);
      // Load ALL diseases (both active and inactive) for admin page
      // Backend now defaults to returning all when is_active is not specified
      const data = await diseaseAPI.getDiseases();
      const diseasesData = Array.isArray(data) ? data : [];
      setDiseases(diseasesData);
      return { success: true };
    } catch (err) {
      console.error("Failed to load diseases:", err);
      return { 
        success: false, 
        error: err.response?.data?.detail || "Failed to load diseases" 
      };
    } finally {
      setLoading(false);
    }
  };

  const openDialog = (disease = null) => {
    setEditingDisease(disease);
    setFormData(
      disease
        ? {
            name: disease.name || "",
            description: disease.description || "",
            category: disease.category || "",
            blog_link: disease.blog_link || "",
          }
        : EMPTY_FORM
    );
    setFormError("");
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditingDisease(null);
  };

  const submitDisease = async () => {
    // Empty optional fields are sent as null, which clears them.
    const body = {
      name: formData.name.trim(),
      category: formData.category || null,
      description: formData.description.trim() || null,
      blog_link: formData.blog_link.trim() || null,
    };
    try {
      setLoading(true);
      setFormError("");
      if (editingDisease) await diseaseAPI.updateDisease(editingDisease.id, body);
      else await diseaseAPI.createDisease(body);
      closeDialog();
      await loadDiseases();
      return { success: true, message: editingDisease ? "Disease saved" : "Disease added" };
    } catch (err) {
      const error = apiErrorMessage(err, "Failed to save disease");
      setFormError(error); // shown inside the dialog, which stays open
      return { success: false, error };
    } finally {
      setLoading(false);
    }
  };

  const deleteDisease = async (diseaseId) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this disease? This will also remove all associated classifiers and model files."
      )
    ) {
      return { success: false, cancelled: true };
    }

    try {
      await diseaseAPI.deleteDisease(diseaseId);
      await loadDiseases();
      return { success: true, message: "Disease deleted successfully" };
    } catch (err) {
      return { 
        success: false, 
        error: err.response?.data?.detail || "Failed to delete disease" 
      };
    }
  };

  const toggleActive = async (diseaseId) => {
    const current = diseases.find((d) => d.id === diseaseId);
    try {
      const updated = await diseaseAPI.updateDisease(diseaseId, { is_active: !current?.is_active });
      await loadDiseases();
      return { success: true, message: `Disease switched ${updated.is_active ? "on" : "off"}` };
    } catch (err) {
      return { success: false, error: apiErrorMessage(err, "Failed to change the disease's status") };
    }
  };

  return {
    diseases,
    loading,
    dialogOpen,
    editingDisease,
    formData,
    formError,
    setFormData,
    loadDiseases,
    openDialog,
    closeDialog,
    submitDisease,
    deleteDisease,
    toggleActive,
  };
}
