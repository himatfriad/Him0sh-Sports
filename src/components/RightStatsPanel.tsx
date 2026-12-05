import { useEffect, useState } from 'react';
import { Award, Crown, User } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { BestTeamStats, LeagueTheme, PlayerStatItem } from '../types/football.ts';
import { getContrastTextColor } from '../utils/contrast.ts';
import { TeamLogo } from './TeamLogo.tsx';

interface RightStatsPanelProps {
  topScorers: PlayerStatItem[];
  bestTeam: BestTeamStats | null;
  loading: boolean;
  lang: 'ckb' | 'en';
  theme: LeagueTheme;
  leagueId: number;
  isMobile?: boolean;
}

function PlayerPortrait({
  src,
  name,
  rank,
  theme,
}: {
  src?: string;
  name: string;
  rank: number;
  theme: LeagueTheme;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <div
      className="relative w-8 h-8 xl:w-9 xl:h-9 rounded-xl overflow-hidden border shrink-0 bg-slate-100 dark:bg-[#0A101C] flex items-center justify-center shadow-xs"
      style={{
        borderColor: rank === 1 ? theme.primary : theme.borderAccent,
      }}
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
        <User className="w-4 h-4 text-slate-400 dark:text-slate-500" />
      )}
    </div>
  );
}

