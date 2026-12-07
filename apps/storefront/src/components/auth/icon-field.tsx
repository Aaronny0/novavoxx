/**
 * Place une icône décorative à gauche d'un champ `.field` (pages d'authentification).
 * Le décalage du texte est donné par la classe `has-icon`, que la carte d'authentification lit.
 */
export function IconField({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="has-icon relative">
      <span className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-stone">{icon}</span>
      {children}
    </div>
  );
}
