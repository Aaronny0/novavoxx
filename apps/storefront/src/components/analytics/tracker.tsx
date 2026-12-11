'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useLocale } from 'next-intl';

const KEY = 'nv_consent';
const VISITOR = 'nv_visitor';
const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

type Consent = 'granted' | 'denied' | null;
interface Evt { type: 'PAGEVIEW' | 'CLICK'; path: string; target?: string; referrer?: string }

const TEXT = {
  es: { msg: 'Usamos estadísticas de visitas y clics (incluida tu dirección IP aproximada) para mejorar y proteger la tienda.', ok: 'Aceptar', no: 'Rechazar' },
  fr: { msg: 'Nous mesurons les visites et les clics (dont votre adresse IP approximative) pour améliorer et protéger la boutique.', ok: 'Accepter', no: 'Refuser' },
} as const;

const readConsent = (): Consent => {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
};

function visitorId() {
  let id = localStorage.getItem(VISITOR);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(VISITOR, id);
  }
  return id;
}

/** Description courte de l'élément cliqué (jamais le contenu d'un champ de saisie). */
function describe(el: Element): string {
  const interactive = el.closest('a,button,[role="button"],summary,label,select');
  const node = interactive ?? el;
  const tag = node.tagName.toLowerCase();
  const label = node.getAttribute('aria-label') || (tag === 'input' || tag === 'textarea' ? '' : (node.textContent ?? '').replace(/\s+/g, ' ').trim());
  const href = tag === 'a' ? (node as HTMLAnchorElement).getAttribute('href') : null;
  return [tag, label.slice(0, 60), href?.slice(0, 80)].filter(Boolean).join(' · ').slice(0, 160);
}

/** Bannière de consentement + collecte des pages vues et des clics (uniquement après acceptation) + Google Analytics optionnel. */
export function AnalyticsConsent() {
  const locale = useLocale();
  const pathname = usePathname();
  const [consent, setConsent] = useState<Consent>(null);
  const [ready, setReady] = useState(false);
  const queue = useRef<Evt[]>([]);
  const t = TEXT[locale === 'fr' ? 'fr' : 'es'];

  useEffect(() => { setConsent(readConsent()); setReady(true); }, []);

  useEffect(() => {
    if (consent !== 'granted') return;
    const flush = () => {
      if (!queue.current.length) return;
      const events = queue.current.splice(0, 25);
      void fetch('/api/v1/analytics/track', {
        method: 'POST', credentials: 'include', keepalive: true,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ consent: true, visitorId: visitorId(), events }),
      }).catch(() => undefined);
    };
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element) queue.current.push({ type: 'CLICK', path: location.pathname + location.search.slice(0, 100), target: describe(e.target) });
      if (queue.current.length >= 10) flush();
    };
    const onHide = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('click', onClick, true);
    document.addEventListener('visibilitychange', onHide);
    const timer = setInterval(flush, 4000);
    return () => { document.removeEventListener('click', onClick, true); document.removeEventListener('visibilitychange', onHide); clearInterval(timer); flush(); };
  }, [consent]);

  // Page vue à chaque changement de route.
  useEffect(() => {
    if (consent !== 'granted') return;
    queue.current.push({ type: 'PAGEVIEW', path: pathname, referrer: document.referrer ? new URL(document.referrer).origin === location.origin ? undefined : document.referrer.slice(0, 300) : undefined });
  }, [consent, pathname]);

  // Google Analytics 4 : chargé seulement avec consentement et si NEXT_PUBLIC_GA_ID est défini.
  useEffect(() => {
    if (consent !== 'granted' || !GA_ID || document.getElementById('ga-script')) return;
    const s = document.createElement('script');
    s.id = 'ga-script'; s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
    document.head.appendChild(s);
    const w = window as unknown as { dataLayer: unknown[]; gtag: (...a: unknown[]) => void };
    w.dataLayer = w.dataLayer || [];
    w.gtag = function () { w.dataLayer.push(arguments); };
    w.gtag('js', new Date());
    w.gtag('config', GA_ID, { anonymize_ip: true });
  }, [consent]);

  const choose = (v: 'granted' | 'denied') => {
    try { localStorage.setItem(KEY, v); } catch { /* stockage indisponible */ }
    setConsent(v);
  };

  if (!ready || consent) return null;
  return (
    <div role="dialog" aria-live="polite" aria-label="Cookies" className="fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-3xl flex-col gap-3 rounded-xl bg-navy p-4 text-sm text-white shadow-2xl sm:flex-row sm:items-center">
      <p className="flex-1">{t.msg}</p>
      <div className="flex shrink-0 gap-2">
        <button type="button" className="rounded-md px-4 py-2 ring-1 ring-white/40 hover:bg-white/10" onClick={() => choose('denied')}>{t.no}</button>
        <button type="button" className="rounded-md bg-gold px-4 py-2 font-semibold text-navy hover:opacity-90" onClick={() => choose('granted')}>{t.ok}</button>
      </div>
    </div>
  );
}
