import axios from 'axios';

let accessToken = null;

export const setAccessToken = (token) => {
  accessToken = token;
};

export const getAccessToken = () => accessToken;

const getBaseURL = () => {
  const envUrl = (import.meta.env.VITE_API_BASE_URL || '/api/v1').trim().replace(/\/$/, '');
  if (envUrl === '/api/v1' || envUrl.endsWith('/api/v1')) {
    return envUrl;
  }
  return `${envUrl}/api/v1`;
};

const api = axios.create({
  baseURL: getBaseURL(),
  timeout: 45000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config) => {
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const formattedError = {
      message:
        error.response?.data?.message || error.message || 'An unexpected error occurred',
      status: error.response?.status || 500,
      data: error.response?.data || null,
    };

    return Promise.reject(formattedError);
  }
);

export default api;
