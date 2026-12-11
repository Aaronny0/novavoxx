'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Paginated } from '@novavox/shared';
import { api } from '@/services/api-client';
import { Box, Loading, PageHeader, Pager, ResourceForm, SearchBar, Table, fmtDate, useAdminMutation, useAdminQuery } from '../kit';
import { enablePush, pushSupported } from '../pwa';

const regionNames = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['fr'], { type: 'region' }) : null;
const countryLabel = (code: string | null) => {
  if (!code) return 'Inconnu';
  const flag = [...code.toUpperCase()].map((c) => String.fromCodePoint(127397 + c.charCodeAt(0))).join('');
  return `${flag} ${regionNames?.of(code) ?? code}`;
};

/* ───────────── Analytique : visites, clics, connexions ───────────── */

interface Summary {
  pageviews: number; clicks: number; logins: number; foreign: number; visitors: number; homeCountry: string;
  byCountry: Array<{ country: string | null; count: number }>;
  topPaths: Array<{ path: string | null; count: number }>;
  byBrowser: Array<{ browser: string | null; count: number }>;
  byDevice: Array<{ device: string | null; count: number }>;
}
interface SiteEvent {
  id: string; createdAt: string; type: 'PAGEVIEW' | 'CLICK' | 'LOGIN'; email: string | null; ip: string | null; country: string | null;
  region: string | null; city: string | null; browser: string | null; os: string | null; device: string | null; path: string | null; target: string | null; foreign: boolean;
}
const TYPE_FR = { PAGEVIEW: 'Page vue', CLICK: 'Clic', LOGIN: 'Connexion' } as const;
const PERIODS = [{ label: '24 h', days: 1 }, { label: '7 j', days: 7 }, { label: '30 j', days: 30 }];

