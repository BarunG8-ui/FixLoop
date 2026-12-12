
import axios from "axios";

const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, "") ||
    "http://localhost:5001/api",

  timeout: 15000,

  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("fixloop_token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

export default api;

export function getApiErrorMessage(error, fallback = "The request could not be completed.") {
  const response = error?.response;
  if (response?.status === 429) {
    const retryAfter = Number(response.headers?.["retry-after"] || response.data?.retryAfterSeconds);
    const retryMessage = Number.isFinite(retryAfter) && retryAfter > 0
      ? ` Please retry in ${retryAfter < 60 ? `${retryAfter} seconds` : `${Math.ceil(retryAfter / 60)} minutes`}.`
      : " Please wait before trying again.";
    return `${response.data?.message || "Too many requests."}${retryMessage}`;
  }
  return response?.data?.message || error?.message || fallback;
}
