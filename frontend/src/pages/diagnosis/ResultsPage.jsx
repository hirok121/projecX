import { useState, useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { Box, Button, CircularProgress, Alert, Link, Typography } from "@mui/material";
import { useParams, useNavigate } from "react-router-dom";
import PrintIcon from "@mui/icons-material/Print";
import { keyframes } from "@emotion/react";
import RangeGauge from "../../components/diagnosis/RangeGauge";
import { diagnosisAPI } from "../../services/diagnosisAPI";
import { classifierAPI } from "../../services/classifierAPI";
import { notificationAPI } from "../../services/notificationAPI";
import NavBar from "../../components/layout/NavBar";
import Footer from "../../components/landingPageComponents/Footer.jsx";
import logger from "../../utils/logger";
import { colors, radius, type, tabularNums } from "../../theme/tokens";
import {
  formatProbability,
  displayUnit,
  formatDateTime,
  flagValue,
  isReassuringClass,
  UNCERTAIN_BELOW,
} from "../../utils/resultFormat";

// The one orchestrated motion on the page: bars grow from zero when the result appears.
const grow = keyframes`
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
`;

const POLL_MS = 1500;
const POLL_LIMIT = 80; // ~2 minutes, then ask the user to refresh

const page = { maxWidth: 760, mx: "auto", px: { xs: 2, sm: 3 } };
const sectionTitle = {
  fontSize: type.md,
  fontWeight: 700,
  color: colors.ink,
  mb: 1.5,
};

function ResultsPage() {
  const { predictionId } = useParams();
  const navigate = useNavigate();
  const [diagnosis, setDiagnosis] = useState(null);
  const [classifier, setClassifier] = useState(null);
  const [error, setError] = useState(null);
  const [timedOut, setTimedOut] = useState(false);
  const polls = useRef(0);

  // Load the diagnosis, and keep polling while it is still being processed.
  useEffect(() => {
    let cancelled = false;
    let timer;
    polls.current = 0;

    const load = async () => {
      try {
        const data = await diagnosisAPI.getDiagnosis(predictionId);
        if (cancelled) return;
        setDiagnosis(data);
        const status = data.status?.toLowerCase();
        if (status === "pending" || status === "processing") {
          polls.current += 1;
          if (polls.current < POLL_LIMIT) timer = setTimeout(load, POLL_MS);
          else setTimedOut(true);
        } else {
          markRelatedNotificationsAsRead(predictionId);
        }
      } catch (err) {
        if (cancelled) return;
        logger.error("Error fetching diagnosis:", err);
        setError(
          err.response?.status === 404
            ? "This result doesn't exist, or it belongs to another account."
            : "The result couldn't be loaded. Check your connection and refresh the page."
        );
      }
    };

    setDiagnosis(null);
    setError(null);
    setTimedOut(false);
    load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [predictionId]);

  // Units, reference ranges and model facts come from the classifier.
  useEffect(() => {
    if (!diagnosis?.classifier_id) return;
    classifierAPI
      .getClassifier(diagnosis.classifier_id)
      .then(setClassifier)
      .catch((err) => logger.error("Could not load classifier details:", err));
  }, [diagnosis?.classifier_id]);

  const status = diagnosis?.status?.toLowerCase();

  return (
    <Box sx={{ backgroundColor: colors.surface, minHeight: "100vh" }}>
      <Box className="no-print">
        <NavBar />
      </Box>

      <Box component="main" sx={{ ...page, py: { xs: 3, sm: 5 } }}>
        {error && (
          <ErrorState message={error} onNewTest={() => navigate("/diagnosis")} />
        )}

        {!error && !diagnosis && <Waiting text="Loading your result…" />}

        {diagnosis && (status === "pending" || status === "processing") && (
          <>
            <ReportHeader diagnosis={diagnosis} />
            {timedOut ? (
              <Alert severity="warning">
                This is taking longer than usual. Refresh the page in a minute to see the result.
              </Alert>
            ) : (
              <Waiting text="Working out your result. This page updates by itself." />
            )}
          </>
        )}

        {diagnosis && status === "failed" && (
          <>
            <ReportHeader diagnosis={diagnosis} />
            <Alert severity="error" sx={{ mb: 3 }}>
              The model couldn&apos;t produce a result for these values.
              {diagnosis.error_message && (
                <Box component="span" sx={{ display: "block", mt: 1, color: colors.muted }}>
                  Details: {diagnosis.error_message}
                </Box>
              )}
            </Alert>
            <Button variant="contained" onClick={() => navigate("/diagnosis")}>
              Start a new test
            </Button>
          </>
        )}

        {diagnosis && status === "completed" && (
          <Report
            diagnosis={diagnosis}
            classifier={classifier}
            onNewTest={() => navigate("/diagnosis")}
          />
        )}
      </Box>

      <Box className="no-print">
        <Footer />
      </Box>
    </Box>
  );
}

async function markRelatedNotificationsAsRead(diagnosisId) {
  try {
    const notifications = await notificationAPI.getNotifications({ is_read: false, limit: 100 });
    const related = notifications.filter((n) => n.diagnosis_id === parseInt(diagnosisId));
    await Promise.all(related.map((n) => notificationAPI.markAsRead(n.id)));
  } catch (err) {
    logger.error("Failed to mark related notifications as read:", err);
  }
}

function Waiting({ text }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 2, py: 6 }} role="status">
      <CircularProgress size={28} />
      <Typography sx={{ color: colors.muted }}>{text}</Typography>
    </Box>
  );
}
Waiting.propTypes = { text: PropTypes.string.isRequired };

