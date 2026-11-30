import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
export const TOKEN_STORAGE_KEY = 'gt_admin_token';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    if (status === 401 && !url.includes('/api/auth/admin/login') && unauthorizedHandler) {
      unauthorizedHandler();
    }
    return Promise.reject(error);
  }
);

/**
 * Isolated Axios instance for simulator player requests so team JWTs never collide with admin JWTs.
 */
export function createPlayerApi(teamToken) {
  return axios.create({
    baseURL: API_BASE_URL,
    timeout: 15000,
    headers: teamToken ? { Authorization: `Bearer ${teamToken}` } : {},
  });
}

export default api;
