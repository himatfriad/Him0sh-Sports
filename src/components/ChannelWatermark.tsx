import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { LeagueTheme } from '../types/football.ts';

interface ChannelWatermarkProps {
  theme: LeagueTheme;
  compact?: boolean;
  onOpenSettings?: () => void;
  lang?: 'ckb' | 'en';
}

const YOUTUBE_LOGO_SRC = '/assets/him0sh-logo.png';

const SPIN_DURATION_MS = 1200;
const NAME_VISIBLE_MS = 5000;
const IDLE_INTERVAL_MS = 12000;
const INITIAL_DELAY_MS = 1200;

export function ChannelWatermark({
  theme,
  compact = false,
  onOpenSettings,
  lang = 'ckb',
}: ChannelWatermarkProps) {
  const prefersReducedMotion = useReducedMotion();
  const [isSpinning, setIsSpinning] = useState(false);
  const [showName, setShowName] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion) {
      setIsSpinning(false);
      setShowName(true);
      return;
    }

    let spinTimer: ReturnType<typeof setTimeout> | undefined;
    let hideTimer: ReturnType<typeof setTimeout> | undefined;
    let nextTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const runSequence = (delayMs: number) => {
      nextTimer = setTimeout(() => {
        if (cancelled) return;
        setIsSpinning(true);

        spinTimer = setTimeout(() => {
          if (cancelled) return;
          setIsSpinning(false);
          setShowName(true);

          hideTimer = setTimeout(() => {
            if (cancelled) return;
            setShowName(false);
            runSequence(IDLE_INTERVAL_MS);
          }, NAME_VISIBLE_MS);
        }, SPIN_DURATION_MS);
      }, delayMs);
    };

    runSequence(INITIAL_DELAY_MS);

    return () => {
      cancelled = true;
      if (spinTimer) clearTimeout(spinTimer);
      if (hideTimer) clearTimeout(hideTimer);
      if (nextTimer) clearTimeout(nextTimer);
    };
  }, [prefersReducedMotion]);

  const handleLogoClick = () => {
    onOpenSettings?.();
  };

  return (
    <div dir="ltr" className="relative flex items-center shrink-0 select-none">
      {/* Transparent Borderless YouTube Logo (360-degree self-rotation; click opens Settings) */}
      <motion.button
        type="button"
        onClick={handleLogoClick}
        aria-label={lang === 'ckb' ? 'ڕێکخستنەکان' : 'Open Settings'}
        title={lang === 'ckb' ? 'Him0sh · کردنەوەی ڕێکخستنەکان' : 'Him0sh · Open Settings'}
        className={`relative z-20 p-0 bg-transparent border-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 shrink-0 flex items-center justify-center ${
          compact ? 'w-9 h-9' : 'w-11 h-11'
        }`}
        animate={
          prefersReducedMotion
            ? undefined
            : isSpinning
              ? {
                  rotate: [0, 360],
                  scale: [1, 1.16, 0.96, 1.04, 1],
                }
              : {
                  rotate: [0, -3, 3, 0],
                  scale: [1, 1.03, 1],
                }
        }
        transition={
          isSpinning
            ? {
                duration: SPIN_DURATION_MS / 1000,
                ease: [0.22, 1, 0.36, 1],
              }
            : {
                duration: 4.5,
                repeat: Infinity,
                ease: 'easeInOut',
              }
        }
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
      >
        <img
          src={YOUTUBE_LOGO_SRC}
          alt="Him0sh"
          draggable={false}
          className="w-full h-full object-contain drop-shadow-[0_2px_6px_rgba(15,23,42,0.35)] dark:drop-shadow-[0_2px_10px_rgba(44,75,255,0.45)]"
        />
      </motion.button>

      {/* Expanding Right-Side "Him0sh" Broadcast Pill (5 seconds visible) */}
      <AnimatePresence initial={false}>
        {showName && (
          <motion.div
            key="him0sh-tag"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 'auto', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{
              width: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
              opacity: { duration: 0.3, ease: 'easeOut' },
            }}
            className="relative z-10 overflow-hidden -ml-2"
          >
            <motion.div
              initial={{ x: -24 }}
              animate={{ x: 0 }}
              exit={{ x: -24 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className={`flex items-center gap-1.5 rounded-r-full border border-l-0 whitespace-nowrap bg-white/95 dark:bg-[#101829]/95 border-[#2C4BFF]/35 dark:border-[#FFC400]/45 shadow-md dark:shadow-[0_4px_16px_rgba(0,0,0,0.45)] ${
                compact ? 'h-7 pl-3.5 pr-2.5' : 'h-8 pl-4 pr-3.5'
              }`}
              style={{ borderColor: theme.borderAccent }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0 animate-pulse"
                style={{ backgroundColor: '#FFC400', boxShadow: '0 0 6px #FFC400' }}
              />
              <span
                className={`font-display font-extrabold tracking-wider bg-gradient-to-r from-[#2C4BFF] via-slate-900 to-[#D97706] dark:from-[#FFC400] dark:via-white dark:to-[#60A5FA] bg-clip-text text-transparent ${
                  compact ? 'text-[13px]' : 'text-[15px]'
                }`}
              >
                Him0sh
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
