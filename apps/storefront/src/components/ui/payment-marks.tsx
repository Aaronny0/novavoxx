import { siAmericanexpress, siApplepay, siGooglepay, siKlarna, siPaypal, siSamsungpay, siStripe, siVisa, type SimpleIcon } from 'simple-icons';
import { cx } from '@/lib/format';

export type PaymentMark = 'visa' | 'mastercard' | 'maestro' | 'cb' | 'amex' | 'paypal' | 'stripe' | 'klarna' | 'bizum' | 'applepay' | 'googlepay' | 'samsungpay';

const LABEL: Record<PaymentMark, string> = { visa: 'Visa', mastercard: 'Mastercard', maestro: 'Maestro', cb: 'Carte Bancaire', amex: 'American Express', paypal: 'PayPal', stripe: 'Stripe', klarna: 'Klarna', bizum: 'Bizum', applepay: 'Apple Pay', googlepay: 'Google Pay', samsungpay: 'Samsung Pay' };

/** Pastilles des moyens de paiement (étape de paiement, pied de page). Tracés officiels via simple-icons, sans image externe. */
export function PaymentMarks({ marks, className }: { marks: PaymentMark[]; className?: string }) {
  return (
    <span className={cx('flex shrink-0 items-center gap-1.5', className)}>
      {marks.map((m) => <Mark key={m} mark={m} />)}
    </span>
  );
}

/** `viewBox` recadre le tracé, dessiné à l'origine dans un carré de 24 × 24. */
function Brand({ icon, viewBox, className, color }: { icon: SimpleIcon; viewBox: string; className: string; color?: string }) {
  return (
    <svg aria-hidden viewBox={viewBox} className={className} fill={color ?? `#${icon.hex}`}>
      <path d={icon.path} />
    </svg>
  );
}

/** Les deux disques de Mastercard et Maestro, qui ne diffèrent que par leurs couleurs. */
function Discs({ left, right, overlap }: { left: string; right: string; overlap: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 20" className="h-4.5 w-7">
      <circle cx="12" cy="10" r="8" fill={left} />
      <circle cx="20" cy="10" r="8" fill={right} />
      <path d="M16 3.07a8 8 0 0 1 0 13.86 8 8 0 0 1 0-13.86z" fill={overlap} />
    </svg>
  );
}

function Mark({ mark }: { mark: PaymentMark }) {
  const frame = 'inline-flex h-7 min-w-11 items-center justify-center gap-1 rounded-md px-1.5 ring-1';
  const box = cx(frame, 'bg-white ring-line');
  const label = LABEL[mark];
  switch (mark) {
    case 'visa':
      return <span className={box} role="img" aria-label={label}><Brand icon={siVisa} viewBox="0 8.1 24 7.8" className="h-2.5 w-8" /></span>;
    case 'mastercard':
      return <span className={box} role="img" aria-label={label}><Discs left="#eb001b" right="#f79e1b" overlap="#ff5f00" /></span>;
    case 'maestro':
      return <span className={box} role="img" aria-label={label}><Discs left="#eb001b" right="#00a2e5" overlap="#7375cf" /></span>;
    case 'cb':
      return <span className={cx(frame, 'bg-[#0b6e4f] ring-[#0b6e4f]')} role="img" aria-label={label}><span aria-hidden className="font-display text-[13px] font-extrabold italic text-white">CB</span></span>;
    case 'amex':
      return <span className={box} role="img" aria-label={label}><Brand icon={siAmericanexpress} viewBox="0 0 24 24" className="size-6" /></span>;
    case 'paypal':
      return <span className={box} role="img" aria-label={label}><Brand icon={siPaypal} viewBox="1.8 0 20.4 24" className="h-4 w-3.5" /><span aria-hidden className="font-display text-[12px] font-extrabold italic text-[#003087]">Pay<span className="text-[#009cde]">Pal</span></span></span>;
    case 'stripe':
      return <span className={box} role="img" aria-label={label}><Brand icon={siStripe} viewBox="3.4 0 17.2 24" className="h-3.5 w-2.5" /><span aria-hidden className="font-display text-[12px] font-extrabold text-[#635bff]">stripe</span></span>;
    case 'klarna':
      return <span className={cx(frame, 'bg-[#ffb3c7] ring-[#ffb3c7]')} role="img" aria-label={label}><Brand icon={siKlarna} viewBox="0 2 21.5 20" className="size-4" color="#17120f" /></span>;
    case 'bizum':
      return <span className={box} role="img" aria-label={label}><span aria-hidden className="font-display text-[13px] font-extrabold text-[#05b5c9]">bizum</span></span>;
    case 'applepay':
      return <span className={box} role="img" aria-label={label}><Brand icon={siApplepay} viewBox="0 4.3 24 15.4" className="h-4 w-6.5" /></span>;
    case 'googlepay':
      return <span className={box} role="img" aria-label={label}><Brand icon={siGooglepay} viewBox="0.4 7.2 23.6 9.6" className="h-3.5 w-8" /></span>;
    case 'samsungpay':
      return <span className={box} role="img" aria-label={label}><Brand icon={siSamsungpay} viewBox="0 6.6 24 10.8" className="h-3.5 w-8" /></span>;
  }
}
