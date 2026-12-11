import { useQuery } from '@tanstack/react-query';
import { api, get, getEnvelope, patch, post } from '@/lib/apiClient';
import { adminApi } from '@/admin/adminApi';

/** Fallback labels (current defaults + keys used by older enquiries). Live lists come from useFormOptions(). */
export const LOAN_PURPOSES = {
  'business-loan': 'Business Loan',
  'personal-loan': 'Personal Loan',
  'od-limit': 'OD Limit',
  'ev-2-wheeler-loan': 'EV 2-Wheeler Loan Support',
  'e-rickshaw-l5': 'E-Rickshaw & L5',
  other: 'Other',
  dealership: 'Dealership / showroom finance',
  fleet: 'Fleet purchase',
  'customer-finance': 'Retail customer finance',
  manufacturing: 'Manufacturing expansion',
  'working-capital': 'Working capital',
};

export const LOAD_TYPES = {
  scooters: 'Electric scooters',
  'e-rickshaws': 'E-rickshaws',
  'l5-cargo': 'L5 cargo vehicles',
  'ckd-container': 'CKD container',
  'batteries-parts': 'Batteries / spare parts',
  other: 'Other',
};

const toList = (map, keys) => keys.map((key) => ({ key, label: map[key] }));
const FALLBACK_OPTIONS = {
  loanPurposes: toList(LOAN_PURPOSES, ['business-loan', 'personal-loan', 'od-limit', 'ev-2-wheeler-loan', 'e-rickshaw-l5', 'other']),
  loadTypes: toList(LOAD_TYPES, Object.keys(LOAD_TYPES)),
};

/** Loan purposes and truck load types, editable by the admin team (Admin → Form options). */
export function useFormOptions() {
  const { data } = useQuery({ queryKey: ['form-options'], queryFn: () => get('/form-options'), staleTime: 60_000 });
  const options = data || FALLBACK_OPTIONS;
  const label = (list, map) => (key) => options[list].find((o) => o.key === key)?.label || map[key] || key;
  return { ...options, loanLabel: label('loanPurposes', LOAN_PURPOSES), loadLabel: label('loadTypes', LOAD_TYPES) };
}

export const LOAN_STATUS = { submitted: 'Submitted', contacted: 'Contacted', referred: 'Referred to lender', closed: 'Closed' };
export const TRANSPORT_STATUS = { requested: 'Requested', quoted: 'Quote shared', confirmed: 'Confirmed', in_transit: 'In transit', delivered: 'Delivered', cancelled: 'Cancelled' };

export const leadsService = {
  loan: (body) => post('/loans/enquiries', body),
  transport: (body) => post('/logistics/requests', body),
  myLoans: (page = 1) => getEnvelope('/loans/my-enquiries', { page }),
  myTransport: (page = 1) => getEnvelope('/logistics/my-requests', { page }),
};

export const uploadService = {
  /** Uploads up to 6 images; returns their public URLs. */
  async images(files) {
    const form = new FormData();
    for (const f of files) form.append('images', f);
    const res = await api.post('/uploads/images', form, { timeout: 60000 });
    return res.data.data.urls;
  },
};

export const sellerProductsService = {
  list: (params) => getEnvelope('/seller/products', params),
  get: (id) => get(`/seller/products/${id}`),
  create: (body) => post('/seller/products', body),
  update: (id, body) => patch(`/seller/products/${id}`, body),
  remove: (id) => api.delete(`/seller/products/${id}`),
  updateProfile: (body) => patch('/seller/profile', body),
  /** Spare parts Excel (with a photo per row): preview or commit. */
  bulkParts: (form) => api.post('/seller/products/bulk', form, { timeout: 300000 }).then((r) => r.data.data),
  /** CKD packing list Excel → rows for the listing editor. */
  packingList: async (file) => { const form = new FormData(); form.append('file', file); return (await api.post('/seller/products/packing-list', form, { timeout: 120000 })).data.data; },
  partsTemplate: async () => {
    const res = await api.get('/seller/products/bulk-template', { responseType: 'blob' });
    const href = URL.createObjectURL(res.data);
    const link = Object.assign(document.createElement('a'), { href, download: 'zorinmart-spare-parts-template.xlsx' });
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(href);
  },
};

export const notificationsService = {
  list: (page = 1) => getEnvelope('/notifications', { page }),
  readAll: () => post('/notifications/read-all'),
  unread: () => get('/notifications/unread-count'),
};

export const accountService = {
  remove: () => api.delete('/account', { data: { confirm: 'DELETE' } }),
};

/** Admin console calls go through the admin session client (separate from marketplace sessions). */
export const adminService = {
  dashboard: () => adminApi.get('/dashboard'),
  list: (resource, params) => adminApi.list(`/${resource}`, params),
  get: (resource, id) => adminApi.get(`/${resource}/${id}`),
  update: (resource, id, body) => adminApi.patch(`/${resource}/${id}`, body),
  create: (resource, body) => adminApi.post(`/${resource}`, body),
  remove: (resource, id) => adminApi.remove(`/${resource}/${id}`),
  broadcast: (body) => adminApi.post('/notifications/broadcast', body),
};
