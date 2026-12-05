import { useCallback, useEffect, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Link as RouterLink } from "react-router-dom";
import { Alert, Box, Button, InputAdornment, Skeleton, TextField, Typography } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { diseaseAPI } from "../../services/diseaseAPI";
import { classifierAPI } from "../../services/classifierAPI";
import NavBar from "../../components/layout/NavBar";
import Footer from "../../components/landingPageComponents/Footer";
import { diseaseDirectory } from "../../utils/diseaseModels";
import logger from "../../utils/logger";
import { colors, radius, type } from "../../theme/tokens";

const IN_A_SENTENCE = { "Lab values": "lab values", "MRI image": "an MRI image", "CT image": "a CT image", "X-ray image": "an X-ray image" };

const column = { maxWidth: 820, mx: "auto", px: { xs: 2, sm: 3 } };
const listBox = { listStyle: "none", m: 0, p: 0, backgroundColor: colors.paper, border: `1px solid ${colors.line}`, borderRadius: `${radius.panel}px`, overflow: "hidden" };

/** The start of a check: every disease that has a test, in one searchable list. */
function DiagnosisMain() {
  const [diseases, setDiseases] = useState([]);
  const [models, setModels] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | failed
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const [diseaseList, modelList] = await Promise.all([
        diseaseAPI.getDiseases({ is_active: true }),
        classifierAPI.getClassifiers({ is_active: true }),
      ]);
      setDiseases(Array.isArray(diseaseList) ? diseaseList : []);
      setModels(Array.isArray(modelList) ? modelList : []);
      setStatus("ready");
    } catch (error) {
      logger.error("Error fetching diseases:", error);
      setStatus("failed");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const directory = useMemo(() => diseaseDirectory(diseases, models, { search, category }), [diseases, models, search, category]);

  return (
    <Box sx={{ backgroundColor: colors.surface, minHeight: "100vh" }}>
      <NavBar />
      <Box component="main" sx={{ ...column, py: { xs: 3, sm: 5 } }}>
        <Typography component="h1" sx={{ fontSize: { xs: type.xl, sm: type.xxl }, fontWeight: 700, lineHeight: 1.15, color: colors.ink }}>
          Choose a disease
        </Typography>
        <Typography sx={{ color: colors.muted, mt: 1, maxWidth: "62ch" }}>
          Each test estimates how likely a disease is from your lab values or a scan. It is a
          screening aid, not a diagnosis.
        </Typography>

        <TextField
          fullWidth
          size="small"
          placeholder="Search by disease or symptom"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          inputProps={{ "aria-label": "Search diseases" }}
          InputProps={{ startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> }}
          sx={{ mt: 3, backgroundColor: colors.paper }}
        />

        {directory.categories.length > 1 && (
          <Box role="group" aria-label="Filter by category" sx={{ display: "flex", flexWrap: "wrap", gap: 1, mt: 1.5 }}>
            {["", ...directory.categories].map((name) => {
              const selected = category === name;
              return (
                <Button
                  key={name || "all"}
                  size="small"
                  variant={selected ? "contained" : "outlined"}
                  aria-pressed={selected}
                  onClick={() => setCategory(name)}
                  sx={{ borderRadius: `${radius.control}px`, ...(selected ? {} : { backgroundColor: colors.paper }) }}
                >
                  {name || "All"}
                </Button>
              );
            })}
          </Box>
        )}

        <Box sx={{ mt: 3 }}>
          {status === "loading" && (
            <Box sx={listBox} role="status" aria-label="Loading diseases">
              {[0, 1, 2].map((i) => (
                <Box key={i} sx={{ p: 2, "& + &": { borderTop: `1px solid ${colors.line}` } }}>
                  <Skeleton width="35%" height={28} />
                  <Skeleton width="80%" />
                </Box>
              ))}
            </Box>
          )}

          {status === "failed" && (
            <Alert severity="error" action={<Button color="inherit" onClick={load}>Try again</Button>}>
              The disease list couldn&apos;t be loaded. Check your connection, then try again.
            </Alert>
          )}

          {status === "ready" && directory.available.length > 0 && (
            <Box component="ul" sx={listBox}>
              {directory.available.map((disease) => (
                <DiseaseRow key={disease.id} disease={disease} />
              ))}
            </Box>
          )}

          {status === "ready" && directory.available.length === 0 && (
            <Box sx={{ ...listBox, p: 3 }}>
              <Typography sx={{ fontWeight: 700, color: colors.ink }}>
                {search || category ? "No disease matches your search." : "No tests are available yet."}
              </Typography>
              {(search || category) && (
                <Button sx={{ mt: 1, px: 0 }} onClick={() => { setSearch(""); setCategory(""); }}>
                  Show all diseases
                </Button>
              )}
            </Box>
          )}

          {status === "ready" && directory.unavailable.length > 0 && (
            <Typography sx={{ mt: 2, fontSize: type.sm, color: colors.muted }}>
              No test yet for: {directory.unavailable.map((d) => d.name).join(", ")}.
            </Typography>
          )}
        </Box>

        <ExampleFigures />
      </Box>
      <Footer />
    </Box>
  );
}

