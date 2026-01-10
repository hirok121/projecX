import {
  Box,
  Button,
  Typography,
  CircularProgress,
  Alert,
  Paper,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@mui/material";
import { CloudUpload, CheckCircle } from "@mui/icons-material";
import { useState } from "react";
import AccuracyMetricsForm from "../components/AccuracyMetricsForm";

function ImageMetadataStep({
  formData,
  exampleImage,
  onChange,
  onExampleImageChange,
  onSubmit,
  onBack,
  onCancel,
  loading,
  isEditMode,
}) {
  const [submitError, setSubmitError] = useState("");
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);

  const handleMetricsChange = (metrics) => {
    onChange(metrics);
  };

  const handleExampleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validate file is an image
      if (!file.type.startsWith("image/")) {
        setSubmitError("Please upload a valid image file.");
        return;
      }
      setSubmitError("");
      onExampleImageChange(file);
    }
  };

  const handleSubmitClick = () => {
    setConfirmDialogOpen(true);
  };

  const handleConfirmSubmit = async () => {
    setConfirmDialogOpen(false);

    try {
      setSubmitError("");

      // Prepare metadata
      const metadata = {
        accuracy: formData.accuracy ? parseFloat(formData.accuracy) : null,
        precision: formData.precision ? parseFloat(formData.precision) : null,
        recall: formData.recall ? parseFloat(formData.recall) : null,
        f1_score: formData.f1_score ? parseFloat(formData.f1_score) : null,
        auc_roc: formData.auc_roc ? parseFloat(formData.auc_roc) : null,
        sensitivity: formData.sensitivity
          ? parseFloat(formData.sensitivity)
          : null,
        specificity: formData.specificity
          ? parseFloat(formData.specificity)
          : null,
        training_date: formData.training_date || null,
        training_samples: formData.training_samples
          ? parseInt(formData.training_samples)
          : null,
        example_image: exampleImage, // Include the example image file
      };

      // Call parent submit with metadata
      await onSubmit(metadata, false); // false = not tabular (image)
    } catch (error) {
      // Handle validation errors (422) which return an array of error objects
      let errorMessage = "Failed to save metadata. Please try again.";

      if (error.response?.data?.detail) {
        const detail = error.response.data.detail;
        if (Array.isArray(detail)) {
          // FastAPI validation errors - format them nicely
          errorMessage = detail
            .map((err) => `${err.loc?.join(".") || "Field"}: ${err.msg}`)
            .join(", ");
        } else if (typeof detail === "string") {
          errorMessage = detail;
        }
      } else if (error.message) {
        errorMessage = error.message;
      }

      setSubmitError(errorMessage);
    }
  };

  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 2, color: "#2C3E50" }}>
        Example Image & Performance Metrics
      </Typography>

      <Typography variant="body2" sx={{ mb: 3, color: "#6B7280" }}>
        Upload an example image and provide performance metrics for your
        classifier.
      </Typography>

      {submitError && (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          onClose={() => setSubmitError("")}
        >
          {submitError}
        </Alert>
      )}

      {/* Example Image Upload Section */}
      <Paper
        elevation={0}
        sx={{
          p: 3,
          mb: 4,
          backgroundColor: "#F9FAFB",
          border: "1px solid #E5E7EB",
          borderRadius: 2,
        }}
      >
        <Typography variant="h6" sx={{ mb: 2, color: "#2C3E50" }}>
          Example Image (Optional)
        </Typography>

        <Typography variant="body2" sx={{ mb: 3, color: "#6B7280" }}>
          Upload a representative example image that shows what kind of input
          your model expects. This will be displayed to users on the prediction
          page.
        </Typography>

        <Box
          sx={{
            border: "2px dashed #10B981",
            borderRadius: 2,
            p: 4,
            backgroundColor: "#ECFDF5",
            textAlign: "center",
          }}
        >
          <input
            accept="image/*"
            style={{ display: "none" }}
            id="example-image-upload"
            type="file"
            onChange={handleExampleImageChange}
          />
          <label htmlFor="example-image-upload">
            <Button
              variant="outlined"
              component="span"
              startIcon={
                exampleImage ? (
                  <CheckCircle sx={{ color: "#10B981" }} />
                ) : (
                  <CloudUpload />
                )
              }
              sx={{
                borderColor: exampleImage ? "#10B981" : "#D1D5DB",
                color: exampleImage ? "#10B981" : "#6B7280",
                backgroundColor: exampleImage ? "#ECFDF5" : "white",
                "&:hover": {
                  borderColor: "#10B981",
                  backgroundColor: "#ECFDF5",
                },
                px: 4,
                py: 2,
                fontSize: "1rem",
              }}
            >
              {exampleImage ? "Change Example Image" : "Upload Example Image"}
            </Button>
          </label>

          {exampleImage && (
            <Box sx={{ mt: 3 }}>
              <Typography
                variant="body2"
                sx={{ color: "#10B981", fontWeight: 500 }}
              >
                ✓ Image Selected
              </Typography>
              <Typography variant="caption" sx={{ color: "#6B7280" }}>
                {exampleImage.name} ({(exampleImage.size / 1024).toFixed(2)} KB)
              </Typography>

              {/* Preview */}
              <Box sx={{ mt: 2, maxWidth: 300, mx: "auto" }}>
                <img
                  src={URL.createObjectURL(exampleImage)}
                  alt="Preview"
                  style={{
                    width: "100%",
                    borderRadius: "8px",
                    border: "2px solid #10B981",
                  }}
                />
              </Box>
            </Box>
          )}

          {!exampleImage && (
            <Typography
              variant="caption"
              sx={{ display: "block", mt: 2, color: "#6B7280" }}
            >
              Accepted formats: JPG, PNG, GIF, etc.
            </Typography>
          )}
        </Box>
      </Paper>

      {/* Metrics Section */}
      <Box sx={{ mb: 4 }}>
        <AccuracyMetricsForm
          metrics={{
            accuracy: formData.accuracy,
            precision: formData.precision,
            recall: formData.recall,
            f1_score: formData.f1_score,
            auc_roc: formData.auc_roc,
            sensitivity: formData.sensitivity,
            specificity: formData.specificity,
            training_date: formData.training_date,
            training_samples: formData.training_samples,
          }}
          onChange={handleMetricsChange}
          includeImageMetrics={true}
        />
      </Box>

      {/* Summary */}
      <Alert severity="info" sx={{ mb: 3 }}>
        <Typography variant="body2">
          <strong>Note:</strong> Example image and metrics are optional but
          recommended for better user experience and documentation.
        </Typography>
      </Alert>

      <Box sx={{ display: "flex", justifyContent: "space-between", mt: 4 }}>
        <Box sx={{ display: "flex", gap: 2 }}>
          <Button
            onClick={onBack}
            disabled={loading}
            variant="outlined"
            sx={{
              color: "#6B7280",
              borderColor: "#D1D5DB",
              "&:hover": {
                borderColor: "#9CA3AF",
                backgroundColor: "#F9FAFB",
              },
            }}
          >
            Back
          </Button>
          <Button
            onClick={onCancel}
            disabled={loading}
            variant="outlined"
            sx={{
              color: "#6B7280",
              borderColor: "#D1D5DB",
              "&:hover": {
                borderColor: "#9CA3AF",
                backgroundColor: "#F9FAFB",
              },
            }}
          >
            Cancel
          </Button>
        </Box>
        <Box sx={{ display: "flex", gap: 2 }}>
          <Button
            variant="contained"
            onClick={handleSubmitClick}
            disabled={loading}
            sx={{
              backgroundColor: "#10B981",
              "&:hover": { backgroundColor: "#059669" },
              "&:disabled": { backgroundColor: "#D1D5DB" },
              px: 4,
            }}
          >
            {loading ? (
              <>
                <CircularProgress size={20} sx={{ mr: 1, color: "white" }} />
                {isEditMode ? "Updating..." : "Creating..."}
              </>
            ) : (
              <>{isEditMode ? "Update Classifier" : "Create Classifier"}</>
            )}
          </Button>
        </Box>
      </Box>

      {/* Confirmation Dialog */}
      <Dialog
        open={confirmDialogOpen}
        onClose={() => setConfirmDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ color: "#2C3E50", fontWeight: 600 }}>
          {isEditMode ? "Update Classifier?" : "Create Classifier?"}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body1" sx={{ color: "#6B7280" }}>
            {isEditMode
              ? "Are you sure you want to update this classifier? This will save all changes you've made."
              : "Are you sure you want to create this classifier? This will save all the information and files you've uploaded."}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button
            onClick={() => setConfirmDialogOpen(false)}
            variant="outlined"
            sx={{
              color: "#6B7280",
              borderColor: "#D1D5DB",
              "&:hover": {
                borderColor: "#9CA3AF",
                backgroundColor: "#F9FAFB",
              },
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirmSubmit}
            variant="contained"
            sx={{
              backgroundColor: "#10B981",
              "&:hover": { backgroundColor: "#059669" },
              px: 3,
            }}
          >
            {isEditMode ? "Yes, Update" : "Yes, Create"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default ImageMetadataStep;
