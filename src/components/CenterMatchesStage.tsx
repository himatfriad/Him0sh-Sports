import { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, MapPin } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { LeagueTheme, MatchItem } from '../types/football.ts';
import { getContrastTextColor } from '../utils/contrast.ts';
import { TeamLogo } from './TeamLogo.tsx';

interface CenterMatchesStageProps {
  upcomingMatches: MatchItem[];
  recentMatches: MatchItem[];
  liveMatches: MatchItem[];
  loading: boolean;
  lang: 'ckb' | 'en';
  theme: LeagueTheme;
  secondsLeft: number;
  rotationSeconds: number;
  leagueId: number;
  isMobile?: boolean;
}

type RightStageMode = 'upcoming' | 'completed';

const KURDISH_WEEKDAYS = [
  'یەکشەممە',
  'دووشەممە',
  'سێشەممە',
  'چوارشەممە',
  'پێنج شەممە',
  'هەینی',
  'شەممە',
];

function formatMatchDateTime(dateIso: string, lang: 'ckb' | 'en') {
  try {
    const d = new Date(dateIso);
    if (Number.isNaN(d.getTime())) {
      return { dayName: '', timeStr: '--:--', numericDateStr: '' };
    }
    const timeStr = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(d);
    const dayName =
      lang === 'ckb'
        ? KURDISH_WEEKDAYS[d.getDay()] || ''
        : new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const numericDateStr = `${dd}-${mm}-${yyyy}`;
    return { dayName, timeStr, numericDateStr };
  } catch {
    return { dayName: '', timeStr: '--:--', numericDateStr: '' };
  }
}

