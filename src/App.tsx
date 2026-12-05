import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipForward,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { ALL_KNOWN_LEAGUES, DEFAULT_LEAGUES } from './data/leagues.ts';
import { useFirebase } from './context/FirebaseContext.tsx';
import {
  addTrackedLeagueToCloud,
  ensureUserCloudProfile,
  resetTrackedLeaguesInCloud,
  sanitizeBroadcastSettings,
  saveUserSettingsToCloud,
  subscribeTrackedLeagues,
  subscribeUserSettings,
  toggleTrackedLeagueInCloud,
  type BroadcastSettings,
} from './services/firestoreSync.ts';
import type {
  LeagueBundle,
  LeagueConfig,
  LiveGlobalResponse,
  ScreenMode,
  ThemeMode,
} from './types/football.ts';
import { TeamLogo } from './components/TeamLogo.tsx';
import { StandingsPanel } from './components/StandingsPanel.tsx';
import { LeftShowcasePanel } from './components/LeftShowcasePanel.tsx';
import { CenterMatchesStage } from './components/CenterMatchesStage.tsx';
import { RightStatsPanel } from './components/RightStatsPanel.tsx';
import { BottomBroadcastTicker } from './components/BottomBroadcastTicker.tsx';
import { LeagueManagerModal } from './components/LeagueManagerModal.tsx';
import { ChannelWatermark } from './components/ChannelWatermark.tsx';
import { TopLeagueQueueBox } from './components/TopLeagueQueueBox.tsx';

const STORAGE_LEAGUES_KEY = 'kurdish_football_broadcast_leagues_v2';
const STORAGE_SETTINGS_KEY = 'kurdish_football_broadcast_settings_v2';

const DEFAULT_SETTINGS: BroadcastSettings = {
  rotationSeconds: 60,
  screenMode: '16x9',
  lang: 'ckb',
  themeMode: 'dark',
  fontFamily: 'kurdistan24',
};

function mergeSavedLeaguesWithDefaults(saved: LeagueConfig[]): LeagueConfig[] {
  const knownMap = new Map(ALL_KNOWN_LEAGUES.map((d) => [d.id, d]));
  return saved.map((item) => {
    const def = knownMap.get(item.id);
    return {
      ...item,
      nameKu: def?.nameKu || item.nameKu,
      countryKu: def?.countryKu || item.countryKu,
      espnSlug: item.espnSlug ?? def?.espnSlug,
      bbcSlug: item.bbcSlug ?? def?.bbcSlug,
      logo: def?.logo || item.logo,
      theme: item.theme || def?.theme || {
        primary: item.accentColor || '#10B981',
        secondary: '#34D399',
        surfaceTint: 'rgba(16, 185, 129, 0.09)',
        borderAccent: 'rgba(16, 185, 129, 0.36)',
      },
    };
  });
}

function loadInitialLeagues(): LeagueConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_LEAGUES_KEY);
    if (!raw) return DEFAULT_LEAGUES;
    const parsed = JSON.parse(raw) as LeagueConfig[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return mergeSavedLeaguesWithDefaults(parsed);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LEAGUES;
}

