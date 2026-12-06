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

export function TeamLogo({ src, name, size = 'sm' }: TeamLogoProps) {
  const [failed, setFailed] = useState(false);
  const sizeClass = SIZE_CLASSES[size];

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        className={`${sizeClass} inline-flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0`}
        title={name}
        aria-label={name}
      >
        <Shield className="w-4/5 h-4/5 opacity-75" />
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
      className={`${sizeClass} object-contain shrink-0 select-none drop-shadow-[0_0_1.5px_rgba(15,23,42,0.55)] dark:drop-shadow-[0_0_2.5px_rgba(255,255,255,0.78)] drop-shadow-[0_2px_4px_rgba(0,0,0,0.28)]`}
    />
  );
}
