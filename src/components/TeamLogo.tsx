import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';

interface TeamLogoProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  framed?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<TeamLogoProps['size']>, string> = {
  xs: 'w-5 h-5',
  sm: 'w-6 h-6',
  md: 'w-8 h-8',
  lg: 'w-11 h-11',
};

const PADDING_CLASSES: Record<NonNullable<TeamLogoProps['size']>, string> = {
  xs: 'p-0.5',
  sm: 'p-0.5',
  md: 'p-1',
  lg: 'p-1.5',
};

export function TeamLogo({ src, name, size = 'sm', framed = true }: TeamLogoProps) {
  const [failed, setFailed] = useState(false);
  const sizeClass = SIZE_CLASSES[size];
  const paddingClass = PADDING_CLASSES[size];

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        className={`${sizeClass} inline-flex items-center justify-center rounded-full bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 shrink-0`}
        title={name}
        aria-label={name}
      >
        <Shield className="w-3/5 h-3/5 opacity-80" />
      </span>
    );
  }

  const imgEl = (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${
        framed ? 'w-full h-full' : sizeClass
      } object-contain shrink-0 select-none drop-shadow-[0_1px_2px_rgba(15,23,42,0.45)]`}
    />
  );

  if (!framed) {
    return imgEl;
  }

  return (
    <span
      className={`${sizeClass} ${paddingClass} rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border border-slate-400/75 dark:border-white/55 ring-1 ring-slate-900/10 dark:ring-white/25 inline-flex items-center justify-center shrink-0 shadow-2xs`}
    >
      {imgEl}
    </span>
  );
}