function Kpi({ label, value, tone }: { label: string; value: number | string; tone?: 'warn' }) {
  return (
    <div className={`card p-4 ${tone === 'warn' ? 'ring-2 ring-warning' : ''}`}>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

export function AdminAnalytics() {
  const [days, setDays] = useState(7);
  const [foreignOnly, setForeignOnly] = useState(typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('foreign') === 'true');
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const from = useMemo(() => new Date(Date.now() - days * 86_400_000).toISOString(), [days]);
  const summary = useAdminQuery<Summary>(['analytics-summary', days], '/admin/analytics/summary', { from });
  const events = useAdminQuery<Paginated<SiteEvent>>(['analytics-events', foreignOnly, type, q, page, days], '/admin/analytics/events', { page, pageSize: 50, from, ...(foreignOnly ? { foreign: 'true' } : {}), ...(type ? { type } : {}), ...(q ? { q } : {}) });
  // Rafraîchissement automatique : le flux se met à jour sans recharger la page.
  useEffect(() => {
    const t = setInterval(() => { void summary.refetch(); void events.refetch(); }, 15_000);
    return () => clearInterval(t);
  });
  const s = summary.data;
  return (
    <>
      <PageHeader
        title="Visites & clics"
        intro="Visiteurs ayant accepté le suivi (pages, clics) et toutes les connexions de comptes. Pays et ville sont déduits de l’adresse IP ; la page se met à jour toute seule."
        actions={
          <div role="group" aria-label="Période" className="flex rounded-md bg-white p-1 ring-1 ring-line">
            {PERIODS.map((p) => (
              <button key={p.days} type="button" aria-pressed={days === p.days} onClick={() => { setDays(p.days); setPage(1); }} className={`rounded px-3 py-1 text-sm ${days === p.days ? 'bg-navy text-white' : 'text-ink hover:bg-snow'}`}>{p.label}</button>
            ))}
          </div>
        }
      />
      <Loading q={summary} />
      {s ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
            <Kpi label="Visiteurs uniques" value={s.visitors} />
            <Kpi label="Pages vues" value={s.pageviews} />
            <Kpi label="Clics" value={s.clicks} />
            <Kpi label="Connexions" value={s.logins} />
            <Kpi label={`Hors ${countryLabel(s.homeCountry).split(' ').slice(1).join(' ')}`} value={s.foreign} tone={s.foreign ? 'warn' : undefined} />
          </div>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Box title="Pays">
              <Table rows={s.byCountry} rowKey={(r) => r.country ?? '?'} empty="Pas encore de données." columns={[
                { key: 'c', label: 'Pays', render: (r) => <span className={r.country && r.country !== s.homeCountry ? 'font-semibold text-warning' : ''}>{countryLabel(r.country)}</span> },
                { key: 'n', label: 'Événements', render: (r) => r.count, className: 'text-right' },
              ]} />
            </Box>
            <Box title="Pages les plus vues">
              <Table rows={s.topPaths} rowKey={(r) => r.path ?? '?'} empty="Pas encore de données." columns={[
                { key: 'p', label: 'Page', render: (r) => <code className="break-all text-xs">{r.path}</code> },
                { key: 'n', label: 'Vues', render: (r) => r.count, className: 'text-right' },
              ]} />
            </Box>
            <Box title="Navigateurs & appareils">
              <Table rows={s.byBrowser} rowKey={(r) => r.browser ?? '?'} empty="Pas encore de données." columns={[
                { key: 'b', label: 'Navigateur', render: (r) => r.browser ?? '—' },
                { key: 'n', label: '', render: (r) => r.count, className: 'text-right' },
              ]} />
              <p className="mt-3 text-xs text-muted">{s.byDevice.map((d) => `${d.device ?? '?'} : ${d.count}`).join(' · ')}</p>
            </Box>
          </div>
        </div>
      ) : null}
      <Box title="Flux d’activité" className="mt-6">
        <SearchBar value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Email, IP, ville, page…">
          <select className="field h-10 w-auto" aria-label="Type" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="">Tous les types</option>
            <option value="PAGEVIEW">Pages vues</option>
            <option value="CLICK">Clics</option>
            <option value="LOGIN">Connexions</option>
          </select>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={foreignOnly} onChange={(e) => { setForeignOnly(e.target.checked); setPage(1); }} /> Hors Espagne uniquement</label>
        </SearchBar>
        <Loading q={events} />
        <Table rows={events.data?.items} empty="Aucun événement pour ces filtres." columns={[
          { key: 'd', label: 'Heure', render: (e) => <span className="whitespace-nowrap">{fmtDate(e.createdAt, true)}</span> },
          { key: 't', label: 'Type', render: (e) => TYPE_FR[e.type] },
          { key: 'w', label: 'Qui', render: (e) => <>{e.email ?? <span className="text-muted">visiteur anonyme</span>}<br /><code className="text-xs text-muted">{e.ip ?? '—'}</code></> },
          { key: 'g', label: 'Lieu', render: (e) => <span className={e.foreign ? 'font-semibold text-warning' : ''}>{countryLabel(e.country)}{e.city ? <><br /><span className="text-xs font-normal text-muted">{e.city}{e.region ? ` (${e.region})` : ''}</span></> : null}</span> },
          { key: 'b', label: 'Navigateur', render: (e) => <>{e.browser}<br /><span className="text-xs text-muted">{e.os} · {e.device}</span></> },
          { key: 'p', label: 'Page / élément', render: (e) => <>{e.path ? <code className="break-all text-xs">{e.path}</code> : '—'}{e.target ? <><br /><span className="text-xs text-muted">{e.target}</span></> : null}</> },
        ]} />
        <Pager data={events.data} page={page} setPage={setPage} />
      </Box>
    </>
  );
}

/* ───────────── Notifications ───────────── */

interface Notice { id: string; createdAt: string; type: string; title: string; body: string; link: string | null; readAt: string | null }
const ICON: Record<string, string> = { payment_received: '💶', foreign_access: '🌍' };

export function AdminNotifications() {
  const q = useAdminQuery<{ items: Notice[]; unreadCount: number }>(['notifications'], '/admin/notifications');
  const [pushState, setPushState] = useState<'idle' | 'on' | 'denied' | 'unsupported' | 'error'>('idle');
  useEffect(() => {
    if (!pushSupported()) setPushState('unsupported');
    else if (Notification.permission === 'denied') setPushState('denied');
    else if (Notification.permission === 'granted') setPushState('on');
  }, []);
  const readAll = useAdminMutation(() => api('POST', '/admin/notifications/read', { body: {} }), { invalidate: ['notifications'] });
  const readOne = useAdminMutation((id: string) => api('POST', '/admin/notifications/read', { body: { id } }), { invalidate: ['notifications'] });
  const activate = async () => setPushState(await enablePush());
  return (
    <>
      <PageHeader
        title="Notifications"
        intro="Nouveaux paiements et accès depuis l’étranger. Installez l’application admin sur votre téléphone et activez les notifications pour les recevoir en temps réel."
        actions={q.data?.unreadCount ? <button type="button" className="btn-secondary btn-sm" onClick={() => readAll.mutate(undefined as never)}>Tout marquer comme lu</button> : null}
      />
      <Box title="Notifications sur cet appareil">
        {pushState === 'on' ? <p className="text-sm text-success">Activées sur cet appareil.</p> : null}
        {pushState === 'unsupported' ? <p className="text-sm text-muted">Ce navigateur ne gère pas les notifications push. Sur iPhone, ajoutez d’abord l’admin à l’écran d’accueil.</p> : null}
        {pushState === 'denied' ? <p className="text-sm text-warning">Les notifications sont bloquées dans les réglages du navigateur pour ce site.</p> : null}
        {pushState === 'error' ? <p className="text-sm text-warning">Activation impossible (clés push non configurées sur le serveur ?).</p> : null}
        {pushState === 'idle' || pushState === 'error' ? <button type="button" className="btn-primary btn-sm mt-2" onClick={activate}>Activer les notifications</button> : null}
      </Box>
      <Loading q={q} />
      <div className="mt-6 space-y-2">
        {q.data?.items.length === 0 ? <p className="text-sm text-muted">Aucune notification pour l’instant.</p> : null}
        {q.data?.items.map((n) => (
          <div key={n.id} className={`card flex items-start gap-3 p-4 ${n.readAt ? 'opacity-70' : 'ring-2 ring-gold'}`}>
            <span aria-hidden className="text-xl">{ICON[n.type] ?? '🔔'}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{n.title}</p>
              <p className="text-sm text-muted">{n.body}</p>
              <p className="mt-1 text-xs text-muted">{fmtDate(n.createdAt, true)}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2 text-sm">
              {n.link ? <a className="font-medium text-navy hover:underline" href={n.link} onClick={() => !n.readAt && readOne.mutate(n.id)}>Voir</a> : null}
              {!n.readAt ? <button type="button" className="text-xs text-muted hover:underline" onClick={() => readOne.mutate(n.id)}>Marquer comme lu</button> : null}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/* ───────────── Compte qui reçoit les paiements ───────────── */

interface Account { configured: boolean; holderName?: string; bic?: string | null; ibanMasked?: string; iban?: string; updatedAt?: string }

export function AdminPaymentAccount() {
  const [reveal, setReveal] = useState(false);
  const q = useAdminQuery<Account>(['payment-account', reveal], '/admin/payment-account', { reveal });
  const [editing, setEditing] = useState(false);
  const save = useAdminMutation((v: Record<string, unknown>) => api('PUT', '/admin/payment-account', { body: { holderName: v.holderName, iban: v.iban, bic: v.bic || '' } }), {
    success: 'Compte enregistré : il s’applique immédiatement aux nouveaux paiements.', invalidate: ['payment-account'], onDone: () => { setEditing(false); setReveal(false); },
  });
  const a = q.data;
  return (
    <>
      <PageHeader title="Compte de paiement" intro="Compte (IBAN) qui reçoit l’argent des clients. Il n’est jamais affiché sur le site : seul le prestataire de paiement le reçoit. Un changement s’applique aux paiements lancés après l’enregistrement ; chaque changement est journalisé." />
      <Loading q={q} />
      {a ? (
        <Box title="Compte actuel" actions={!editing ? <button type="button" className="btn-primary btn-sm" onClick={() => setEditing(true)}>{a.configured ? 'Changer de compte' : 'Définir le compte'}</button> : null}>
          {a.configured ? (
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-xs uppercase tracking-wide text-muted">Titulaire</dt><dd className="font-medium">{a.holderName}</dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-muted">IBAN</dt><dd className="font-mono">{reveal && a.iban ? a.iban.replace(/(.{4})/g, '$1 ').trim() : a.ibanMasked} <button type="button" className="ml-2 text-xs text-navy hover:underline" onClick={() => setReveal((r) => !r)}>{reveal ? 'Masquer' : 'Afficher'}</button></dd></div>
              <div><dt className="text-xs uppercase tracking-wide text-muted">BIC</dt><dd className="font-mono">{a.bic ?? '—'}</dd></div>
            </dl>
          ) : <p className="text-sm text-warning">Aucun compte défini : les paiements réels ne pourront pas être crédités.</p>}
          {a.updatedAt ? <p className="mt-3 text-xs text-muted">Dernière modification : {fmtDate(a.updatedAt, true)}</p> : null}
        </Box>
      ) : null}
      {editing ? (
        <Box title="Nouveau compte" className="mt-6">
          <ResourceForm
            initial={{ holderName: a?.holderName ?? '', iban: '', bic: a?.bic ?? '' }}
            fields={[
              { name: 'holderName', label: 'Titulaire du compte', type: 'text', required: true },
              { name: 'iban', label: 'IBAN', type: 'text', required: true, hint: 'Ex. ES91 2100 0418 4502 0005 1332 — vérifié (clé de contrôle) avant enregistrement.' },
              { name: 'bic', label: 'BIC / SWIFT (facultatif)', type: 'text' },
            ]}
            busy={save.isPending} submitLabel="Enregistrer le compte" onCancel={() => setEditing(false)} onSubmit={(v) => save.mutate(v)}
          />
        </Box>
      ) : null}
    </>
  );
}
