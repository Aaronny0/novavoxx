'use client';
import { useState } from 'react';
import { api } from '@/services/api-client';
import { ApiError } from '@/services/api-error';
import { Logo } from '@/components/layout/logo';

/** Second facteur du back-office : code à usage unique envoyé par e-mail à l'adresse du compte. */
export function AdminCodeGate({ email, onVerified }: { email: string; onVerified: () => void }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Une erreur est survenue, réessayez.');
    } finally {
      setBusy(false);
    }
  };
  const send = () => run(async () => {
    await api('POST', '/auth/admin-code');
    setSent(true);
  });
  const verify = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api('POST', '/auth/admin-code/verify', { body: { code } });
      onVerified();
    });
  };

  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-snow p-6">
      <div className="card w-full max-w-md p-8">
        <Logo />
        <h1 className="mt-6 text-xl font-semibold">Vérification de l’accès</h1>
        {!sent ? (
          <>
            <p className="mt-2 text-sm text-muted">Pour ouvrir l’administration, un code à usage unique va être envoyé à votre adresse e-mail.</p>
            <button type="button" className="btn-primary mt-6" onClick={send} disabled={busy}>Recevoir un code</button>
          </>
        ) : (
          <form onSubmit={verify} className="mt-2">
            <p className="text-sm text-muted">Un code à 6 chiffres a été envoyé à <strong>{email}</strong>. Il est valable 10 minutes.</p>
            <label htmlFor="admin-code" className="label mt-5 block">Code reçu par e-mail</label>
            <input
              id="admin-code" className="field mt-1 tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code"
              pattern="\d{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
            <div className="mt-6 flex gap-3">
              <button type="submit" className="btn-primary" disabled={busy || code.length !== 6}>Valider</button>
              <button type="button" className="btn-secondary" onClick={send} disabled={busy}>Renvoyer un code</button>
            </div>
          </form>
        )}
        {error ? <p role="alert" className="mt-4 text-sm text-danger">{error}</p> : null}
      </div>
    </main>
  );
}
