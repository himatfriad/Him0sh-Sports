import { useEffect, useMemo, useState } from 'react';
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
  isMobile?: boolean;
}

type ZoneTier = 'primary' | 'secondary' | 'relegation' | 'none';

function getFallbackZoneByLeague(leagueId: number, rank: number, totalTeams: number): ZoneTier {
  if (leagueId === 140) {
    if (rank <= 5) return 'primary';
    if (rank === 6 || rank === 7) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 39 || leagueId === 78 || leagueId === 135) {
    if (rank <= 4) return 'primary';
    if (rank === 5 || (leagueId !== 39 && rank <= 7)) return 'secondary';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 61) {
    if (rank <= 4) return 'primary';
    if (rank <= 7) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 88) {
    if (rank <= 3) return 'primary';
    if (rank <= 5) return 'secondary';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 94 || leagueId === 203 || leagueId === 179) {
    if (rank <= 2) return 'primary';
    if (rank <= 4) return 'secondary';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
    if (totalTeams >= 10 && totalTeams < 16 && rank >= totalTeams - 1) return 'relegation';
    return 'none';
  }
  if (leagueId === 333) {
    if (rank === 1) return 'primary';
    if (rank === 2 || rank === 3) return 'secondary';
    if (totalTeams >= 14 && rank >= totalTeams - 3) return 'relegation';
    return 'none';
  }
  if (leagueId === 307) {
    if (rank <= 3) return 'primary';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 542) {
    if (rank === 1) return 'primary';
    if (rank <= 3) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 3) return 'relegation';
    return 'none';
  }
  if (leagueId === 2 || leagueId === 3 || leagueId === 848) {
    if (rank <= 8) return 'primary';
    if (rank <= 24) return 'secondary';
    return 'relegation';
  }
  if (leagueId === 40 || leagueId === 79 || leagueId === 141 || leagueId === 136 || leagueId === 62) {
    if (rank <= 2) return 'primary';
    if (rank <= 6) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 71) {
    if (rank <= 4) return 'primary';
    if (rank <= 12) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 3) return 'relegation';
    return 'none';
  }
  if (leagueId === 128) {
    if (rank <= 3) return 'primary';
    if (rank <= 9) return 'secondary';
    return 'none';
  }
  if (leagueId === 262) {
    if (rank <= 6) return 'primary';
    if (rank <= 10) return 'secondary';
    return 'none';
  }
  if (leagueId === 253) {
    if (rank <= 7) return 'primary';
    if (rank <= 9) return 'secondary';
    return 'none';
  }
  if (rank <= 4) return 'primary';
  if (rank <= 6) return 'secondary';
  if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
  return 'none';
}

function classifyStandingZone(
  row: StandingRow,
  leagueId: number,
  totalTeams: number,
  hasAnyDescription: boolean
): ZoneTier {
  const d = (row.description || '').trim().toLowerCase();
  if (d) {
    if (
      d.includes('relegat') ||
      d.includes('eliminated')
    ) {
      return 'relegation';
    }
    if (
      d.includes('champions league') ||
      d.includes('round of 16') ||
      (d.includes('libertadores') && !d.includes('qualif')) ||
      (d.includes('promotion') && !d.includes('playoff') && !d.includes('play-off')) ||
      d.includes('championship playoffs') ||
      d.includes('liguilla') ||
      d === 'playoffs'
    ) {
      return 'primary';
    }
    if (
      d.includes('europa') ||
      d.includes('conference') ||
      d.includes('sudamericana') ||
      d.includes('arab club') ||
      d.includes('gulf club') ||
      d.includes('afc cup') ||
      d.includes('afc champions league two') ||
      d.includes('knockout phase') ||
      d.includes('promotion playoff') ||
      d.includes('promotion play-off') ||
      d.includes('european playoffs') ||
      d.includes('libertadores qual') ||
      d.includes('play-in') ||
      d.includes('wild card')
    ) {
      return 'secondary';
    }
    return 'none';
  }

  if (!hasAnyDescription) {
    return getFallbackZoneByLeague(leagueId, row.rank, totalTeams);
  }
  return 'none';
}

