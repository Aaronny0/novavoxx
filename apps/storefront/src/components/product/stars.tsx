import { StarIcon } from '@/components/ui/icons';

export function Stars({ value, size = 14, label }: { value: number; size?: number; label?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-gold" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {[1, 2, 3, 4, 5].map((i) => (
        <StarIcon key={i} size={size} filled={value >= i - 0.25} className={value >= i - 0.25 ? '' : 'text-line-strong'} />
      ))}
    </span>
  );
}
