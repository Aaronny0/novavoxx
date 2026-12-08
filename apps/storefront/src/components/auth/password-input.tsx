'use client';
import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { IconField } from './icon-field';
import { EyeIcon, EyeOffIcon } from '@/components/ui/icons';

type Props = InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode };

export const PasswordInput = forwardRef<HTMLInputElement, Props>(function PasswordInput({ icon, ...props }, ref) {
  const t = useTranslations('auth');
  const [show, setShow] = useState(false);
  const field = (
    <div className="relative">
      <input ref={ref} type={show ? 'text' : 'password'} className="field pr-12" {...props} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show} aria-label={show ? t('hidePassword') : t('showPassword')} title={show ? t('hidePassword') : t('showPassword')} className="absolute right-1 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-stone hover:bg-frost hover:text-black">
        {show ? <EyeOffIcon size={19} /> : <EyeIcon size={19} />}
      </button>
    </div>
  );
  return icon ? <IconField icon={icon}>{field}</IconField> : field;
});
