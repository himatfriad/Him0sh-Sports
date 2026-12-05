import { useEffect, useMemo, useState } from 'react';
import {
  X,
  Plus,
  Search,
  Check,
  RotateCcw,
  Sun,
  Moon,
  ChevronDown,
  ChevronUp,
  LogIn,
  LogOut,
  Cloud,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  ApiLeagueSearchResult,
  FontFamilyMode,
  LeagueConfig,
  ScreenMode,
  ThemeMode,
} from '../types/football.ts';
import { ALL_KNOWN_LEAGUES, EXTRA_LEAGUE_PRESETS } from '../data/leagues.ts';
import { useFirebase } from '../context/FirebaseContext.tsx';
import { TeamLogo } from './TeamLogo.tsx';

interface LeagueManagerModalProps {
  open: boolean;
  onClose: () => void;
  leagues: LeagueConfig[];
  onToggleLeague: (id: number) => void;
  onAddLeague: (league: LeagueConfig) => void;
  onResetDefaults: () => void;
  rotationSeconds: number;
  onChangeRotationSeconds: (sec: number) => void;
  screenMode: ScreenMode;
  onChangeScreenMode: (mode: ScreenMode) => void;
  lang: 'ckb' | 'en';
  onChangeLang: (lang: 'ckb' | 'en') => void;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  fontFamily: FontFamilyMode;
  onChangeFontFamily: (font: FontFamilyMode) => void;
}

