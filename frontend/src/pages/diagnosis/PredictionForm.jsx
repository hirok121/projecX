import { useState, useEffect } from "react";
import PropTypes from "prop-types";
import { Box, Button, CircularProgress, Alert, Link, Typography } from "@mui/material";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { diagnosisAPI } from "../../services/diagnosisAPI";
import { classifierAPI } from "../../services/classifierAPI";
import { diseaseAPI } from "../../services/diseaseAPI";
import { modalityKey } from "../../utils/diseaseModels";
import NavBar from "../../components/layout/NavBar";
import ImageUploadForm from "../../components/diagnosis/ImageUploadForm";
import PatientInfoSection from "../../components/diagnosis/PatientInfoSection";
import { isValidAge } from "../../utils/resultFormat";
import ClinicalDataSection from "../../components/diagnosis/ClinicalDataSection";
import Footer from "../../components/landingPageComponents/Footer.jsx";
import logger from "../../utils/logger";
import { colors, radius, type } from "../../theme/tokens";

const MODALITY_TITLES = {
  tabular: "Enter your lab values",
  mri: "Upload your MRI scan",
  ct: "Upload your CT scan",
  xray: "Upload your X-ray",
};

function PredictionForm() {
  const location = useLocation();
  const navigate = useNavigate();
  const { diseaseId } = useParams();
  // The chosen model comes from the address (?model=3), so a refresh or shared link works.
  const [searchParams] = useSearchParams();
  const modelId = Number(searchParams.get("model")) || null;

  const [inputData, setInputData] = useState({});
  const [imageFile, setImageFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [classifier, setClassifier] = useState(null);
  const [disease, setDisease] = useState(location.state?.disease || null);
  const [loadingModel, setLoadingModel] = useState(true);
  const [unavailable, setUnavailable] = useState("");

  const [patientName, setPatientName] = useState("");
  const [patientAge, setPatientAge] = useState("");
  const [patientSex, setPatientSex] = useState("");

  const modality = classifier ? modalityKey(classifier.modality) : "";
  const isTabular = modality === "tabular";
  const requiredFeatures = Array.isArray(classifier?.required_features)
    ? classifier.required_features
    : [];
  const featureMetadata = classifier?.feature_metadata || {};

  useEffect(() => {
    if (!modelId) {
      setLoadingModel(false);
      return;
    }
    setLoadingModel(true);
    setUnavailable("");
    Promise.all([classifierAPI.getClassifier(modelId), diseaseAPI.getDisease(diseaseId)])
      .then(([model, diseaseData]) => {
        // A typed or old link may name a model of another disease, or one switched off.
        if (model.disease_id !== Number(diseaseId) || !model.is_active) {
          setUnavailable("This model is not available for this disease. Choose another model.");
          return;
        }
        setClassifier(model);
        setDisease(diseaseData);
      })
      .catch((err) => {
        logger.error("Failed to fetch classifier data:", err);
        setUnavailable(
          err.response?.status === 404
            ? "This model no longer exists. Choose another model."
            : "The model details couldn't be loaded. Refresh the page to try again."
        );
      })
      .finally(() => setLoadingModel(false));
  }, [modelId, diseaseId]);

  const filledFlags = requiredFeatures.map(
    (f) => inputData[f] !== undefined && inputData[f] !== ""
  );
  const filled = filledFlags.filter(Boolean).length;
  const needed = Math.ceil(requiredFeatures.length / 2);

  const missingDetails = [
    !patientName.trim() && "name",
    !isValidAge(patientAge) && "age",
    !patientSex && "sex",
  ].filter(Boolean);

  const dataReady = isTabular
    ? requiredFeatures.length > 0 && filled >= needed
    : imageFile !== null;
  const canSubmit = dataReady && missingDetails.length === 0;

  let statusText;
  if (dataReady && missingDetails.length > 0)
    statusText = `Add the patient's ${missingDetails.join(", ").replace(/, ([^,]*)$/, " and $1")} to continue.`;
  else if (!isTabular) statusText = imageFile ? "Image ready." : "Choose an image to continue.";
  else if (filled < needed) statusText = `${filled} of ${requiredFeatures.length} filled. Fill in ${needed - filled} more to continue.`;
  else if (filled < requiredFeatures.length) statusText = `${filled} of ${requiredFeatures.length} filled. Missing values will be estimated.`;
  else statusText = `All ${requiredFeatures.length} values filled.`;

  const handleSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("classifier_id", classifier.id);
      if (patientName) formData.append("name", patientName);
      if (patientAge) formData.append("age", patientAge);
      if (patientSex) formData.append("sex", patientSex);

      if (isTabular) {
        formData.append("input_data", JSON.stringify(inputData));
      } else if (imageFile) {
        formData.append("input_file", imageFile);
      }

      const response = await diagnosisAPI.predictWithImage(formData);
      if (response?.id) {
        // The result page shows progress and fills in when the result is ready.
        navigate(`/diagnosis/${response.id}`);
      }
    } catch (err) {
      logger.error("Prediction failed:", err);
      setError(
        err.response?.data?.detail ||
          "The request couldn't be sent. Check your connection and try again."
      );
      setSubmitting(false);
    }
  };

  const goBack = () => navigate(`/diagnosis/${diseaseId}/models`);

  if (loadingModel && modelId) {
    return (
      <Box sx={{ backgroundColor: colors.surface, minHeight: "100vh" }}>
        <NavBar />
        <Box sx={{ maxWidth: 760, mx: "auto", px: { xs: 2, sm: 3 }, py: 5, display: "flex", alignItems: "center", gap: 2 }} role="status">
          <CircularProgress size={24} />
          <Typography sx={{ color: colors.muted }}>Loading the form…</Typography>
        </Box>
      </Box>
    );
  }

  if (!modelId || unavailable || !classifier) {
    return (
      <Box sx={{ backgroundColor: colors.surface, minHeight: "100vh" }}>
        <NavBar />
        <Box sx={{ maxWidth: 760, mx: "auto", px: { xs: 2, sm: 3 }, py: 5 }}>
          <Alert severity="info" sx={{ mb: 2 }}>
            {unavailable || "Choose a model first."}
          </Alert>
          <Button variant="contained" onClick={goBack}>
            Choose a model
          </Button>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ backgroundColor: colors.surface, minHeight: "100vh" }}>
      <NavBar />

      <Box component="main" sx={{ maxWidth: 760, mx: "auto", px: { xs: 2, sm: 3 }, py: { xs: 3, sm: 5 } }}>
        <Button startIcon={<ArrowBackIcon />} onClick={goBack} sx={{ mb: 2, px: 0 }}>
          Choose a different model
        </Button>

        <Typography component="h1" sx={{ fontSize: { xs: type.xl, sm: type.xxl }, fontWeight: 700, lineHeight: 1.15, color: colors.ink }}>
          {MODALITY_TITLES[modality] || "Enter your data"}
        </Typography>
        {isTabular && requiredFeatures.length > 0 && (
          <Typography sx={{ color: colors.ink, mt: 1, maxWidth: "62ch" }}>
            Copy the numbers from your lab report. You need at least {needed} of the{" "}
            {requiredFeatures.length}; the more you fill in, the more reliable the result.
          </Typography>
        )}
        <ModelSummary disease={disease} classifier={classifier} />

        {error && (
          <Alert severity="error" sx={{ mt: 3 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Box
          sx={{
            mt: 3,
            p: { xs: 2, sm: 3 },
            backgroundColor: colors.paper,
            border: `1px solid ${colors.line}`,
            borderRadius: `${radius.panel}px`,
          }}
        >
          <PatientInfoSection
            patientName={patientName}
            setPatientName={setPatientName}
            patientAge={patientAge}
            setPatientAge={setPatientAge}
            patientSex={patientSex}
            setPatientSex={setPatientSex}
          />

          {loadingModel ? (
            <Box sx={{ display: "flex", alignItems: "center", gap: 2, py: 4 }} role="status">
              <CircularProgress size={24} />
              <Typography sx={{ color: colors.muted }}>Loading the form…</Typography>
            </Box>
          ) : isTabular ? (
            <ClinicalDataSection
              requiredFeatures={requiredFeatures}
              featureMetadata={featureMetadata}
              inputData={inputData}
              handleFieldChange={(field, value) => setInputData((d) => ({ ...d, [field]: value }))}
            />
          ) : (
            <ImageUploadForm modality={modality} imageFile={imageFile} onChange={setImageFile} />
          )}

          {/* Action bar: stays on screen while scrolling through long forms */}
          <Box
            sx={{
              position: "sticky",
              bottom: 0,
              zIndex: 2,
              mt: 3,
              mx: { xs: -2, sm: -3 },
              mb: { xs: -2, sm: -3 },
              px: { xs: 2, sm: 3 },
              py: 2,
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              alignItems: { xs: "stretch", sm: "center" },
              gap: 2,
              backgroundColor: colors.paper,
              borderTop: `1px solid ${colors.line}`,
              borderRadius: `0 0 ${radius.panel}px ${radius.panel}px`,
              boxShadow: "0 -6px 12px -10px rgba(22, 48, 47, 0.35)",
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {isTabular && requiredFeatures.length > 0 && (
                <Box aria-hidden="true" sx={{ display: "flex", gap: "3px", mb: 0.75 }}>
                  {filledFlags.map((isFilled, i) => (
                    <Box
                      key={requiredFeatures[i]}
                      sx={{
                        flex: 1,
                        maxWidth: 28,
                        height: 6,
                        borderRadius: "2px",
                        backgroundColor: isFilled ? colors.primary : colors.line,
                        outline: i === needed - 1 ? `1px solid ${colors.muted}` : "none",
                        outlineOffset: 1,
                      }}
                    />
                  ))}
                </Box>
              )}
              <Typography role="status" sx={{ fontSize: type.sm, color: canSubmit ? colors.ink : colors.muted }}>
                {statusText}
              </Typography>
            </Box>
            <Button
              variant="contained"
              size="large"
              onClick={handleSubmit}
              disabled={submitting || loadingModel || !canSubmit}
              sx={{ minWidth: { xs: "100%", sm: 200 }, flexShrink: 0 }}
            >
              {submitting ? (
                <>
                  <CircularProgress size={20} sx={{ mr: 1, color: "inherit" }} />
                  Getting your result…
                </>
              ) : (
                "Get my result"
              )}
            </Button>
          </Box>
        </Box>
      </Box>

      <Footer />
    </Box>
  );
}

function ModelSummary({ disease, classifier }) {
  const parts = [];
  if (classifier?.model_type) parts.push(classifier.model_type);
  if (classifier?.accuracy) parts.push(`reported accuracy ${Math.round(classifier.accuracy * 1000) / 10}%`);
  if (classifier?.training_samples) parts.push(`trained on ${classifier.training_samples.toLocaleString()} cases`);
  return (
    <Typography sx={{ color: colors.muted, mt: 1 }}>
      {disease?.name} — using {classifier?.name}
      {parts.length > 0 && ` (${parts.join(", ")})`}
      {classifier?.paper_link && (
        <>
          {". "}
          <Link href={classifier.paper_link} target="_blank" rel="noopener noreferrer">
            Research paper
          </Link>
        </>
      )}
    </Typography>
  );
}

ModelSummary.propTypes = {
  disease: PropTypes.object,
  classifier: PropTypes.object,
};

export default PredictionForm;
