'use client';
import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useMutation, useQuery } from '@tanstack/react-query';
import { siGoogle } from 'simple-icons';
import type { SessionUser } from '@novavox/shared';
import { api } from '@/services/api-client';
import { useErrorMessage } from '@/hooks/use-error-message';
import { useAuthSuccess } from '@/hooks/use-auth-success';

/** Partie utilisée de Google Identity Services. */
interface GoogleId {
  initialize(options: { client_id: string; callback: (response: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const SCRIPT = 'https://accounts.google.com/gsi/client';

/**
 * « Continuer avec Google ». Avec GOOGLE_CLIENT_ID configuré côté API, affiche le bouton officiel de Google
 * (le client choisit son compte chez Google) ; sinon, un bouton qui explique que la connexion n'est pas encore activée.
 */
export function GoogleButton({ next, blocked }: { next: string | null; blocked?: string }) {
  const t = useTranslations('auth');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const done = useAuthSuccess();
  const holder = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState(false);
  const config = useQuery({ queryKey: ['google-config'], queryFn: () => api<{ clientId: string | null }>('GET', '/auth/google/config'), staleTime: Infinity });
  const clientId = config.data?.clientId;
  const login = useMutation({ mutationFn: (credential: string) => api<SessionUser>('POST', '/auth/google', { body: { credential } }), onSuccess: (u) => done(u, next) });
  // La réponse de Google arrive par un rappel enregistré une seule fois : il lit toujours la fonction à jour.
  const submit = useRef(login.mutate);
  submit.current = login.mutate;

  useEffect(() => {
    if (!clientId) return;
    if (window.google) return setReady(true);
    let script = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    if (!script) {
      script = document.createElement('script');
      script.src = SCRIPT;
      script.async = true;
      document.head.appendChild(script);
    }
    const onLoad = () => setReady(true);
    script.addEventListener('load', onLoad);
    return () => script.removeEventListener('load', onLoad);
  }, [clientId]);

  useEffect(() => {
    const el = holder.current;
    if (!ready || !clientId || !el || !window.google) return;
    window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => submit.current(r.credential) });
    window.google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(el.offsetWidth, 400), locale });
  }, [ready, clientId, locale, blocked]);

  if (clientId && !blocked) {
    return (
      <>
        <div ref={holder} className="flex min-h-11 w-full justify-center" />
        {login.isError ? <p role="alert" className="mt-2 text-center text-sm text-danger">{errorMessage(login.error)}</p> : null}
      </>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setNotice(true)}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-full text-[15px] font-semibold text-black ring-1 ring-black/15 transition-colors hover:bg-snow hover:ring-black/30"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill={`#${siGoogle.hex}`}>
          <path d={siGoogle.path} />
        </svg>
        {t('google')}
      </button>
      {notice ? <p role="status" className="mt-2 text-center text-[13px] text-stone">{blocked ?? t('googleNotConfigured')}</p> : null}
    </>
  );
}
