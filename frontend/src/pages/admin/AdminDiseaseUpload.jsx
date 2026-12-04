import { useState, useEffect } from "react";
import {
  Box,
  Button,
  Container,
  Typography,
  Alert,
  CircularProgress,
} from "@mui/material";
import { Refresh } from "@mui/icons-material";
import AdminNavbar from "../../components/admin/AdminNavbar";
import DiseaseTable from "../../components/admin/disease/DiseaseTable";
import DiseaseDialog from "../../components/admin/disease/DiseaseDialog";
import ClassifierTable from "../../components/admin/classifier/ClassifierTable";
import ModelDialog from "../../components/admin/classifier/ModelDialog";
import { useDiseaseManagement } from "../../hooks/useDiseaseManagement";
import { useClassifierManagement } from "../../hooks/useClassifierManagement";

function AdminDiseaseUpload() {
  const [viewMode, setViewMode] = useState("diseases");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("info");

  const diseaseManager = useDiseaseManagement();
  const classifierManager = useClassifierManagement();

  useEffect(() => {
    diseaseManager.loadDiseases();
    classifierManager.loadClassifiers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run once on mount

  const handleDiseaseSubmit = async () => {
    const result = await diseaseManager.submitDisease();
    if (result.success) {
      setMessage(result.message);
      setMessageType("success");
    }
  };

  const handleDiseaseDelete = async (diseaseId) => {
    const result = await diseaseManager.deleteDisease(diseaseId);
    if (result.success) {
      setMessage(result.message);
      setMessageType("success");
    } else if (!result.cancelled) {
      setMessage(result.error);
      setMessageType("error");
    }
  };

  const handleDiseaseToggleActive = async (diseaseId) => {
    const result = await diseaseManager.toggleActive(diseaseId);
    if (result.success) {
      setMessage(result.message);
      setMessageType("success");
    } else {
      setMessage(result.error);
      setMessageType("error");
    }
  };

  // A disease's data types come from its models, so reload both after model changes.
  const reloadAll = () => {
    classifierManager.loadClassifiers();
    diseaseManager.loadDiseases();
  };

  const handleClassifierSaved = ({ created, warnings }) => {
    classifierManager.closeDialog();
    reloadAll();
    const saved = created ? "Classifier created" : "Classifier saved";
    // e.g. model pickled with another scikit-learn version than the server's
    setMessage(warnings.length > 0 ? `${saved}, with warnings: ${warnings.join(" | ")}` : saved);
    setMessageType(warnings.length > 0 ? "warning" : "success");
  };

  // changed: something was saved before the dialog was closed (e.g. the upload then failed)
  const handleClassifierClose = (changed) => {
    classifierManager.closeDialog();
    if (changed) reloadAll();
  };

  const handleClassifierEdit = async (classifier) => {
    const result = await classifierManager.openDialog(classifier);
    if (!result.success) {
      setMessage(result.error);
      setMessageType("error");
    }
  };

  const handleClassifierDelete = async (classifierId) => {
    const result = await classifierManager.deleteClassifier(classifierId);
    if (result.success) {
      setMessage(result.message);
      setMessageType("success");
    } else if (!result.cancelled) {
      setMessage(result.error);
      setMessageType("error");
    }
  };

  const handleClassifierToggleActive = async (classifierId) => {
    const result = await classifierManager.toggleActive(classifierId);
    diseaseManager.loadDiseases();
    if (result.success) {
      setMessage(result.message);
      setMessageType("success");
    } else {
      setMessage(result.error);
      setMessageType("error");
    }
  };

  const handleRefresh = () => {
    diseaseManager.loadDiseases();
    classifierManager.loadClassifiers();
  };

  if (
    diseaseManager.loading &&
    diseaseManager.diseases.length === 0 &&
    classifierManager.classifiers.length === 0
  ) {
    return (
      <Box
        sx={{
          minHeight: "100vh",
          backgroundColor: "#F5F8F8",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <CircularProgress sx={{ color: "#0E6B66" }} />
      </Box>
    );
  }

  return (
    <Box sx={{ minHeight: "100vh", backgroundColor: "#F5F8F8" }}>
      <AdminNavbar />

      <Container maxWidth="xl" sx={{ py: 6 }}>
        {/* Header */}
        <Box sx={{ mb: 5 }}>
          <Typography
            variant="h3"
            sx={{ fontWeight: 600, color: "#16302F", mb: 1 }}
          >
            Disease & Classifier Management
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Manage diseases and their machine learning classifiers
          </Typography>

          <Box
            sx={{
              display: "flex",
              gap: 2,
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <Button
              variant={viewMode === "diseases" ? "contained" : "outlined"}
              onClick={() => setViewMode("diseases")}
              sx={{
                backgroundColor:
                  viewMode === "diseases" ? "#0E6B66" : "transparent",
                borderColor: "#0E6B66",
                color: viewMode === "diseases" ? "white" : "#0E6B66",
                "&:hover": {
                  backgroundColor:
                    viewMode === "diseases" ? "#0A5450" : "#E6F2F0",
                  borderColor: "#0A5450",
                },
              }}
            >
              Diseases ({diseaseManager.diseases.length})
            </Button>
            <Button
              variant={viewMode === "classifiers" ? "contained" : "outlined"}
              onClick={() => setViewMode("classifiers")}
              sx={{
                backgroundColor:
                  viewMode === "classifiers" ? "#0E6B66" : "transparent",
                borderColor: "#0E6B66",
                color: viewMode === "classifiers" ? "white" : "#0E6B66",
                "&:hover": {
                  backgroundColor:
                    viewMode === "classifiers" ? "#0A5450" : "#E6F2F0",
                  borderColor: "#0A5450",
                },
              }}
            >
              Classifiers ({classifierManager.classifiers.length})
            </Button>
            <Box sx={{ flexGrow: 1 }} />
            <Button
              variant="outlined"
              startIcon={<Refresh />}
              onClick={handleRefresh}
              sx={{
                borderColor: "#0E6B66",
                color: "#0E6B66",
                "&:hover": {
                  borderColor: "#0A5450",
                  backgroundColor: "#E6F2F0",
                },
              }}
            >
              Refresh
            </Button>
          </Box>
        </Box>

        {/* Messages */}
        {message && (
          <Alert
            severity={messageType}
            sx={{ mb: 4, borderRadius: 2 }}
            onClose={() => setMessage("")}
          >
            {message}
          </Alert>
        )}

        {/* Diseases View */}
        {viewMode === "diseases" && (
          <DiseaseTable
            diseases={diseaseManager.diseases}
            onEdit={diseaseManager.openDialog}
            onDelete={handleDiseaseDelete}
            onToggleActive={handleDiseaseToggleActive}
          />
        )}

        {/* Classifiers View */}
        {viewMode === "classifiers" && (
          <ClassifierTable
            classifiers={classifierManager.classifiers}
            diseases={diseaseManager.diseases}
            onEdit={handleClassifierEdit}
            onDelete={handleClassifierDelete}
            onToggleActive={handleClassifierToggleActive}
          />
        )}

        {/* Disease Dialog */}
        <DiseaseDialog
          open={diseaseManager.dialogOpen}
          onClose={diseaseManager.closeDialog}
          disease={diseaseManager.editingDisease}
          formData={diseaseManager.formData}
          onChange={diseaseManager.setFormData}
          onSubmit={handleDiseaseSubmit}
          loading={diseaseManager.loading}
          error={diseaseManager.formError}
        />

        {classifierManager.dialogOpen && (
          <ModelDialog
            model={classifierManager.editingClassifier}
            diseases={diseaseManager.diseases}
            onClose={handleClassifierClose}
            onSaved={handleClassifierSaved}
          />
        )}
      </Container>
    </Box>
  );
}

export default AdminDiseaseUpload;