function DiseaseRow({ disease }) {
  return (
    <Box component="li" sx={{ "& + &": { borderTop: `1px solid ${colors.line}` } }}>
      <Box
        component={RouterLink}
        to={`/diagnosis/${disease.id}/models`}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          p: 2,
          color: "inherit",
          textDecoration: "none",
          "&:hover": { backgroundColor: colors.primarySoft },
          "&:focus-visible": { outline: `3px solid ${colors.primary}`, outlineOffset: -3 },
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, flexWrap: "wrap" }}>
            <Typography component="h2" sx={{ fontSize: type.md, fontWeight: 700, lineHeight: 1.3, color: colors.ink }}>
              {disease.name}
            </Typography>
            <Typography component="span" sx={{ fontSize: type.sm, color: colors.muted }}>
              {disease.category}
            </Typography>
          </Box>
          {disease.description && (
            <Typography sx={{ mt: 0.5, fontSize: type.sm, color: colors.ink, lineHeight: 1.5, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
              {disease.description}
            </Typography>
          )}
          <Typography sx={{ mt: 0.75, fontSize: type.sm, color: colors.muted }}>
            {disease.modelCount === 1 ? "1 test" : `${disease.modelCount} tests`}, using{" "}
            {disease.dataTypes.map((t) => IN_A_SENTENCE[t] || t).join(" or ")}
          </Typography>
        </Box>
        <ChevronRightIcon aria-hidden="true" sx={{ color: colors.primary, flexShrink: 0 }} />
      </Box>
    </Box>
  );
}

DiseaseRow.propTypes = { disease: PropTypes.object.isRequired };

/** The site's placeholder figures, kept by the owner and labelled as examples. */
function ExampleFigures() {
  const figures = [["15+", "disease categories"], ["50+", "AI models"], ["95%+", "accuracy"]];
  return (
    <Box component="aside" aria-label="About DeepMed" sx={{ mt: 6, pt: 3, borderTop: `1px solid ${colors.line}` }}>
      <Typography component="h2" sx={{ fontSize: type.md, fontWeight: 700, color: colors.ink }}>
        About DeepMed
      </Typography>
      <Typography sx={{ mt: 0.5, color: colors.muted, maxWidth: "62ch" }}>
        DeepMed brings published research models for several diseases together in one place,
        for lab values and medical images.
      </Typography>
      <Box component="dl" sx={{ display: "flex", gap: 4, flexWrap: "wrap", m: 0, mt: 2 }}>
        {figures.map(([value, label]) => (
          <Box key={label} sx={{ display: "flex", flexDirection: "column-reverse" }}>
            <Box component="dt" sx={{ fontSize: type.sm, color: colors.muted }}>{label}</Box>
            <Box component="dd" sx={{ m: 0, fontSize: type.xl, fontWeight: 700, color: colors.primary }}>{value}</Box>
          </Box>
        ))}
      </Box>
      <Typography sx={{ mt: 1, fontSize: type.xs, color: colors.subtle }}>
        Example figures for the demo site, not measured results.
      </Typography>
    </Box>
  );
}

export default DiagnosisMain;
