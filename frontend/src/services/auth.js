import { get, getEnvelope, patch, post } from '@/lib/apiClient';
import { useAuthStore } from '@/store/authStore';
import { queryClient } from '@/app/queryClient';

const session = (data) => {
  useAuthStore.getState().setSession(data);
  return data;
};

export const authService = {
  register: async (body) => session(await post('/auth/register', body)),
  login: async (body) => session(await post('/auth/login', body)),
  sendOtp: (body) => post('/auth/otp/send', body),
  verifyOtp: async (body) => session(await post('/auth/otp/verify', body)),
  me: () => get('/auth/me'),
  forgotPassword: (email) => post('/auth/forgot-password', { email }),
  resetPassword: (body) => post('/auth/reset-password', body),
  logout: async () => {
    try {
      await post('/auth/logout');
    } finally {
      useAuthStore.getState().clear();
      queryClient.removeQueries({ predicate: (q) => ['buyer', 'seller'].includes(q.queryKey[0]) });
    }
  },
};

export const buyerService = {
  dashboard: () => get('/buyer/dashboard'),
  requirements: (params) => getEnvelope('/buyer/requirements', params),
  closeRequirement: (id) => patch(`/buyer/requirements/${id}/close`),
  enquiries: (params) => getEnvelope('/buyer/enquiries', params),
};

export const sellerService = {
  dashboard: () => get('/seller/dashboard'),
  profile: () => get('/seller/profile'),
  onboard: (body) => post('/seller/onboarding', body),
  enquiries: (params) => getEnvelope('/seller/enquiries', params),
  updateEnquiry: (id, status) => patch(`/seller/enquiries/${id}`, { status }),
};
