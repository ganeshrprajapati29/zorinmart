import axios from 'axios';
import { create } from 'zustand';
import { ApiRequestError } from '@/lib/apiClient';

const base = `${import.meta.env.VITE_API_URL || '/api/v1'}/admin`;

/**
 * Admin console session. The access token lives only in memory; the refresh token is an
 * HttpOnly, SameSite=Strict cookie scoped to /api/v1/admin/auth (never readable by JS).
 */
export const useAdminStore = create((set) => ({
  admin: null,
  token: null,
  status: 'loading', // loading | ready
  idleMinutes: 30,
  setSession: ({ admin, accessToken, idleMinutes }) => set({ admin, token: accessToken, status: 'ready', ...(idleMinutes ? { idleMinutes } : {}) }),
  setAdmin: (admin) => set({ admin }),
  clear: () => set({ admin: null, token: null, status: 'ready' }),
}));

export const adminCan = (admin, ...perms) => !!admin && perms.some((p) => admin.permissions?.includes(p));

export const adminHttp = axios.create({ baseURL: base, withCredentials: true, timeout: 20000 });

adminHttp.interceptors.request.use((config) => {
  const token = useAdminStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing = null;
export function refreshAdminSession() {
  refreshing ||= axios
    .post(`${base}/auth/refresh`, null, { withCredentials: true })
    .then((res) => {
      const data = res.data.data;
      if (!data) {
        useAdminStore.getState().clear();
        return null;
      }
      useAdminStore.getState().setSession(data);
      return data;
    })
    .catch((err) => {
      useAdminStore.getState().clear();
      throw err;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

adminHttp.interceptors.response.use(
  (res) => res,
  async (err) => {
    const status = err.response?.status;
    const original = err.config;
    if (status === 401 && original && !original._retried && !original.url?.startsWith('/auth/') && useAdminStore.getState().token) {
      original._retried = true;
      try {
        const s = await refreshAdminSession();
        if (s) return adminHttp(original);
      } catch {
        /* fall through */
      }
    }
    const e = err.response?.data?.error;
    if (e?.code === 'PASSWORD_CHANGE_REQUIRED') window.dispatchEvent(new CustomEvent('admin:password-change-required'));
    const message = e?.message || (status === 413 ? 'This file is too large to upload. Use an image under 8 MB.' : err.code === 'ECONNABORTED' ? 'The request timed out' : status >= 500 ? 'The server had a problem. Please try again.' : 'Network error — please check your connection');
    return Promise.reject(new ApiRequestError(message, { status, code: e?.code, details: e?.details }));
  },
);

const data = (p) => p.then((r) => r.data.data);
const envelope = (p) => p.then((r) => ({ data: r.data.data, meta: r.data.meta }));

export const adminAuthApi = {
  login: (body) => data(adminHttp.post('/auth/login', body)),
  mfaSetup: (challenge) => data(adminHttp.post('/auth/mfa/setup', { challenge })),
  mfaVerify: (challenge, code) => data(adminHttp.post('/auth/mfa/verify', { challenge, code })),
  logout: () => adminHttp.post('/auth/logout').catch(() => {}),
  me: () => data(adminHttp.get('/auth/me')),
  sessions: () => data(adminHttp.get('/auth/sessions')),
  revokeSession: (id) => data(adminHttp.delete(`/auth/sessions/${id}`)),
  changePassword: (body) => data(adminHttp.post('/auth/password/change', body)),
  recoveryCodes: (code) => data(adminHttp.post('/auth/mfa/recovery-codes', { code })),
  forgot: (email) => data(adminHttp.post('/auth/password/forgot', { email })),
  reset: (body) => data(adminHttp.post('/auth/password/reset', body)),
};

export const adminApi = {
  get: (url, params) => data(adminHttp.get(url, { params })),
  list: (url, params) => envelope(adminHttp.get(url, { params })),
  post: (url, body) => data(adminHttp.post(url, body)),
  put: (url, body) => data(adminHttp.put(url, body)),
  patch: (url, body) => data(adminHttp.patch(url, body)),
  remove: (url) => data(adminHttp.delete(url)),
  upload: async (url, files, extra = {}) => {
    const form = new FormData();
    for (const f of files) form.append('images', f);
    for (const [k, v] of Object.entries(extra)) form.append(k, v);
    return data(adminHttp.post(url, form, { timeout: 120000 }));
  },
  /** Opens a private file (e.g. a vendor KYC document) in a new tab through the authenticated client. */
  openFile: async (url) => {
    const tab = window.open('', '_blank');
    try {
      const res = await adminHttp.get(url, { responseType: 'blob', timeout: 120000 });
      const href = URL.createObjectURL(res.data);
      if (tab) tab.location.href = href;
      else window.location.href = href;
      setTimeout(() => URL.revokeObjectURL(href), 60_000);
    } catch (e) {
      tab?.close();
      throw e;
    }
  },
  /** Downloads a CSV export through the authenticated client. */
  download: async (url, params, filename) => {
    const res = await adminHttp.get(url, { params, responseType: 'blob' });
    const href = URL.createObjectURL(res.data);
    const a = Object.assign(document.createElement('a'), { href, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  },
};
