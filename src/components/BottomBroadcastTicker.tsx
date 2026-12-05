import { useMemo } from 'react';
import type {
  InjuryItem,
  LeagueTheme,
  MatchItem,
  NewsItem,
  PlayerStatItem,
  TransferItem,
} from '../types/football.ts';
import { ChannelWatermark } from './ChannelWatermark.tsx';

interface BottomBroadcastTickerProps {
  leagueName: string;
  news: NewsItem[];
  transferHeadlines: NewsItem[];
  transfers: TransferItem[];
  injuries: InjuryItem[];
  liveMatches: MatchItem[];
  recentMatches: MatchItem[];
  upcomingMatches: MatchItem[];
  topScorers: PlayerStatItem[];
  lang: 'ckb' | 'en';
  theme: LeagueTheme;
  clockStr?: string;
  showBrandClock?: boolean;
  onOpenSettings?: () => void;
}

interface TickerEntry {
  id: string;
  category: string;
  accent: string;
  text: string;
}

const KURDISH_WEEKDAYS = [
  'یەکشەممە',
  'دووشەممە',
  'سێشەممە',
  'چوارشەممە',
  'پێنجشەممە',
  'هەینی',
  'شەممە',
];

function formatTickerDay(dateIso: string, lang: 'ckb' | 'en'): string {
  try {
    const d = new Date(dateIso);
    if (lang === 'ckb') return KURDISH_WEEKDAYS[d.getDay()] || '';
    return new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(d);
  } catch {
    return '';
  }
}