export function CenterMatchesStage({
  upcomingMatches,
  recentMatches,
  liveMatches,
  loading,
  lang,
  theme,
  secondsLeft,
  rotationSeconds,
  leagueId,
  isMobile = false,
}: CenterMatchesStageProps) {
  const [manualStageMode, setManualStageMode] = useState<RightStageMode | null>(null);
  const [manualUpcomingPage, setManualUpcomingPage] = useState<number | null>(null);
  const [manualRecentPage, setManualRecentPage] = useState<number | null>(null);

  useEffect(() => {
    setManualStageMode(null);
    setManualUpcomingPage(null);
    setManualRecentPage(null);
  }, [leagueId]);

  const combinedScheduleMatches = useMemo(() => {
    const seen = new Set<number>();
    const merged: MatchItem[] = [];
    for (const m of liveMatches) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        merged.push({ ...m, isLive: true });
      }
    }
    for (const m of upcomingMatches) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        merged.push(m);
      }
    }
    return merged;
  }, [liveMatches, upcomingMatches]);

  const elapsed = Math.max(0, rotationSeconds - secondsLeft);
  const halfCycle = Math.max(1, rotationSeconds / 2);
  const batchSize = 3;

  // 0-30s: Live + Upcoming matches | 30-60s: Completed matches
  const autoStageMode: RightStageMode = elapsed < halfCycle ? 'upcoming' : 'completed';
  const activeMode = manualStageMode ?? autoStageMode;

  const upcomingTotalPages = Math.max(
    1,
    Math.ceil(combinedScheduleMatches.length / batchSize)
  );
  const upcomingStepSeconds = Math.max(4, Math.floor(halfCycle / upcomingTotalPages));
  const upcomingPage =
    manualUpcomingPage !== null
      ? manualUpcomingPage % upcomingTotalPages
      : Math.floor((elapsed % halfCycle) / upcomingStepSeconds) % upcomingTotalPages;
  const visibleUpcoming = combinedScheduleMatches.slice(
    upcomingPage * batchSize,
    (upcomingPage + 1) * batchSize
  );

  const recentTotalPages = Math.max(1, Math.ceil(recentMatches.length / batchSize));
  const recentStepSeconds = Math.max(4, Math.floor(halfCycle / recentTotalPages));
  const recentElapsed = Math.max(0, elapsed - (manualStageMode ? 0 : halfCycle));
  const recentPage =
    manualRecentPage !== null
      ? manualRecentPage % recentTotalPages
      : Math.floor(recentElapsed / recentStepSeconds) % recentTotalPages;
  const visibleRecent = recentMatches.slice(
    recentPage * batchSize,
    (recentPage + 1) * batchSize
  );

  const noStadiumLabel = lang === 'ckb' ? 'یاریگای سەرەکی' : 'Main Stadium';
  const liveCount = liveMatches.length;

  // MOBILE LAYOUT: stacked vertical flow with both Live+Upcoming & Completed sections visible
  if (isMobile) {
    return (
      <div dir={lang === 'ckb' ? 'rtl' : 'ltr'} className="flex flex-col gap-3 w-full">
        {/* Live & Upcoming */}
        <section
          className="flex flex-col bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm"
          style={{
            borderColor: liveCount > 0 ? 'rgba(239, 68, 68, 0.45)' : theme.borderAccent,
          }}
        >
          <div
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80"
            style={{ backgroundColor: theme.surfaceTint }}
          >
            <div className="flex items-center gap-2 min-w-0">
              {liveCount > 0 ? (
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.9)] shrink-0" />
              ) : (
                <Calendar className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
              )}
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {lang === 'ckb' ? 'یاریەکانی ئەمڕۆ و هەفتەی داهاتوو' : 'Today & Upcoming Matches'}
              </h2>
            </div>
            {upcomingTotalPages > 1 && (
              <div className="flex items-center gap-1 shrink-0">
                {Array.from({ length: upcomingTotalPages }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setManualUpcomingPage(idx)}
                    className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded border ${
                      upcomingPage === idx
                        ? 'font-bold text-slate-900 dark:text-white'
                        : 'text-slate-500 border-transparent'
                    }`}
                    style={
                      upcomingPage === idx
                        ? { backgroundColor: theme.surfaceTint, borderColor: theme.primary }
                        : undefined
                    }
                  >
                    {idx + 1}/{upcomingTotalPages}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="p-2.5 space-y-2">
            {visibleUpcoming.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                {lang === 'ckb'
                  ? 'هیچ یارییەکی ئەمڕۆ یان داهاتوو نییە'
                  : 'No live or upcoming matches scheduled'}
              </div>
            ) : (
              visibleUpcoming.map((match) => {
                const { dayName, timeStr, numericDateStr } = formatMatchDateTime(match.date, lang);
                const isLiveMatch = Boolean(match.isLive);
                return (
                  <div
                    key={match.id}
                    dir="ltr"
                    className={`rounded-2xl border p-2.5 flex items-center justify-between gap-2 ${
                      isLiveMatch
                        ? 'border-red-500/45 bg-red-500/[0.04]'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-[#090E18]'
                    }`}
                  >
                    <div className="w-11 h-11 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border border-slate-400/80 dark:border-white/60 p-1.5 flex items-center justify-center shrink-0">
                      <TeamLogo src={match.homeTeam.logo} name={match.homeTeam.name} size="md" framed={false} />
                    </div>
                    <div className="flex-1 min-w-0 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white flex-wrap">
                        <span dir={lang === 'ckb' ? 'rtl' : 'ltr'} className="truncate max-w-[105px]">
                          {match.homeTeam.name}
                        </span>
                        {isLiveMatch ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 font-mono-tabular">
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                            <span>
                              {match.goals.home ?? 0} - {match.goals.away ?? 0}
                            </span>
                          </span>
                        ) : (
                          <span dir="ltr" className="font-mono-tabular" style={{ color: theme.primary }}>
                            {timeStr}
                          </span>
                        )}
                        <span dir={lang === 'ckb' ? 'rtl' : 'ltr'} className="truncate max-w-[105px]">
                          {match.awayTeam.name}
                        </span>
                      </div>
                      <div
                        dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                        className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5"
                      >
                        {isLiveMatch
                          ? `${lang === 'ckb' ? 'ڕاستەوخۆ' : 'LIVE'} ${match.elapsed ?? ''}' · `
                          : ''}
                        <span dir="ltr" className="font-mono-tabular">
                          {numericDateStr}
                        </span>{' '}
                        · {dayName}
                      </div>
                      <div
                        dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                        className="text-[10px] text-slate-400 truncate mt-0.5"
                      >
                        {match.venue || noStadiumLabel}
                      </div>
                    </div>
                    <div className="w-11 h-11 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border border-slate-400/80 dark:border-white/60 p-1.5 flex items-center justify-center shrink-0">
                      <TeamLogo src={match.awayTeam.logo} name={match.awayTeam.name} size="md" framed={false} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Completed */}
        <section
          className="flex flex-col bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm"
          style={{ borderColor: theme.borderAccent }}
        >
          <div
            className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800/80"
            style={{ backgroundColor: theme.surfaceTint }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {lang === 'ckb' ? 'یارییە تەواوبووەکانی ئەم هەفتەیە و ڕابردوو' : 'Completed Matches'}
              </h2>
            </div>
          </div>
          <div className="p-2.5 space-y-2">
            {visibleRecent.map((match) => {
              const { dayName, numericDateStr } = formatMatchDateTime(match.date, lang);
              return (
                <div
                  key={match.id}
                  dir="ltr"
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-[#090E18] p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="w-11 h-11 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border border-slate-400/80 dark:border-white/60 p-1.5 flex items-center justify-center shrink-0">
                    <TeamLogo src={match.homeTeam.logo} name={match.homeTeam.name} size="md" framed={false} />
                  </div>
                  <div className="flex-1 min-w-0 text-center">
                    <div className="flex items-center justify-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <span dir={lang === 'ckb' ? 'rtl' : 'ltr'} className="truncate max-w-[105px]">
                        {match.homeTeam.name}
                      </span>
                      <span dir="ltr" className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-800 font-mono-tabular">
                        {match.goals.home ?? 0} - {match.goals.away ?? 0}
                      </span>
                      <span dir={lang === 'ckb' ? 'rtl' : 'ltr'} className="truncate max-w-[105px]">
                        {match.awayTeam.name}
                      </span>
                    </div>
                    <div
                      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                      className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5"
                    >
                      <span dir="ltr" className="font-mono-tabular">
                        {numericDateStr}
                      </span>{' '}
                      · {dayName}
                    </div>
                  </div>
                  <div className="w-11 h-11 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border border-slate-400/80 dark:border-white/60 p-1.5 flex items-center justify-center shrink-0">
                    <TeamLogo src={match.awayTeam.logo} name={match.awayTeam.name} size="md" framed={false} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // DESKTOP & 16:9 WIREFRAME LAYOUT:
  // Large circular team crests on left & right, match teams + time/score + date + weekday + stadium centered between them
  // Rotates every 30s (halfCycle) between "یاریەکانی ئەمڕۆ و هەفتەی داهاتوو" and "یارییە تەواوبووەکانی ئەم هەفتەیە و ڕابردوو"
  const isCompletedMode = activeMode === 'completed';
  const activeMatches = isCompletedMode ? visibleRecent : visibleUpcoming;
  const totalPages = isCompletedMode ? recentTotalPages : upcomingTotalPages;
  const currentPage = isCompletedMode ? recentPage : upcomingPage;

  return (
    <section
      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
      className="flex flex-col flex-1 min-h-0 overflow-hidden"
    >
      {/* Stage Title Bar (Animated swap at 30s) */}
      <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-3 shrink-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={`stage-hdr-${activeMode}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center gap-2.5 min-w-0"
          >
            {isCompletedMode ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
            ) : liveCount > 0 ? (
              <span
                className="w-3 h-3 rounded-full bg-red-500 animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.95)] shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Calendar className="w-6 h-6 shrink-0" style={{ color: theme.primary }} />
            )}

            <h2 className="text-xl xl:text-2xl font-extrabold text-slate-900 dark:text-white truncate leading-normal">
              {isCompletedMode
                ? lang === 'ckb'
                  ? 'یارییە تەواوبووەکانی ئەم هەفتەیە و ڕابردوو'
                  : 'Completed Matches · This & Last Week'
                : lang === 'ckb'
                  ? 'یاریەکانی ئەمڕۆ و هەفتەی داهاتوو'
                  : 'Today & Upcoming Week Matches'}
            </h2>

            {!isCompletedMode && liveCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-red-600 dark:text-red-400 shrink-0">
                <span aria-hidden="true">·</span>
                <span>
                  {lang === 'ckb' ? `ڕاستەوخۆ (${liveCount})` : `LIVE (${liveCount})`}
                </span>
              </span>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Controls: Page Selector + Mode Switch */}
        <div className="flex items-center gap-2 shrink-0">
          {totalPages > 1 && (
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() =>
                    isCompletedMode ? setManualRecentPage(idx) : setManualUpcomingPage(idx)
                  }
                  className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded-md border transition-colors ${
                    currentPage === idx
                      ? 'text-slate-900 dark:text-white font-bold'
                      : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                  style={
                    currentPage === idx
                      ? { backgroundColor: theme.surfaceTint, borderColor: theme.primary }
                      : undefined
                  }
                >
                  {idx + 1}/{totalPages}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1 bg-slate-100/80 dark:bg-slate-900/75 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setManualStageMode('upcoming')}
              className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-md transition-colors ${
                !isCompletedMode
                  ? 'shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              style={
                !isCompletedMode
                  ? {
                      backgroundColor: theme.primary,
                      color: getContrastTextColor(theme.primary),
                    }
                  : undefined
              }
            >
              {lang === 'ckb' ? 'ئەمڕۆ و داهاتوو' : 'Upcoming'}
            </button>
            <button
              type="button"
              onClick={() => setManualStageMode('completed')}
              className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-md transition-colors ${
                isCompletedMode
                  ? 'shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              style={
                isCompletedMode
                  ? {
                      backgroundColor: theme.primary,
                      color: getContrastTextColor(theme.primary),
                    }
                  : undefined
              }
            >
              {lang === 'ckb' ? 'تەواوبووەکان' : 'Finished'}
            </button>
          </div>
        </div>
      </div>

      {/* Main 3 Large Match Rows matching Wireframe Circles */}
      <div className="flex-1 min-h-0 px-5 py-3.5 flex flex-col justify-center overflow-hidden">
        {loading && activeMatches.length === 0 ? (
          <div className="flex-1 grid grid-rows-3 gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl bg-slate-200/75 dark:bg-slate-800/45 animate-pulse"
              />
            ))}
          </div>
        ) : activeMatches.length === 0 ? (
          <motion.div
            key={`empty-${activeMode}-${leagueId}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex-1 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400"
          >
            {isCompletedMode
              ? lang === 'ckb'
                ? 'هیچ یارییەکی تەواوبوو لەم هەفتەیەدا نییە'
                : 'No completed matches found for this period'
              : lang === 'ckb'
                ? 'هیچ یارییەکی ئەمڕۆ یان داهاتوو تۆمار نەکراوە'
                : 'No today or upcoming matches scheduled'}
          </motion.div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeMode}-${leagueId}-${currentPage}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 min-h-0 grid grid-rows-3 gap-3"
            >
              {activeMatches.map((match, idx) => {
                const { dayName, timeStr, numericDateStr } = formatMatchDateTime(match.date, lang);
                const venueText = match.venue || noStadiumLabel;
                const isLiveMatch = !isCompletedMode && Boolean(match.isLive);

                return (
                  <motion.div
                    key={match.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{
                      duration: 0.26,
                      delay: idx * 0.05,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    dir="ltr"
                    className={`rounded-2xl border px-4 xl:px-6 py-2.5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 xl:gap-5 transition-colors ${
                      isLiveMatch
                        ? 'border-red-500/55 bg-red-500/[0.045] dark:bg-red-500/[0.08]'
                        : 'border-slate-200/90 dark:border-slate-800/85 bg-white/85 dark:bg-[#0D1422]/85'
                    }`}
                  >
                    {/* LEFT HOME TEAM: LARGE CIRCULAR CREST + LARGE HOME TEAM NAME */}
                    <div className="flex items-center gap-3.5 xl:gap-5 min-w-0">
                      <div
                        className="w-20 h-20 xl:w-24 xl:h-24 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border-2 ring-2 ring-slate-900/10 dark:ring-white/30 p-3 flex items-center justify-center shrink-0 shadow-md"
                        style={{
                          borderColor: isLiveMatch
                            ? 'rgba(239, 68, 68, 0.75)'
                            : theme.primary,
                        }}
                      >
                        <img
                          src={match.homeTeam.logo}
                          alt={match.homeTeam.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain select-none drop-shadow-[0_1px_2px_rgba(15,23,42,0.45)]"
                        />
                      </div>

                      <span
                        dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                        className={`text-xl xl:text-2xl 2xl:text-[26px] font-extrabold leading-tight line-clamp-2 text-left py-0.5 min-w-0 flex-1 ${
                          isCompletedMode && match.homeTeam.winner
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {match.homeTeam.name}
                      </span>
                    </div>

                    {/* CENTER DETAILS: SCORE / TIME + DATE + WEEKDAY + STADIUM */}
                    <div
                      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                      className="shrink-0 flex flex-col items-center justify-center text-center gap-1.5 px-2 xl:px-4"
                    >
                      {isLiveMatch ? (
                        <div
                          dir="ltr"
                          className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-red-500/15 border border-red-500/55 shrink-0"
                        >
                          <span
                            className="w-3 h-3 rounded-full bg-red-500 animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.95)] shrink-0"
                            title={lang === 'ckb' ? 'ئێستا ڕاستەوخۆ' : 'Live now'}
                          />
                          <span className="font-display text-2xl xl:text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white leading-none">
                            {match.goals.home ?? 0} - {match.goals.away ?? 0}
                          </span>
                          <span className="font-mono-tabular text-xs xl:text-sm font-extrabold text-red-600 dark:text-red-300">
                            {match.elapsed !== null ? `${match.elapsed}'` : match.statusShort}
                          </span>
                        </div>
                      ) : isCompletedMode ? (
                        <div
                          dir="ltr"
                          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/95 border border-slate-300 dark:border-slate-600 shrink-0 shadow-xs"
                        >
                          <span className="font-display text-2xl xl:text-3xl font-extrabold tabular-nums text-slate-900 dark:text-white leading-none">
                            {match.goals.home ?? 0} - {match.goals.away ?? 0}
                          </span>
                        </div>
                      ) : (
                        <div
                          dir="ltr"
                          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border shrink-0"
                          style={{
                            backgroundColor: theme.surfaceTint,
                            borderColor: theme.borderAccent,
                          }}
                        >
                          <Clock className="w-4 h-4 xl:w-5 xl:h-5 shrink-0" style={{ color: theme.primary }} />
                          <span
                            className="font-mono-tabular text-lg xl:text-xl font-extrabold whitespace-nowrap leading-none"
                            style={{ color: theme.primary }}
                          >
                            {timeStr}
                          </span>
                        </div>
                      )}

                      {/* Numeric Date + Weekday */}
                      <div className="flex items-center justify-center gap-2 text-xs xl:text-sm font-bold text-slate-700 dark:text-slate-300 flex-wrap">
                        {isLiveMatch && (
                          <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400">
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                            <span>{lang === 'ckb' ? 'ڕاستەوخۆ' : 'LIVE'}</span>
                            <span aria-hidden="true">·</span>
                          </span>
                        )}
                        {isCompletedMode && (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {lang === 'ckb' ? 'تەواوبوو' : 'FT'}
                            <span aria-hidden="true" className="mx-1 text-slate-400">
                              ·
                            </span>
                          </span>
                        )}
                        <span dir="ltr" className="font-mono-tabular">
                          {numericDateStr}
                        </span>
                        <span style={{ color: theme.primary }}>{dayName}</span>
                      </div>

                      {/* Stadium / Venue */}
                      <div className="inline-flex items-center justify-center gap-1 text-xs text-slate-500 dark:text-slate-400 max-w-[230px] truncate">
                        <MapPin
                          className="w-3.5 h-3.5 shrink-0"
                          style={{ color: isLiveMatch ? '#EF4444' : theme.primary }}
                        />
                        <span className="truncate">{venueText}</span>
                      </div>
                    </div>

                    {/* RIGHT AWAY TEAM: LARGE AWAY TEAM NAME + LARGE CIRCULAR CREST */}
                    <div className="flex items-center justify-end gap-3.5 xl:gap-5 min-w-0">
                      <span
                        dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                        className={`text-xl xl:text-2xl 2xl:text-[26px] font-extrabold leading-tight line-clamp-2 text-right py-0.5 min-w-0 flex-1 ${
                          isCompletedMode && match.awayTeam.winner
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {match.awayTeam.name}
                      </span>

                      <div
                        className="w-20 h-20 xl:w-24 xl:h-24 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border-2 ring-2 ring-slate-900/10 dark:ring-white/30 p-3 flex items-center justify-center shrink-0 shadow-md"
                        style={{
                          borderColor: isLiveMatch
                            ? 'rgba(239, 68, 68, 0.75)'
                            : theme.primary,
                        }}
                      >
                        <img
                          src={match.awayTeam.logo}
                          alt={match.awayTeam.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain select-none drop-shadow-[0_1px_2px_rgba(15,23,42,0.45)]"
                        />
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        )}
      </div>
    </section>
  );
}
