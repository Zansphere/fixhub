import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Role, SlotId } from '../domain/types';

export type CustomerScreen =
  | { name: 'home' }
  | { name: 'category'; categoryId: string }
  | { name: 'subcategory'; subCategoryId: string }
  | { name: 'schedule' }
  | { name: 'no-tech' }
  | { name: 'review' }
  | { name: 'payment-failed'; bookingId: string; outcome: 'failed' | 'incomplete' }
  | { name: 'confirmed'; bookingId: string }
  | { name: 'bookings' }
  | { name: 'booking'; bookingId: string }
  | { name: 'issue'; bookingId: string }
  | { name: 'notifications' }
  | { name: 'account' };

export type TechScreen =
  | { name: 'jobs' }
  | { name: 'job'; bookingId: string }
  | { name: 'collection' }
  | { name: 'availability' }
  | { name: 'profile' }
  | { name: 'notifications' };

export type AdminSection = 'attention' | 'bookings' | 'queue' | 'technicians' | 'catalogue' | 'areas' | 'charges' | 'settings';

export interface CustomerDraft {
  serviceId: string | null;
  addressId: string | null;
  date: string | null;
  slotId: SlotId | null;
  contactPhone: string;
  /** Unpaid booking being retried, so a retry does not create duplicates. */
  unpaidBookingId: string | null;
}

export const EMPTY_DRAFT: CustomerDraft = { serviceId: null, addressId: null, date: null, slotId: null, contactPhone: '', unpaidBookingId: null };

export interface Toast {
  id: string;
  tone: 'success' | 'danger' | 'info' | 'warning';
  text: string;
}

interface UiState {
  role: Role;
  customerStack: CustomerScreen[];
  techStack: TechScreen[];
  adminSection: AdminSection;
  adminBookingId: string | null;
  adminTechId: string | null;
  draft: CustomerDraft;
  toasts: Toast[];
  setRole(r: Role): void;
  customerGo(s: CustomerScreen, opts?: { replace?: boolean; reset?: boolean }): void;
  customerBack(): void;
  techGo(s: TechScreen, opts?: { replace?: boolean; reset?: boolean }): void;
  techBack(): void;
  adminOpen(section: AdminSection, bookingId?: string | null): void;
  setAdminBooking(id: string | null): void;
  setAdminTech(id: string | null): void;
  setDraft(p: Partial<CustomerDraft>): void;
  resetDraft(): void;
  toast(text: string, tone?: Toast['tone']): void;
  dismissToast(id: string): void;
  resetUi(): void;
}

const initial = {
  role: 'customer' as Role,
  customerStack: [{ name: 'home' }] as CustomerScreen[],
  techStack: [{ name: 'jobs' }] as TechScreen[],
  adminSection: 'attention' as AdminSection,
  adminBookingId: null,
  adminTechId: null,
  draft: EMPTY_DRAFT,
};

const push = <T,>(stack: T[], s: T, opts?: { replace?: boolean; reset?: boolean }) => {
  if (opts?.reset) return [s];
  if (opts?.replace) return [...stack.slice(0, -1), s];
  return [...stack, s].slice(-20);
};

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      ...initial,
      toasts: [],
      setRole: (role) => set({ role }),
      customerGo: (s, opts) => set((st) => ({ customerStack: push(st.customerStack, s, opts) })),
      customerBack: () => set((st) => ({ customerStack: st.customerStack.length > 1 ? st.customerStack.slice(0, -1) : [{ name: 'home' }] })),
      techGo: (s, opts) => set((st) => ({ techStack: push(st.techStack, s, opts) })),
      techBack: () => set((st) => ({ techStack: st.techStack.length > 1 ? st.techStack.slice(0, -1) : [{ name: 'jobs' }] })),
      adminOpen: (adminSection, bookingId) => set({ adminSection, adminBookingId: bookingId ?? null }),
      setAdminBooking: (adminBookingId) => set({ adminBookingId }),
      setAdminTech: (adminTechId) => set({ adminTechId }),
      setDraft: (p) => set((st) => ({ draft: { ...st.draft, ...p } })),
      resetDraft: () => set({ draft: EMPTY_DRAFT }),
      toast: (text, tone = 'success') => {
        const id = Math.random().toString(36).slice(2);
        set((st) => ({ toasts: [...st.toasts.slice(-2), { id, text, tone }] }));
        setTimeout(() => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })), 4200);
      },
      dismissToast: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),
      resetUi: () => set({ ...initial, toasts: [] }),
    }),
    {
      name: 'helptab-demo-ui',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        role: s.role,
        customerStack: s.customerStack,
        techStack: s.techStack,
        adminSection: s.adminSection,
        adminBookingId: s.adminBookingId,
        adminTechId: s.adminTechId,
        draft: s.draft,
      }),
    },
  ),
);

export const toast = (text: string, tone?: Toast['tone']) => useUi.getState().toast(text, tone);