function ErrorState({ message, onNewTest }) {
  return (
    <>
      <Alert severity="error" sx={{ mb: 3 }}>
        {message}
      </Alert>
      <Button variant="contained" onClick={onNewTest}>
        Start a new test
      </Button>
    </>
  );
}
ErrorState.propTypes = { message: PropTypes.string.isRequired, onNewTest: PropTypes.func.isRequired };

function ReportHeader({ diagnosis }) {
  const who = [
    diagnosis.name,
    diagnosis.age ? `${diagnosis.age} years` : null,
    diagnosis.sex,
  ].filter(Boolean);
  const test = [diagnosis.disease_name, modalityLabel(diagnosis.modality)].filter(Boolean).join(", ");

  return (
    <Box
      component="header"
      sx={{
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "space-between",
        gap: 1,
        pb: 2,
        mb: 3,
        borderBottom: `2px solid ${colors.ink}`,
      }}
    >
      <Box>
        <Typography sx={{ fontWeight: 700, color: colors.ink }}>{test}</Typography>
        <Typography sx={{ color: colors.muted, fontSize: type.sm }}>
          {who.length ? `For ${who.join(", ")}` : "No patient details given"}
        </Typography>
      </Box>
      <Box sx={{ textAlign: { xs: "left", sm: "right" } }}>
        <Typography sx={{ color: colors.muted, fontSize: type.sm, ...tabularNums }}>
          {formatDateTime(diagnosis.created_at)}
        </Typography>
        <Typography sx={{ color: colors.muted, fontSize: type.sm, ...tabularNums }}>
          Result #{diagnosis.id}
        </Typography>
      </Box>
    </Box>
  );
}
ReportHeader.propTypes = { diagnosis: PropTypes.object.isRequired };

function Report({ diagnosis, classifier, onNewTest }) {
  const probabilities = Object.entries(diagnosis.probabilities || {}).sort(([, a], [, b]) => b - a);
  const top = Number(diagnosis.confidence ?? probabilities[0]?.[1] ?? 0);
  const uncertain = top < UNCERTAIN_BELOW;
  const reassuring = isReassuringClass(diagnosis.prediction);
  const accent = reassuring ? colors.primary : colors.risk;

  return (
    <>
      <ReportHeader diagnosis={diagnosis} />

      {/* Headline: the result in words */}
      <Box component="section" aria-labelledby="result-headline" sx={{ mb: 4 }}>
        <Typography
          id="result-headline"
          component="h1"
          sx={{
            fontSize: { xs: type.xl, sm: type.xxl },
            fontWeight: 700,
            lineHeight: 1.1,
            color: colors.ink,
            mb: 1.5,
          }}
        >
          {uncertain ? "The model is uncertain" : `Likely ${diagnosis.prediction.toLowerCase()}`}
        </Typography>
        <Typography sx={{ color: colors.ink, maxWidth: "62ch" }}>
          {uncertain
            ? `No outcome stands out for these values. The closest is ${diagnosis.prediction} at ${formatProbability(top)}. Treat this result as inconclusive.`
            : `The model puts the probability of ${diagnosis.prediction.toLowerCase()} at ${formatProbability(top)}.`}
          {!uncertain && !reassuring && " Please share this result with a doctor soon."}
        </Typography>
      </Box>

      {/* Probability readout on one shared scale */}
      <Box component="section" aria-label="Probability of each outcome" sx={{ mb: 5 }}>
        <Box
          component="dl"
          sx={{
            display: "grid",
            gridTemplateColumns: "minmax(7rem, max-content) 1fr 5.5rem",
            columnGap: 2,
            rowGap: 1.25,
            alignItems: "center",
            m: 0,
          }}
        >
          {probabilities.map(([name, p], i) => {
            const isTop = i === 0;
            return (
              <ProbabilityRow
                key={name}
                name={name}
                p={Number(p)}
                color={isTop && !uncertain ? accent : colors.subtle}
                strong={isTop}
              />
            );
          })}
        </Box>
      </Box>

      {/* What this means */}
      <Box
        component="section"
        sx={{
          mb: 5,
          p: { xs: 2, sm: 2.5 },
          borderLeft: `4px solid ${colors.primary}`,
          backgroundColor: colors.paper,
          borderRadius: `0 ${radius.panel}px ${radius.panel}px 0`,
        }}
      >
        <Typography component="h2" sx={sectionTitle}>
          What this means
        </Typography>
        <Typography sx={{ color: colors.ink, maxWidth: "62ch" }}>
          This is a screening estimate from a research model, not a diagnosis. A doctor will read
          it together with your history, an examination and other tests. Bring this page or a
          printout to your appointment.
        </Typography>
      </Box>

      <ValuesTable diagnosis={diagnosis} classifier={classifier} />

      <ModelFacts diagnosis={diagnosis} classifier={classifier} />

      <Box className="no-print" sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", mt: 5 }}>
        <Button variant="contained" onClick={onNewTest}>
          Start a new test
        </Button>
        <Button variant="outlined" startIcon={<PrintIcon />} onClick={() => window.print()}>
          Print or save as PDF
        </Button>
      </Box>
    </>
  );
}
Report.propTypes = {
  diagnosis: PropTypes.object.isRequired,
  classifier: PropTypes.object,
  onNewTest: PropTypes.func.isRequired,
};

