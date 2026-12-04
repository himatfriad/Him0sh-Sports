import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';

interface TeamLogoProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<TeamLogoProps['size']>, string> = {
  xs: 'w-5 h-5',
  sm: 'w-6 h-6',
  md: 'w-8 h-8',
  lg: 'w-11 h-11',
};

export function TeamLogo({ src, name, size = 'sm' }: TeamLogoProps) {
  const [failed, setFailed] = useState(false);
  const sizeClass = SIZE_CLASSES[size];

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        className={`${sizeClass} inline-flex items-center justify-center rounded bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 shrink-0`}
        title={name}
        aria-label={name}
      >
        <Shield className="w-3/5 h-3/5 opacity-80" />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${sizeClass} object-contain shrink-0 select-none drop-shadow-[0_1px_1.5px_rgba(15,23,42,0.35)] dark:drop-shadow-[0_0_1px_rgba(255,255,255,0.28)]`}
    />
  );
}
