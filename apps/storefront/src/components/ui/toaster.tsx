'use client';
import { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useUi } from '@/stores/ui';
import { cx } from '@/lib/format';

/** Zone de notification annoncée aux lecteurs d'écran (role=status / alert). */
export function Toaster() {
  const toast = useUi((s) => s.toast);
  const dismiss = useUi((s) => s.dismissToast);
  const cartOpen = useUi((s) => s.cartOpen);
  // La fenêtre « Produit ajouté au panier » confirme déjà l'ajout : seules les erreurs restent affichées par-dessus.
  const addedOpen = useUi((s) => !!s.added);
  const t = useTranslations('common');
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(dismiss, toast.kind === 'error' ? 7000 : 3500);
    return () => clearTimeout(id);
  }, [toast, dismiss]);
  return (
    <div aria-live="polite" className={cx('pointer-events-none fixed inset-x-0 z-[80] flex justify-center px-4', cartOpen ? 'top-[4.5rem] sm:justify-start sm:px-6' : 'bottom-[calc(var(--buybar,0px)+var(--comparebar,0px)+1rem)] sm:justify-end sm:px-6')}>
      {toast && !(addedOpen && toast.kind === 'success') ? (
        <div
          key={toast.id}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          className={cx(
            'pointer-events-auto flex max-w-sm animate-fade-up items-start gap-3 rounded-md px-4 py-3 text-sm shadow-pop',
            toast.kind === 'error' ? 'bg-white text-danger ring-1 ring-danger-soft/40' : 'bg-navy text-white',
          )}
        >
          <span aria-hidden className={cx('mt-1.5 size-1.5 shrink-0 rounded-full', toast.kind === 'error' ? 'bg-danger-soft' : toast.kind === 'success' ? 'bg-glacier' : 'bg-gold')} />
          <p className="flex-1">{toast.text}</p>
          <button type="button" onClick={dismiss} className="tap -my-2 -mr-2 inline-flex items-center justify-center opacity-70 hover:opacity-100" aria-label={t('close')}>
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}
