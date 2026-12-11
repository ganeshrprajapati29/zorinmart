import { get, getEnvelope, post } from '@/lib/apiClient';

export const catalogKeys = {
  home: ['home'],
  site: ['site'],
  categories: ['categories'],
  category: (slug, sub) => ['category', slug, sub ?? null],
  products: (params) => ['products', params],
  facets: (params) => ['product-facets', params],
  product: (slug) => ['product', slug],
  suppliers: (params) => ['suppliers', params],
  supplier: (slug) => ['supplier', slug],
  brands: ['brands'],
  brand: (slug) => ['brand', slug],
  regions: ['regions'],
  region: (slug) => ['region', slug],
  plans: (audience) => ['plans', audience],
  faqs: ['faqs'],
  cms: (slug) => ['cms', slug],
  photoCredits: ['photo-credits'],
};

const clean = (params) => Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== '' && v != null && v !== false));

export const catalogService = {
  home: () => get('/home'),
  site: () => get('/settings/site'),
  categories: () => get('/categories'),
  category: (slug, sub) => get(sub ? `/categories/${slug}/${sub}` : `/categories/${slug}`),
  products: (params) => getEnvelope('/products', clean(params)),
  facets: (params) => get('/products/facets', clean(params)),
  product: (slug) => get(`/products/${slug}`),
  suppliers: (params) => getEnvelope('/suppliers', clean(params)),
  supplier: (slug) => get(`/suppliers/${slug}`),
  brands: () => get('/brands'),
  brand: (slug) => get(`/brands/${slug}`),
  regions: () => get('/regions'),
  region: (slug) => get(`/regions/${slug}`),
  plans: (audience = 'seller') => get('/plans', { audience }),
  faqs: () => get('/faqs'),
  cms: (slug) => get(`/cms/${slug}`),
  photoCredits: () => get('/photo-credits'),
};

export const formsService = {
  postRequirement: (body) => post('/requirements', body),
  sendEnquiry: (body) => post('/enquiries', body),
  contact: (body) => post('/contact', body),
  subscribe: (email) => post('/newsletter', { email }),
};
