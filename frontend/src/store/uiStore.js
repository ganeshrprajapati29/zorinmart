import { create } from 'zustand';

export const useUiStore = create((set) => ({
  drawerOpen: false,
  openDrawer: () => set({ drawerOpen: true }),
  closeDrawer: () => set({ drawerOpen: false }),
  /** Product the enquiry dialog is open for (card shape), or null. */
  enquiryProduct: null,
  openEnquiry: (product) => set({ enquiryProduct: product }),
  closeEnquiry: () => set({ enquiryProduct: null }),
}));
