import axios from "axios";
import { API_CONFIG, AUTH_CONFIG, ROUTES } from "../config/constants";
import { trackRequest } from "./serverStatus";

const api = axios.create({
  baseURL: API_CONFIG.BASE_URL,
  timeout: API_CONFIG.TIMEOUT,
});

// Start waking the backend as soon as the app loads, in parallel with the page.
fetch(`${API_CONFIG.BASE_URL}/health`).catch(() => {});

// A sleeping backend first answers with a gateway error or not at all; reading is safe to retry.
const RETRY_DELAYS_MS = [1500, 4000];
const isWakeUpFailure = (error) =>
  !error.response || [502, 503, 504].includes(error.response.status);

// Request interceptor: add the auth token and watch for slow responses
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(AUTH_CONFIG.ACCESS_TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    config.metadata = { done: trackRequest() };
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => {
    response.config.metadata?.done();
    return response;
  },
  async (error) => {
    const request = error.config || {};
    request.metadata?.done();

    const attempt = request._attempt || 0;
    if (
      request.method === "get" &&
      isWakeUpFailure(error) &&
      !axios.isCancel(error) &&
      attempt < RETRY_DELAYS_MS.length
    ) {
      request._attempt = attempt + 1;
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
      return api(request);
    }

    if (error.response?.status === 401 && !request._retry) {
      request._retry = true;

      // Clear tokens and redirect to login
      localStorage.removeItem(AUTH_CONFIG.ACCESS_TOKEN_KEY);

      // Only redirect if not already on auth pages
      if (
        window.location.pathname !== ROUTES.SIGN_IN &&
        window.location.pathname !== ROUTES.SIGN_UP &&
        window.location.pathname !== ROUTES.RESET_PASSWORD
      ) {
        window.location.href = ROUTES.SIGN_IN;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
