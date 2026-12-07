export function PageHeading({ title, intro, eyebrow }: { title: string; intro?: string | null; eyebrow?: string }) {
  return (
    <div className="mb-8 max-w-3xl">
      {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
      <h1 className="text-balance text-[clamp(1.625rem,1.2rem+1.8vw,2.25rem)] font-bold leading-tight">{title}</h1>
      {intro ? <p className="mt-3 text-[15px] leading-7 text-muted">{intro}</p> : null}
    </div>
  );
}
