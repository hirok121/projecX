import { useState, useEffect, Fragment } from "react";
import PropTypes from "prop-types";
import { Alert, Box, Button, CircularProgress, Link, Typography } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useNavigate, useParams } from "react-router-dom";
import { diseaseAPI } from "../../services/diseaseAPI";
import { classifierAPI } from "../../services/classifierAPI";
import NavBar from "../../components/layout/NavBar";
import Footer from "../../components/landingPageComponents/Footer.jsx";
import { modalityKey, reportedMetrics } from "../../utils/diseaseModels";
import { parseApiDate } from "../../utils/resultFormat";
import logger from "../../utils/logger";
import { colors, radius, type, tabularNums } from "../../theme/tokens";

const INPUTS_SHOWN = 10;

/** One disease: a card for every active model for it, whatever data it reads. */
function DiseaseModels() {
  const { diseaseId } = useParams();
  const navigate = useNavigate();
  const [disease, setDisease] = useState(null);
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLoading(true);
    setFailed(false);
    Promise.all([
      diseaseAPI.getDisease(diseaseId),
      classifierAPI.getClassifiers({ disease_id: diseaseId, is_active: true }),
    ])
      .then(([diseaseData, classifiers]) => {
        setDisease(diseaseData);
        setModels(classifiers);
      })
      .catch((error) => {
        logger.error("Error fetching models:", error);
        setFailed(true);
      })
      .finally(() => setLoading(false));
  }, [diseaseId]);

  const choose = (model) =>
    navigate(`/diagnosis/${diseaseId}/predict`, {
      state: { selectedModel: model, modality: modalityKey(model.modality), disease },
    });

  return (
    <Box sx={{ backgroundColor: colors.surface, minHeight: "100vh" }}>
      <NavBar />
      <Box component="main" sx={{ maxWidth: 960, mx: "auto", px: { xs: 2, sm: 3 }, py: { xs: 3, sm: 5 } }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate("/diagnosis")} sx={{ mb: 2, px: 0 }}>
          All diseases
        </Button>

        {loading ? (
          <Box sx={{ display: "flex", alignItems: "center", gap: 2, py: 4 }} role="status">
            <CircularProgress size={24} />
            <Typography sx={{ color: colors.muted }}>Loading the models…</Typography>
          </Box>
        ) : failed ? (
          <Alert severity="error">This disease couldn&apos;t be loaded. Refresh the page to try again.</Alert>
        ) : (
          <>
            <Typography component="h1" sx={{ fontSize: { xs: type.xl, sm: type.xxl }, fontWeight: 700, lineHeight: 1.15, color: colors.ink }}>
              {disease.name}
            </Typography>
            {disease.description && (
              <Typography sx={{ color: colors.muted, mt: 1, maxWidth: "62ch" }}>{disease.description}</Typography>
            )}
            {disease.blog_link && (
              <Link href={disease.blog_link} target="_blank" rel="noopener noreferrer" sx={{ display: "inline-block", mt: 1 }}>
                Read about this disease
              </Link>
            )}

            {models.length === 0 ? (
              <Alert severity="info" sx={{ mt: 3 }}>
                No model is available for this disease yet. Choose another disease.
              </Alert>
            ) : (
              <>
                <Typography component="h2" sx={{ fontSize: type.md, fontWeight: 700, color: colors.ink, mt: 3, mb: 1 }}>
                  {models.length === 1 ? "1 available model" : `${models.length} available models`}
                </Typography>
                <Box
                  component="ul"
                  sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 17rem), 1fr))", gap: 1.5 }}
                >
                  {models.map((model) => (
                    <ModelCard key={model.id} model={model} onChoose={choose} />
                  ))}
                </Box>
              </>
            )}
          </>
        )}
      </Box>
      <Footer />
    </Box>
  );
}

