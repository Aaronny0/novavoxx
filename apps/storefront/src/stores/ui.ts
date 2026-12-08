'use client';
import { create } from 'zustand';
import type { Money } from '@novavox/shared';

/** Article qui vient d'être ajouté : affiché dans la fenêtre « Produit ajouté au panier ». */
export interface AddedItem {
  productId: string;
  name: string;
  imageUrl?: string;
  price: Money;
  variantLabel?: string;
}

interface UiState {
  cartOpen: boolean;
  menuOpen: boolean;
  added: AddedItem | null;
  toast: { id: number; kind: 'success' | 'error' | 'info'; text: string } | null;
  openCart: () => void;
  closeCart: () => void;
  showAdded: (item: AddedItem) => void;
  closeAdded: () => void;
  setMenu: (open: boolean) => void;
  notify: (kind: 'success' | 'error' | 'info', text: string) => void;
  dismissToast: () => void;
}

export const useUi = create<UiState>((set) => ({
  cartOpen: false,
  menuOpen: false,
  added: null,
  toast: null,
  openCart: () => set({ cartOpen: true }),
  closeCart: () => set({ cartOpen: false }),
  showAdded: (added) => set({ added, cartOpen: false }),
  closeAdded: () => set({ added: null }),
  setMenu: (menuOpen) => set({ menuOpen }),
  notify: (kind, text) => set({ toast: { id: Date.now(), kind, text } }),
  dismissToast: () => set({ toast: null }),
}));
