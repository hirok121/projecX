/**
 * Diagnosis API Service
 * Handles diagnosis/prediction-related API calls
 * Note: For disease/classifier management, use diseaseAPI.js and classifierAPI.js directly
 */
import api from "./api";
import logger from '../utils/logger';

export const diagnosisAPI = {
  // ============ Prediction ============

  // Create a diagnosis. Form data: classifier_id, patient details, then input_data or input_file
  predictWithImage: async (formData) => {
    try {
      const response = await api.post("/diagnosis/", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      return response.data;
    } catch (error) {
      logger.error("Error creating image prediction:", error);
      throw error;
    }
  },

  // Get diagnosis by ID
  getDiagnosis: async (diagnosisId) => {
    try {
      const response = await api.get(`/diagnosis/${diagnosisId}`);
      return response.data;
    } catch (error) {
      logger.error(`Error fetching diagnosis ${diagnosisId}:`, error);
      throw error;
    }
  },

  // The scan uploaded with a diagnosis (private: needs the signed-in user's token)
  getImage: async (diagnosisId) => {
    const response = await api.get(`/diagnosis/${diagnosisId}/image`, { responseType: "blob" });
    return response.data;
  },

  //Get all diagnoses for a user
  getUserDiagnoses: async (params = {}) => {
    try {
      const queryParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== "") {
          queryParams.append(key, value);
        }
      });
      const response = await api.get(`/diagnosis/?${queryParams}`);
      return response.data;
    } catch (error) {
      logger.error("Error fetching user diagnoses:", error);
      throw error;
    }
  },

  // Get all diagnoses (admin only)
  getAllDiagnosesAdmin: async (params = {}) => {
    try {
      const queryParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== "") {
          queryParams.append(key, value);
        }
      });
      const response = await api.get(`/diagnosis/admin/all?${queryParams}`);
      return response.data;
    } catch (error) {
      logger.error("Error fetching all diagnoses (admin):", error);
      throw error;
    }
  },
};