function CardIcon({ color }: { color: 'yellow' | 'red' }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block w-2 h-2.5 rounded-[1.5px] shrink-0 ${
        color === 'yellow' ? 'bg-amber-400' : 'bg-rose-500'
      }`}
    />
  );
}

export function RightStatsPanel({
  topScorers,
  bestTeam,
  loading,
  lang,
  theme,
  leagueId,
  isMobile = false,
}: RightStatsPanelProps) {
  const players = topScorers.slice(0, 6);

  const getRankStyle = (rank: number) => {
    if (rank === 1) {
      return {
        backgroundColor: theme.primary,
        color: getContrastTextColor(theme.primary),
        borderColor: theme.primary,
      };
    }
    if (rank === 2 || rank === 3) {
      return {
        backgroundColor: theme.surfaceTint,
        color: theme.primary,
        borderColor: theme.borderAccent,
      };
    }
    return undefined;
  };

  const gridColsClass =
    'grid grid-cols-[minmax(0,1fr)_24px_26px_28px_24px_24px] items-center gap-0.5';

  return (
    <div
      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
      className={isMobile ? 'flex flex-col gap-2.5 w-full' : 'flex flex-col gap-2.5 h-full min-h-0'}
    >
      {/* TOP RIGHT: UNIFIED PLAYER STATS (6 EVEN ROWS, ZERO CLIPPING) */}
      <section
        className={`flex flex-col bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm dark:shadow-none transition-colors duration-500 ${
          isMobile ? 'min-h-[320px]' : 'flex-[1.3] min-h-0'
        }`}
        style={{ borderColor: theme.borderAccent }}
      >
        <div
          className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-500 shrink-0"
          style={{ backgroundColor: theme.surfaceTint }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-normal">
              {lang === 'ckb' ? 'ئاماری یاریزانان' : 'Player Stats'}
            </h2>
          </div>

          {players.length > 0 && (
            <span
              className="text-[11px] font-mono-tabular font-semibold px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shrink-0"
              style={{ color: theme.primary }}
            >
              TOP {players.length}
            </span>
          )}
        </div>

        {/* Column Header */}
        {players.length > 0 && (
          <div
            className={`${gridColsClass} px-2.5 py-1.5 bg-slate-50/80 dark:bg-[#0A101C]/85 border-b border-slate-200/80 dark:border-slate-800/85 text-[10px] font-semibold text-slate-600 dark:text-slate-400 shrink-0`}
          >
            <span className="text-start">{lang === 'ckb' ? 'یاریزان' : 'Player'}</span>
            <span title={lang === 'ckb' ? 'یاری' : 'Matches'} className="text-center">
              {lang === 'ckb' ? 'ی' : 'M'}
            </span>
            <span
              title={lang === 'ckb' ? 'گۆڵ' : 'Goals'}
              className="text-center text-emerald-700 dark:text-emerald-400"
            >
              {lang === 'ckb' ? 'گ' : 'G'}
            </span>
            <span
              title={lang === 'ckb' ? 'ئەسیست' : 'Assists'}
              className="text-center text-sky-700 dark:text-sky-400"
            >
              {lang === 'ckb' ? 'ئە' : 'A'}
            </span>
            <span
              title={lang === 'ckb' ? 'کارتی زەرد' : 'Yellow Cards'}
              className="inline-flex items-center justify-center"
            >
              <CardIcon color="yellow" />
            </span>
            <span
              title={lang === 'ckb' ? 'کارتی سۆر' : 'Red Cards'}
              className="inline-flex items-center justify-center"
            >
              <CardIcon color="red" />
            </span>
          </div>
        )}

        <div className="flex-1 min-h-0 px-2 py-1.5 overflow-y-auto broadcast-scroll overflow-x-hidden flex flex-col">
          {loading && players.length === 0 ? (
            <div className="flex-1 grid grid-rows-6 gap-1.5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-xl bg-slate-200/80 dark:bg-slate-800/45 animate-pulse"
                />
              ))}
            </div>
          ) : players.length === 0 ? (
            <motion.div
              key={`players-empty-${leagueId}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="h-full flex items-center justify-center text-center text-xs text-slate-500 dark:text-slate-400 px-3"
            >
              {lang === 'ckb'
                ? 'ئاماری یاریزانان بۆ ئەم خولە بەردەست نییە'
                : 'Player leader stats unavailable for this league'}
            </motion.div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`players-table-${leagueId}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className={
                  isMobile
                    ? 'flex flex-col gap-1.5'
                    : 'flex-1 min-h-0 grid grid-rows-6 gap-1.5'
                }
              >
                {players.map((player, idx) => {
                  const rank = idx + 1;
                  const rankStyle = getRankStyle(rank);
                  return (
                    <motion.div
                      key={`${player.playerId}-${idx}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: idx * 0.03,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`${gridColsClass} px-2 py-1 rounded-xl border border-slate-200/70 dark:border-slate-800/65 bg-slate-50/75 dark:bg-white/[0.025] hover:bg-slate-100/90 dark:hover:bg-white/[0.05] transition-colors ${
                        rank === 1 ? 'ring-1 ring-inset ring-slate-300/50 dark:ring-white/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-lg inline-flex items-center justify-center font-mono-tabular text-[10px] font-bold border shrink-0 ${
                            !rankStyle
                              ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700/70'
                              : ''
                          }`}
                          style={rankStyle}
                        >
                          {rank}
                        </span>

                        <PlayerPortrait
                          src={player.playerPhoto}
                          name={player.playerName}
                          rank={rank}
                          theme={theme}
                        />

                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] xl:text-[13px] font-bold text-slate-900 dark:text-white truncate leading-snug">
                            {player.playerName}
                          </div>
                          <div className="flex items-center gap-1 min-w-0">
                            <TeamLogo
                              src={player.teamLogo}
                              name={player.teamName}
                              size="xs"
                            />
                            <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate leading-snug">
                              {player.teamName}
                            </span>
                          </div>
                        </div>
                      </div>

                      <span className="text-center font-mono-tabular text-[11.5px] font-semibold text-slate-700 dark:text-slate-300">
                        {player.appearances}
                      </span>

                      <div className="text-center font-mono-tabular">
                        <span className="inline-flex items-center justify-center min-w-[22px] px-1 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 text-[12px] font-bold">
                          {player.goals}
                        </span>
                      </div>

                      <span className="text-center font-mono-tabular text-[11.5px] font-semibold text-sky-700 dark:text-sky-400">
                        {player.assists}
                      </span>

                      <span className="text-center font-mono-tabular text-[11.5px] font-semibold text-amber-600 dark:text-amber-300">
                        {player.yellowCards}
                      </span>

                      <span className="text-center font-mono-tabular text-[11.5px] font-semibold text-rose-600 dark:text-rose-400">
                        {player.redCards}
                      </span>
                    </motion.div>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </section>

      {/* BOTTOM RIGHT: BEST TEAM OF THE LEAGUE */}
      <section
        className={`flex flex-col bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm dark:shadow-none transition-colors duration-500 ${
          isMobile ? 'min-h-[215px]' : 'flex-[0.85] min-h-0'
        }`}
        style={{ borderColor: theme.borderAccent }}
      >
        <div
          className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-500 shrink-0"
          style={{ backgroundColor: theme.surfaceTint }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Crown className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-normal">
              {lang === 'ckb' ? 'باشترین تیمی خولەکە' : 'Best Team in League'}
            </h2>
          </div>
          {bestTeam && (
            <span
              className="text-xs font-mono-tabular font-bold shrink-0"
              style={{ color: theme.primary }}
            >
              #{bestTeam.rank}
            </span>
          )}
        </div>

        <div className="flex-1 min-h-0 p-2.5 flex flex-col justify-between overflow-hidden">
          {loading && !bestTeam ? (
            <div className="h-full rounded-xl bg-slate-200/80 dark:bg-slate-800/45 animate-pulse" />
          ) : !bestTeam ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 text-center">
              {lang === 'ckb'
                ? 'داتای باشترین تیم بەردەست نییە'
                : 'Top team statistics unavailable'}
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`best-${leagueId}-${bestTeam.teamId}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                className="h-full flex flex-col justify-between gap-2"
              >
                {/* Club Spotlight */}
                <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200/80 dark:border-slate-800/80">
                  <div className="flex items-center gap-3 min-w-0">
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    >
                      <TeamLogo src={bestTeam.teamLogo} name={bestTeam.teamName} size="lg" />
                    </motion.div>
                    <div className="min-w-0">
                      <div className="text-[15px] sm:text-base font-bold text-slate-900 dark:text-white truncate leading-normal">
                        {bestTeam.teamName}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono-tabular">
                        {lang === 'ckb'
                          ? `${bestTeam.win} ب · ${bestTeam.draw} یە · ${bestTeam.loss} د`
                          : `${bestTeam.win}W · ${bestTeam.draw}D · ${bestTeam.loss}L`}
                      </div>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div
                      className="font-display text-2xl font-bold tabular-nums leading-none"
                      style={{ color: theme.primary }}
                    >
                      {bestTeam.points}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {lang === 'ckb' ? 'خاڵ' : 'PTS'}
                    </div>
                  </div>
                </div>

                {/* 6-Cell Stat Grid */}
                <div className="flex-1 min-h-0 grid grid-cols-3 gap-1.5">
                  {[
                    {
                      value: `${bestTeam.winRate}%`,
                      label: lang === 'ckb' ? 'ڕێژەی بردنەوە' : 'Win Rate',
                      color: 'text-emerald-600 dark:text-emerald-400',
                    },
                    {
                      value: String(bestTeam.goalsFor),
                      label: lang === 'ckb' ? 'گۆڵی کردووە' : 'Goals For',
                      color: 'text-slate-900 dark:text-white',
                    },
                    {
                      value: String(bestTeam.goalsAgainst),
                      label: lang === 'ckb' ? 'گۆڵی لێکراوە' : 'Conceded',
                      color: 'text-slate-700 dark:text-slate-200',
                    },
                    {
                      value: bestTeam.goalsPerMatch,
                      label: lang === 'ckb' ? 'تێکڕای گۆڵ' : 'Goals/Match',
                      color: 'text-sky-600 dark:text-sky-400',
                    },
                    {
                      value: bestTeam.goalDiff > 0 ? `+${bestTeam.goalDiff}` : String(bestTeam.goalDiff),
                      label: lang === 'ckb' ? 'جیاوازی گۆڵ' : 'Goal Diff',
                      color: 'text-emerald-600 dark:text-emerald-300',
                    },
                    {
                      value:
                        bestTeam.cleanSheets !== null && bestTeam.cleanSheets !== undefined
                          ? String(bestTeam.cleanSheets)
                          : String(bestTeam.played),
                      label:
                        bestTeam.cleanSheets !== null && bestTeam.cleanSheets !== undefined
                          ? lang === 'ckb'
                            ? 'کلین شیت'
                            : 'Clean Sheets'
                          : lang === 'ckb'
                            ? 'یاری کراو'
                            : 'Played',
                      color: 'text-amber-600 dark:text-amber-300',
                    },
                  ].map((cell, idx) => (
                    <motion.div
                      key={cell.label}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.22, delay: idx * 0.03 }}
                      className="rounded-xl bg-slate-50/85 dark:bg-[#090E18] border border-slate-200/80 dark:border-slate-800/75 px-2 py-1.5 flex flex-col items-center justify-center text-center"
                    >
                      <div className={`font-mono-tabular text-sm font-bold ${cell.color}`}>
                        {cell.value}
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400 mt-0.5 leading-tight">
                        {cell.label}
                      </div>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </section>
    </div>
  );
}
