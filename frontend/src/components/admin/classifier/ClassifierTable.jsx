import {
  Box,
  Button,
  Chip,
  FormControl,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Cancel,
  CheckCircle,
  Delete,
  Edit,
  Search,
  Upload,
} from "@mui/icons-material";
import { useState } from "react";
import { MODALITY_OPTIONS } from "../../../const/disease";

function ClassifierTable({ classifiers, diseases, onEdit, onDelete, onToggleActive }) {
  const [search, setSearch] = useState("");
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [modalityFilter, setModalityFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const filteredClassifiers = classifiers.filter((classifier) => {
    const matchesSearch = classifier.name
      ?.toLowerCase()
      .includes(search.toLowerCase());
    const matchesDisease =
      diseaseFilter === "all" ||
      classifier.disease_id === parseInt(diseaseFilter);
    const matchesModality =
      modalityFilter === "all" || classifier.modality === modalityFilter;
    return matchesSearch && matchesDisease && matchesModality;
  });

  return (
    <Box>
      {/* Search and Filters */}
      <Box sx={{ mb: 3 }}>
        <TextField
          fullWidth
          placeholder="Search classifiers..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Search sx={{ color: "#4A5E5C", fontSize: 28 }} />
              </InputAdornment>
            ),
          }}
          sx={{
            mb: 3,
            "& .MuiOutlinedInput-root": {
              backgroundColor: "white",
              fontSize: "1.1rem",
              "& fieldset": { borderColor: "#D5DFDE" },
              "&:hover fieldset": { borderColor: "#0E6B66" },
              "&.Mui-focused fieldset": {
                borderColor: "#0E6B66",
                borderWidth: 2,
              },
            },
            "& .MuiInputBase-input": { py: 2 },
          }}
        />

        <Box
          sx={{
            display: "flex",
            gap: 2,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          {/* Disease Filter */}
          {diseases.length <= 6 ? (
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              <Chip
                label="All Diseases"
                onClick={() => setDiseaseFilter("all")}
                sx={{
                  px: 1,
                  fontSize: "0.95rem",
                  fontWeight: 500,
                  backgroundColor:
                    diseaseFilter === "all" ? "#0E6B66" : "#EDF2F2",
                  color: diseaseFilter === "all" ? "white" : "#4A5E5C",
                  border: "none",
                  "&:hover": {
                    backgroundColor:
                      diseaseFilter === "all" ? "#0A5450" : "#D5DFDE",
                  },
                }}
              />
              {diseases.map((disease) => (
                <Chip
                  key={disease.id}
                  label={disease.name}
                  onClick={() => setDiseaseFilter(disease.id.toString())}
                  sx={{
                    px: 1,
                    fontSize: "0.95rem",
                    fontWeight: 500,
                    backgroundColor:
                      diseaseFilter === disease.id.toString()
                        ? "#0E6B66"
                        : "#EDF2F2",
                    color:
                      diseaseFilter === disease.id.toString()
                        ? "white"
                        : "#4A5E5C",
                    border: "none",
                    "&:hover": {
                      backgroundColor:
                        diseaseFilter === disease.id.toString()
                          ? "#0A5450"
                          : "#D5DFDE",
                    },
                  }}
                />
              ))}
            </Box>
          ) : (
            <FormControl sx={{ minWidth: 220 }}>
              <Select
                value={diseaseFilter}
                onChange={(e) => setDiseaseFilter(e.target.value)}
                displayEmpty
                sx={{
                  backgroundColor: "white",
                  "& .MuiOutlinedInput-notchedOutline": {
                    borderColor: "#D5DFDE",
                  },
                  "&:hover .MuiOutlinedInput-notchedOutline": {
                    borderColor: "#0E6B66",
                  },
                  "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                    borderColor: "#0E6B66",
                  },
                }}
              >
                <MenuItem value="all">All Diseases</MenuItem>
                {diseases.map((disease) => (
                  <MenuItem key={disease.id} value={disease.id.toString()}>
                    {disease.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          <Box sx={{ width: 1, height: 24, backgroundColor: "#D5DFDE" }} />

          {/* Modality Filter */}
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
            <Chip
              label="All Modalities"
              onClick={() => setModalityFilter("all")}
              sx={{
                px: 1,
                fontSize: "0.95rem",
                fontWeight: 500,
                backgroundColor:
                  modalityFilter === "all" ? "#0E6B66" : "#EDF2F2",
                color: modalityFilter === "all" ? "white" : "#4A5E5C",
                border: "none",
                "&:hover": {
                  backgroundColor:
                    modalityFilter === "all" ? "#0A5450" : "#D5DFDE",
                },
              }}
            />
            {MODALITY_OPTIONS.map((mod) => (
              <Chip
                key={mod}
                label={mod}
                onClick={() => setModalityFilter(mod)}
                sx={{
                  px: 1,
                  fontSize: "0.95rem",
                  fontWeight: 500,
                  backgroundColor:
                    modalityFilter === mod ? "#0E6B66" : "#EDF2F2",
                  color: modalityFilter === mod ? "white" : "#4A5E5C",
                  border: "none",
                  "&:hover": {
                    backgroundColor:
                      modalityFilter === mod ? "#0A5450" : "#D5DFDE",
                  },
                }}
              />
            ))}
          </Box>

          <Box sx={{ flexGrow: 1 }} />
          <Button
            variant="contained"
            startIcon={<Upload />}
            onClick={() => onEdit(null)}
            sx={{
              backgroundColor: "#0E6B66",
              px: 3,
              "&:hover": { backgroundColor: "#0A5450" },
            }}
          >
            Add Classifier
          </Button>
        </Box>
      </Box>

      {/* Table */}
      <Paper sx={{ borderRadius: 2 }}>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow sx={{ backgroundColor: "#E6F2F0" }}>
                <TableCell sx={{ fontWeight: 600 }}>Classifier Name</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Disease</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Modality</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Model Type</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Accuracy</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Status</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredClassifiers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} align="center" sx={{ py: 8 }}>
                    <Typography variant="body1" color="text.secondary">
                      No classifiers found
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                filteredClassifiers
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((classifier) => (
                    <TableRow
                      key={classifier.id}
                      sx={{ "&:hover": { backgroundColor: "#F5F8F8" } }}
                    >
                      <TableCell>
                        <Typography variant="subtitle2">
                          {classifier.name}
                        </Typography>
                        {classifier.title && (
                          <Typography variant="caption" color="text.secondary">
                            {classifier.title}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {classifier.disease_name || "N/A"}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={classifier.modality}
                          size="small"
                          sx={{
                            backgroundColor: "#E6F2F0",
                            color: "#0E6B66",
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        {classifier.model_type || (
                          <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic" }}>
                            Not specified
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={`${(classifier.accuracy * 100).toFixed(1)}%`}
                          size="small"
                          color="success"
                        />
                      </TableCell>
                      <TableCell>
                        <Tooltip title="Click to toggle status">
                          {classifier.is_active ? (
                            <Chip
                              icon={<CheckCircle />}
                              label="Active"
                              color="success"
                              size="small"
                              onClick={() => onToggleActive(classifier.id)}
                              sx={{ cursor: "pointer" }}
                            />
                          ) : (
                            <Chip
                              icon={<Cancel />}
                              label="Inactive"
                              color="default"
                              size="small"
                              onClick={() => onToggleActive(classifier.id)}
                              sx={{ cursor: "pointer" }}
                            />
                          )}
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <Tooltip title="Edit">
                          <IconButton
                            size="small"
                            onClick={() => onEdit(classifier)}
                            sx={{ color: "#0E6B66" }}
                          >
                            <Edit fontSize="small" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Delete">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => onDelete(classifier.id)}
                          >
                            <Delete fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          rowsPerPageOptions={[5, 10, 25]}
          component="div"
          count={filteredClassifiers.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(e, newPage) => setPage(newPage)}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
          sx={{ borderTop: "1px solid #D5DFDE" }}
        />
      </Paper>
    </Box>
  );
}

export default ClassifierTable;