/** Everything recorded about one model, so people can compare before choosing. */
function ModelCard({ model, onChoose }) {
  const isLab = modalityKey(model.modality) === "tabular";
  const inputs = model.required_features || [];
  const metrics = reportedMetrics(model);
  const subtitle = [model.title, model.model_type].filter(Boolean).join(", ");
  const trained = parseApiDate(model.training_date);
  const facts = [
    ["Author", model.authors || "Not recorded"],
    ["Origin", model.origin || "Not recorded"],
    model.training_samples && ["Trained on", `${model.training_samples.toLocaleString()} cases`],
    trained && ["Trained", trained.toLocaleDateString(undefined, { month: "long", year: "numeric" })],
    model.version && ["Version", model.version],
  ].filter(Boolean);
  const headingId = `model-${model.id}`;

  return (
    <Box
      component="li"
      aria-labelledby={headingId}
      sx={{ display: "flex", flexDirection: "column", gap: 1.25, p: 1.5, backgroundColor: colors.paper, border: `1px solid ${colors.line}`, borderRadius: `${radius.panel}px` }}
    >
      <Box>
        <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1 }}>
          <Typography id={headingId} component="h3" sx={{ fontSize: type.base, fontWeight: 700, lineHeight: 1.3, color: colors.ink, minWidth: 0, overflowWrap: "anywhere" }}>
            {model.name}
          </Typography>
          <Box component="span" sx={{ flexShrink: 0, px: 0.75, py: 0.125, fontSize: "0.7rem", fontWeight: 700, color: colors.primaryDark, backgroundColor: colors.primarySoft, borderRadius: `${radius.control}px` }}>
            {isLab ? "Lab values" : `${model.modality} image`}
          </Box>
        </Box>
        {subtitle && <Typography sx={{ color: colors.muted, fontSize: type.xs }}>{subtitle}</Typography>}
        {model.description && (
          <Typography sx={{ color: colors.ink, fontSize: type.xs, lineHeight: 1.45, mt: 0.5 }}>{model.description}</Typography>
        )}
      </Box>

      {metrics.length > 0 ? (
        <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(4.75rem, 1fr))", gap: 1, m: 0, py: 0.75, borderTop: `1px solid ${colors.line}`, borderBottom: `1px solid ${colors.line}` }}>
          {metrics.map((metric) => (
            <Box key={metric.label} sx={{ display: "flex", flexDirection: "column-reverse" }}>
              <Box component="dt" sx={{ fontSize: "0.7rem", color: colors.muted }}>{metric.label}</Box>
              <Box component="dd" sx={{ m: 0, fontSize: type.md, fontWeight: 700, lineHeight: 1.25, color: colors.ink, ...tabularNums }}>{metric.value}</Box>
            </Box>
          ))}
        </Box>
      ) : (
        <Typography sx={{ color: colors.muted, fontSize: type.xs }}>No performance figures reported.</Typography>
      )}

      <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", columnGap: 1.5, rowGap: 0.25, m: 0, fontSize: type.xs, lineHeight: 1.45 }}>
        {facts.map(([label, value]) => (
          <Fragment key={label}>
            <Box component="dt" sx={{ color: colors.muted }}>{label}</Box>
            <Box component="dd" sx={{ m: 0, color: value === "Not recorded" ? colors.muted : colors.ink, overflowWrap: "anywhere", ...tabularNums }}>{value}</Box>
          </Fragment>
        ))}
      </Box>

      <Box>
        <Typography sx={{ fontSize: type.xs, fontWeight: 700, color: colors.ink, mb: 0.5 }}>
          {!isLab ? `You need: one ${model.modality} image` : inputs.length > 0 ? `You need: ${inputs.length} lab values` : "You need: your lab values"}
        </Typography>
        {isLab && inputs.length > 0 && (
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexWrap: "wrap", gap: 0.5 }}>
            {inputs.slice(0, INPUTS_SHOWN).map((name) => (
              <Box component="li" key={name} sx={{ px: 0.75, fontSize: "0.7rem", lineHeight: 1.7, color: colors.ink, border: `1px solid ${colors.line}`, borderRadius: `${radius.control}px`, overflowWrap: "anywhere" }}>
                {name}
              </Box>
            ))}
            {inputs.length > INPUTS_SHOWN && (
              <Box component="li" sx={{ fontSize: "0.7rem", lineHeight: 1.9, color: colors.muted }}>
                and {inputs.length - INPUTS_SHOWN} more
              </Box>
            )}
          </Box>
        )}
      </Box>

      <Box sx={{ mt: "auto" }}>
        {(model.paper_link || model.blog_link) && (
          <Box sx={{ display: "flex", gap: 1.5, mb: 1, fontSize: type.xs }}>
            {model.paper_link && <Link href={model.paper_link} target="_blank" rel="noopener noreferrer">Research paper</Link>}
            {model.blog_link && <Link href={model.blog_link} target="_blank" rel="noopener noreferrer">Article</Link>}
          </Box>
        )}
        <Button variant="contained" size="small" fullWidth onClick={() => onChoose(model)} aria-describedby={headingId}>
          Use this model
        </Button>
      </Box>
    </Box>
  );
}

ModelCard.propTypes = {
  model: PropTypes.object.isRequired,
  onChoose: PropTypes.func.isRequired,
};

export default DiseaseModels;
