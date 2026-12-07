'use client';
import { useCallback, useRef } from 'react';

/**
 * Barres fixées en bas d'écran : leur hauteur est publiée dans une variable CSS (`--buybar`, `--comparebar`)
 * pour que la page réserve la place et que les autres éléments flottants se placent au-dessus.
 * Renvoie la `ref` à poser sur la barre.
 */
export function useReservedSpace(name: 'buybar' | 'comparebar') {
  const observer = useRef<ResizeObserver | null>(null);
  return useCallback(
    (node: HTMLElement | null) => {
      observer.current?.disconnect();
      const root = document.documentElement.style;
      if (!node) {
        root.removeProperty(`--${name}`);
        return;
      }
      observer.current = new ResizeObserver(() => root.setProperty(`--${name}`, `${node.offsetHeight}px`));
      observer.current.observe(node);
    },
    [name],
  );
}
