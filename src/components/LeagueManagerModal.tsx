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
  Sliders,
  Settings2,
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

type SettingsTab = 'general' | 'advanced';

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
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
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
        // Keep instant local matches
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

  const t1 = Math.round(rotationSeconds / 6);
  const t2 = Math.round(rotationSeconds / 3);
  const tHalf = Math.round(rotationSeconds / 2);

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
            className="w-full max-w-4xl max-h-[90dvh] flex flex-col bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-2xl text-slate-900 dark:text-slate-100"
          >
            {/* Header + Segmented Tabs (General Settings vs Advanced Settings) */}
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121B2B] flex flex-col gap-3 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {lang === 'ckb' ? 'ڕێکخستنەکانی پەخش و شاشە' : 'Broadcast & Studio Settings'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {lang === 'ckb'
                      ? 'ڕێکخستنی گشتی بۆ شێوازی شاشە، فۆنت، زمان و هەژمار — ڕێکخستنی پێشکەوتوو بۆ خولەکان و کاتەکان'
                      : 'General display, font, theme & cloud sync — Advanced league & cycle controls'}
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

              {/* Clean Segmented Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveTab('general')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                    activeTab === 'general'
                      ? 'bg-white dark:bg-[#1A2438] text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>{lang === 'ckb' ? 'ڕێکخستنی گشتی (General)' : 'General Settings'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('advanced')}
                  className={`py-2 px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                    activeTab === 'advanced'
                      ? 'bg-white dark:bg-[#1A2438] text-emerald-600 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'ckb' ? 'ڕێکخستنی پێشکەوتوو (Advanced)' : 'Advanced Settings'}
                  </span>
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto broadcast-scroll p-5">
              {activeTab === 'general' ? (
                <div className="space-y-5">
                  {/* Style & Display Modes Card */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wide">
                      {lang === 'ckb' ? 'ستایل و مۆدەکانی پیشاندان' : 'Display Style & Modes'}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Screen Mode */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          {lang === 'ckb' ? 'شێواز و قەبارەی شاشە' : 'Screen Style Mode'}
                        </label>
                        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                          {(
                            [
                              { id: '16x9', labelKu: '16:9 تەلەفزیۆن', labelEn: '16:9 TV' },
                              { id: 'desktop', labelKu: 'دیسکتۆپ', labelEn: 'Desktop' },
                              { id: 'mobile', labelKu: 'مۆبایل', labelEn: 'Mobile' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => onChangeScreenMode(opt.id)}
                              className={`flex-1 py-2 px-2 text-xs rounded-lg transition-colors whitespace-nowrap ${
                                screenMode === opt.id
                                  ? 'bg-emerald-600 text-white font-bold shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                              }`}
                            >
                              {lang === 'ckb' ? opt.labelKu : opt.labelEn}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Theme Mode */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          {lang === 'ckb' ? 'مۆدی ڕەنگی شاشە' : 'Color Theme Mode'}
                        </label>
                        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => onChangeThemeMode('dark')}
                            className={`flex-1 py-2 px-2 text-xs rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                              themeMode === 'dark'
                                ? 'bg-slate-800 text-white font-bold shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            <Moon className="w-3.5 h-3.5" />
                            <span>{lang === 'ckb' ? 'مۆدی تاریک' : 'Dark Mode'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeThemeMode('light')}
                            className={`flex-1 py-2 px-2 text-xs rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                              themeMode === 'light'
                                ? 'bg-amber-500 text-white font-bold shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            <Sun className="w-3.5 h-3.5" />
                            <span>{lang === 'ckb' ? 'مۆدی ڕووناک' : 'Light Mode'}</span>
                          </button>
                        </div>
                      </div>

                      {/* Interface Language */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          {lang === 'ckb' ? 'زمانی ڕووکار' : 'Interface Language'}
                        </label>
                        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => onChangeLang('ckb')}
                            className={`flex-1 py-2 text-xs rounded-lg transition-colors ${
                              lang === 'ckb'
                                ? 'bg-slate-800 dark:bg-slate-700 text-white font-bold'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            کوردی (RTL)
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeLang('en')}
                            className={`flex-1 py-2 text-xs rounded-lg transition-colors ${
                              lang === 'en'
                                ? 'bg-slate-800 dark:bg-slate-700 text-white font-bold'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            English (LTR)
                          </button>
                        </div>
                      </div>

                      {/* Font Family */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                          {lang === 'ckb' ? 'جۆری فۆنت (Font)' : 'Broadcast Font'}
                        </label>
                        <div className="grid grid-cols-2 gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => onChangeFontFamily('kurdistan24')}
                            style={{
                              fontFamily: '"Kurdistan 24 Bold", "IBM Plex Sans Arabic", sans-serif',
                            }}
                            className={`py-2 px-2 text-xs rounded-lg transition-colors flex items-center justify-center ${
                              fontFamily === 'kurdistan24'
                                ? 'bg-emerald-600 text-white font-bold shadow-xs'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            Kurdistan 24 Bold
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeFontFamily('times')}
                            style={{ fontFamily: '"Times New Roman", Times, serif' }}
                            className={`py-2 px-2 text-xs rounded-lg transition-colors flex items-center justify-center ${
                              fontFamily === 'times'
                                ? 'bg-emerald-600 text-white font-bold shadow-xs'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            Times New Roman
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Google Account Cloud Sync */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-3">
                      {lang === 'ckb' ? 'هەژماری گووگڵ و هەڵگرتن لە کلاود' : 'Google Account & Cloud Sync'}
                    </h3>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {user ? (
                        <>
                          <div className="flex items-center gap-3 min-w-0">
                            {user.photoURL ? (
                              <img
                                src={user.photoURL}
                                alt={user.displayName || 'Account'}
                                className="w-10 h-10 rounded-full border border-slate-300 dark:border-slate-700 object-cover shrink-0"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                                <Cloud className="w-5 h-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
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
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors disabled:opacity-60"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>{lang === 'ckb' ? 'دەرچوون' : 'Sign out'}</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                              <Cloud className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                {lang === 'ckb' ? 'هەڵگرتن لە هەژماری گووگڵ' : 'Sync with Google'}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {lang === 'ckb'
                                  ? 'بە گووگڵ بچۆ ژوورەوە بۆ هەڵگرتنی خولەکان و ستایلەکان'
                                  : 'Sign in with Google to save and sync your broadcast settings across devices'}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={authBusy}
                            onClick={() => void signInWithGoogle()}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors disabled:opacity-60 shrink-0"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            <span>{lang === 'ckb' ? 'چوونەژوورەوە بە گووگڵ' : 'Sign in with Google'}</span>
                          </button>
                        </>
                      )}
                    </div>
                    {authError && (
                      <p className="text-xs text-rose-500 dark:text-rose-400 mt-2">{authError}</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Rotation & Sub-Panel Cadence */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {lang === 'ckb' ? 'ماوەی گۆڕینی خول و خشتەکان' : 'Broadcast Cycle & Rotation Speed'}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {lang === 'ckb'
                            ? `بەشی چەپ: خشتەی ١-١٠ (${t1}s) → ١١-٢٠ (${t1}s) → ١٠ یاریزان (${t2}s) → باشترین تیم (${t2}s) | بەشی یاریەکان: ئەمڕۆ و داهاتوو (${tHalf}s) → تەواوبوو (${tHalf}s)`
                            : `Left: Table 1-10 (${t1}s) → 11-20 (${t1}s) → Top 10 Players (${t2}s) → Best Team (${t2}s) | Right: Upcoming (${tHalf}s) → Completed (${tHalf}s)`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                        {[30, 60, 90, 120].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => onChangeRotationSeconds(sec)}
                            className={`px-3 py-1.5 text-xs font-mono-tabular rounded-lg transition-colors ${
                              rotationSeconds === sec
                                ? 'bg-emerald-600 text-white font-bold'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 1. TRACKED LEAGUES */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setTrackedCollapsed((c) => !c)}
                        className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
                      >
                        {trackedCollapsed ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronUp className="w-4 h-4" />
                        )}
                        <span>
                          {lang === 'ckb'
                            ? `خولە چالاککراوەکان (${enabledCount} لە ${leagues.length})`
                            : `Tracked Leagues (${enabledCount} of ${leagues.length} active)`}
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
                                    cannotDisable
                                      ? 'cursor-not-allowed opacity-80'
                                      : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40'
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

                  {/* 2. SUGGESTED LEAGUES */}
                  <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {lang === 'ckb' ? 'خولە پێشنیارکراوەکان' : 'Suggested Leagues'}
                      </h3>
                    </div>
                    <div className="max-h-48 overflow-y-auto broadcast-scroll">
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

                  {/* 3. SEARCH & ADD ANY LEAGUE */}
                  <div className="pt-2 space-y-3">
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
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
                        className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="submit"
                        disabled={searching}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors shrink-0"
                      >
                        <Search className="w-3.5 h-3.5" />
                        <span>{searching ? '...' : lang === 'ckb' ? 'گەڕان' : 'Search'}</span>
                      </button>
                    </form>

                    {searchError && (
                      <p className="text-xs text-rose-500 dark:text-rose-400">{searchError}</p>
                    )}

                    {searchQuery.trim().length >= 2 &&
                      searchResults.length === 0 &&
                      !searching && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {lang === 'ckb'
                            ? 'هیچ خولێک نەدۆزرایەوە — دەتوانیت بە کۆدی خول (ID) لە خوارەوە زیادی بکەیت.'
                            : 'No matching league found — you can add any competition by numeric ID below.'}
                        </p>
                      )}

                    {searchResults.length > 0 && (
                      <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden max-h-48 overflow-y-auto broadcast-scroll">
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
                        className="w-32 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white font-mono-tabular placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      <input
                        type="text"
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder={lang === 'ckb' ? 'ناوی خول بە کوردی' : 'Display Name'}
                        className="flex-1 min-w-[160px] bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-xs font-medium transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{lang === 'ckb' ? 'زیادکردن بە ID' : 'Add by ID'}</span>
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
