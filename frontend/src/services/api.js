import axios from "axios";

export const AI_REQUEST_TIMEOUT_MS = 35000;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  headers: { "Content-Type": "application/json" },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = window.localStorage.getItem("careerpilot-token");
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const requestUrl = error.config?.url || "";
    if (
      error.response?.status === 401 &&
      !requestUrl.endsWith("/auth/login") &&
      !requestUrl.endsWith("/auth/register")
    ) {
      window.dispatchEvent(new CustomEvent("careerpilot:unauthorized"));
    }
    return Promise.reject(error);
  },
);

export default api;