function ProbabilityRow({ name, p, color, strong }) {
  const pct = Math.max(0, Math.min(100, p * 100));
  return (
    <>
      <Box
        component="dt"
        sx={{ fontWeight: strong ? 700 : 400, color: colors.ink, overflowWrap: "anywhere" }}
      >
        {name}
      </Box>
      <Box
        aria-hidden="true"
        sx={{ height: 14, backgroundColor: colors.line, borderRadius: "2px", overflow: "hidden" }}
      >
        <Box
          sx={{
            height: "100%",
            width: `${pct}%`,
            minWidth: pct > 0 ? 2 : 0,
            backgroundColor: color,
            transformOrigin: "left",
            animation: `${grow} 600ms ease-out both`,
          }}
        />
      </Box>
      <Box
        component="dd"
        sx={{
          m: 0,
          textAlign: "right",
          fontWeight: strong ? 700 : 400,
          color: colors.ink,
          ...tabularNums,
        }}
      >
        {formatProbability(p)}
      </Box>
    </>
  );
}
ProbabilityRow.propTypes = {
  name: PropTypes.string.isRequired,
  p: PropTypes.number.isRequired,
  color: PropTypes.string.isRequired,
  strong: PropTypes.bool,
};

function ValuesTable({ diagnosis, classifier }) {
  if (diagnosis.modality?.toLowerCase() !== "tabular") {
    return diagnosis.input_file ? (
      <Box component="section" sx={{ mb: 5 }}>
        <Typography component="h2" sx={sectionTitle}>
          Image you uploaded
        </Typography>
        <Box
          component="img"
          src={diagnosis.input_file}
          alt="Uploaded scan"
          sx={{
            maxWidth: 320,
            width: "100%",
            borderRadius: `${radius.panel}px`,
            border: `1px solid ${colors.line}`,
            backgroundColor: colors.paper,
          }}
        />
      </Box>
    ) : null;
  }

  const input = diagnosis.input_data || {};
  const meta = classifier?.feature_metadata || {};
  const features = classifier?.required_features?.length
    ? classifier.required_features
    : Object.keys(input);
  const missing = features.filter((f) => input[f] === undefined || input[f] === null || input[f] === "");
  const flagged = features.filter((f) => flagValue(input[f], meta[f]?.range));

  return (
    <Box component="section" sx={{ mb: 5 }}>
      <Typography component="h2" sx={sectionTitle}>
        Values you entered
      </Typography>

      {(missing.length > 0 || flagged.length > 0) && (
        <Typography sx={{ color: colors.ink, mb: 2, maxWidth: "62ch" }}>
          {missing.length > 0 &&
            `${missing.length} of ${features.length} values ${missing.length === 1 ? "was" : "were"} not given; the model filled ${missing.length === 1 ? "it" : "them"} in with a typical value, which makes the result less reliable. `}
          {flagged.length > 0 &&
            `${flagged.length} ${flagged.length === 1 ? "value is" : "values are"} outside the reference range (marked H or L).`}
        </Typography>
      )}

      <Box
        component="table"
        sx={{
          width: "100%",
          borderCollapse: "collapse",
          backgroundColor: colors.paper,
          border: `1px solid ${colors.line}`,
          borderRadius: `${radius.panel}px`,
          fontSize: type.sm,
          "& th, & td": {
            textAlign: "left",
            px: { xs: 1, sm: 1.5 },
            py: 1,
            borderBottom: `1px solid ${colors.line}`,
            verticalAlign: "top",
          },
          "& tr:last-of-type td": { borderBottom: 0 },
          "& th": { color: colors.muted, fontWeight: 700 },
          "& td.num, & th.num": { textAlign: "right", ...tabularNums },
        }}
      >
        <thead>
          <tr>
            <th scope="col">Test</th>
            <th scope="col" className="num">
              Result
            </th>
            <th scope="col" className="num">
              Reference range
            </th>
            <th scope="col" aria-label="Flag" />
          </tr>
        </thead>
        <tbody>
          {features.map((f) => {
            const value = input[f];
            const unit = displayUnit(meta[f]?.unit);
            const range = meta[f]?.range;
            const flag = flagValue(value, range);
            const given = !(value === undefined || value === null || value === "");
            return (
              <tr key={f}>
                <td>
                  <Box sx={{ color: colors.ink }}>{sentenceCase(f)}</Box>
                  {meta[f]?.description && (
                    <Box sx={{ color: colors.muted, fontSize: type.xs }}>{meta[f].description}</Box>
                  )}
                </td>
                <td className="num">
                  {given ? (
                    <Box component="span" sx={{ fontWeight: flag ? 700 : 400 }}>
                      {value}
                      {unit ? ` ${unit}` : ""}
                    </Box>
                  ) : (
                    <Box component="span" sx={{ color: colors.muted }}>
                      not given
                    </Box>
                  )}
                </td>
                <td className="num" style={{ color: colors.muted }}>
                  {range || "—"}
                  {range && given && (
                    <Box sx={{ mt: 0.5, ml: "auto", width: "7rem", maxWidth: "100%" }}>
                      <RangeGauge value={value} range={range} />
                    </Box>
                  )}
                </td>
                <td>
                  {flag && (
                    <Box
                      component="abbr"
                      title={flag === "H" ? "Above the reference range" : "Below the reference range"}
                      sx={{ color: colors.caution, fontWeight: 700, textDecoration: "none" }}
                    >
                      {flag}
                    </Box>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </Box>
    </Box>
  );
}
ValuesTable.propTypes = { diagnosis: PropTypes.object.isRequired, classifier: PropTypes.object };

function ModelFacts({ diagnosis, classifier }) {
  const facts = [];
  if (classifier?.accuracy) {
    facts.push(`Reported accuracy ${Math.round(classifier.accuracy * 1000) / 10}%`);
  }
  if (classifier?.training_samples) {
    facts.push(`trained on ${classifier.training_samples.toLocaleString()} cases`);
  }
  const paper = diagnosis.classifier_paper_link || classifier?.paper_link;
  const blog = diagnosis.classifier_blog_link || classifier?.blog_link;

  return (
    <Box component="section" sx={{ mb: 2 }}>
      <Typography component="h2" sx={sectionTitle}>
        About the model
      </Typography>
      <Typography sx={{ color: colors.ink }}>
        {diagnosis.classifier_name || "Unnamed model"}
        {classifier?.model_type ? ` (${classifier.model_type})` : ""}
      </Typography>
      {facts.length > 0 && (
        <Typography sx={{ color: colors.muted, fontSize: type.sm, ...tabularNums }}>
          {facts.join(", ")}. Accuracy is measured on the authors&apos; test data and may differ
          for you.
        </Typography>
      )}
      {(paper || blog) && (
        <Box sx={{ display: "flex", gap: 2, mt: 1, flexWrap: "wrap" }}>
          {paper && (
            <Link href={paper} target="_blank" rel="noopener noreferrer">
              Read the research paper
            </Link>
          )}
          {blog && (
            <Link href={blog} target="_blank" rel="noopener noreferrer">
              How this model works
            </Link>
          )}
        </Box>
      )}
    </Box>
  );
}
ModelFacts.propTypes = { diagnosis: PropTypes.object.isRequired, classifier: PropTypes.object };

function modalityLabel(modality) {
  const labels = { mri: "MRI scan", ct: "CT scan", xray: "X-ray", "x-ray": "X-ray", tabular: "lab values" };
  return labels[modality?.toLowerCase()] || modality;
}

function sentenceCase(text) {
  const s = String(text).replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default ResultsPage;
