import { useEffect, useMemo, useState } from 'react';
import { Award, Calendar, Crown, Globe, Landmark, Shield, Star, Trophy, User } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  BestTeamStats,
  LeagueTheme,
  PlayerStatItem,
  StandingRow,
} from '../types/football.ts';
import { getContrastTextColor } from '../utils/contrast.ts';
import {
  classifyStandingZone,
  formatRankRanges,
  getZoneLegendLabels,
} from '../utils/standingsZones.ts';
import { TeamLogo } from './TeamLogo.tsx';

interface LeftShowcasePanelProps {
  standings: StandingRow[];
  topScorers: PlayerStatItem[];
  bestTeam: BestTeamStats | null;
  loading: boolean;
  season: number | null;
  seasonLabel?: string;
  currentRound?: number | null;
  lang: 'ckb' | 'en';
  theme: LeagueTheme;
  secondsLeft: number;
  rotationSeconds: number;
  leagueId: number;
}

type LeftPhase = 'standings-1' | 'standings-2' | 'players' | 'best-team';

function PlayerAvatar({
  src,
  name,
  sizeClass,
  borderColor,
}: {
  src?: string;
  name: string;
  sizeClass: string;
  borderColor: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <div
      className={`relative rounded-full overflow-hidden border-2 shrink-0 bg-slate-100 dark:bg-[#0A101C] flex items-center justify-center shadow-xs ${sizeClass}`}
      style={{ borderColor }}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top select-none"
        />
      ) : (
        <User className="w-1/2 h-1/2 text-slate-400 dark:text-slate-500" />
      )}
    </div>
  );
}