function loadInitialSettings(): BroadcastSettings {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<BroadcastSettings> & { aspectLock16x9?: boolean };
    let screenMode: ScreenMode = '16x9';
    if (
      parsed.screenMode === '16x9' ||
      parsed.screenMode === 'desktop' ||
      parsed.screenMode === 'mobile'
    ) {
      screenMode = parsed.screenMode;
    } else if (typeof parsed.aspectLock16x9 === 'boolean') {
      screenMode = parsed.aspectLock16x9 ? '16x9' : 'desktop';
    }
    return {
      rotationSeconds:
        typeof parsed.rotationSeconds === 'number' && parsed.rotationSeconds >= 15
          ? parsed.rotationSeconds
          : 60,
      screenMode,
      lang: parsed.lang === 'en' ? 'en' : 'ckb',
      themeMode: parsed.themeMode === 'light' ? 'light' : 'dark',
      fontFamily: parsed.fontFamily === 'times' ? 'times' : 'kurdistan24',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [leagues, setLeagues] = useState<LeagueConfig[]>(loadInitialLeagues);
  const [settings, setSettings] = useState<BroadcastSettings>(loadInitialSettings);
  const [activeIndex, setActiveIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(settings.rotationSeconds);
  const [paused, setPaused] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowClock, setNowClock] = useState(() => new Date());

  const [bundleCache, setBundleCache] = useState<Record<number, LeagueBundle>>({});
  const [loadingLeagueId, setLoadingLeagueId] = useState<number | null>(null);
  const [globalLive, setGlobalLive] = useState<LiveGlobalResponse | null>(null);

  const { user, authReady, reportFatalError } = useFirebase();
  const [cloudReadyUid, setCloudReadyUid] = useState<string | null>(null);

  const prefetchedRef = useRef<Set<number>>(new Set());
  const activeLangRef = useRef(settings.lang);
  activeLangRef.current = settings.lang;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const leaguesRef = useRef(leagues);
  leaguesRef.current = leagues;
  const lastSyncedSettingsRef = useRef<string>('');
  const cloudSyncedLeagueIdsRef = useRef<Set<number>>(new Set());

  const enabledLeagues = useMemo(() => {
    const active = leagues.filter((l) => l.enabled);
    return active.length > 0 ? active : [DEFAULT_LEAGUES[0]];
  }, [leagues]);

  const safeIndex = activeIndex % enabledLeagues.length;
  const activeLeague = enabledLeagues[safeIndex];
  const nextLeague = enabledLeagues[(safeIndex + 1) % enabledLeagues.length];
  const activeTheme = activeLeague.theme || DEFAULT_LEAGUES[0].theme;

  useEffect(() => {
    document.documentElement.dir = settings.lang === 'ckb' ? 'rtl' : 'ltr';
    document.documentElement.lang = settings.lang;
  }, [settings.lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.themeMode === 'dark');
  }, [settings.themeMode]);

  useEffect(() => {
    document.documentElement.dataset.font = settings.fontFamily;
  }, [settings.fontFamily]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LEAGUES_KEY, JSON.stringify(leagues));
    } catch {
      // ignore
    }
  }, [leagues]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Firestore Cloud Sync: hydrate & subscribe when user signs in with verified Google account
  const activeUid = authReady && user?.emailVerified ? user.uid : null;
  useEffect(() => {
    if (!activeUid) {
      setCloudReadyUid(null);
      lastSyncedSettingsRef.current = '';
      cloudSyncedLeagueIdsRef.current = new Set();
      return;
    }

    let cancelled = false;
    let unsubSettings: (() => void) | null = null;
    let unsubLeagues: (() => void) | null = null;

    void (async () => {
      try {
        await ensureUserCloudProfile(activeUid, settingsRef.current, leaguesRef.current);
        if (cancelled) return;

        lastSyncedSettingsRef.current = JSON.stringify(
          sanitizeBroadcastSettings(settingsRef.current)
        );

        unsubSettings = subscribeUserSettings(
          activeUid,
          (cloudSettings) => {
            lastSyncedSettingsRef.current = JSON.stringify(cloudSettings);
            setSettings(cloudSettings);
          },
          reportFatalError
        );

        unsubLeagues = subscribeTrackedLeagues(
          activeUid,
          (cloudLeagues, syncedIds) => {
            cloudSyncedLeagueIdsRef.current = syncedIds;
            setLeagues(cloudLeagues);
          },
          reportFatalError
        );

        setCloudReadyUid(activeUid);
      } catch (err) {
        if (!cancelled) {
          reportFatalError(err);
        }
      }
    })();

    return () => {
      cancelled = true;
      unsubSettings?.();
      unsubLeagues?.();
    };
  }, [activeUid, reportFatalError]);

  // Debounced cloud save when display settings change locally while signed in
  useEffect(() => {
    if (!activeUid || cloudReadyUid !== activeUid) return;
    const sanitized = sanitizeBroadcastSettings(settings);
    const serialized = JSON.stringify(sanitized);
    if (serialized === lastSyncedSettingsRef.current) return;

    const timer = setTimeout(() => {
      saveUserSettingsToCloud(activeUid, sanitized)
        .then(() => {
          lastSyncedSettingsRef.current = serialized;
        })
        .catch(reportFatalError);
    }, 800);

    return () => clearTimeout(timer);
  }, [activeUid, cloudReadyUid, settings, reportFatalError]);

  useEffect(() => {
    const timer = setInterval(() => setNowClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const fetchBundle = useCallback(
    async (leagueId: number, silent = false) => {
      const reqLang = settings.lang;
      if (!silent) setLoadingLeagueId(leagueId);
      try {
        const res = await fetch(`/api/league/${leagueId}/bundle?lang=${reqLang}`);
        if (!res.ok) return;
        const data = (await res.json()) as LeagueBundle;
        if (activeLangRef.current !== reqLang) return;
        setBundleCache((prev) => ({ ...prev, [leagueId]: data }));
      } catch {
        // Retain cached broadcast data on transient errors
      } finally {
        if (!silent) {
          setLoadingLeagueId((curr) => (curr === leagueId ? null : curr));
        }
      }
    },
    [settings.lang]
  );

  useEffect(() => {
    setBundleCache({});
  }, [settings.lang]);

  const fetchGlobalLive = useCallback(async () => {
    try {
      const res = await fetch('/api/live');
      if (!res.ok) return;
      const data = (await res.json()) as LiveGlobalResponse;
      setGlobalLive(data);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchBundle(activeLeague.id);
    fetchGlobalLive();

    const refreshInterval = setInterval(() => {
      fetchBundle(activeLeague.id, true);
      fetchGlobalLive();
    }, 45000);

    return () => clearInterval(refreshInterval);
  }, [activeLeague.id, fetchBundle, fetchGlobalLive]);

  useEffect(() => {
    setSecondsLeft(settings.rotationSeconds);
    prefetchedRef.current.clear();
  }, [activeLeague.id, settings.rotationSeconds, settings.lang]);

  useEffect(() => {
    if (paused || enabledLeagues.length <= 1) return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 11 && !prefetchedRef.current.has(nextLeague.id)) {
          prefetchedRef.current.add(nextLeague.id);
          fetchBundle(nextLeague.id, true);
        }
        if (prev <= 1) {
          setActiveIndex((idx) => (idx + 1) % enabledLeagues.length);
          return settings.rotationSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [paused, enabledLeagues.length, nextLeague.id, settings.rotationSeconds, fetchBundle]);

  const handleSelectLeague = (index: number) => {
    setActiveIndex(index);
    setSecondsLeft(settings.rotationSeconds);
  };

  const handleNextLeague = () => {
    setActiveIndex((idx) => (idx + 1) % enabledLeagues.length);
    setSecondsLeft(settings.rotationSeconds);
  };

  const handleToggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // ignore iframe restriction
    }
  };

  const handleToggleLeague = (id: number) => {
    const current = leaguesRef.current;
    const enabledCount = current.filter((l) => l.enabled).length;
    const targetIdx = current.findIndex((l) => l.id === id);
    if (targetIdx === -1) return;
    const target = current[targetIdx];
    if (target.enabled && enabledCount <= 1) return;

    const nextEnabled = !target.enabled;
    setLeagues((prev) =>
      prev.map((l) => (l.id === id ? { ...l, enabled: nextEnabled } : l))
    );

    if (activeUid && cloudReadyUid === activeUid) {
      toggleTrackedLeagueInCloud(activeUid, target, nextEnabled, targetIdx)
        .then(() => {
          cloudSyncedLeagueIdsRef.current.add(id);
        })
        .catch(reportFatalError);
    }
  };

  const handleAddLeague = (newLeague: LeagueConfig) => {
    const current = leaguesRef.current;
    if (current.some((l) => l.id === newLeague.id)) return;
    const nextOrder = current.length;

    setLeagues((prev) => {
      if (prev.some((l) => l.id === newLeague.id)) return prev;
      return [...prev, newLeague];
    });

    if (activeUid && cloudReadyUid === activeUid) {
      addTrackedLeagueToCloud(activeUid, newLeague, nextOrder)
        .then(() => {
          cloudSyncedLeagueIdsRef.current.add(newLeague.id);
        })
        .catch(reportFatalError);
    }
  };

  const handleResetDefaults = () => {
    setLeagues(DEFAULT_LEAGUES);
    setActiveIndex(0);

    if (activeUid && cloudReadyUid === activeUid) {
      resetTrackedLeaguesInCloud(activeUid, cloudSyncedLeagueIdsRef.current)
        .then(() => {
          cloudSyncedLeagueIdsRef.current = new Set(DEFAULT_LEAGUES.map((l) => l.id));
        })
        .catch(reportFatalError);
    }
  };

  const activeBundle = bundleCache[activeLeague.id];
  const isLoading = loadingLeagueId === activeLeague.id && !activeBundle;
  const progressFraction = Math.max(
    0,
    Math.min(1, (settings.rotationSeconds - secondsLeft) / settings.rotationSeconds)
  );

  const clockStr = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(nowClock);

  const apiConfigured =
    activeBundle?.meta.apiFootballConfigured ?? globalLive?.apiFootballConfigured ?? true;
  const isMobileMode = settings.screenMode === 'mobile';

  const outerWrapperClass = isMobileMode
    ? 'min-h-[100dvh] w-full bg-slate-100 dark:bg-[#04070D] text-slate-900 dark:text-slate-100 flex flex-col overflow-x-hidden overflow-y-auto transition-colors duration-300'
    : 'min-h-screen w-full bg-slate-100 dark:bg-[#04070D] text-slate-900 dark:text-slate-100 flex items-center justify-center overflow-hidden transition-colors duration-300';

  const frameClass =
    settings.screenMode === 'mobile'
      ? 'w-full min-h-[100dvh] flex-1 flex flex-col bg-slate-50 dark:bg-[#070B12] transition-colors duration-500'
      : settings.screenMode === '16x9'
        ? 'w-full max-w-[1920px] aspect-video max-h-screen flex flex-col bg-slate-50 dark:bg-[#070B12] border shadow-2xl overflow-hidden transition-colors duration-500'
        : 'w-full h-screen flex flex-col bg-slate-50 dark:bg-[#070B12] overflow-hidden transition-colors duration-500';

  return (
    <MotionConfig reducedMotion="user">
      <div className={outerWrapperClass}>
        {/* Broadcast Frame with League-Specific Theme */}
        <div
          className={frameClass}
          style={{
            borderColor: activeTheme.borderAccent,
            backgroundImage: `radial-gradient(ellipse at top center, ${activeTheme.surfaceTint}, transparent 55%)`,
          }}
        >
          {isMobileMode ? (
            <>
              {/* MOBILE TOP HEADER */}
              <header
                dir="ltr"
                className="relative z-30 shrink-0 bg-white/95 dark:bg-[#0B101B]/95 border-b px-2.5 py-2 transition-colors duration-500"
                style={{ borderColor: activeTheme.borderAccent }}
              >
                <div className="flex flex-col gap-2">
                  {/* Top Row: Top-Left YouTube Logo + Top-Right Active League Title */}
                  <div className="w-full flex items-center justify-between gap-2">
                    <ChannelWatermark
                      theme={activeTheme}
                      compact
                      onOpenSettings={() => setManagerOpen(true)}
                      lang={settings.lang}
                    />

                    {/* Active League Brand (Always Right-Aligned) */}
                    <div
                      dir={settings.lang === 'ckb' ? 'rtl' : 'ltr'}
                      className="min-w-0 ml-auto overflow-hidden"
                    >
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeLeague.id}
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                          className={`flex items-center gap-2 min-w-0 ${
                            settings.lang === 'en' ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <motion.div
                            initial={{ scale: 0.85, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.28 }}
                            className="p-1.5 rounded-xl border-2 bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 ring-1 ring-black/10 dark:ring-white/30 shrink-0 transition-colors duration-500"
                            style={{
                              borderColor: activeTheme.primary,
                            }}
                          >
                            <TeamLogo src={activeLeague.logo} name={activeLeague.nameEn} size="md" framed={false} />
                          </motion.div>
                          <div className="min-w-0 text-right">
                            <div
                              className={`flex items-center gap-1.5 ${
                                settings.lang === 'ckb' ? 'justify-start' : 'justify-end'
                              }`}
                            >
                              <h1 className="font-bold text-slate-900 dark:text-white truncate text-sm max-w-[140px] sm:max-w-[220px]">
                                {settings.lang === 'ckb' ? activeLeague.nameKu : activeLeague.nameEn}
                              </h1>
                              <span
                                className="text-[11px] font-mono-tabular font-semibold shrink-0"
                                style={{ color: activeTheme.primary }}
                              >
                                · 24/7
                              </span>
                            </div>
                            <div
                              className={`text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 ${
                                settings.lang === 'ckb' ? 'justify-start' : 'justify-end'
                              }`}
                            >
                              <span className="truncate max-w-[95px]">
                                {settings.lang === 'ckb' ? nextLeague.nameKu : nextLeague.nameEn}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className="font-mono-tabular font-bold"
                                style={{ color: activeTheme.primary }}
                              >
                                {secondsLeft}s
                              </span>
                            </div>
                          </div>
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* Clock & Controls */}
                  <div
                    dir={settings.lang === 'ckb' ? 'rtl' : 'ltr'}
                    className="w-full flex items-center justify-between gap-1.5"
                  >
                    <div
                      dir="ltr"
                      className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#121B2B] border border-slate-300 dark:border-slate-800 font-mono-tabular text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap"
                    >
                      {clockStr}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={() => setPaused((p) => !p)}
                        title={paused ? 'Resume rotation' : 'Pause rotation'}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-[#121B2B] border border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 transition-colors"
                      >
                        {paused ? (
                          <Play className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                        ) : (
                          <Pause className="w-4 h-4" />
                        )}
                      </motion.button>

                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={handleNextLeague}
                        title={settings.lang === 'ckb' ? 'خولی دواتر' : 'Next League'}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-[#121B2B] border border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 transition-colors"
                      >
                        <SkipForward className="w-4 h-4" />
                      </motion.button>

                      <motion.button
                        whileTap={{ scale: 0.92 }}
                        type="button"
                        onClick={handleToggleFullscreen}
                        title={settings.lang === 'ckb' ? 'شاشەی تەواو' : 'Toggle Fullscreen'}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-[#121B2B] border border-slate-300 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 transition-colors"
                      >
                        {isFullscreen ? (
                          <Minimize2 className="w-4 h-4" />
                        ) : (
                          <Maximize2 className="w-4 h-4" />
                        )}
                      </motion.button>
                    </div>
                  </div>

                  {/* Single Centered League Queue Box (Mobile) */}
                  <div className="w-full pt-1 border-t border-slate-200 dark:border-slate-800/70">
                    <TopLeagueQueueBox
                      leagues={enabledLeagues}
                      activeIndex={safeIndex}
                      nextLeague={nextLeague}
                      activeTheme={activeTheme}
                      secondsLeft={secondsLeft}
                      progressFraction={progressFraction}
                      lang={settings.lang}
                      onSelectLeague={handleSelectLeague}
                      compact
                    />
                  </div>
                </div>
              </header>

              {/* MOBILE STACKED BODY */}
              <main dir="ltr" className="flex-1 p-2.5 flex flex-col gap-3">
                <div className="order-1 w-full">
                  <CenterMatchesStage
                    upcomingMatches={activeBundle?.upcomingMatches || []}
                    recentMatches={activeBundle?.recentMatches || []}
                    liveMatches={activeBundle?.liveMatches || []}
                    loading={isLoading}
                    lang={settings.lang}
                    theme={activeTheme}
                    secondsLeft={secondsLeft}
                    rotationSeconds={settings.rotationSeconds}
                    leagueId={activeLeague.id}
                    isMobile
                  />
                </div>
                <div className="order-2 w-full min-h-[430px]">
                  <StandingsPanel
                    standings={activeBundle?.standings || []}
                    loading={isLoading}
                    season={activeBundle?.season ?? null}
                    seasonLabel={activeBundle?.seasonLabel}
                    currentRound={activeBundle?.currentRound ?? null}
                    lang={settings.lang}
                    apiConfigured={apiConfigured}
                    theme={activeTheme}
                    secondsLeft={secondsLeft}
                    rotationSeconds={settings.rotationSeconds}
                    leagueId={activeLeague.id}
                    isMobile
                  />
                </div>
                <div className="order-3 w-full min-h-[460px]">
                  <RightStatsPanel
                    topScorers={activeBundle?.topScorers || []}
                    bestTeam={activeBundle?.bestTeam ?? null}
                    loading={isLoading}
                    lang={settings.lang}
                    theme={activeTheme}
                    leagueId={activeLeague.id}
                    isMobile
                  />
                </div>
              </main>

              {/* MOBILE STICKY TICKER */}
              <div className="shrink-0 sticky bottom-0 z-30">
                <BottomBroadcastTicker
                  leagueName={settings.lang === 'ckb' ? activeLeague.nameKu : activeLeague.nameEn}
                  news={activeBundle?.news || []}
                  transferHeadlines={activeBundle?.transferHeadlines || []}
                  transfers={activeBundle?.transfers || []}
                  injuries={activeBundle?.injuries || []}
                  liveMatches={activeBundle?.liveMatches || []}
                  recentMatches={activeBundle?.recentMatches || []}
                  upcomingMatches={activeBundle?.upcomingMatches || []}
                  topScorers={activeBundle?.topScorers || []}
                  lang={settings.lang}
                  theme={activeTheme}
                />
              </div>
            </>
          ) : (
            <>
              {/* 16:9 & DESKTOP WIREFRAME BROADCAST LAYOUT */}
              <main
                dir="ltr"
                className="flex-1 min-h-0 grid grid-cols-12 overflow-hidden"
              >
                {/* LEFT COLUMN (4/12): Full-Height Rotating Panel
                    0-10s Standings 1-10 | 10-20s Standings 11-20 | 20-40s Top 10 Players | 40-60s Best Team */}
                <div className="col-span-4 min-h-0 h-full">
                  <LeftShowcasePanel
                    standings={activeBundle?.standings || []}
                    topScorers={activeBundle?.topScorers || []}
                    bestTeam={activeBundle?.bestTeam ?? null}
                    loading={isLoading}
                    season={activeBundle?.season ?? null}
                    seasonLabel={activeBundle?.seasonLabel}
                    currentRound={activeBundle?.currentRound ?? null}
                    lang={settings.lang}
                    theme={activeTheme}
                    secondsLeft={secondsLeft}
                    rotationSeconds={settings.rotationSeconds}
                    leagueId={activeLeague.id}
                  />
                </div>

                {/* RIGHT COLUMN (8/12): Big Top-Right League Header + Divider + Matches Stage */}
                <div className="col-span-8 min-h-0 h-full flex flex-col overflow-hidden bg-slate-50/40 dark:bg-[#070B13]">
                  {/* TOP RIGHT HEADER: Large League Title + Large Logo + Compact Next League Strip */}
                  <header
                    dir={settings.lang === 'ckb' ? 'rtl' : 'ltr'}
                    className="shrink-0 px-5 py-3 border-b-2 bg-white/90 dark:bg-[#0B101B]/95 transition-colors duration-500"
                    style={{
                      borderColor: activeTheme.borderAccent,
                      backgroundImage: `linear-gradient(to left, ${activeTheme.surfaceTint}, transparent 65%)`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-4">
                      {/* Right Side (RTL start): Huge League Logo + Large League Name + Next League Ticker */}
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={activeLeague.id}
                          initial={{ opacity: 0, y: -10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 10 }}
                          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                          className="flex items-center gap-4 min-w-0 flex-1"
                        >
                          {/* Large Framed League Logo */}
                          <motion.div
                            initial={{ scale: 0.85, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.3 }}
                            className="w-16 h-16 xl:w-20 xl:h-20 rounded-2xl border-2 bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 ring-2 ring-slate-900/10 dark:ring-white/35 p-2.5 flex items-center justify-center shrink-0 shadow-md"
                            style={{ borderColor: activeTheme.primary }}
                          >
                            <img
                              src={activeLeague.logo}
                              alt={activeLeague.nameEn}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain select-none drop-shadow-[0_1px_2px_rgba(15,23,42,0.45)]"
                            />
                          </motion.div>

                          {/* Huge League Title + Next League Countdown Strip Underneath */}
                          <div className="min-w-0 flex-1">
                            <h1 className="text-2xl xl:text-4xl font-extrabold text-slate-900 dark:text-white truncate leading-tight py-0.5">
                              {settings.lang === 'ckb' ? activeLeague.nameKu : activeLeague.nameEn}
                            </h1>

                            <button
                              type="button"
                              onClick={handleNextLeague}
                              title={settings.lang === 'ckb' ? 'گۆڕین بۆ خولی دواتر' : 'Switch to next league'}
                              className="mt-1.5 inline-flex items-center gap-2 text-xs xl:text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white transition-colors max-w-full cursor-pointer"
                            >
                              <div className="w-7 h-7 rounded-full bg-gradient-to-b from-slate-100 to-slate-200 dark:from-slate-200 dark:to-slate-300 border border-slate-400/80 dark:border-white/60 ring-1 ring-black/10 dark:ring-white/25 p-1 flex items-center justify-center shrink-0 shadow-2xs">
                                <img
                                  src={nextLeague.logo}
                                  alt={nextLeague.nameEn}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-contain drop-shadow-[0_1px_1.5px_rgba(15,23,42,0.45)]"
                                />
                              </div>
                              <span className="truncate">
                                {settings.lang === 'ckb'
                                  ? `خولی دوواتر ( ${nextLeague.nameKu} ) پاش ${secondsLeft} چرکەی دی`
                                  : `Next League ( ${nextLeague.nameEn} ) in ${secondsLeft}s`}
                              </span>
                            </button>

                            {/* Subtle League Cycle Progress Hairline */}
                            <div className="mt-1.5 h-1 w-56 max-w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-700 ease-linear"
                                style={{
                                  width: `${Math.round(progressFraction * 100)}%`,
                                  backgroundColor: activeTheme.primary,
                                }}
                              />
                            </div>
                          </div>
                        </motion.div>
                      </AnimatePresence>

                      {/* Compact Broadcast Controls (Pause / Next / Fullscreen) */}
                      <div className="flex items-center gap-1.5 shrink-0 self-start">
                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          type="button"
                          onClick={() => setPaused((p) => !p)}
                          title={paused ? 'Resume rotation' : 'Pause rotation'}
                          className="p-2 rounded-xl bg-slate-100/90 dark:bg-[#121B2B] border border-slate-300/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          {paused ? (
                            <Play className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />
                          ) : (
                            <Pause className="w-4 h-4" />
                          )}
                        </motion.button>

                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          type="button"
                          onClick={handleNextLeague}
                          title={settings.lang === 'ckb' ? 'خولی دواتر' : 'Next League'}
                          className="p-2 rounded-xl bg-slate-100/90 dark:bg-[#121B2B] border border-slate-300/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          <SkipForward className="w-4 h-4" />
                        </motion.button>

                        <motion.button
                          whileTap={{ scale: 0.92 }}
                          type="button"
                          onClick={handleToggleFullscreen}
                          title={settings.lang === 'ckb' ? 'شاشەی تەواو' : 'Toggle Fullscreen'}
                          className="p-2 rounded-xl bg-slate-100/90 dark:bg-[#121B2B] border border-slate-300/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
                        >
                          {isFullscreen ? (
                            <Minimize2 className="w-4 h-4" />
                          ) : (
                            <Maximize2 className="w-4 h-4" />
                          )}
                        </motion.button>
                      </div>
                    </div>
                  </header>

                  {/* MAIN RIGHT STAGE: 3 Circular-Crest Matches (0-30s Today/Upcoming, 30-60s Completed) */}
                  <CenterMatchesStage
                    upcomingMatches={activeBundle?.upcomingMatches || []}
                    recentMatches={activeBundle?.recentMatches || []}
                    liveMatches={activeBundle?.liveMatches || []}
                    loading={isLoading}
                    lang={settings.lang}
                    theme={activeTheme}
                    secondsLeft={secondsLeft}
                    rotationSeconds={settings.rotationSeconds}
                    leagueId={activeLeague.id}
                    isMobile={false}
                  />
                </div>
              </main>

              {/* BOTTOM BAR: Bottom-Left HIM0SH YouTube Logo (360° spin + click Settings) + Clock (4:34 PM) + Football News */}
              <BottomBroadcastTicker
                leagueName={settings.lang === 'ckb' ? activeLeague.nameKu : activeLeague.nameEn}
                news={activeBundle?.news || []}
                transferHeadlines={activeBundle?.transferHeadlines || []}
                transfers={activeBundle?.transfers || []}
                injuries={activeBundle?.injuries || []}
                liveMatches={activeBundle?.liveMatches || []}
                recentMatches={activeBundle?.recentMatches || []}
                upcomingMatches={activeBundle?.upcomingMatches || []}
                topScorers={activeBundle?.topScorers || []}
                lang={settings.lang}
                theme={activeTheme}
                showBrandClock
                clockStr={clockStr}
                onOpenSettings={() => setManagerOpen(true)}
              />
            </>
          )}
        </div>

        {/* League Manager Modal */}
        <LeagueManagerModal
          open={managerOpen}
          onClose={() => setManagerOpen(false)}
          leagues={leagues}
          onToggleLeague={handleToggleLeague}
          onAddLeague={handleAddLeague}
          onResetDefaults={handleResetDefaults}
          rotationSeconds={settings.rotationSeconds}
          onChangeRotationSeconds={(sec) =>
            setSettings((prev) => ({ ...prev, rotationSeconds: sec }))
          }
          screenMode={settings.screenMode}
          onChangeScreenMode={(screenMode) =>
            setSettings((prev) => ({ ...prev, screenMode }))
          }
          lang={settings.lang}
          onChangeLang={(lang) => setSettings((prev) => ({ ...prev, lang }))}
          themeMode={settings.themeMode}
          onChangeThemeMode={(themeMode) => setSettings((prev) => ({ ...prev, themeMode }))}
          fontFamily={settings.fontFamily}
          onChangeFontFamily={(fontFamily) => setSettings((prev) => ({ ...prev, fontFamily }))}
        />
      </div>
    </MotionConfig>
  );
}
