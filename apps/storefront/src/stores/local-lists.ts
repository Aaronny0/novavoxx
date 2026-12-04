'use client';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/**
 * Listes conservées localement (version de schéma explicite) :
 * - favoris d'un visiteur non connecté (fusionnés côté serveur à la connexion, sans doublon) ;
 * - sélection du comparateur.
 */
interface LocalLists {
  guestWishlist: string[];
  compare: string[];
  toggleGuestWishlist: (productId: string) => void;
  clearGuestWishlist: () => void;
  toggleCompare: (productId: string, max: number) => 'added' | 'removed' | 'full';
  removeCompare: (productId: string) => void;
  clearCompare: () => void;
}

export const useLocalLists = create<LocalLists>()(
  persist(
    (set, get) => ({
      guestWishlist: [],
      compare: [],
      toggleGuestWishlist: (id) =>
        set((s) => ({ guestWishlist: s.guestWishlist.includes(id) ? s.guestWishlist.filter((x) => x !== id) : [...s.guestWishlist, id].slice(-200) })),
      clearGuestWishlist: () => set({ guestWishlist: [] }),
      toggleCompare: (id, max) => {
        const cur = get().compare;
        if (cur.includes(id)) {
          set({ compare: cur.filter((x) => x !== id) });
          return 'removed';
        }
        if (cur.length >= max) return 'full';
        set({ compare: [...cur, id] });
        return 'added';
      },
      removeCompare: (id) => set((s) => ({ compare: s.compare.filter((x) => x !== id) })),
      clearCompare: () => set({ compare: [] }),
    }),
    { name: 'novavox.lists', version: 1, storage: createJSONStorage(() => localStorage) },
  ),
);