export function LeftShowcasePanel({
  standings,
  topScorers,
  bestTeam,
  loading,
  season,
  seasonLabel,
  currentRound,
  lang,
  theme,
  secondsLeft,
  rotationSeconds,
  leagueId,
}: LeftShowcasePanelProps) {
  const [manualPhase, setManualPhase] = useState<LeftPhase | null>(null);
  const [manualStandingsPage, setManualStandingsPage] = useState<number | null>(null);

  useEffect(() => {
    setManualPhase(null);
    setManualStandingsPage(null);
  }, [leagueId]);

  const elapsed = Math.max(0, rotationSeconds - secondsLeft);
  const totalStandingsPages = Math.max(1, Math.ceil(standings.length / 10));

  // Default 60s broadcast cadence:
  // 0-10s (1/6): Standings 1-10
  // 10-20s (1/6): Standings 11-20 (or remaining pages)
  // 20-40s (2/6): Top 10 Player Stats (1-3 enlarged)
  // 40-60s (2/6): Best Team of the League + History & Honors
  const tStandings1End = rotationSeconds / 6; // 10s when rotationSeconds=60
  const tStandings2End = (rotationSeconds * 2) / 6; // 20s when rotationSeconds=60
  const tPlayersEnd = (rotationSeconds * 4) / 6; // 40s when rotationSeconds=60

  const autoPhase: LeftPhase = useMemo(() => {
    if (elapsed < tStandings1End) return 'standings-1';
    if (elapsed < tStandings2End) {
      return totalStandingsPages > 1 ? 'standings-2' : 'standings-1';
    }
    if (elapsed < tPlayersEnd) return 'players';
    return 'best-team';
  }, [elapsed, tStandings1End, tStandings2End, tPlayersEnd, totalStandingsPages]);

  const activePhase = manualPhase ?? autoPhase;

  const standingsPageIndex = useMemo(() => {
    if (manualStandingsPage !== null) return manualStandingsPage % totalStandingsPages;
    if (activePhase === 'standings-1') return 0;
    if (totalStandingsPages <= 2) return Math.min(1, totalStandingsPages - 1);
    // If > 20 teams (e.g. UCL 36 teams), rotate pages 1..N during the 10-20s window
    const windowElapsed = Math.max(0, elapsed - tStandings1End);
    const windowTotal = Math.max(1, tStandings2End - tStandings1End);
    const subPages = totalStandingsPages - 1;
    const subIdx = Math.min(
      subPages - 1,
      Math.floor((windowElapsed / windowTotal) * subPages)
    );
    return 1 + Math.max(0, subIdx);
  }, [
    manualStandingsPage,
    totalStandingsPages,
    activePhase,
    elapsed,
    tStandings1End,
    tStandings2End,
  ]);

  const visibleStandings = standings.slice(
    standingsPageIndex * 10,
    (standingsPageIndex + 1) * 10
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
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/40';
    }
    if (zone === 'secondary') {
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/40';
    }
    if (zone === 'relegation') {
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/40';
    }
    return 'bg-slate-200/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700/60';
  };

  const legendLabels = getZoneLegendLabels(leagueId, lang);
  const displaySeason = seasonLabel || (season ? String(season) : '');
  const isStandingsView = activePhase === 'standings-1' || activePhase === 'standings-2';

  const playersTop3 = topScorers.slice(0, 3);
  const playersRest = topScorers.slice(3, 10);

  const headerTitle = isStandingsView
    ? lang === 'ckb'
      ? 'ڕیزبەندی خول'
      : 'League Standings'
    : activePhase === 'players'
      ? lang === 'ckb'
        ? 'ئاماری یاریزانەکان'
        : 'Player Stats'
      : lang === 'ckb'
        ? 'باشترین تیمی خولەکە'
        : 'Best Team in League';

  const HeaderIcon = isStandingsView ? Trophy : activePhase === 'players' ? Award : Crown;

  return (
    <section
      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
      className="flex flex-col h-full bg-white/95 dark:bg-[#0B101B]/95 border-e-2 transition-colors duration-500 overflow-hidden"
      style={{ borderColor: theme.borderAccent }}
    >
      {/* Top Rotating Header */}
      <div
        className="px-4 py-3 border-b border-slate-200/90 dark:border-slate-800/90 transition-colors duration-500 shrink-0"
        style={{ backgroundColor: theme.surfaceTint }}
      >
        <div className="flex items-center justify-between gap-2">
          <AnimatePresence mode="wait">
            <motion.div
              key={isStandingsView ? 'hdr-standings' : activePhase}
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <HeaderIcon
                className="w-6 h-6 shrink-0"
                style={{ color: activePhase === 'best-team' ? '#F59E0B' : theme.primary }}
              />
              <h2 className="text-xl xl:text-2xl font-extrabold text-slate-900 dark:text-white truncate leading-normal">
                {headerTitle}
              </h2>
            </motion.div>
          </AnimatePresence>

          {/* Compact Manual Phase Switcher */}
          <div className="flex items-center gap-1 shrink-0 bg-white/75 dark:bg-slate-900/75 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setManualPhase('standings-1');
                setManualStandingsPage(null);
              }}
              className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-colors ${
                isStandingsView
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              style={
                isStandingsView
                  ? {
                      backgroundColor: theme.primary,
                      color: getContrastTextColor(theme.primary),
                    }
                  : undefined
              }
            >
              {lang === 'ckb' ? 'خشتە' : 'Table'}
            </button>
            <button
              type="button"
              onClick={() => setManualPhase('players')}
              className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-colors ${
                activePhase === 'players'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              style={
                activePhase === 'players'
                  ? {
                      backgroundColor: theme.primary,
                      color: getContrastTextColor(theme.primary),
                    }
                  : undefined
              }
            >
              {lang === 'ckb' ? 'یاریزانان' : 'Players'}
            </button>
            <button
              type="button"
              onClick={() => setManualPhase('best-team')}
              className={`px-2 py-0.5 text-[10px] font-semibold rounded-md transition-colors ${
                activePhase === 'best-team'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              style={
                activePhase === 'best-team'
                  ? {
                      backgroundColor: theme.primary,
                      color: getContrastTextColor(theme.primary),
                    }
                  : undefined
              }
            >
              {lang === 'ckb' ? 'باشترین' : 'Best'}
            </button>
          </div>
        </div>

        {/* Sub-meta row: Season, Round, Standings Page Buttons */}
        <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 min-w-0">
            {displaySeason && (
              <span className="font-mono-tabular font-semibold">
                {lang === 'ckb' ? `وەرزی ${displaySeason}` : `Season ${displaySeason}`}
              </span>
            )}
            {displaySeason && typeof currentRound === 'number' && currentRound > 0 && (
              <span aria-hidden="true">·</span>
            )}
            {typeof currentRound === 'number' && currentRound > 0 && (
              <span className="font-mono-tabular font-bold" style={{ color: theme.primary }}>
                {lang === 'ckb' ? `جەولەی ${currentRound}` : `Round ${currentRound}`}
              </span>
            )}
          </div>

          {isStandingsView && totalStandingsPages > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              {Array.from({ length: totalStandingsPages }).map((_, idx) => {
                const startR = idx * 10 + 1;
                const endR = Math.min((idx + 1) * 10, standings.length);
                const selected = standingsPageIndex === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    dir="ltr"
                    onClick={() => {
                      setManualPhase(idx === 0 ? 'standings-1' : 'standings-2');
                      setManualStandingsPage(idx);
                    }}
                    className={`px-1.5 py-0.5 text-[10px] font-mono-tabular rounded border transition-colors ${
                      selected
                        ? 'font-bold text-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                    style={
                      selected
                        ? { backgroundColor: theme.surfaceTint, borderColor: theme.primary }
                        : undefined
                    }
                  >
                    {startR}-{endR}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Main Animated Rotating Stage */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <AnimatePresence mode="wait">
          {isStandingsView ? (
            <motion.div
              key={`left-standings-${leagueId}-${standingsPageIndex}`}
              initial={{ opacity: 0, x: lang === 'ckb' ? 24 : -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: lang === 'ckb' ? -24 : 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-h-0 flex flex-col"
            >
              {/* Wireframe Column Header: # | TEAM | PLAY | GD | POINT */}
              {standings.length > 0 && (
                <div className="grid grid-cols-[36px_minmax(0,1fr)_44px_42px_52px] items-center gap-1.5 px-3.5 py-2 text-[11px] font-extrabold tracking-wide text-slate-600 dark:text-slate-300 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/75 dark:bg-[#090E18] shrink-0">
                  <span className="text-center">#</span>
                  <span className="text-start">{lang === 'ckb' ? 'یانە' : 'TEAM'}</span>
                  <span className="text-center">{lang === 'ckb' ? 'یاری' : 'PLAY'}</span>
                  <span className="text-center">{lang === 'ckb' ? 'ج' : 'GD'}</span>
                  <span className="text-center text-slate-900 dark:text-white">
                    {lang === 'ckb' ? 'خاڵ' : 'POINT'}
                  </span>
                </div>
              )}

              <div className="flex-1 min-h-0 px-3 py-2 flex flex-col overflow-hidden">
                {loading && standings.length === 0 ? (
                  <div className="flex-1 grid grid-rows-10 gap-1.5">
                    {Array.from({ length: 10 }).map((_, i) => (
                      <div
                        key={i}
                        className="rounded-xl bg-slate-200/80 dark:bg-slate-800/45 animate-pulse"
                      />
                    ))}
                  </div>
                ) : standings.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 text-center px-4">
                    {lang === 'ckb'
                      ? 'خشتەی ڕیزبەندی بۆ ئەم خولە بەردەست نییە'
                      : 'Standings unavailable for this league'}
                  </div>
                ) : (
                  <div className="flex-1 min-h-0 grid grid-rows-10 gap-1.5">
                    {visibleStandings.map((row, idx) => (
                      <motion.div
                        key={row.teamId}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.22,
                          delay: idx * 0.025,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        title={row.description || undefined}
                        className="grid grid-cols-[36px_minmax(0,1fr)_44px_42px_52px] items-center gap-1.5 px-2.5 py-1 rounded-xl border border-slate-200/75 dark:border-slate-800/70 bg-slate-50/75 dark:bg-white/[0.025]"
                      >
                        <div className="flex justify-center">
                          <span
                            className={`inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-mono-tabular font-extrabold border ${getRankBadgeClass(
                              row
                            )}`}
                          >
                            {row.rank}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border border-slate-400/80 dark:border-white/60 ring-1 ring-black/10 dark:ring-white/25 flex items-center justify-center shrink-0 p-1 shadow-xs">
                            <TeamLogo src={row.teamLogo} name={row.teamName} size="md" framed={false} />
                          </div>
                          <span className="text-sm xl:text-[15px] font-bold text-slate-900 dark:text-slate-100 truncate leading-normal py-0.5">
                            {row.teamName}
                          </span>
                        </div>

                        <span className="text-center font-mono-tabular text-xs xl:text-sm font-semibold text-slate-700 dark:text-slate-300">
                          {row.played}
                        </span>

                        <span
                          className={`text-center font-mono-tabular text-xs font-bold ${
                            row.goalDiff > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : row.goalDiff < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                        </span>

                        <div className="flex justify-center">
                          <span className="inline-flex items-center justify-center min-w-[36px] px-2 py-0.5 rounded-lg font-mono-tabular font-extrabold text-sm text-slate-900 dark:text-white bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/70">
                            {row.points}
                          </span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>

              {/* Dynamic Qualification Legend */}
              {standings.length > 0 && (
                <div className="px-3.5 py-2 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/90 dark:bg-[#0A0F1A] flex items-center justify-between gap-2 text-[11px] shrink-0">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    {zoneSummary.primaryRange && (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold whitespace-nowrap">
                        {`${legendLabels.primary} (${zoneSummary.primaryRange})`}
                      </span>
                    )}
                    {zoneSummary.primaryRange && zoneSummary.secondaryRange && (
                      <span aria-hidden="true" className="text-slate-400">
                        ·
                      </span>
                    )}
                    {zoneSummary.secondaryRange && (
                      <span className="text-sky-600 dark:text-sky-400 font-semibold whitespace-nowrap">
                        {`${legendLabels.secondary} (${zoneSummary.secondaryRange})`}
                      </span>
                    )}
                    {(zoneSummary.primaryRange || zoneSummary.secondaryRange) &&
                      zoneSummary.relegationRange && (
                        <span aria-hidden="true" className="text-slate-400">
                          ·
                        </span>
                      )}
                    {zoneSummary.relegationRange && (
                      <span className="text-rose-600 dark:text-rose-400 font-semibold whitespace-nowrap">
                        {`${legendLabels.relegation} (${zoneSummary.relegationRange})`}
                      </span>
                    )}
                  </div>
                  <span dir="ltr" className="font-mono-tabular text-slate-500 dark:text-slate-400 shrink-0">
                    {`${standingsPageIndex * 10 + 1}–${Math.min(
                      (standingsPageIndex + 1) * 10,
                      standings.length
                    )}`}
                  </span>
                </div>
              )}
            </motion.div>
          ) : activePhase === 'players' ? (
            /* PHASE 3: TOP 10 PLAYER STATS (1-3 LARGER SPOTLIGHT + 4-10 COMPACT) */
            <motion.div
              key={`left-players-${leagueId}`}
              initial={{ opacity: 0, x: lang === 'ckb' ? 24 : -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: lang === 'ckb' ? -24 : 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-h-0 p-3 flex flex-col gap-2 overflow-hidden"
            >
              {topScorers.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 text-center px-4">
                  {lang === 'ckb'
                    ? 'ئاماری یاریزانان بۆ ئەم خولە بەردەست نییە'
                    : 'Player statistics unavailable for this league'}
                </div>
              ) : (
                <>
                  {/* TOP 3 ENLARGED PODIUM CARDS */}
                  <div className="flex flex-col gap-2 shrink-0">
                    {playersTop3.map((player, idx) => {
                      const rank = idx + 1;
                      const isFirst = rank === 1;
                      return (
                        <motion.div
                          key={`${player.playerId}-${idx}`}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.24, delay: idx * 0.05 }}
                          className="rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-3 transition-colors"
                          style={{
                            borderColor: isFirst ? theme.primary : theme.borderAccent,
                            backgroundColor: isFirst
                              ? theme.surfaceTint
                              : 'rgba(148, 163, 184, 0.06)',
                          }}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span
                              className="w-7 h-7 rounded-full inline-flex items-center justify-center font-mono-tabular text-xs font-extrabold shrink-0"
                              style={{
                                backgroundColor: isFirst ? theme.primary : theme.surfaceTint,
                                color: isFirst
                                  ? getContrastTextColor(theme.primary)
                                  : theme.primary,
                                border: `1px solid ${theme.borderAccent}`,
                              }}
                            >
                              {rank}
                            </span>

                            <PlayerAvatar
                              src={player.playerPhoto}
                              name={player.playerName}
                              sizeClass={isFirst ? 'w-12 h-12' : 'w-11 h-11'}
                              borderColor={isFirst ? theme.primary : theme.borderAccent}
                            />

                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] xl:text-base font-extrabold text-slate-900 dark:text-white truncate leading-normal">
                                {player.playerName}
                              </div>
                              <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
                                <TeamLogo
                                  src={player.teamLogo}
                                  name={player.teamName}
                                  size="xs"
                                />
                                <span className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
                                  {player.teamName}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-center px-2 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 min-w-[44px]">
                              <div className="font-mono-tabular text-base font-extrabold text-emerald-700 dark:text-emerald-400 leading-none">
                                {player.goals}
                              </div>
                              <div className="text-[9px] font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">
                                {lang === 'ckb' ? 'گۆڵ' : 'G'}
                              </div>
                            </div>
                            <div className="text-center px-2 py-1 rounded-xl bg-sky-500/12 border border-sky-500/25 min-w-[40px]">
                              <div className="font-mono-tabular text-sm font-bold text-sky-700 dark:text-sky-400 leading-none">
                                {player.assists}
                              </div>
                              <div className="text-[9px] font-semibold text-sky-700 dark:text-sky-300 mt-0.5">
                                {lang === 'ckb' ? 'ئەسیست' : 'A'}
                              </div>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* RANKS 4–10 COMPACT ROWS */}
                  {playersRest.length > 0 && (
                    <div className="flex-1 min-h-0 grid grid-rows-7 gap-1">
                      {playersRest.map((player, idx) => {
                        const rank = idx + 4;
                        return (
                          <motion.div
                            key={`${player.playerId}-${rank}`}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.2, delay: 0.12 + idx * 0.02 }}
                            className="grid grid-cols-[26px_minmax(0,1fr)_40px_40px_38px] items-center gap-1.5 px-2.5 py-0.5 rounded-xl border border-slate-200/70 dark:border-slate-800/70 bg-slate-50/75 dark:bg-white/[0.02]"
                          >
                            <span className="w-5 h-5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 inline-flex items-center justify-center font-mono-tabular text-[10px] font-bold">
                              {rank}
                            </span>

                            <div className="flex items-center gap-2 min-w-0">
                              <PlayerAvatar
                                src={player.playerPhoto}
                                name={player.playerName}
                                sizeClass="w-7 h-7"
                                borderColor="rgba(148,163,184,0.35)"
                              />
                              <div className="min-w-0 flex-1 flex items-center gap-1.5">
                                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {player.playerName}
                                </span>
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate hidden xl:inline">
                                  · {player.teamName}
                                </span>
                              </div>
                            </div>

                            <span className="text-center font-mono-tabular text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                              {player.goals} {lang === 'ckb' ? 'گ' : 'G'}
                            </span>

                            <span className="text-center font-mono-tabular text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                              {player.assists} {lang === 'ckb' ? 'ئە' : 'A'}
                            </span>

                            <span className="text-center font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
                              {player.appearances} {lang === 'ckb' ? 'ی' : 'M'}
                            </span>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </motion.div>
          ) : (
            /* PHASE 4: BEST TEAM IN LEAGUE (LARGE CREST + LEAGUE STATS + FOUNDED YEAR + ACHIEVEMENTS) */
            <motion.div
              key={`left-best-team-${leagueId}`}
              initial={{ opacity: 0, x: lang === 'ckb' ? 24 : -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: lang === 'ckb' ? -24 : 24 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-h-0 p-3.5 flex flex-col justify-between gap-3 overflow-y-auto broadcast-scroll"
            >
              {!bestTeam ? (
                <div className="flex-1 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ckb'
                    ? 'داتای باشترین تیم بەردەست نییە'
                    : 'Best team details unavailable'}
                </div>
              ) : (
                <>
                  {/* Top Spotlight: Large Team Logo & Name */}
                  <div
                    className="rounded-2xl border p-4 flex items-center justify-between gap-3 shrink-0"
                    style={{
                      borderColor: theme.borderAccent,
                      backgroundColor: theme.surfaceTint,
                    }}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className="w-16 h-16 xl:w-20 xl:h-20 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border-2 ring-2 ring-slate-900/10 dark:ring-white/30 p-2 flex items-center justify-center shrink-0 shadow-md"
                        style={{ borderColor: theme.primary }}
                      >
                        <img
                          src={bestTeam.teamLogo}
                          alt={bestTeam.teamName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain drop-shadow-[0_1px_2px_rgba(15,23,42,0.45)]"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-lg xl:text-xl font-extrabold text-slate-900 dark:text-white truncate leading-normal">
                          {bestTeam.teamName}
                        </div>
                        <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300 mt-0.5">
                          {lang === 'ckb'
                            ? `${bestTeam.win} بردنەوە · ${bestTeam.draw} یەکسان · ${bestTeam.loss} دۆڕان`
                            : `${bestTeam.win}W · ${bestTeam.draw}D · ${bestTeam.loss}L`}
                        </div>
                        {bestTeam.foundedYear && (
                          <div
                            className="inline-flex items-center gap-1 text-xs font-bold mt-1"
                            style={{ color: theme.primary }}
                          >
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {lang === 'ckb'
                                ? `ساڵی دامەزراندن: ${bestTeam.foundedYear}`
                                : `Founded: ${bestTeam.foundedYear}`}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-center px-3 py-2 rounded-2xl bg-white/85 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-700/70 shrink-0">
                      <div
                        className="font-display text-2xl xl:text-3xl font-extrabold tabular-nums leading-none"
                        style={{ color: theme.primary }}
                      >
                        {bestTeam.points}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mt-1">
                        {lang === 'ckb' ? 'خاڵ' : 'PTS'}
                      </div>
                    </div>
                  </div>

                  {/* Middle: League Performance Stats */}
                  <div className="grid grid-cols-3 gap-2 shrink-0">
                    {[
                      {
                        value: `${bestTeam.winRate}%`,
                        label: lang === 'ckb' ? 'ڕێژەی بردنەوە' : 'Win Rate',
                        color: 'text-emerald-600 dark:text-emerald-400',
                      },
                      {
                        value: String(bestTeam.goalsFor),
                        label: lang === 'ckb' ? 'گۆڵی تۆمارکراو' : 'Goals For',
                        color: 'text-slate-900 dark:text-white',
                      },
                      {
                        value: String(bestTeam.goalsAgainst),
                        label: lang === 'ckb' ? 'گۆڵی لێکراو' : 'Conceded',
                        color: 'text-slate-700 dark:text-slate-200',
                      },
                      {
                        value: bestTeam.goalsPerMatch,
                        label: lang === 'ckb' ? 'تێکڕای گۆڵ' : 'Goals/Match',
                        color: 'text-sky-600 dark:text-sky-400',
                      },
                      {
                        value:
                          bestTeam.goalDiff > 0
                            ? `+${bestTeam.goalDiff}`
                            : String(bestTeam.goalDiff),
                        label: lang === 'ckb' ? 'جیاوازی گۆڵ' : 'Goal Diff',
                        color: 'text-emerald-600 dark:text-emerald-300',
                      },
                      {
                        value: String(bestTeam.played),
                        label: lang === 'ckb' ? 'یاری کراو' : 'Matches Played',
                        color: 'text-amber-600 dark:text-amber-300',
                      },
                    ].map((cell) => (
                      <div
                        key={cell.label}
                        className="rounded-xl bg-slate-50/90 dark:bg-[#090E18] border border-slate-200/80 dark:border-slate-800/80 px-2.5 py-2 flex flex-col items-center justify-center text-center"
                      >
                        <div className={`font-mono-tabular text-base font-extrabold ${cell.color}`}>
                          {cell.value}
                        </div>
                        <div className="text-[10.5px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                          {cell.label}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Bottom: Club History, Stadium, Manager & Achievements */}
                  <div className="flex-1 min-h-0 rounded-2xl border border-slate-200/85 dark:border-slate-800/85 bg-slate-50/75 dark:bg-[#090E18]/90 p-3 flex flex-col gap-2 overflow-y-auto broadcast-scroll">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white border-b border-slate-200/80 dark:border-slate-800/80 pb-1.5">
                      <Shield className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
                      <span>
                        {lang === 'ckb'
                          ? 'دەستکەوت و زانیاری مێژوویی یانەکە'
                          : 'Club Heritage & Achievements'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {lang === 'ckb' ? 'ساڵی دامەزراندن' : 'Founded'}
                        </div>
                        <div className="font-mono-tabular font-bold text-slate-900 dark:text-white mt-0.5">
                          {bestTeam.foundedYear || '—'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 px-2.5 py-1.5">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          {lang === 'ckb' ? 'یاریگای سەرەکی' : 'Home Stadium'}
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                          {bestTeam.stadium
                            ? bestTeam.stadiumCapacity
                              ? `${bestTeam.stadium} (${bestTeam.stadiumCapacity})`
                              : bestTeam.stadium
                            : '—'}
                        </div>
                      </div>
                    </div>

                    {bestTeam.manager && (
                      <div className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1.5 px-1">
                        <Landmark className="w-3.5 h-3.5 shrink-0" style={{ color: theme.primary }} />
                        <span className="font-semibold">
                          {lang === 'ckb' ? 'ڕاهێنەر:' : 'Manager:'}
                        </span>
                        <span>{bestTeam.manager}</span>
                      </div>
                    )}

                    {bestTeam.achievements && bestTeam.achievements.length > 0 ? (
                      <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                        {bestTeam.achievements.slice(0, 6).map((item, i) => {
                          const parts = item.split('|');
                          if (parts.length === 4) {
                            const [kind, count, labelEn, labelKu] = parts;
                            const TrophyIcon =
                              kind === 'crown'
                                ? Crown
                                : kind === 'award'
                                  ? Award
                                  : kind === 'globe'
                                    ? Globe
                                    : kind === 'star'
                                      ? Star
                                      : Trophy;
                            const iconColor =
                              kind === 'crown'
                                ? 'text-amber-500'
                                : kind === 'globe'
                                  ? 'text-sky-500'
                                  : kind === 'award'
                                    ? 'text-emerald-500'
                                    : kind === 'star'
                                      ? 'text-violet-500'
                                      : 'text-amber-500';
                            return (
                              <div
                                key={i}
                                className="flex items-center gap-2 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-slate-200/85 dark:border-slate-700/75 px-2.5 py-1.5 min-w-0"
                              >
                                <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 flex items-center justify-center shrink-0">
                                  <TrophyIcon className={`w-4 h-4 ${iconColor}`} />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-baseline gap-1">
                                    <span
                                      dir="ltr"
                                      className="font-display text-sm xl:text-base font-extrabold tabular-nums text-slate-900 dark:text-white leading-none"
                                    >
                                      {count}×
                                    </span>
                                  </div>
                                  <div className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 truncate leading-tight mt-0.5">
                                    {lang === 'ckb' ? labelKu : labelEn}
                                  </div>
                                </div>
                              </div>
                            );
                          }
                          return (
                            <div
                              key={i}
                              className="col-span-2 flex items-center gap-2 rounded-xl bg-white/85 dark:bg-slate-900/75 border border-slate-200/70 dark:border-slate-800/75 px-2.5 py-1.5 text-[11px] text-slate-700 dark:text-slate-300 min-w-0"
                            >
                              <Trophy className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                              <span className="truncate">{item}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed px-1">
                        {lang === 'ckb'
                          ? `${bestTeam.teamName} لە پلەی #${bestTeam.rank} ـی خولەکەدایە بە کۆکردنەوەی ${bestTeam.points} خاڵ و ڕێژەی بردنەوەی ${bestTeam.winRate}%.`
                          : `${bestTeam.teamName} currently leads the competition at #${bestTeam.rank} with ${bestTeam.points} points and a ${bestTeam.winRate}% win rate.`}
                      </div>
                    )}
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
