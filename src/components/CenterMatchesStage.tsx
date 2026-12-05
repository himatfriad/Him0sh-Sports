import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Clock, MapPin, Radio } from 'lucide-react';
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
  const [manualUpcomingPage, setManualUpcomingPage] = useState<number | null>(null);
  const [manualRecentPage, setManualRecentPage] = useState<number | null>(null);

  useEffect(() => {
    setManualUpcomingPage(null);
    setManualRecentPage(null);
  }, [leagueId]);

  const elapsed = Math.max(0, rotationSeconds - secondsLeft);
  const batchSize = 3;

  const upcomingTotalPages = Math.max(1, Math.ceil(upcomingMatches.length / batchSize));
  const upcomingStepSeconds = Math.max(4, Math.floor(rotationSeconds / upcomingTotalPages));
  const upcomingPage =
    manualUpcomingPage !== null
      ? manualUpcomingPage % upcomingTotalPages
      : Math.floor(elapsed / upcomingStepSeconds) % upcomingTotalPages;
  const visibleUpcoming = upcomingMatches.slice(
    upcomingPage * batchSize,
    (upcomingPage + 1) * batchSize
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
  const hasLive = liveMatches.length > 0;

  return (
    <div
      dir={lang === 'ckb' ? 'rtl' : 'ltr'}
      className={isMobile ? 'flex flex-col gap-2.5 w-full' : 'flex flex-col gap-2.5 h-full min-h-0'}
    >
      {/* 1. UPCOMING MATCHES */}
      <section
        className={`flex flex-col bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm dark:shadow-none transition-colors duration-500 ${
          isMobile ? 'min-h-[250px]' : 'flex-1 min-h-0'
        }`}
        style={{ borderColor: theme.borderAccent }}
      >
        <div
          className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-500 shrink-0"
          style={{ backgroundColor: theme.surfaceTint }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Calendar className="w-4 h-4 shrink-0" style={{ color: theme.primary }} />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-normal">
              {lang === 'ckb' ? 'یارییەکانی داهاتوو' : 'Upcoming Matches'}
            </h2>
          </div>

          {upcomingTotalPages > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              {Array.from({ length: upcomingTotalPages }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setManualUpcomingPage(idx)}
                  className={`px-2 py-0.5 text-[11px] font-mono-tabular rounded-md border transition-colors ${
                    upcomingPage === idx
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-500 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-200'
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

        <div className="flex-1 min-h-0 p-2 overflow-y-auto broadcast-scroll flex flex-col">
          {loading && visibleUpcoming.length === 0 ? (
            <div className="flex-1 grid grid-rows-3 gap-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="rounded-xl bg-slate-200/80 dark:bg-slate-800/45 animate-pulse" />
              ))}
            </div>
          ) : visibleUpcoming.length === 0 ? (
            <motion.div
              key={`upcoming-empty-${leagueId}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400"
            >
              {lang === 'ckb'
                ? 'هیچ یارییەکی داهاتوو لەم کاتەدا تۆمار نەکراوە'
                : 'No upcoming fixtures scheduled right now'}
            </motion.div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`upcoming-${leagueId}-${upcomingPage}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="flex-1 min-h-0 flex flex-col gap-1.5"
              >
                {visibleUpcoming.map((match, idx) => {
                  const { dayName, timeStr, fullDateStr } = formatMatchDateTime(match.date, lang);
                  const venueText = match.venue || noStadiumLabel;
                  return (
                    <motion.div
                      key={match.id}
                      initial={{ opacity: 0, y: 10, scale: 0.99 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        duration: 0.26,
                        delay: idx * 0.05,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="flex-1 min-h-[60px] max-h-[104px] rounded-xl border border-slate-200/85 dark:border-slate-800/80 bg-slate-50/85 dark:bg-[#0B1220]/90 flex flex-col justify-between shadow-2xs"
                      style={{
                        borderInlineStartWidth: '3px',
                        borderInlineStartColor: theme.primary,
                      }}
                    >
                      {/* Top Meta Bar: Day + Date & Stadium */}
                      <div className="px-2.5 py-0.5 rounded-tr-xl bg-slate-100/80 dark:bg-[#111A2C]/85 border-b border-slate-200/70 dark:border-slate-800/75 flex items-center justify-between gap-2 text-[10px]">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                          <Calendar className="w-2.5 h-2.5 shrink-0" style={{ color: theme.primary }} />
                          <span className="font-bold" style={{ color: theme.primary }}>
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

                      {/* Teams & Kickoff Time */}
                      <div className="flex-1 px-2.5 sm:px-3 py-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo
                            src={match.homeTeam.logo}
                            name={match.homeTeam.name}
                            size="md"
                          />
                          <span className="text-[13px] sm:text-sm xl:text-[15px] font-bold text-slate-900 dark:text-white truncate leading-normal py-0.5">
                            {match.homeTeam.name}
                          </span>
                        </div>

                        <div
                          className="flex items-center justify-center px-2.5 py-1 rounded-lg border shrink-0 min-w-[78px] sm:min-w-[86px]"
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

                        <div className="flex items-center justify-end gap-2 min-w-0">
                          <span className="text-[13px] sm:text-sm xl:text-[15px] font-bold text-slate-900 dark:text-white truncate text-end leading-normal py-0.5">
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
          isMobile ? 'min-h-[250px]' : 'flex-1 min-h-0'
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

        <div className="flex-1 min-h-0 p-2 overflow-y-auto broadcast-scroll flex flex-col">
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
                className="flex-1 min-h-0 flex flex-col gap-1.5"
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
                        delay: idx * 0.05,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="flex-1 min-h-[60px] max-h-[104px] rounded-xl border border-slate-200/85 dark:border-slate-800/80 bg-slate-50/85 dark:bg-[#0B1220]/90 flex flex-col justify-between text-xs border-s-[3px] border-s-emerald-500"
                    >
                      {/* Top Meta Bar: Day + Date & Stadium */}
                      <div className="px-2.5 py-0.5 rounded-tr-xl bg-slate-100/80 dark:bg-[#111A2C]/85 border-b border-slate-200/70 dark:border-slate-800/75 flex items-center justify-between gap-2 text-[10px]">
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
                      <div className="flex-1 px-2.5 sm:px-3 py-1 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo src={match.homeTeam.logo} name={match.homeTeam.name} size="md" />
                          <span
                            className={`text-[13px] sm:text-sm xl:text-[15px] truncate leading-normal py-0.5 ${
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
                            className={`text-[13px] sm:text-sm xl:text-[15px] truncate text-end leading-normal py-0.5 ${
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

      {/* 3. LIVE MATCHES (Compact strip when empty, expanded when live matches exist) */}
      <section
        className={`flex flex-col bg-white/95 dark:bg-[#0D131F]/95 border rounded-2xl overflow-hidden shadow-sm dark:shadow-none transition-colors duration-500 ${
          isMobile
            ? hasLive
              ? 'min-h-[150px]'
              : 'min-h-[82px]'
            : hasLive
              ? 'flex-[0.72] min-h-[120px]'
              : 'shrink-0'
        }`}
        style={{
          borderColor: hasLive ? 'rgba(244, 63, 94, 0.5)' : theme.borderAccent,
        }}
      >
        <div
          className="flex items-center justify-between px-3.5 py-2 border-b border-slate-200/80 dark:border-slate-800/80 transition-colors duration-500 shrink-0"
          style={{
            backgroundColor: hasLive ? 'rgba(244, 63, 94, 0.10)' : theme.surfaceTint,
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-normal">
              {lang === 'ckb' ? 'یارییە ڕاستەوخۆکان' : 'Live Matches'}
            </h2>
          </div>
          <span className="text-xs font-mono-tabular font-semibold text-rose-600 dark:text-rose-400 shrink-0">
            {hasLive
              ? `${lang === 'ckb' ? 'ڕاستەوخۆ' : 'LIVE'} · ${liveMatches.length}`
              : '0'}
          </span>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto broadcast-scroll p-2">
          <AnimatePresence mode="wait">
            {!hasLive ? (
              <motion.div
                key={`live-empty-${leagueId}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="py-2 flex items-center justify-center text-center px-4"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {lang === 'ckb'
                    ? 'لەم خولەدا هیچ یارییەکی ڕاستەوخۆ نییە'
                    : 'No live matches in this league right now'}
                </p>
              </motion.div>
            ) : (
              <motion.div
                key={`live-list-${leagueId}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-1.5"
              >
                {liveMatches.map((match, idx) => {
                  const { dayName, fullDateStr } = formatMatchDateTime(match.date, lang);
                  const venueText = match.venue || noStadiumLabel;
                  return (
                    <motion.div
                      key={match.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: idx * 0.05 }}
                      className="rounded-xl border border-rose-500/35 bg-rose-500/[0.04] dark:bg-rose-500/[0.06] border-s-[3px] border-s-rose-500"
                    >
                      {/* Top Meta Bar: Day + Date & Stadium */}
                      <div className="px-2.5 py-0.5 rounded-tr-xl bg-rose-500/10 border-b border-rose-500/20 flex items-center justify-between gap-2 text-[10px]">
                        <span className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-300 whitespace-nowrap shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                          <span className="font-bold">{dayName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular">{fullDateStr}</span>
                        </span>
                        <span
                          title={venueText}
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 truncate min-w-0"
                        >
                          <MapPin className="w-2.5 h-2.5 shrink-0 text-rose-500/80" />
                          <span className="truncate">{venueText}</span>
                        </span>
                      </div>

                      <div className="px-2.5 py-1.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo src={match.homeTeam.logo} name={match.homeTeam.name} size="md" />
                          <span className="text-[13px] sm:text-sm font-bold text-slate-900 dark:text-white truncate leading-normal py-0.5">
                            {match.homeTeam.name}
                          </span>
                        </div>

                        <div className="flex flex-col items-center shrink-0">
                          <motion.div
                            key={`${match.id}-${match.goals.home}-${match.goals.away}`}
                            initial={{ scale: 1.15, opacity: 0.7 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.25 }}
                            dir={lang === 'ckb' ? 'rtl' : 'ltr'}
                            className="px-2.5 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/40 font-display text-base font-bold tabular-nums inline-flex items-center gap-1.5"
                          >
                            <span className="text-slate-900 dark:text-white">
                              {match.goals.home ?? 0}
                            </span>
                            <span className="text-rose-500 dark:text-rose-300/70">-</span>
                            <span className="text-slate-900 dark:text-white">
                              {match.goals.away ?? 0}
                            </span>
                          </motion.div>
                          <span className="text-[10px] font-mono-tabular font-semibold text-rose-600 dark:text-rose-400 mt-0.5">
                            {lang === 'ckb' ? 'ڕاستەوخۆ' : 'LIVE'} ·{' '}
                            {match.elapsed !== null ? `${match.elapsed}'` : match.statusShort}
                          </span>
                        </div>

                        <div className="flex items-center justify-end gap-2 min-w-0">
                          <span className="text-[13px] sm:text-sm font-bold text-slate-900 dark:text-white truncate text-end leading-normal py-0.5">
                            {match.awayTeam.name}
                          </span>
                          <TeamLogo src={match.awayTeam.logo} name={match.awayTeam.name} size="md" />
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    </div>
  );
}
