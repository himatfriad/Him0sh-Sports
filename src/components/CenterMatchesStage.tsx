import { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Clock, MapPin } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { LeagueTheme, MatchItem } from '../types/football.ts';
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

const KURDISH_MONTHS = [
  'کانوونی 2',
  'شوبات',
  'ئازار',
  'نیسان',
  'ئایار',
  'حوزەیران',
  'تەمموز',
  'ئاب',
  'ئەیلوول',
  'تشرینی 1',
  'تشرینی 2',
  'کانوونی 1',
];

const KURDISH_WEEKDAYS = [
  'یەکشەممە',
  'دووشەممە',
  'سێشەممە',
  'چوارشەممە',
  'پێنجشەممە',
  'هەینی',
  'شەممە',
];

function formatMatchDateTime(dateIso: string, lang: 'ckb' | 'en') {
  try {
    const d = new Date(dateIso);
    if (Number.isNaN(d.getTime())) {
      return { dayName: '', timeStr: '--:--', fullDateStr: '' };
    }
    const timeStr = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d);
    const dayName =
      lang === 'ckb'
        ? KURDISH_WEEKDAYS[d.getDay()] || ''
        : new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d);
    const fullDateStr =
      lang === 'ckb'
        ? `${d.getDate()} ${KURDISH_MONTHS[d.getMonth()] || ''} ${d.getFullYear()}`
        : new Intl.DateTimeFormat('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }).format(d);
    return { dayName, timeStr, fullDateStr };
  } catch {
    return { dayName: '', timeStr: '--:--', fullDateStr: '' };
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
  const [manualSchedulePage, setManualSchedulePage] = useState<number | null>(null);
  const [manualRecentPage, setManualRecentPage] = useState<number | null>(null);

  useEffect(() => {
    setManualSchedulePage(null);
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
  const batchSize = 3;

  const scheduleTotalPages = Math.max(
    1,
    Math.ceil(combinedScheduleMatches.length / batchSize)
  );
  const scheduleStepSeconds = Math.max(4, Math.floor(rotationSeconds / scheduleTotalPages));
  const schedulePage =
    manualSchedulePage !== null
      ? manualSchedulePage % scheduleTotalPages
      : Math.floor(elapsed / scheduleStepSeconds) % scheduleTotalPages;
  const visibleSchedule = combinedScheduleMatches.slice(
    schedulePage * batchSize,
    (schedulePage + 1) * batchSize
  );

  const recentTotalPages = Math.max(1, Math.ceil(recentMatches.length / batchSize));
  const recentStepSeconds = Math.max(8, Math.floor(rotationSeconds / recentTotalPages));
  const recentPage =
    manualRecentPage !== null
      ? manualRecentPage % recentTotalPages
      : Math.floor(elapsed / recentStepSeconds) % recentTotalPages;
  const visibleRecent = recentMatches.slice(
    recentPage * batchSize,
    (recentPage + 1) * batchSize
  );

  const noStadiumLabel = lang === 'ckb' ? 'یاریگای سەرەکی' : 'Main Stadium';
  const liveCount = liveMatches.length;

  return (
    <div
      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
      className={isMobile ? 'flex flex-col gap-2.5 w-full' : 'flex flex-col gap-2.5 h-full min-h-0'}
    >
      {/* 1. CURRENT & UPCOMING MATCHES (Merged Live + Upcoming with glowing red lamp on live matches) */}
      <section
        className={`flex flex-col bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm dark:shadow-none transition-colors duration-500 ${
          isMobile ? 'min-h-[290px]' : 'flex-1 min-h-0'
        }`}
        style={{
          borderColor: liveCount > 0 ? 'rgba(239, 68, 68, 0.45)' : theme.borderAccent,
        }}
      >
        <div
          className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-500 shrink-0"
          style={{
            backgroundColor: liveCount > 0 ? 'rgba(239, 68, 68, 0.07)' : theme.surfaceTint,
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {liveCount > 0 ? (
              <span
                className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.9)] shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Calendar className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
            )}
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-normal">
              {lang === 'ckb' ? 'یاریی ئێستاو داهاتوو' : 'Live & Upcoming Matches'}
            </h2>
            {liveCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-600 dark:text-red-400 shrink-0 whitespace-nowrap">
                <span aria-hidden="true">·</span>
                <span>
                  {lang === 'ckb' ? `ڕاستەوخۆ (${liveCount})` : `LIVE (${liveCount})`}
                </span>
              </span>
            )}
          </div>

          {scheduleTotalPages > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              {Array.from({ length: scheduleTotalPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setManualSchedulePage(idx)}
                  className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded-md border transition-colors ${
                    schedulePage === idx
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                  style={
                    schedulePage === idx
                      ? { backgroundColor: theme.surfaceTint, borderColor: theme.primary }
                      : undefined
                  }
                >
                  {idx + 1}/{scheduleTotalPages}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 p-2.5 overflow-y-auto broadcast-scroll flex flex-col">
          {loading && visibleSchedule.length === 0 ? (
            <div className="flex-1 grid grid-rows-3 gap-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="rounded-xl bg-slate-200/80 dark:bg-slate-800/45 animate-pulse" />
              ))}
            </div>
          ) : visibleSchedule.length === 0 ? (
            <motion.div
              key={`schedule-empty-${leagueId}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400"
            >
              {lang === 'ckb'
                ? 'هیچ یارییەکی ئێستا یان داهاتوو لەم کاتەدا تۆمار نەکراوە'
                : 'No live or upcoming matches scheduled right now'}
            </motion.div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`schedule-${leagueId}-${schedulePage}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="flex-1 min-h-0 flex flex-col gap-2"
              >
                {visibleSchedule.map((match, idx) => {
                  const { dayName, timeStr, fullDateStr } = formatMatchDateTime(match.date, lang);
                  const venueText = match.venue || noStadiumLabel;
                  const isLiveMatch = Boolean(match.isLive);

                  return (
                    <motion.div
                      key={match.id}
                      initial={{ opacity: 0, y: 10, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        duration: 0.25,
                        delay: idx * 0.04,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className={`flex-1 min-h-[72px] rounded-xl border flex flex-col justify-between overflow-hidden transition-colors ${
                        isLiveMatch
                          ? 'border-red-500/50 bg-red-500/[0.04] dark:bg-red-500/[0.08]'
                          : 'border-slate-200/85 dark:border-slate-800/80 bg-slate-50/85 dark:bg-[#0B1220]/90'
                      }`}
                    >
                      {/* Top Meta Bar: Live Red Bulb / Day + Date & Stadium */}
                      <div
                        className={`px-3 py-1 border-b flex items-center justify-between gap-2 text-[10px] ${
                          isLiveMatch
                            ? 'bg-red-500/10 border-red-500/20'
                            : 'bg-slate-100/80 dark:bg-[#111A2C]/85 border-slate-200/70 dark:border-slate-800/75'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                          {isLiveMatch ? (
                            <>
                              <span
                                className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.95)] shrink-0"
                                title={lang === 'ckb' ? 'ئێستا یاری هەیە' : 'Playing now'}
                              />
                              <span className="font-bold text-red-600 dark:text-red-400">
                                {lang === 'ckb' ? 'ئێستا ڕاستەوخۆ' : 'LIVE NOW'}
                              </span>
                              <span aria-hidden="true" className="text-red-400">·</span>
                              <span className="font-mono-tabular font-semibold text-red-600 dark:text-red-300">
                                {match.elapsed !== null ? `${match.elapsed}'` : match.statusShort}
                              </span>
                            </>
                          ) : (
                            <>
                              <Calendar className="w-2.5 h-2.5 shrink-0" style={{ color: theme.primary }} />
                              <span className="font-bold" style={{ color: theme.primary }}>
                                {dayName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">{fullDateStr}</span>
                            </>
                          )}
                        </span>

                        <span
                          title={venueText}
                          className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 truncate min-w-0"
                        >
                          <MapPin
                            className={`w-2.5 h-2.5 shrink-0 ${
                              isLiveMatch ? 'text-red-500/80' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                          <span className="truncate">{venueText}</span>
                        </span>
                      </div>

                      {/* Teams & Score (if Live) or Kickoff Time (if Upcoming) */}
                      <div className="flex-1 px-3 py-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo
                            src={match.homeTeam.logo}
                            name={match.homeTeam.name}
                            size="md"
                          />
                          <span className="text-[13.5px] sm:text-sm xl:text-[15px] font-bold text-slate-900 dark:text-white truncate leading-normal py-0.5">
                            {match.homeTeam.name}
                          </span>
                        </div>

                        {isLiveMatch ? (
                          <motion.div
                            key={`${match.id}-${match.goals.home}-${match.goals.away}`}
                            initial={{ scale: 1.1, opacity: 0.8 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.25 }}
                            dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                            className="px-2.5 py-1 rounded-lg bg-red-500/15 border border-red-500/45 inline-flex items-center gap-1.5 shrink-0"
                          >
                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse shadow-[0_0_6px_rgba(239,68,68,0.95)] shrink-0" />
                            <span className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">
                              {match.goals.home ?? 0}
                            </span>
                            <span className="text-red-500 dark:text-red-300 font-bold">-</span>
                            <span className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">
                              {match.goals.away ?? 0}
                            </span>
                          </motion.div>
                        ) : (
                          <div
                            className="flex items-center justify-center px-2.5 py-1 rounded-lg border shrink-0 min-w-[80px] sm:min-w-[88px]"
                            style={{
                              backgroundColor: theme.surfaceTint,
                              borderColor: theme.borderAccent,
                            }}
                          >
                            <span
                              className="font-mono-tabular text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
                              style={{ color: theme.primary }}
                            >
                              <Clock className="w-3 h-3 shrink-0" />
                              <span dir="ltr">{timeStr}</span>
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-end gap-2 min-w-0">
                          <span className="text-[13.5px] sm:text-sm xl:text-[15px] font-bold text-slate-900 dark:text-white truncate text-end leading-normal py-0.5">
                            {match.awayTeam.name}
                          </span>
                          <TeamLogo
                            src={match.awayTeam.logo}
                            name={match.awayTeam.name}
                            size="md"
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

      {/* 2. LAST WEEK COMPLETED MATCHES */}
      <section
        className={`flex flex-col bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm dark:shadow-none transition-colors duration-500 ${
          isMobile ? 'min-h-[290px]' : 'flex-1 min-h-0'
        }`}
        style={{ borderColor: theme.borderAccent }}
      >
        <div
          className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-500 shrink-0"
          style={{ backgroundColor: theme.surfaceTint }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-normal">
              {lang === 'ckb' ? 'یارییە تەواوبووەکانی هەفتەی ڕابردوو' : 'Last Week Completed Matches'}
            </h2>
          </div>

          {recentTotalPages > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              {Array.from({ length: recentTotalPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setManualRecentPage(idx)}
                  className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded-md border transition-colors ${
                    recentPage === idx
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                  style={
                    recentPage === idx
                      ? { backgroundColor: theme.surfaceTint, borderColor: theme.primary }
                      : undefined
                  }
                >
                  {idx + 1}/{recentTotalPages}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 p-2.5 overflow-y-auto broadcast-scroll flex flex-col">
          {loading && visibleRecent.length === 0 ? (
            <div className="flex-1 grid grid-rows-3 gap-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="rounded-xl bg-slate-200/80 dark:bg-slate-800/45 animate-pulse" />
              ))}
            </div>
          ) : visibleRecent.length === 0 ? (
            <motion.div
              key={`recent-empty-${leagueId}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400"
            >
              {lang === 'ckb'
                ? 'هیچ یارییەکی تەواوبوو لەم ماوەیەدا نییە'
                : 'No recent completed matches found'}
            </motion.div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`recent-${leagueId}-${recentPage}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="flex-1 min-h-0 flex flex-col gap-2"
              >
                {visibleRecent.map((match, idx) => {
                  const { dayName, fullDateStr } = formatMatchDateTime(match.date, lang);
                  const venueText = match.venue || noStadiumLabel;
                  return (
                    <motion.div
                      key={match.id}
                      initial={{ opacity: 0, x: lang === 'ckb' ? -12 : 12 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: 0.25,
                        delay: idx * 0.04,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="flex-1 min-h-[72px] rounded-xl border border-slate-200/85 dark:border-slate-800/80 bg-slate-50/85 dark:bg-[#0B1220]/90 flex flex-col justify-between overflow-hidden text-xs"
                    >
                      {/* Top Meta Bar: Day + Date & Stadium */}
                      <div className="px-3 py-1 bg-slate-100/80 dark:bg-[#111A2C]/85 border-b border-slate-200/70 dark:border-slate-800/75 flex items-center justify-between gap-2 text-[10px]">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                          <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {dayName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{fullDateStr}</span>
                        </span>
                        <span
                          title={venueText}
                          className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 truncate min-w-0"
                        >
                          <MapPin className="w-2.5 h-2.5 shrink-0 text-slate-400 dark:text-slate-500" />
                          <span className="truncate">{venueText}</span>
                        </span>
                      </div>

                      {/* Teams & Score */}
                      <div className="flex-1 px-3 py-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo src={match.homeTeam.logo} name={match.homeTeam.name} size="md" />
                          <span
                            className={`text-[13.5px] sm:text-sm xl:text-[15px] truncate leading-normal py-0.5 ${
                              match.homeTeam.winner
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'font-semibold text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {match.homeTeam.name}
                          </span>
                        </div>

                        <div
                          dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                          className="px-2.5 py-0.5 rounded-lg bg-slate-200/85 dark:bg-[#141E30] border border-slate-300 dark:border-slate-700/70 font-display text-base font-bold tabular-nums leading-tight inline-flex items-center gap-1.5 shrink-0"
                        >
                          <span
                            className={
                              match.homeTeam.winner
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {match.goals.home ?? 0}
                          </span>
                          <span className="text-slate-400 dark:text-slate-500">-</span>
                          <span
                            className={
                              match.awayTeam.winner
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {match.goals.away ?? 0}
                          </span>
                        </div>

                        <div className="flex items-center justify-end gap-2 min-w-0">
                          <span
                            className={`text-[13.5px] sm:text-sm xl:text-[15px] truncate text-end leading-normal py-0.5 ${
                              match.awayTeam.winner
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'font-semibold text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {match.awayTeam.name}
                          </span>
                          <TeamLogo src={match.awayTeam.logo} name={match.awayTeam.name} size="md" />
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
    </div>
  );
}
