import axios from 'axios';

// Override per environment with VITE_API_BASE_URL; the default matches the
// backend's own dev port. Whatever origin the SPA is served from must also
// appear in the backend's CORS_ORIGINS allowlist.
const baseURL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000';

const api = axios.create({ baseURL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export default api;