export function LeagueManagerModal({
  open,
  onClose,
  leagues,
  onToggleLeague,
  onAddLeague,
  onResetDefaults,
  rotationSeconds,
  onChangeRotationSeconds,
  screenMode,
  onChangeScreenMode,
  lang,
  onChangeLang,
  themeMode,
  onChangeThemeMode,
  fontFamily,
  onChangeFontFamily,
}: LeagueManagerModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ApiLeagueSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [manualId, setManualId] = useState('');
  const [manualName, setManualName] = useState('');
  const [trackedCollapsed, setTrackedCollapsed] = useState(false);
  const { user, authBusy, authError, signInWithGoogle, logout } = useFirebase();

  const enabledCount = leagues.filter((l) => l.enabled).length;
  const existingIds = useMemo(() => new Set(leagues.map((l) => l.id)), [leagues]);

  // Instant live local + backend search while typing
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchError('');
      return;
    }

    const lower = q.toLowerCase();
    const localMatches: ApiLeagueSearchResult[] = ALL_KNOWN_LEAGUES.filter(
      (l) =>
        l.nameEn.toLowerCase().includes(lower) ||
        l.countryEn.toLowerCase().includes(lower) ||
        l.nameKu.includes(q) ||
        l.countryKu.includes(q) ||
        String(l.id) === q ||
        l.keywords.some((k) => k.toLowerCase().includes(lower))
    ).map((l) => ({
      id: l.id,
      name: l.nameEn,
      nameKu: l.nameKu,
      country: l.countryEn,
      countryKu: l.countryKu,
      logo: l.logo,
      type: 'League',
      espnSlug: l.espnSlug,
      bbcSlug: l.bbcSlug,
    }));

    setSearchResults(localMatches);
    setSearchError('');

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/leagues/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (res.ok && Array.isArray(data.results)) {
          const seen = new Set(localMatches.map((m) => m.id));
          const combined = [...localMatches];
          for (const item of data.results as ApiLeagueSearchResult[]) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              combined.push(item);
            }
          }
          setSearchResults(combined);
        }
      } catch {
        // Keep instant local matches or ignore aborted request
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchError('');
    try {
      const res = await fetch(`/api/leagues/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || 'Search failed');
      } else {
        setSearchResults(data.results || []);
      }
    } catch {
      setSearchError(lang === 'ckb' ? 'کێشە لە گەڕاندا هەیە' : 'Unable to reach search endpoint');
    } finally {
      setSearching(false);
    }
  };

  const handleAddFromSearch = (item: ApiLeagueSearchResult) => {
    if (existingIds.has(item.id)) return;
    const known = ALL_KNOWN_LEAGUES.find((k) => k.id === item.id);
    onAddLeague({
      id: item.id,
      nameKu: known?.nameKu || item.nameKu || item.name,
      nameEn: known?.nameEn || item.name,
      countryKu: known?.countryKu || item.countryKu || item.country,
      countryEn: known?.countryEn || item.country,
      espnSlug: known?.espnSlug || item.espnSlug,
      bbcSlug: known?.bbcSlug || item.bbcSlug,
      logo: known?.logo || item.logo || `https://media.api-sports.io/football/leagues/${item.id}.png`,
      accentColor: known?.accentColor || '#10B981',
      theme: known?.theme || {
        primary: '#10B981',
        secondary: '#34D399',
        surfaceTint: 'rgba(16, 185, 129, 0.09)',
        borderAccent: 'rgba(16, 185, 129, 0.36)',
      },
      enabled: true,
      keywords: known?.keywords || [item.name.toLowerCase(), item.country.toLowerCase()],
    });
  };

  const handleManualAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const idNum = Number.parseInt(manualId.trim(), 10);
    if (!Number.isInteger(idNum) || idNum < 1 || idNum > 99999) return;
    if (existingIds.has(idNum)) return;
    const known = ALL_KNOWN_LEAGUES.find((k) => k.id === idNum);
    const label = manualName.trim() || known?.nameKu || known?.nameEn || `League #${idNum}`;
    onAddLeague({
      id: idNum,
      nameKu: label,
      nameEn: known?.nameEn || label,
      countryKu: known?.countryKu || '',
      countryEn: known?.countryEn || '',
      espnSlug: known?.espnSlug,
      bbcSlug: known?.bbcSlug,
      logo: known?.logo || `https://media.api-sports.io/football/leagues/${idNum}.png`,
      accentColor: known?.accentColor || '#10B981',
      theme: known?.theme || {
        primary: '#10B981',
        secondary: '#34D399',
        surfaceTint: 'rgba(16, 185, 129, 0.09)',
        borderAccent: 'rgba(16, 185, 129, 0.36)',
      },
      enabled: true,
      keywords: [label.toLowerCase()],
    });
    setManualId('');
    setManualName('');
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 dark:bg-black/75 backdrop-blur-sm p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            dir={lang === 'ckb' ? 'rtl' : 'ltr'}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-4xl max-h-[90dvh] flex flex-col bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-700/80 rounded-xl overflow-hidden shadow-2xl text-slate-900 dark:text-slate-100"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121B2B]">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'ckb' ? 'بەڕێوەبردنی خولەکان و ڕێکخستنی شاشە' : 'Broadcast Leagues & Display Settings'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {lang === 'ckb'
                    ? 'ڕەنگی باکگراوند، قەبارەی شاشە، خولە زیادکراوەکان و گەڕان بۆ هەر خولێک'
                    : 'Theme mode, screen layout, tracked league tables, and instant league search'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto broadcast-scroll p-5 space-y-5">
              {/* Google Account Cloud Sync */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                {user ? (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      {user.photoURL ? (
                        <img
                          src={user.photoURL}
                          alt={user.displayName || 'Account'}
                          className="w-8 h-8 rounded-full border border-slate-300 dark:border-slate-700 object-cover shrink-0"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                          <Cloud className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {user.displayName || (lang === 'ckb' ? 'هەژماری گووگڵ' : 'Google Account')}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {user.email ||
                            (lang === 'ckb'
                              ? 'خولەکان و ڕێکخستنەکان لە کلاود هەڵگیراون'
                              : 'Leagues & display preferences synced')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void logout()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-medium transition-colors disabled:opacity-60"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{lang === 'ckb' ? 'دەرچوون' : 'Sign out'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Cloud className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {lang === 'ckb' ? 'هەڵگرتن لە هەژماری کلاود' : 'Cloud Sync'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'ckb'
                            ? 'بە گووگڵ بچۆ ژوورەوە بۆ هەڵگرتنی خولەکان و ڕێکخستنەکان لە هەموو ئامێرەکان'
                            : 'Sign in with Google to save and sync leagues & settings across devices'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void signInWithGoogle()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-60 shrink-0"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      <span>{lang === 'ckb' ? 'چوونەژوورەوە بە گووگڵ' : 'Sign in with Google'}</span>
                    </button>
                  </>
                )}
              </div>

              {authError && (
                <p className="text-xs text-rose-500 dark:text-rose-400 -mt-2">{authError}</p>
              )}

              {/* Broadcast Controls (4-column grid: Rotation, Screen Size, Language, Theme) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 pb-4 border-b border-slate-200 dark:border-slate-800/80">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {lang === 'ckb' ? 'ماوەی گۆڕینی خول' : 'Rotation Interval'}
                  </label>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    {[30, 60, 90, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onChangeRotationSeconds(sec)}
                        className={`flex-1 py-1.5 text-xs font-mono-tabular rounded-md transition-colors ${
                          rotationSeconds === sec
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {lang === 'ckb' ? 'قەبارەی شاشە' : 'Screen Size Mode'}
                  </label>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    {(
                      [
                        { id: '16x9', labelKu: '16:9', labelEn: '16:9' },
                        { id: 'desktop', labelKu: 'دیسکتۆپ', labelEn: 'Desktop' },
                        { id: 'mobile', labelKu: 'مۆبایل', labelEn: 'Mobile' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeScreenMode(opt.id)}
                        className={`flex-1 py-1.5 px-1.5 text-xs rounded-md transition-colors whitespace-nowrap ${
                          screenMode === opt.id
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        {lang === 'ckb' ? opt.labelKu : opt.labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {lang === 'ckb' ? 'باکگراوند (مۆد)' : 'Background Mode'}
                  </label>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onChangeThemeMode('dark')}
                      className={`flex-1 py-1.5 px-2 text-xs rounded-md inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        themeMode === 'dark'
                          ? 'bg-slate-800 text-white font-semibold shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>{lang === 'ckb' ? 'تاریک' : 'Dark'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeThemeMode('light')}
                      className={`flex-1 py-1.5 px-2 text-xs rounded-md inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        themeMode === 'light'
                          ? 'bg-amber-500 text-white font-semibold shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>{lang === 'ckb' ? 'ڕووناک' : 'Light'}</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {lang === 'ckb' ? 'زمانی ڕووکار' : 'Interface Language'}
                  </label>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onChangeLang('ckb')}
                      className={`flex-1 py-1.5 text-xs rounded-md transition-colors ${
                        lang === 'ckb'
                          ? 'bg-slate-800 dark:bg-slate-700 text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      کوردی (RTL)
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLang('en')}
                      className={`flex-1 py-1.5 text-xs rounded-md transition-colors ${
                        lang === 'en'
                          ? 'bg-slate-800 dark:bg-slate-700 text-white font-semibold'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      English
                    </button>
                  </div>
                </div>

                <div className="sm:col-span-2 lg:col-span-4">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {lang === 'ckb' ? 'جۆری فۆنت (Font)' : 'Display Font'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => onChangeFontFamily('kurdistan24')}
                      style={{ fontFamily: '"Kurdistan 24 Bold", "IBM Plex Sans Arabic", sans-serif' }}
                      className={`py-2 px-3 text-xs rounded-md transition-colors flex items-center justify-center gap-2 ${
                        fontFamily === 'kurdistan24'
                          ? 'bg-emerald-600 text-white font-bold shadow-xs'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>Kurdistan 24 Bold</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeFontFamily('times')}
                      style={{ fontFamily: '"Times New Roman", Times, serif' }}
                      className={`py-2 px-3 text-xs rounded-md transition-colors flex items-center justify-center gap-2 ${
                        fontFamily === 'times'
                          ? 'bg-emerald-600 text-white font-bold shadow-xs'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>Times New Roman</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 1. COMPACT COLLAPSIBLE TABLE: ADDED / TRACKED LEAGUES */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setTrackedCollapsed((c) => !c)}
                    className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                  >
                    {trackedCollapsed ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronUp className="w-4 h-4" />
                    )}
                    <span>
                      {lang === 'ckb'
                        ? `خشتەی کورتی خولە زیادکراوەکان (${enabledCount} لە ${leagues.length} چالاکە)`
                        : `Added Tracked Leagues (${enabledCount} of ${leagues.length} active)`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onResetDefaults}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{lang === 'ckb' ? 'گەڕاندنەوەی بنەڕەت' : 'Reset'}</span>
                  </button>
                </div>

                {!trackedCollapsed && (
                  <div className="max-h-52 overflow-y-auto broadcast-scroll">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-[#121B2B] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-1.5 px-3 text-start font-medium w-8">#</th>
                          <th className="py-1.5 px-2 text-start font-medium">
                            {lang === 'ckb' ? 'خول' : 'League'}
                          </th>
                          <th className="py-1.5 px-2 text-start font-medium hidden sm:table-cell">
                            {lang === 'ckb' ? 'وڵات' : 'Country'}
                          </th>
                          <th className="py-1.5 px-2 text-center font-medium w-16">ID</th>
                          <th className="py-1.5 px-3 text-end font-medium w-24">
                            {lang === 'ckb' ? 'دۆخ' : 'Status'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                        {leagues.map((league, idx) => {
                          const cannotDisable = league.enabled && enabledCount <= 1;
                          return (
                            <tr
                              key={league.id}
                              onClick={() => {
                                if (!cannotDisable) onToggleLeague(league.id);
                              }}
                              className={`transition-colors ${
                                cannotDisable ? 'cursor-not-allowed opacity-80' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <td className="py-1.5 px-3 font-mono-tabular text-slate-500 dark:text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="py-1.5 px-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <TeamLogo src={league.logo} name={league.nameEn} size="sm" />
                                  <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[200px]">
                                    {lang === 'ckb' ? league.nameKu : league.nameEn}
                                  </span>
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-slate-600 dark:text-slate-400 hidden sm:table-cell">
                                {lang === 'ckb' ? league.countryKu : league.countryEn}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-500 dark:text-slate-400">
                                {league.id}
                              </td>
                              <td className="py-1.5 px-3 text-end">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap ${
                                    league.enabled
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/35'
                                      : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  {league.enabled && <Check className="w-3 h-3 stroke-[2.5]" />}
                                  <span>
                                    {league.enabled
                                      ? lang === 'ckb'
                                        ? 'چالاک'
                                        : 'Active'
                                      : lang === 'ckb'
                                        ? 'ناچالاک'
                                        : 'Off'}
                                  </span>
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 2. COMPACT TABLE: SUGGESTED POPULAR LEAGUES */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800">
                  <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {lang === 'ckb' ? 'خشتەی خولە پێشنیارکراوەکان' : 'Suggested Leagues Table'}
                  </h3>
                </div>
                <div className="max-h-52 overflow-y-auto broadcast-scroll">
                  <table className="w-full text-xs border-collapse">
                    <thead className="sticky top-0 bg-slate-100 dark:bg-[#121B2B] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-1.5 px-3 text-start font-medium">
                          {lang === 'ckb' ? 'خول' : 'League'}
                        </th>
                        <th className="py-1.5 px-2 text-start font-medium hidden sm:table-cell">
                          {lang === 'ckb' ? 'وڵات' : 'Country'}
                        </th>
                        <th className="py-1.5 px-2 text-center font-medium w-16">ID</th>
                        <th className="py-1.5 px-3 text-end font-medium w-28">
                          {lang === 'ckb' ? 'زیادکردن' : 'Action'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                      {EXTRA_LEAGUE_PRESETS.map((preset) => {
                        const added = existingIds.has(preset.id);
                        return (
                          <tr
                            key={preset.id}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-1.5 px-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <TeamLogo src={preset.logo} name={preset.nameEn} size="sm" />
                                <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[210px]">
                                  {lang === 'ckb' ? preset.nameKu : preset.nameEn}
                                </span>
                              </div>
                            </td>
                            <td className="py-1.5 px-2 text-slate-600 dark:text-slate-400 hidden sm:table-cell">
                              {lang === 'ckb' ? preset.countryKu : preset.countryEn}
                            </td>
                            <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-500 dark:text-slate-400">
                              {preset.id}
                            </td>
                            <td className="py-1.5 px-3 text-end">
                              <button
                                type="button"
                                disabled={added}
                                onClick={() => onAddLeague({ ...preset, enabled: true })}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                  added
                                    ? 'bg-slate-200/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 cursor-default'
                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                }`}
                              >
                                {added ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>{lang === 'ckb' ? 'زیادکراوە' : 'Added'}</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-3 h-3" />
                                    <span>{lang === 'ckb' ? 'زیادکردن' : 'Add'}</span>
                                  </>
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 3. INSTANT GLOBAL LEAGUE SEARCH + TABLE RESULTS */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {lang === 'ckb'
                    ? 'گەڕان و زیادکردنی هەر خولێک'
                    : 'Search & Add Any League'}
                </h3>

                <form onSubmit={handleSearchSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={
                      lang === 'ckb'
                        ? 'ناوی خول یان وڵات بنووسە (بۆ نموونە: عێراق، Brazil, MLS, Champions...)'
                        : 'Type league or country (e.g. Iraq, Brazil, MLS, Europa...)'
                    }
                    className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    disabled={searching}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition-colors shrink-0"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{searching ? '...' : lang === 'ckb' ? 'گەڕان' : 'Search'}</span>
                  </button>
                </form>

                {searchError && <p className="text-xs text-rose-500 dark:text-rose-400">{searchError}</p>}

                {searchQuery.trim().length >= 2 && searchResults.length === 0 && !searching && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'ckb'
                      ? 'هیچ خولێک نەدۆزرایەوە — دەتوانیت بە کۆدی خول (ID) لە خوارەوە زیادی بکەیت.'
                      : 'No matching league found — you can add any competition by numeric ID below.'}
                  </p>
                )}

                {searchResults.length > 0 && (
                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-48 overflow-y-auto broadcast-scroll">
                    <table className="w-full text-xs border-collapse">
                      <thead className="sticky top-0 bg-slate-100 dark:bg-[#121B2B] text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-1.5 px-3 text-start font-medium">
                            {lang === 'ckb' ? 'خول' : 'League'}
                          </th>
                          <th className="py-1.5 px-2 text-start font-medium hidden sm:table-cell">
                            {lang === 'ckb' ? 'وڵات' : 'Country'}
                          </th>
                          <th className="py-1.5 px-2 text-center font-medium w-16">ID</th>
                          <th className="py-1.5 px-3 text-end font-medium w-28">
                            {lang === 'ckb' ? 'زیادکردن' : 'Action'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                        {searchResults.map((res) => {
                          const added = existingIds.has(res.id);
                          return (
                            <tr
                              key={res.id}
                              className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                            >
                              <td className="py-1.5 px-3">
                                <div className="flex items-center gap-2 min-w-0">
                                  <TeamLogo src={res.logo} name={res.name} size="sm" />
                                  <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[210px]">
                                    {lang === 'ckb' && res.nameKu ? res.nameKu : res.name}
                                  </span>
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-slate-600 dark:text-slate-400 hidden sm:table-cell">
                                {lang === 'ckb' && res.countryKu ? res.countryKu : res.country}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-500 dark:text-slate-400">
                                {res.id}
                              </td>
                              <td className="py-1.5 px-3 text-end">
                                <button
                                  type="button"
                                  disabled={added}
                                  onClick={() => handleAddFromSearch(res)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                                    added
                                      ? 'bg-slate-200/70 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 cursor-default'
                                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                  }`}
                                >
                                  {added ? (
                                    <>
                                      <Check className="w-3 h-3" />
                                      <span>{lang === 'ckb' ? 'زیادکراوە' : 'Added'}</span>
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-3 h-3" />
                                      <span>{lang === 'ckb' ? 'زیادکردن' : 'Add'}</span>
                                    </>
                                  )}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <form onSubmit={handleManualAdd} className="flex flex-wrap gap-2 pt-1">
                  <input
                    type="number"
                    min={1}
                    max={99999}
                    value={manualId}
                    onChange={(e) => setManualId(e.target.value)}
                    placeholder={lang === 'ckb' ? 'کۆدی خول (ID)' : 'League ID'}
                    className="w-32 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-tabular placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder={lang === 'ckb' ? 'ناوی خول بە کوردی' : 'Display Name'}
                    className="flex-1 min-w-[160px] bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs font-medium transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'ckb' ? 'زیادکردن بە ID' : 'Add by ID'}</span>
                  </button>
                </form>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
