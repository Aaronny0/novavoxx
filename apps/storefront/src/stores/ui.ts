'use client';
import { create } from 'zustand';

interface UiState {
  cartOpen: boolean;
  menuOpen: boolean;
  toast: { id: number; kind: 'success' | 'error' | 'info'; text: string } | null;
  openCart: () => void;
  closeCart: () => void;
  setMenu: (open: boolean) => void;
  notify: (kind: 'success' | 'error' | 'info', text: string) => void;
  dismissToast: () => void;
}

export const useUi = create<UiState>((set) => ({
  cartOpen: false,
  menuOpen: false,
  toast: null,
  openCart: () => set({ cartOpen: true }),
  closeCart: () => set({ cartOpen: false }),
  setMenu: (menuOpen) => set({ menuOpen }),
  notify: (kind, text) => set({ toast: { id: Date.now(), kind, text } }),
  dismissToast: () => set({ toast: null }),
}));