function formatRankRanges(ranks: number[]): string {
  if (ranks.length === 0) return '';
  const sorted = [...new Set(ranks)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      parts.push(start === end ? String(start) : `${start}-${end}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  parts.push(start === end ? String(start) : `${start}-${end}`);
  return parts.join(', ');
}

function getZoneLegendLabels(leagueId: number, lang: 'ckb' | 'en') {
  if (leagueId === 2 || leagueId === 3 || leagueId === 848) {
    return {
      primary: lang === 'ckb' ? 'قۆناغی 16' : 'R16',
      secondary: lang === 'ckb' ? 'پلەیئۆف' : 'Play-offs',
      relegation: lang === 'ckb' ? 'دەرچوون' : 'Elim.',
    };
  }
  if (leagueId === 307 || leagueId === 542 || leagueId === 17) {
    return {
      primary: lang === 'ckb' ? 'چامپیۆنزلیگی ئاسیا' : 'AFC Elite',
      secondary: lang === 'ckb' ? 'جامی یانەکان' : 'Regional',
      relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
    };
  }
  if (leagueId === 40 || leagueId === 79 || leagueId === 141 || leagueId === 136 || leagueId === 62) {
    return {
      primary: lang === 'ckb' ? 'سەرکەوتن' : 'Promotion',
      secondary: lang === 'ckb' ? 'پلەیئۆف' : 'Play-offs',
      relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
    };
  }
  if (leagueId === 71 || leagueId === 128 || leagueId === 253 || leagueId === 262) {
    return {
      primary: lang === 'ckb' ? 'پاڵەوانان / سەرکەوتن' : 'Champions / PO',
      secondary: lang === 'ckb' ? 'ئەمەریکا / پاڵاوتن' : 'Continental / Qual',
      relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
    };
  }
  if (leagueId === 144) {
    return {
      primary: lang === 'ckb' ? 'پلەیئۆفی پاڵەوانیەتی' : 'Title PO',
      secondary: lang === 'ckb' ? 'پلەیئۆفی ئەوروپا' : 'Euro PO',
      relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
    };
  }
  return {
    primary: lang === 'ckb' ? 'چامپیۆنزلیگ' : 'UCL',
    secondary: lang === 'ckb' ? 'ئەوروپا / کۆنفرانس' : 'UEL / UECL',
    relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
  };
}

export function StandingsPanel({
  standings,
  loading,
  season,
  seasonLabel,
  currentRound,
  lang,
  theme,
  secondsLeft,
  rotationSeconds,
  leagueId,
  isMobile = false,
}: StandingsPanelProps) {
  const [manualPage, setManualPage] = useState<number | null>(null);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(standings.length / pageSize));

  useEffect(() => {
    setManualPage(null);
  }, [leagueId]);

  const elapsed = Math.max(0, rotationSeconds - secondsLeft);
  const autoPage =
    totalPages > 1 && elapsed >= Math.floor(rotationSeconds / 2) ? 1 : 0;
  const activePage = manualPage !== null ? manualPage % totalPages : autoPage;

  const visibleRows = standings.slice(
    activePage * pageSize,
    (activePage + 1) * pageSize
  );

  const hasAnyDescription = useMemo(
    () => standings.some((row) => Boolean(row.description && row.description.trim())),
    [standings]
  );

  const zoneSummary = useMemo(() => {
    const primaryRanks: number[] = [];
    const secondaryRanks: number[] = [];
    const relegationRanks: number[] = [];

    for (const row of standings) {
      const zone = classifyStandingZone(row, leagueId, standings.length, hasAnyDescription);
      if (zone === 'primary') primaryRanks.push(row.rank);
      else if (zone === 'secondary') secondaryRanks.push(row.rank);
      else if (zone === 'relegation') relegationRanks.push(row.rank);
    }

    return {
      primaryRange: formatRankRanges(primaryRanks),
      secondaryRange: formatRankRanges(secondaryRanks),
      relegationRange: formatRankRanges(relegationRanks),
    };
  }, [standings, leagueId, hasAnyDescription]);

  const getRankBadgeClass = (row: StandingRow) => {
    const zone = classifyStandingZone(row, leagueId, standings.length, hasAnyDescription);
    if (zone === 'primary') {
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/35';
    }
    if (zone === 'secondary') {
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/35';
    }
    if (zone === 'relegation') {
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/35';
    }
    return 'bg-slate-200/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700/60';
  };

  const legendLabels = getZoneLegendLabels(leagueId, lang);
  const displaySeason = seasonLabel || (season ? String(season) : '');
  const gridColsClass =
    'grid grid-cols-[30px_minmax(0,1fr)_28px_26px_26px_26px_34px_38px] items-center gap-1';

  return (
    <section
      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
      className="flex flex-col h-full bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm dark:shadow-none transition-colors duration-500"
      style={{ borderColor: theme.borderAccent }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-500 shrink-0"
        style={{ backgroundColor: theme.surfaceTint }}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <Trophy className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
          <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-normal">
            {lang === 'ckb' ? 'خشتەی خولەکە' : 'League Table'}
          </h2>
          {displaySeason && (
            <span
              dir={lang === 'ckb' ? 'rtl' : 'ltr'}
              className="px-2 py-0.5 rounded-md bg-slate-200/75 dark:bg-slate-800/85 border border-slate-300/70 dark:border-slate-700/80 text-[10px] font-semibold text-slate-700 dark:text-slate-200 font-mono-tabular shrink-0"
            >
              {lang === 'ckb' ? `وەرزی ${displaySeason}` : `Season ${displaySeason}`}
            </span>
          )}
          {typeof currentRound === 'number' && currentRound > 0 && (
            <span
              dir={lang === 'ckb' ? 'rtl' : 'ltr'}
              className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono-tabular shrink-0 border"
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
                  className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded-md border transition-colors ${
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

      {/* Column Headers */}
      {standings.length > 0 && (
        <div
          className={`${gridColsClass} px-3 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#0A101C]/70 shrink-0`}
        >
          <span className="text-start">#</span>
          <span className="text-start">{lang === 'ckb' ? 'یانە' : 'Club'}</span>
          <span className="text-center">{lang === 'ckb' ? 'ی' : 'P'}</span>
          <span className="text-center">{lang === 'ckb' ? 'ب' : 'W'}</span>
          <span className="text-center">{lang === 'ckb' ? 'یە' : 'D'}</span>
          <span className="text-center">{lang === 'ckb' ? 'د' : 'L'}</span>
          <span className="text-center">{lang === 'ckb' ? 'ج' : 'GD'}</span>
          <span className="text-end text-slate-800 dark:text-slate-200">
            {lang === 'ckb' ? 'خاڵ' : 'PTS'}
          </span>
        </div>
      )}

      {/* Balanced Soft Full-Height Rows (10 teams cleanly spaced) */}
      <div className="flex-1 min-h-0 px-2.5 py-2 overflow-y-auto broadcast-scroll overflow-x-hidden flex flex-col">
        {loading && standings.length === 0 ? (
          <div className="flex-1 grid grid-rows-10 gap-1.5">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="rounded-xl bg-slate-200/80 dark:bg-slate-800/45 animate-pulse" />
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
              {lang === 'ckb'
                ? 'لە خولی داهاتوودا داتاکان نوێ دەبنەوە.'
                : 'Waiting for next scheduled data sync.'}
            </p>
          </motion.div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${leagueId}-page-${activePage}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={
                isMobile
                  ? 'flex flex-col gap-1.5'
                  : 'flex-1 min-h-0 grid grid-rows-10 gap-1.5'
              }
            >
              {visibleRows.map((row, idx) => (
                <motion.div
                  key={row.teamId}
                  initial={{ opacity: 0, x: lang === 'ckb' ? 12 : -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.24,
                    delay: idx * 0.025,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  title={row.description || undefined}
                  className={`${gridColsClass} px-2 py-1 rounded-xl border border-slate-200/70 dark:border-slate-800/65 bg-slate-50/75 dark:bg-white/[0.025] hover:bg-slate-100/90 dark:hover:bg-white/[0.05] transition-colors min-h-[38px]`}
                >
                  <div>
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-mono-tabular font-bold border ${getRankBadgeClass(
                        row
                      )}`}
                    >
                      {row.rank}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 min-w-0">
                    <TeamLogo src={row.teamLogo} name={row.teamName} size="md" />
                    <span className="text-[13.5px] xl:text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate leading-normal py-0.5">
                      {row.teamName}
                    </span>
                  </div>

                  <span className="text-center font-mono-tabular text-xs font-medium text-slate-700 dark:text-slate-300">
                    {row.played}
                  </span>
                  <span className="text-center font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                    {row.win}
                  </span>
                  <span className="text-center font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                    {row.draw}
                  </span>
                  <span className="text-center font-mono-tabular text-xs text-slate-600 dark:text-slate-400">
                    {row.loss}
                  </span>
                  <span
                    className={`text-center font-mono-tabular text-xs font-semibold ${
                      row.goalDiff > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : row.goalDiff < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                  </span>
                  <div className="flex justify-end">
                    <span
                      className="inline-flex items-center justify-center min-w-[30px] px-1.5 py-0.5 rounded-lg font-mono-tabular font-bold text-[13px] text-slate-900 dark:text-white border border-slate-200/80 dark:border-slate-700/70 bg-white/80 dark:bg-slate-900/80"
                    >
                      {row.points}
                    </span>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* Dynamic Footer Legend tailored to each league's real capacity */}
      {standings.length > 0 && (
        <div className="px-3.5 py-1.5 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/90 dark:bg-[#0A0F1A] flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
          <div className="flex items-center gap-2 flex-wrap min-w-0">
            {zoneSummary.primaryRange && (
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                {`${legendLabels.primary} (${zoneSummary.primaryRange})`}
              </span>
            )}
            {zoneSummary.primaryRange && zoneSummary.secondaryRange && (
              <span aria-hidden="true">·</span>
            )}
            {zoneSummary.secondaryRange && (
              <span className="text-sky-600 dark:text-sky-400 font-semibold whitespace-nowrap">
                {`${legendLabels.secondary} (${zoneSummary.secondaryRange})`}
              </span>
            )}
            {(zoneSummary.primaryRange || zoneSummary.secondaryRange) &&
              zoneSummary.relegationRange && <span aria-hidden="true">·</span>}
            {zoneSummary.relegationRange && (
              <span className="text-rose-600 dark:text-rose-400 font-semibold whitespace-nowrap">
                {`${legendLabels.relegation} (${zoneSummary.relegationRange})`}
              </span>
            )}
          </div>
          <span dir="ltr" className="font-mono-tabular text-slate-600 dark:text-slate-400 shrink-0">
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
