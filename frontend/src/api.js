// Shared Axios client for frontend-to-backend API calls; attaches the signed-in user's token.
import axios from "axios";

const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL || "https://acadecka.onrender.com"}/api`,
  withCredentials: true
});

// Adds the saved bearer token to each request so backend auth middleware can identify the signed-in user.
api.interceptors.request.use(config => {
  const token = localStorage.getItem("acadexa_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default api;
