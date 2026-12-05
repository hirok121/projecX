/**
 * Classifier API Service
 * Handles all classifier-related API calls
 */
import api from "./api";
import logger from '../utils/logger';

// Sending a large model and running its test prediction can take minutes (Railway allows 5 for the upload).
const MODEL_UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;

export const classifierAPI = {
  // ============ Public Classifier Endpoints ============
  
  /**
   * Get list of classifiers with optional filters
   * @param {Object} params - Query parameters
   * @param {number} params.disease_id - Filter by disease ID
   * @param {string} params.modality - Filter by modality
   * @param {boolean} params.is_active - Filter by active status
   * @param {number} params.skip - Pagination offset
   * @param {number} params.limit - Pagination limit
   */
  getClassifiers: async (params = {}) => {
    try {
      const response = await api.get("/classifiers/", { params });
      return response.data;
    } catch (error) {
      logger.error("Error fetching classifiers:", error);
      throw error;
    }
  },

  /**
   * Get a specific classifier by ID
   * @param {number} classifierId - Classifier ID
   */
  getClassifier: async (classifierId) => {
    try {
      const response = await api.get(`/classifiers/${classifierId}`);
      return response.data;
    } catch (error) {
      logger.error(`Error fetching classifier ${classifierId}:`, error);
      throw error;
    }
  },

  // ============ Admin Classifier Endpoints ============
  
  /**
   * Create a new classifier (admin only)
   * @param {Object} classifierData - Classifier creation data
   * @param {string} classifierData.name - Classifier name
   * @param {string} classifierData.description - Classifier description
   * @param {number} classifierData.disease_id - Associated disease ID
   * @param {string} classifierData.modality - Modality type
   * @param {string} classifierData.model_type - Model type (e.g., 'LogisticRegression', 'XGBoost')
   * @param {number} classifierData.accuracy - Model accuracy (0-1)
   * @param {string} classifierData.version - Model version
   * @param {Array<string>} classifierData.required_features - Required feature names
   */
  createClassifier: async (classifierData) => {
    try {
      const response = await api.post("/classifiers/", classifierData);
      return response.data;
    } catch (error) {
      logger.error("Error creating classifier:", error);
      throw error;
    }
  },

  /**
   * Change a classifier (admin only): details, metrics or is_active.
   * Only the fields sent are changed; null clears one. Switching a model on is
   * refused unless its files pass a test prediction.
   * @param {number} classifierId - Classifier ID
   * @param {Object} changes - Fields to change
   */
  updateClassifier: async (classifierId, changes) => {
    try {
      const response = await api.patch(`/classifiers/${classifierId}`, changes);
      return response.data;
    } catch (error) {
      logger.error(`Error updating classifier ${classifierId}:`, error);
      throw error;
    }
  },

  /**
   * Upload or replace a model and its config.json (admin only).
   * The backend runs a test prediction and switches the model on only if it passes.
   * @returns {Promise<{message: string, saved_files: Object, features: string[], smoke_test: Object}>}
   */
  uploadModel: async (classifierId, modelFile, configFile) => {
    try {
      const formData = new FormData();
      formData.append("model_file", modelFile);
      formData.append("config_file", configFile);

      const response = await api.put(`/classifiers/${classifierId}/model`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: MODEL_UPLOAD_TIMEOUT_MS,
      });
      return response.data;
    } catch (error) {
      logger.error(`Error uploading model for classifier ${classifierId}:`, error);
      throw error;
    }
  },

  /** Upload or replace the sample image of an image model (admin only). */
  uploadExampleImage: async (classifierId, image) => {
    try {
      const formData = new FormData();
      formData.append("image", image);

      const response = await api.put(`/classifiers/${classifierId}/example-image`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      return response.data;
    } catch (error) {
      logger.error(`Error uploading example image for classifier ${classifierId}:`, error);
      throw error;
    }
  },

  /**
   * Delete a classifier (admin only)
   * @param {number} classifierId - Classifier ID
   */
  deleteClassifier: async (classifierId) => {
    try {
      const response = await api.delete(`/classifiers/${classifierId}`);
      return response.data;
    } catch (error) {
      logger.error(`Error deleting classifier ${classifierId}:`, error);
      throw error;
    }
  },
};
