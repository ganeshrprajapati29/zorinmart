import axios from 'axios';
import { useAuthStore } from '@/store/authStore';

const baseURL = import.meta.env.VITE_API_URL || '/api/v1';

export const api = axios.create({ baseURL, withCredentials: true, timeout: 15000 });

/** Normalised error thrown by every service call. */
export class ApiRequestError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Single-flight refresh so parallel 401s trigger only one /auth/refresh call.
let refreshing = null;
export function refreshSession() {
  refreshing ||= axios
    .post(`${baseURL}/auth/refresh`, null, { withCredentials: true })
    .then((res) => {
      const data = res.data.data;
      if (!data) {
        useAuthStore.getState().clear();
        throw new ApiRequestError('No session', { status: 401 });
      }
      useAuthStore.getState().setSession(data);
      return data;
    })
    .catch((err) => {
      useAuthStore.getState().clear();
      throw err;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const status = err.response?.status;
    const original = err.config;
    const isAuthCall = original?.url?.startsWith('/auth/');
    if (status === 401 && original && !original._retried && !isAuthCall && useAuthStore.getState().accessToken) {
      original._retried = true;
      try {
        await refreshSession();
        return api(original);
      } catch {
        /* fall through to the normalised error */
      }
    }
    const e = err.response?.data?.error;
    const message = e?.message || (status === 413 ? 'This file is too large to upload. Use an image under 8 MB.' : err.code === 'ECONNABORTED' ? 'The request timed out' : status >= 500 ? 'The server had a problem. Please try again.' : 'Network error — please check your connection');
    return Promise.reject(new ApiRequestError(message, { status, code: e?.code, details: e?.details }));
  },
);

/** GET returning { data, meta } from the standard envelope. */
export async function getEnvelope(url, params) {
  const res = await api.get(url, { params });
  return { data: res.data.data, meta: res.data.meta };
}

export async function get(url, params) {
  return (await api.get(url, { params })).data.data;
}

export async function post(url, body) {
  return (await api.post(url, body)).data.data;
}

export async function patch(url, body) {
  return (await api.patch(url, body)).data.data;
}
