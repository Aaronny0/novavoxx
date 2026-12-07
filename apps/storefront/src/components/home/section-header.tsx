import type { ReactNode } from 'react';

export function SectionHeader({ title, eyebrow, action }: { title: string; eyebrow?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4 sm:mb-8 [&>a]:inline-flex [&>a]:shrink-0 [&>a]:items-center [&>a]:whitespace-nowrap [&>a]:pointer-coarse:min-h-11">
      <div className="min-w-0">
        {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
        <h2 className="text-balance text-[clamp(1.375rem,1.1rem+1vw,1.75rem)] font-semibold">{title}</h2>
      </div>
      {action}
    </div>
  );
}
