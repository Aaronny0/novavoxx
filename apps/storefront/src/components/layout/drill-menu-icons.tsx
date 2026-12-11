/** Icônes des rayons racines (clé : `code` de la catégorie), même trait que components/ui/icons.tsx. */
const PATHS: Record<string, string> = {
  electronics: 'M7 7h10v10H7zM10 10h4v4h-4zM10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5',
  fashion: 'M9 4 4 6.5l1.8 4L8 9.7V20h8V9.7l2.2.8 1.8-4L15 4c-.4 1.3-1.5 2-3 2s-2.6-.7-3-2Z',
  home: 'M4 11 12 4.5l8 6.5M6 9.5V20h12V9.5M10 20v-5h4v5',
  beauty: 'M10 5l1.6 4.4L16 11l-4.4 1.6L10 17l-1.6-4.4L4 11l4.4-1.6ZM17.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z',
  sports: 'M3 19 9.5 7l4 7 2.5-4 5 9Z',
  appliances: 'M5.5 3.5h13v17h-13zM5.5 8h13M8.5 5.8h2M12 17.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  garden: 'M5 19c0-8.5 5-13.5 14.5-14C19 14.500 14 19.5 5 19ZM5 19l8-8',
  diy: 'M14.5 4.5a4.5 4.5 0 0 0-4.3 5.8L4.5 16a2.1 2.1 0 0 0 3 3l5.7-5.7a4.5 4.5 0 0 0 5.9-5.6l-2.8 2.8-3-.8-.8-3 2.8-2.8a4.500 4.500 0 0 0-.8-.2Z',
  'video-games': 'M7.5 7.5h9a4.5 4.5 0 0 1 4.4 5.4l-.7 3.4a2.2 2.2 0 0 1-3.8 1L14.500 15.500h-5l-1.900 1.800a2.2 2.2 0 0 1-3.800-1l-.7-3.400a4.500 4.500 0 0 1 4.400-5.400ZM8 10v3M6.500 11.500h3M15.500 10.500h.01M17.500 12.500h.01',
  toys: 'M4.500 12.500h7v7h-7zM12.500 12.500h7v7h-7zM8.500 4.500h7v8h-7z',
  baby: 'M4 5h2.500l2 8h8.500a8 8 0 0 0-8-8M8.500 13a5 5 0 0 0 8.500 0M9 20a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3ZM16.500 20a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3Z',
  auto: 'M4 16.500v-4l2-5.500h12l2 5.500v4ZM4 12.500h16M6.500 16.500V19M17.500 16.500V19M7.500 14.500h.01M16.500 14.500h.01',
};

export function CategoryIcon({ code, className }: { code: string; className?: string }) {
  return (
    <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" className={className}>
      {/* Rayon sans icône dédiée : une simple grille. */}
      <path d={PATHS[code] ?? 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z'} />
    </svg>
  );
}

export function TagIcon({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false" className={className}>
      <path d="M4 4h7.5l8.5 8.5-7.5 7.5L4 11.5ZM8.5 8.5h.01" />
    </svg>
  );
}
