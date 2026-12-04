import { useState, useEffect } from "react";
import {
  Container,
  Typography,
  TextField,
  Box,
  Chip,
  InputAdornment,
  CircularProgress,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { useNavigate } from "react-router-dom";
import { diseaseAPI } from "../../services/diseaseAPI";
import DiseaseCard from "../../components/diagnosis/DiseaseCard";
import NavBar from "../../components/layout/NavBar";
import Footer from "../../components/landingPageComponents/Footer";
import { DIAGNOSIS_CATEGORIES } from "../../const/disease";
import logger from "../../utils/logger";

function DiagnosisMain() {
  const navigate = useNavigate();
  const [diseases, setDiseases] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [loading, setLoading] = useState(true);

  const categories = DIAGNOSIS_CATEGORIES;


  const fetchDiseases = async () => {
    try {
      setLoading(true);
      const response = await diseaseAPI.getDiseases();
      setDiseases(response.data || response);
    } catch (error) {
      logger.error("Error fetching diseases:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDiseases();
  }, []);

  const searchLower = search.trim().toLowerCase();
  const filteredDiseases = diseases.filter(
    (disease) =>
      (category.toLowerCase() === "all" ||
        disease.category?.toLowerCase() === category.toLowerCase()) &&
      (!searchLower ||
        disease.name.toLowerCase().includes(searchLower) ||
        disease.description?.toLowerCase().includes(searchLower))
  );

  const handleCategoryChange = (selectedCategory) => {
    setCategory(selectedCategory);
  };

  const handleDiseaseClick = (disease) => {
    navigate(`/diagnosis/${disease.id}/models`);
  };

  return (
    <Box sx={{ backgroundColor: "#F5F8F8", minHeight: "100vh" }}>
      <NavBar />

      <Container maxWidth="xl" sx={{ py: 6 }}>
        {/* Header Section */}
        <Box sx={{ mb: 5 }}>
          <Typography
            variant="h3"
            gutterBottom
            sx={{ fontWeight: 600, color: "#16302F", mb: 1 }}
          >
            Disease Diagnosis Platform
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
            Select a disease to begin diagnosis with AI-powered models
          </Typography>

          {/* Search Bar */}
          <TextField
            fullWidth
            placeholder="Search diseases..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
            sx={{
              mb: 3,
              backgroundColor: "white",
              borderRadius: 1,
              "& .MuiOutlinedInput-root": {
                borderRadius: 1,
              },
            }}
          />

          {/* Category Filter Chips */}
          <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
            {categories.map((cat) => (
              <Chip
                key={cat}
                label={cat}
                color={
                  category === cat || (category === "all" && cat === "All")
                    ? "primary"
                    : "default"
                }
                onClick={() =>
                  handleCategoryChange(cat === "All" ? "all" : cat)
                }
                sx={{
                  cursor: "pointer",
                  fontSize: "0.875rem",
                  fontWeight: 500,
                  borderRadius: 1,
                  backgroundColor:
                    category === cat || (category === "all" && cat === "All")
                      ? "#0E6B66"
                      : "white",
                  color:
                    category === cat || (category === "all" && cat === "All")
                      ? "white"
                      : "#4A5E5C",
                  "&:hover": {
                    backgroundColor:
                      category === cat || (category === "all" && cat === "All")
                        ? "#0A5450"
                        : "#E6F2F0",
                  },
                }}
              />
            ))}
          </Box>
        </Box>

        {/* Loading State */}
        {loading && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
            <CircularProgress />
          </Box>
        )}

        {/* No Results */}
        {!loading && filteredDiseases.length === 0 && (
          <Box sx={{ textAlign: "center", py: 8 }}>
            <Typography variant="h6" color="text.secondary">
              No diseases found matching your criteria
            </Typography>
          </Box>
        )}

        {/* Disease Grid */}
        {!loading && filteredDiseases.length > 0 && (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
            {filteredDiseases.map((disease) => (
              <Box
                key={disease.id}
                sx={{
                  flex: {
                    xs: "0 0 100%",
                    sm: "0 0 calc(50% - 12px)",
                    md: "0 0 calc(33.333% - 16px)",
                    lg: "0 0 calc(25% - 18px)",
                  },
                  minWidth: 0,
                }}
              >
                <DiseaseCard 
                  disease={disease} 
                  onClick={handleDiseaseClick}
                />
              </Box>
            ))}
          </Box>
        )}

        {/* About Section */}
        <Box
          sx={{
            mt: 8,
            mb: 6,
            py: 6,
            px: 4,
            backgroundColor: "white",
            borderRadius: 3,
            border: "1px solid #D5DFDE",
            textAlign: "center",
          }}
        >
          <Typography
            variant="h4"
            sx={{
              fontWeight: 600,
              color: "#16302F",
              mb: 3,
            }}
          >
            Why Choose DeepMed?
          </Typography>
          <Typography
            variant="body1"
            sx={{
              color: "#4A5E5C",
              mb: 4,
              maxWidth: 800,
              mx: "auto",
              lineHeight: 1.8,
            }}
          >
            DeepMed is an advanced AI-powered diagnostic platform that combines
            cutting-edge machine learning models with medical expertise to
            provide accurate disease predictions. Our platform supports multiple
            diagnostic modalities including MRI, CT scans, X-rays, and
            laboratory data analysis.
          </Typography>
          <Box
            sx={{
              display: "flex",
              justifyContent: "center",
              gap: 6,
              flexWrap: "wrap",
              mt: 4,
            }}
          >
            <Box sx={{ textAlign: "center" }}>
              <Typography
                variant="h3"
                sx={{ fontWeight: 700, color: "#0E6B66", mb: 1 }}
              >
                15+
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Disease Categories
              </Typography>
            </Box>
            <Box sx={{ textAlign: "center" }}>
              <Typography
                variant="h3"
                sx={{ fontWeight: 700, color: "#0E6B66", mb: 1 }}
              >
                50+
              </Typography>
              <Typography variant="body2" color="text.secondary">
                AI Models
              </Typography>
            </Box>
            <Box sx={{ textAlign: "center" }}>
              <Typography
                variant="h3"
                sx={{ fontWeight: 700, color: "#0E6B66", mb: 1 }}
              >
                95%+
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Accuracy Rate
              </Typography>
            </Box>
          </Box>
        </Box>
      </Container>

      <Footer />
    </Box>
  );
}

export default DiagnosisMain;
