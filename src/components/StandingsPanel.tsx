import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { LeagueTheme, StandingRow } from '../types/football.ts';
import { TeamLogo } from './TeamLogo.tsx';

interface StandingsPanelProps {
  standings: StandingRow[];
  loading: boolean;
  season: number | null;
  seasonLabel?: string;
  currentRound?: number | null;
  lang: 'ckb' | 'en';
  apiConfigured: boolean;
  theme: LeagueTheme;
  secondsLeft: number;
  rotationSeconds: number;
  leagueId: number;
}

export function StandingsPanel({
  standings,
  loading,
  season,
  seasonLabel,
  currentRound,
  lang,
  apiConfigured,
  theme,
  secondsLeft,
  rotationSeconds,
  leagueId,
}: StandingsPanelProps) {
  const [manualPage, setManualPage] = useState<number | null>(null);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(standings.length / pageSize));

  useEffect(() => {
    setManualPage(null);
  }, [standings, leagueId]);

  const elapsed = Math.max(0, rotationSeconds - secondsLeft);
  const autoPage =
    totalPages > 1 && elapsed >= Math.floor(rotationSeconds / 2) ? 1 : 0;
  const activePage = manualPage !== null ? manualPage % totalPages : autoPage;

  const visibleRows = standings.slice(
    activePage * pageSize,
    (activePage + 1) * pageSize
  );

  const getRankBadgeClass = (rank: number, desc?: string) => {
    const d = (desc || '').toLowerCase();
    if (d.includes('champions league') || rank <= 4) {
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/35';
    }
    if (d.includes('europa') || d.includes('conference') || rank === 5 || rank === 6) {
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/35';
    }
    if (d.includes('relegation') || (standings.length >= 16 && rank >= standings.length - 2)) {
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/35';
    }
    return 'bg-slate-200/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700/60';
  };

  const displaySeason = seasonLabel || (season ? String(season) : '');

  return (
    <section
      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
      className="flex flex-col h-full bg-white dark:bg-[#0D131F] border rounded-xl overflow-hidden shadow-sm dark:shadow-none transition-colors duration-500"
      style={{ borderColor: theme.borderAccent }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800/80 transition-colors duration-500"
        style={{ backgroundColor: theme.surfaceTint }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <Trophy className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {lang === 'ckb' ? 'خشتەی خولەکە' : 'League Table'}
          </h2>
          {displaySeason && (
            <span
              dir={lang === 'ckb' ? 'rtl' : 'ltr'}
              className="px-1.5 py-0.5 rounded bg-slate-200/75 dark:bg-slate-800/85 border border-slate-300/70 dark:border-slate-700/80 text-[10px] font-semibold text-slate-700 dark:text-slate-200 font-mono-tabular shrink-0"
            >
              {lang === 'ckb' ? `وەرزی ${displaySeason}` : `Season ${displaySeason}`}
            </span>
          )}
          {typeof currentRound === 'number' && currentRound > 0 && (
            <span
              dir={lang === 'ckb' ? 'rtl' : 'ltr'}
              className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono-tabular shrink-0 border"
              style={{
                backgroundColor: theme.surfaceTint,
                borderColor: theme.borderAccent,
                color: theme.primary,
              }}
            >
              {lang === 'ckb' ? `جەولەی ${currentRound}` : `Round ${currentRound}`}
            </span>
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center gap-1 shrink-0">
            {Array.from({ length: totalPages }).map((_, idx) => {
              const isSelected = activePage === idx;
              const startRank = idx * pageSize + 1;
              const endRank = Math.min((idx + 1) * pageSize, standings.length);
              return (
                <button
                  key={idx}
                  type="button"
                  dir="ltr"
                  onClick={() => setManualPage(idx)}
                  className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded border transition-colors ${
                    isSelected
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: theme.surfaceTint,
                          borderColor: theme.primary,
                        }
                      : undefined
                  }
                >
                  {startRank}-{endRank}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Animated Table Content (10 teams per page) */}
      <div className="flex-1 min-h-0 overflow-y-auto broadcast-scroll px-3 py-1.5 overflow-x-hidden">
        {loading && standings.length === 0 ? (
          <div className="space-y-2 py-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-8 rounded bg-slate-200 dark:bg-slate-800/50 animate-pulse" />
            ))}
          </div>
        ) : standings.length === 0 ? (
          <motion.div
            key={`empty-${leagueId}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
            className="h-full flex flex-col items-center justify-center text-center px-4"
          >
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {lang === 'ckb'
                ? 'خشتەی ڕیزبەندی بۆ ئەم خولە بەردەست نییە'
                : 'Standings unavailable for this league'}
            </p>
            <p className="text-xs text-slate-500 mt-1.5 max-w-xs">
              {!apiConfigured
                ? lang === 'ckb'
                  ? 'بۆ خولەکانی وەک ئۆکرانی و سعودی پێویستە API_FOOTBALL_KEY لە Secrets دابنێیت.'
                  : 'Configure API_FOOTBALL_KEY in Secrets for full standings.'
                : lang === 'ckb'
                  ? 'لە خولی داهاتوودا داتاکان نوێ دەبنەوە.'
                  : 'Waiting for next scheduled data sync.'}
            </p>
          </motion.div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800/80">
                <th className="py-1.5 px-1 text-start font-medium w-8">#</th>
                <th className="py-1.5 px-1 text-start font-medium">
                  {lang === 'ckb' ? 'یانە' : 'Club'}
                </th>
                <th className="py-1.5 px-1 text-center font-medium w-7">
                  {lang === 'ckb' ? 'ی' : 'P'}
                </th>
                <th className="py-1.5 px-1 text-center font-medium w-7">
                  {lang === 'ckb' ? 'ب' : 'W'}
                </th>
                <th className="py-1.5 px-1 text-center font-medium w-7">
                  {lang === 'ckb' ? 'یە' : 'D'}
                </th>
                <th className="py-1.5 px-1 text-center font-medium w-7">
                  {lang === 'ckb' ? 'د' : 'L'}
                </th>
                <th className="py-1.5 px-1 text-center font-medium w-9">
                  {lang === 'ckb' ? 'ج' : 'GD'}
                </th>
                <th className="py-1.5 px-1 text-end font-semibold text-slate-800 dark:text-slate-200 w-9">
                  {lang === 'ckb' ? 'خ' : 'PTS'}
                </th>
              </tr>
            </thead>
            <AnimatePresence mode="wait">
              <motion.tbody
                key={`${leagueId}-page-${activePage}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="divide-y divide-slate-200/80 dark:divide-slate-800/50"
              >
                {visibleRows.map((row, idx) => (
                  <motion.tr
                    key={row.teamId}
                    initial={{ opacity: 0, x: lang === 'ckb' ? 14 : -14 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.24,
                      delay: idx * 0.025,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="hover:bg-slate-100/80 dark:hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-1.5 px-1">
                      <span
                        className={`inline-flex items-center justify-center w-6 h-5 rounded text-[11px] font-mono-tabular font-semibold border ${getRankBadgeClass(
                          row.rank,
                          row.description
                        )}`}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="py-1.5 px-1">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TeamLogo src={row.teamLogo} name={row.teamName} size="sm" />
                        <span className="text-[13px] xl:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[145px] xl:max-w-[195px]">
                          {row.teamName}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-700 dark:text-slate-300">
                      {row.played}
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-600 dark:text-slate-400">
                      {row.win}
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-600 dark:text-slate-400">
                      {row.draw}
                    </td>
                    <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-600 dark:text-slate-400">
                      {row.loss}
                    </td>
                    <td
                      className={`py-1.5 px-1 text-center font-mono-tabular ${
                        row.goalDiff > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : row.goalDiff < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                    </td>
                    <td className="py-1.5 px-1 text-end font-mono-tabular font-bold text-slate-900 dark:text-white text-[13px]">
                      {row.points}
                    </td>
                  </motion.tr>
                ))}
              </motion.tbody>
            </AnimatePresence>
          </table>
        )}
      </div>

      {/* Footer legend */}
      {standings.length > 0 && (
        <div className="px-3.5 py-2 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0A0F1A] flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-2.5">
            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
              {lang === 'ckb' ? 'چامپیۆنزلیگ (1-4)' : 'UCL (1-4)'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-sky-600 dark:text-sky-400 font-medium">
              {lang === 'ckb' ? 'ئەوروپا (5-6)' : 'UEL (5-6)'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-rose-600 dark:text-rose-400 font-medium">
              {lang === 'ckb' ? 'دابەزین' : 'Relegation'}
            </span>
          </div>
          <span dir="ltr" className="font-mono-tabular text-slate-600 dark:text-slate-400">
            {`${activePage * pageSize + 1}–${Math.min(
              (activePage + 1) * pageSize,
              standings.length
            )}`}
          </span>
        </div>
      )}
    </section>
  );
}