export function BottomBroadcastTicker({
  leagueName,
  news,
  transferHeadlines,
  transfers,
  injuries,
  liveMatches,
  recentMatches,
  upcomingMatches,
  topScorers,
  lang,
  theme,
  clockStr,
  showBrandClock = false,
  onOpenSettings,
}: BottomBroadcastTickerProps) {
  const entries = useMemo<TickerEntry[]>(() => {
    const matchItems: TickerEntry[] = [];
    const playerItems: TickerEntry[] = [];
    const transferItems: TickerEntry[] = [];
    const newsItems: TickerEntry[] = [];

    // 1. Matches (Live + Completed + Upcoming with Day & Stadium)
    liveMatches.slice(0, 3).forEach((m) => {
      const venuePart = m.venue
        ? lang === 'ckb'
          ? ` — لە یاریگای ${m.venue}`
          : ` — at ${m.venue}`
        : '';
      matchItems.push({
        id: `live-${m.id}`,
        category: lang === 'ckb' ? 'یاری ڕاستەوخۆ' : 'Live Match',
        accent: '#FB7185',
        text:
          lang === 'ckb'
            ? `${m.homeTeam.name} ${m.goals.home ?? 0} - ${m.goals.away ?? 0} ${m.awayTeam.name} (خ. ${m.elapsed ?? ''})${venuePart}`
            : `${m.homeTeam.name} ${m.goals.home ?? 0} - ${m.goals.away ?? 0} ${m.awayTeam.name} (${m.elapsed ?? ''}')${venuePart}`,
      });
    });

    upcomingMatches.slice(0, 3).forEach((m) => {
      const day = formatTickerDay(m.date, lang);
      const venuePart = m.venue
        ? lang === 'ckb'
          ? ` لە ${m.venue}`
          : ` at ${m.venue}`
        : '';
      matchItems.push({
        id: `up-${m.id}`,
        category: lang === 'ckb' ? 'یاری داهاتوو' : 'Upcoming',
        accent: theme.primary,
        text:
          lang === 'ckb'
            ? `${m.homeTeam.name} بەرامبەر ${m.awayTeam.name} — ڕۆژی ${day}${venuePart}`
            : `${m.homeTeam.name} vs ${m.awayTeam.name} — ${day}${venuePart}`,
      });
    });

    recentMatches.slice(0, 2).forEach((m) => {
      const day = formatTickerDay(m.date, lang);
      matchItems.push({
        id: `rec-${m.id}`,
        category: lang === 'ckb' ? 'ئەنجامی یاری' : 'Result',
        accent: '#34D399',
        text:
          lang === 'ckb'
            ? `${m.homeTeam.name} ${m.goals.home ?? 0} - ${m.goals.away ?? 0} ${m.awayTeam.name} (${day})`
            : `${m.homeTeam.name} ${m.goals.home ?? 0} - ${m.goals.away ?? 0} ${m.awayTeam.name} (${day})`,
      });
    });

    // 2. Players (Top Scorers & Stats + Injuries)
    topScorers.slice(0, 4).forEach((p) => {
      playerItems.push({
        id: `pl-${p.playerId}`,
        category: lang === 'ckb' ? 'یاریزان' : 'Player',
        accent: '#FBBF24',
        text:
          lang === 'ckb'
            ? `${p.playerName} (${p.teamName}): ${p.goals} گۆڵ، ${p.assists} ئەسیست لە ${p.appearances} یاریدا`
            : `${p.playerName} (${p.teamName}): ${p.goals} goals, ${p.assists} assists in ${p.appearances} matches`,
      });
    });

    injuries.slice(0, 3).forEach((inj) => {
      playerItems.push({
        id: `inj-${inj.id}`,
        category: lang === 'ckb' ? 'پێکان' : 'Injury',
        accent: '#FB7185',
        text: `${inj.playerName} (${inj.teamName}) — ${inj.reason}`,
      });
    });

    // 3. Transfers (Club transfers + Football transfer news)
    transfers.slice(0, 4).forEach((tr) => {
      transferItems.push({
        id: `tr-${tr.id}`,
        category: lang === 'ckb' ? 'گواستنەوە' : 'Transfer',
        accent: '#38BDF8',
        text:
          lang === 'ckb'
            ? `${tr.playerName}: لە ${tr.teamOut.name} بۆ ${tr.teamIn.name} (${tr.date})`
            : `${tr.playerName}: ${tr.teamOut.name} → ${tr.teamIn.name} (${tr.date})`,
      });
    });

    transferHeadlines.slice(0, 5).forEach((th) => {
      transferItems.push({
        id: `th-${th.id}`,
        category: lang === 'ckb' ? 'گواستنەوە' : 'Transfer',
        accent: '#38BDF8',
        text: th.title,
      });
    });

    // 4. General Football News
    news.slice(0, 6).forEach((n) => {
      newsItems.push({
        id: `news-${n.id}`,
        category: lang === 'ckb' ? 'هەواڵی تۆپی پێ' : 'Football News',
        accent: theme.secondary,
        text: `${n.title} (${n.source})`,
      });
    });

    const interleaved: TickerEntry[] = [];
    const maxLen = Math.max(
      matchItems.length,
      playerItems.length,
      transferItems.length,
      newsItems.length
    );
    for (let i = 0; i < maxLen; i += 1) {
      if (matchItems[i]) interleaved.push(matchItems[i]);
      if (playerItems[i]) interleaved.push(playerItems[i]);
      if (transferItems[i]) interleaved.push(transferItems[i]);
      if (newsItems[i]) interleaved.push(newsItems[i]);
    }

    if (interleaved.length === 0) {
      interleaved.push({
        id: 'empty-info',
        category: lang === 'ckb' ? 'هەواڵی تۆپی پێ' : 'Football News',
        accent: theme.primary,
        text:
          lang === 'ckb'
            ? `پەخشی 24 کاتژمێریی ${leagueName} — هەموو زانیاری یاری، یاریزان و گواستنەوەکان نوێ دەکرێنەوە`
            : `${leagueName} 24/7 Live Broadcast — Match, player, injury & transfer updates sync automatically`,
      });
    }

    return interleaved;
  }, [
    liveMatches,
    upcomingMatches,
    recentMatches,
    topScorers,
    injuries,
    transfers,
    transferHeadlines,
    news,
    lang,
    leagueName,
    theme.primary,
    theme.secondary,
  ]);

  const animClass = lang === 'ckb' ? 'animate-ticker-rtl' : 'animate-ticker-ltr';

  return (
    <footer
      dir="ltr"
      className="shrink-0 h-14 bg-white dark:bg-[#0A0F1A] border-t-2 flex items-center overflow-hidden ticker-container"
      style={{ borderColor: theme.borderAccent }}
    >
      {/* BOTTOM-LEFT: YouTube Logo (360° self-spin + HIM0SH reveal, click = Settings) + Live Clock (e.g. 4:34 PM) */}
      {showBrandClock && (
        <div className="h-full px-3.5 flex items-center gap-2.5 shrink-0 border-e border-slate-200 dark:border-slate-800/80 bg-slate-50/90 dark:bg-[#080D17] z-20">
          <ChannelWatermark
            theme={theme}
            compact
            onOpenSettings={onOpenSettings}
            lang={lang}
          />
          {clockStr && (
            <div
              dir="ltr"
              className="font-mono-tabular text-base font-extrabold text-slate-900 dark:text-white whitespace-nowrap tracking-tight"
            >
              {clockStr}
            </div>
          )}
        </div>
      )}

      {/* NEWS TICKER REGION (RTL label on right edge when Kurdish) */}
      <div
        dir={lang === 'ckb' ? 'rtl' : 'ltr'}
        className="flex-1 min-w-0 h-full flex items-center overflow-hidden"
      >
        {/* Fixed Label: "هەواڵ |" */}
        <div
          className="h-full px-4 flex items-center gap-2 shrink-0 border-e border-slate-200 dark:border-slate-800/80 z-10"
          style={{ backgroundColor: theme.surfaceTint }}
        >
          <span
            className="w-2.5 h-2.5 rounded-sm shrink-0"
            style={{ backgroundColor: theme.primary }}
          />
          <span className="text-base font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
            {lang === 'ckb' ? 'هەواڵ' : 'News'}
          </span>
        </div>

        {/* Scrolling Marquee */}
        <div className="flex-1 min-w-0 overflow-hidden relative flex items-center">
          <div className={`flex items-center whitespace-nowrap ${animClass}`}>
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-7 px-4 shrink-0">
                {entries.map((entry) => (
                  <span key={`${dup}-${entry.id}`} className="inline-flex items-center gap-2.5 text-sm xl:text-base">
                    <span
                      className="font-extrabold shrink-0"
                      style={{ color: entry.accent === theme.secondary ? theme.primary : entry.accent }}
                    >
                      [{entry.category}]
                    </span>
                    <span className="text-slate-900 dark:text-slate-100 font-semibold">{entry.text}</span>
                    <span className="text-slate-400 dark:text-slate-600 mx-1" aria-hidden="true">
                      ◆
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
