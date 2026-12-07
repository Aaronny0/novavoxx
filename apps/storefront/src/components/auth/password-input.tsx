'use client';
import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { IconField } from './icon-field';

type Props = InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode };

export const PasswordInput = forwardRef<HTMLInputElement, Props>(function PasswordInput({ icon, ...props }, ref) {
  const t = useTranslations('auth');
  const [show, setShow] = useState(false);
  const field = (
    <div className="relative">
      <input ref={ref} type={show ? 'text' : 'password'} className="field pr-24" {...props} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full px-3 py-1.5 pointer-coarse:py-3 text-xs font-semibold text-slate hover:bg-frost">
        {show ? t('hidePassword') : t('showPassword')}
      </button>
    </div>
  );
  return icon ? <IconField icon={icon}>{field}</IconField> : field;
});
