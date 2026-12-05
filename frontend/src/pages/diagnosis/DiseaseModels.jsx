import { useState, useEffect, Fragment } from "react";
import PropTypes from "prop-types";
import { Alert, Box, Button, CircularProgress, Link, Typography } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useNavigate, useParams } from "react-router-dom";
import { diseaseAPI } from "../../services/diseaseAPI";
import { classifierAPI } from "../../services/classifierAPI";
import NavBar from "../../components/layout/NavBar";
import Footer from "../../components/landingPageComponents/Footer.jsx";
import { cardMetrics, modalityKey } from "../../utils/diseaseModels";
import logger from "../../utils/logger";
import { colors, radius, type, tabularNums } from "../../theme/tokens";

const INPUTS_SHOWN = 2;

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
    // The model is in the address, so refreshing or sharing the page keeps it.
    navigate(`/diagnosis/${diseaseId}/predict?model=${model.id}`, { state: { disease } });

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
                  sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(0, min(100%, 18rem)))", gap: 1.5 }}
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

// Text that must stay on one line, or on two, so every card is the same size.
const oneLine = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const twoLines = { overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflowWrap: "anywhere" };
const chip = { px: 0.75, fontSize: "0.7rem", lineHeight: 1.7, border: `1px solid ${colors.line}`, borderRadius: `${radius.control}px` };

/**
 * A fixed-size summary of one model, so cards can be compared side by side. Long text is
 * cut off; the full description belongs in the model's article.
 */
function ModelCard({ model, onChoose }) {
  const isLab = modalityKey(model.modality) === "tabular";
  const inputs = model.required_features || [];
  const metrics = cardMetrics(model);
  const subtitle = [model.title, model.model_type].filter(Boolean).join(", ");
  const facts = [
    ["Author", model.authors],
    ["Origin", model.origin],
    ["Trained on", model.training_samples && `${model.training_samples.toLocaleString()} cases`],
  ];
  const needs = !isLab ? `one ${model.modality} image` : inputs.length > 0 ? `${inputs.length} lab values` : "your lab values";
  const listed = isLab ? inputs.slice(0, INPUTS_SHOWN) : [];
  const headingId = `model-${model.id}`;

  return (
    <Box
      component="li"
      aria-labelledby={headingId}
      sx={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0, p: 1.5, backgroundColor: colors.paper, border: `1px solid ${colors.line}`, borderRadius: `${radius.panel}px` }}
    >
      <Box>
        <Box sx={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 1 }}>
          <Typography id={headingId} component="h3" title={model.name} sx={{ ...twoLines, fontSize: type.base, fontWeight: 700, lineHeight: 1.3, height: "2.6em", color: colors.ink, minWidth: 0 }}>
            {model.name}
          </Typography>
          <Box component="span" sx={{ flexShrink: 0, px: 0.75, py: 0.125, fontSize: "0.7rem", fontWeight: 700, color: colors.primaryDark, backgroundColor: colors.primarySoft, borderRadius: `${radius.control}px` }}>
            {isLab ? "Lab values" : `${model.modality} image`}
          </Box>
        </Box>
        <Typography title={subtitle} sx={{ ...oneLine, color: colors.muted, fontSize: type.xs, lineHeight: 1.45, height: "1.45em" }}>
          {subtitle}
        </Typography>
        <Typography sx={{ ...twoLines, color: colors.ink, fontSize: type.xs, lineHeight: 1.45, height: "2.9em", mt: 0.5 }}>
          {model.description}
        </Typography>
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", height: "2.75rem", borderTop: `1px solid ${colors.line}`, borderBottom: `1px solid ${colors.line}` }}>
        {metrics.length > 0 ? (
          <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 0.5, m: 0, width: "100%" }}>
            {metrics.map((metric) => (
              <Box key={metric.label} sx={{ display: "flex", flexDirection: "column-reverse", minWidth: 0 }}>
                <Box component="dt" sx={{ ...oneLine, fontSize: "0.68rem", lineHeight: 1.3, color: colors.muted }}>{metric.label}</Box>
                <Box component="dd" sx={{ m: 0, fontSize: type.sm, fontWeight: 700, lineHeight: 1.3, color: colors.ink, ...tabularNums }}>{metric.value}</Box>
              </Box>
            ))}
          </Box>
        ) : (
          <Typography sx={{ color: colors.muted, fontSize: type.xs }}>No performance figures reported.</Typography>
        )}
      </Box>

      <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", columnGap: 1.5, m: 0, fontSize: type.xs, lineHeight: 1.6 }}>
        {facts.map(([label, value]) => (
          <Fragment key={label}>
            <Box component="dt" sx={{ color: colors.muted }}>{label}</Box>
            <Box component="dd" title={value || undefined} sx={{ ...oneLine, m: 0, color: value ? colors.ink : colors.muted, ...tabularNums }}>{value || "Not recorded"}</Box>
          </Fragment>
        ))}
      </Box>

      <Box>
        <Typography sx={{ ...oneLine, fontSize: type.xs, fontWeight: 700, color: colors.ink, mb: 0.5 }}>You need: {needs}</Typography>
        <Box component="ul" sx={{ display: "flex", gap: 0.5, listStyle: "none", m: 0, p: 0, height: "1.35rem", overflow: "hidden" }}>
          {listed.map((name) => (
            <Box component="li" key={name} title={name} sx={{ ...chip, ...oneLine, minWidth: 0, color: colors.ink }}>{name}</Box>
          ))}
          {isLab && inputs.length > listed.length && (
            <Box component="li" title={inputs.slice(listed.length).join(", ")} sx={{ ...chip, flexShrink: 0, color: colors.muted }}>
              +{inputs.length - listed.length} more
            </Box>
          )}
        </Box>
      </Box>

      <Box sx={{ mt: "auto" }}>
        <Box sx={{ display: "flex", gap: 1.5, height: "1.5rem", alignItems: "center", mb: 0.75, fontSize: type.xs }}>
          {model.blog_link && <Link href={model.blog_link} target="_blank" rel="noopener noreferrer">Read details</Link>}
          {model.paper_link && <Link href={model.paper_link} target="_blank" rel="noopener noreferrer">Research paper</Link>}
        </Box>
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
