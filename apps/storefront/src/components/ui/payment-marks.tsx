import { cx } from '@/lib/format';

export type PaymentMark = 'visa' | 'mastercard' | 'amex' | 'paypal' | 'bizum' | 'applepay' | 'googlepay';

const LABEL: Record<PaymentMark, string> = { visa: 'Visa', mastercard: 'Mastercard', amex: 'American Express', paypal: 'PayPal', bizum: 'Bizum', applepay: 'Apple Pay', googlepay: 'Google Pay' };

/** Pastilles des moyens de paiement (étape de paiement, pied de page). Dessinées en CSS/SVG, sans image externe. */
export function PaymentMarks({ marks, className }: { marks: PaymentMark[]; className?: string }) {
  return (
    <span className={cx('flex shrink-0 items-center gap-1.5', className)}>
      {marks.map((m) => <Mark key={m} mark={m} />)}
    </span>
  );
}

function Mark({ mark }: { mark: PaymentMark }) {
  const box = 'inline-flex h-7 min-w-11 items-center justify-center rounded-md bg-white px-1.5 ring-1 ring-line';
  const label = LABEL[mark];
  switch (mark) {
    case 'visa':
      return <span className={box} role="img" aria-label={label}><span aria-hidden className="font-display text-[13px] font-extrabold italic tracking-tight text-[#1a1f71]">VISA</span></span>;
    case 'mastercard':
      return (
        <span className={box} role="img" aria-label={label}>
          <svg aria-hidden viewBox="0 0 32 20" className="h-4.5 w-7"><circle cx="12" cy="10" r="8" fill="#eb001b" /><circle cx="20" cy="10" r="8" fill="#f79e1b" fillOpacity="0.9" /></svg>
        </span>
      );
    case 'amex':
      return <span className={cx(box, 'bg-[#2e77bc] ring-[#2e77bc]')} role="img" aria-label={label}><span aria-hidden className="font-display text-[11px] font-extrabold tracking-wide text-white">AMEX</span></span>;
    case 'paypal':
      return <span className={box} role="img" aria-label={label}><span aria-hidden className="font-display text-[12px] font-extrabold italic text-[#003087]">Pay<span className="text-[#009cde]">Pal</span></span></span>;
    case 'bizum':
      return <span className={box} role="img" aria-label={label}><span aria-hidden className="font-display text-[13px] font-extrabold text-[#05b5c9]">bizum</span></span>;
    case 'applepay':
      return <span className={cx(box, 'bg-black ring-black')} role="img" aria-label={label}><span aria-hidden className="font-display text-[11px] font-bold text-white">Apple Pay</span></span>;
    case 'googlepay':
      return <span className={box} role="img" aria-label={label}><span aria-hidden className="font-display text-[11px] font-bold text-ink"><span className="text-[#4285f4]">G</span> Pay</span></span>;
  }
}
