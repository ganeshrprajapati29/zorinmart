import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, get, getEnvelope, patch, post } from '@/lib/apiClient';
import { useAuthStore } from '@/store/authStore';

const uid = (u) => u?.id || u?._id;
export const shopKeys = { cart: (u) => ['cart', uid(u)], orders: ['orders'], sellerOrders: ['seller-orders'] };

export const shopService = {
  cart: () => get('/cart'),
  add: (body) => post('/cart/items', body),
  setQty: (id, quantity) => patch(`/cart/items/${id}`, { quantity }),
  remove: async (id) => (await api.delete(`/cart/items/${id}`)).data.data,
  checkout: (body) => post('/checkouts', body),
  checkoutDetails: (id) => get(`/checkouts/${id}`),
  pay: (id, body) => post(`/checkouts/${id}/payment`, body),
  cancelCheckout: (id) => post(`/checkouts/${id}/cancel`),
  orders: (params) => getEnvelope('/orders', params),
  order: (id) => get(`/orders/${id}`),
  orderStatus: (id, body) => post(`/orders/${id}/status`, body),
  sellerOrders: (params) => getEnvelope('/seller/orders', params),
  sellerOrder: (id) => get(`/seller/orders/${id}`),
  sellerStatus: (id, body) => post(`/seller/orders/${id}/status`, body),
  sellerDocket: (id, body) => post(`/seller/orders/${id}/docket`, body),
};

/** Signed-in cart (null when signed out). */
export function useCart() {
  const user = useAuthStore((s) => s.user);
  return useQuery({ queryKey: shopKeys.cart(user), queryFn: shopService.cart, enabled: !!user, staleTime: 30_000 });
}

export function useSetCart() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  return (data) => qc.setQueryData(shopKeys.cart(user), data);
}

export const ORDER_STATUS = {
  pending_payment: { label: 'Awaiting payment', tone: 'bg-amber-50 text-amber-800' },
  payment_review: { label: 'Payment under review', tone: 'bg-blue-50 text-blue-800' },
  confirmed: { label: 'Confirmed', tone: 'bg-indigo-50 text-indigo-800' },
  packed: { label: 'Packed', tone: 'bg-violet-50 text-violet-800' },
  shipped: { label: 'Shipped', tone: 'bg-sky-50 text-sky-800' },
  delivered: { label: 'Delivered', tone: 'bg-green-50 text-green-800' },
  cancelled: { label: 'Cancelled', tone: 'bg-red-50 text-red-700' },
  refunded: { label: 'Refunded', tone: 'bg-gray-100 text-gray-700' },
};
export const CHECKOUT_STATUS = { awaiting_payment: 'Awaiting payment', payment_submitted: 'Payment under review', paid: 'Paid', rejected: 'Payment not verified', cancelled: 'Cancelled' };
export const errorText = (err) => err?.details?.map((d) => d.message).join(' · ') || err?.message || 'Something went wrong';
