import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Clock } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { LeagueConfig, LeagueTheme } from '../types/football.ts';
import { TeamLogo } from './TeamLogo.tsx';

interface TopLeagueQueueBoxProps {
  leagues: LeagueConfig[];
  activeIndex: number;
  nextLeague: LeagueConfig;
  activeTheme: LeagueTheme;
  secondsLeft: number;
  progressFraction: number;
  lang: 'ckb' | 'en';
  onSelectLeague: (index: number) => void;
  compact?: boolean;
}

export function TopLeagueQueueBox({
  leagues,
  activeIndex,
  nextLeague,
  activeTheme,
  secondsLeft,
  progressFraction,
  lang,
  onSelectLeague,
  compact = false,
}: TopLeagueQueueBoxProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasMultiple = leagues.length > 1;
  const displayLeague = hasMultiple ? nextLeague : leagues[activeIndex] || nextLeague;
  const boxTheme = displayLeague.theme || activeTheme;

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
      className={`relative z-30 ${compact ? 'w-full' : 'w-auto'}`}
    >
      {/* Single Centered Broadcast Box */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={`relative overflow-hidden flex items-center justify-between gap-2.5 rounded-xl border bg-slate-50/95 dark:bg-[#101829]/95 hover:bg-white dark:hover:bg-[#141F34] shadow-sm dark:shadow-[0_4px_18px_rgba(0,0,0,0.35)] transition-colors duration-300 ${
          compact ? 'w-full px-3 py-1.5' : 'px-3.5 py-1.5 min-w-[270px] xl:min-w-[320px] max-w-[380px]'
        }`}
        style={{
          borderColor: open ? boxTheme.primary : boxTheme.borderAccent,
        }}
      >
        {/* Left/Start: Next-Up Countdown Pill */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-tabular border shrink-0"
            style={{
              backgroundColor: boxTheme.surfaceTint,
              borderColor: boxTheme.borderAccent,
              color: boxTheme.primary,
            }}
          >
            <Clock className="w-2.5 h-2.5 shrink-0" />
            <span>
              {hasMultiple
                ? lang === 'ckb'
                  ? `دوای ${secondsLeft}s`
                  : `In ${secondsLeft}s`
                : 'LIVE'}
            </span>
          </span>
        </div>

        {/* Middle: Animated Next League Entering the Box */}
        <div className="flex-1 min-w-0 overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={displayLeague.id}
              initial={{ opacity: 0, y: 10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.96 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center justify-center gap-2 min-w-0"
            >
              <TeamLogo src={displayLeague.logo} name={displayLeague.nameEn} size="sm" />
              <div className="min-w-0 text-start">
                <div className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                  {lang === 'ckb' ? displayLeague.nameKu : displayLeague.nameEn}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                  {hasMultiple
                    ? lang === 'ckb'
                      ? `خولی دواتر · ${displayLeague.countryKu}`
                      : `Up Next · ${displayLeague.countryEn}`
                    : lang === 'ckb'
                      ? displayLeague.countryKu
                      : displayLeague.countryEn}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* End: League Index & Dropdown Toggle */}
        <div className="flex items-center gap-1 shrink-0 text-slate-500 dark:text-slate-400">
          <span className="text-[10px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded bg-slate-200/75 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300">
            {activeIndex + 1}/{leagues.length}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          />
        </div>

        {/* Live Countdown Sweep Progress Bar */}
        <span
          className="absolute bottom-0 inset-x-0 h-[2.5px] transition-transform duration-1000 ease-linear"
          style={{
            transform: `scaleX(${progressFraction})`,
            transformOrigin: lang === 'ckb' ? 'right' : 'left',
            backgroundColor: boxTheme.primary,
          }}
        />
      </button>

      {/* Dropdown List of All Tracked Leagues */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="listbox"
            className="absolute top-full mt-1.5 inset-x-0 min-w-[260px] rounded-xl border bg-white/98 dark:bg-[#0E1525]/98 backdrop-blur-md shadow-2xl overflow-hidden"
            style={{ borderColor: activeTheme.borderAccent }}
          >
            <div className="px-3 py-1.5 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#0B101D]">
              <span>{lang === 'ckb' ? 'هەموو خولە چالاکەکان' : 'Tracked Leagues'}</span>
              <span className="font-mono-tabular">{leagues.length}</span>
            </div>
            <div className="max-h-64 overflow-y-auto broadcast-scroll p-1.5 space-y-1">
              {leagues.map((league, idx) => {
                const isActive = idx === activeIndex;
                const isNext = hasMultiple && idx === (activeIndex + 1) % leagues.length;
                const lTheme = league.theme || activeTheme;
                return (
                  <button
                    key={league.id}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    onClick={() => {
                      onSelectLeague(idx);
                      setOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs transition-colors border ${
                      isActive
                        ? 'text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-700 dark:text-slate-300 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                    style={
                      isActive
                        ? {
                            backgroundColor: lTheme.surfaceTint,
                            borderColor: lTheme.borderAccent,
                          }
                        : undefined
                    }
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-4 text-[10px] font-mono-tabular text-slate-400 shrink-0 text-center">
                        {idx + 1}
                      </span>
                      <TeamLogo src={league.logo} name={league.nameEn} size="xs" />
                      <span className="truncate">
                        {lang === 'ckb' ? league.nameKu : league.nameEn}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isNext && (
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: lTheme.surfaceTint,
                            color: lTheme.primary,
                          }}
                        >
                          {lang === 'ckb' ? 'دواتر' : 'Next'}
                        </span>
                      )}
                      {isActive && (
                        <Check className="w-3.5 h-3.5 shrink-0" style={{ color: lTheme.primary }} />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
