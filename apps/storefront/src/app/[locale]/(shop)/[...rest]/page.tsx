import { notFound } from 'next/navigation';

/** Toute URL inconnue sous une langue → 404 localisée (statut HTTP 404). */
export default function CatchAll() {
  notFound();
}
