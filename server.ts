import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_KNOWN_LEAGUES, DEFAULT_LEAGUES, EXTRA_LEAGUE_PRESETS } from './src/data/leagues.ts';
import {
  getLastTranslationError,
  isGeminiTranslationAvailable,
  translateBundleToSorani,
} from './server/soraniTranslator.ts';
import type {
  ApiLeagueSearchResult,
  BestTeamStats,
  DataSourceMode,
  InjuryItem,
  LeagueBundle,
  LiveGlobalResponse,
  MatchItem,
  NewsItem,
  PlayerStatItem,
  StandingRow,
  TransferItem,
} from './src/types/football.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const API_FOOTBALL_DIRECT_HOST = 'v3.football.api-sports.io';
const API_FOOTBALL_RAPID_HOST = 'api-football-v1.p.rapidapi.com';

function getApiFootballConfig() {
  const key = (process.env.API_FOOTBALL_KEY || '').trim();
  const rawHost = (process.env.API_FOOTBALL_HOST || '').trim().toLowerCase();
  const host =
    rawHost === API_FOOTBALL_RAPID_HOST ? API_FOOTBALL_RAPID_HOST : API_FOOTBALL_DIRECT_HOST;
  const isRapidApi = host === API_FOOTBALL_RAPID_HOST;
  return {
    configured: key.length > 0,
    key,
    host,
    isRapidApi,
  };
}

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
  expiresAt: number;
}

const MAX_SERVER_MAP_ENTRIES = 800;

function setBoundedMap<K, V>(map: Map<K, V>, key: K, value: V, maxEntries = MAX_SERVER_MAP_ENTRIES) {
  if (map.size >= maxEntries && !map.has(key)) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) {
      map.delete(oldestKey);
    }
  }
  map.set(key, value);
}

const bundleCache = new Map<number, CacheEntry<LeagueBundle>>();
const soraniBundleCache = new Map<number, { sourceFetchedAt: number; data: LeagueBundle }>();
const inFlightBundles = new Map<number, Promise<LeagueBundle>>();
const liveGlobalCache: { entry: CacheEntry<LiveGlobalResponse> | null } = { entry: null };
const newsFeedCache: { entry: CacheEntry<NewsItem[]> | null } = { entry: null };
const transferNewsCache: { entry: CacheEntry<NewsItem[]> | null } = { entry: null };
const transfersCache = new Map<number, CacheEntry<TransferItem[]>>();
const playerLeadersCache = new Map<
  number,
  CacheEntry<{ topScorers: PlayerStatItem[]; topAssists: PlayerStatItem[] }>
>();
const injuriesCache = new Map<number, CacheEntry<InjuryItem[]>>();
const espnAthleteExtrasCache = new Map<
  string,
  { yellowCards: number; redCards: number; photo: string; expiresAt: number }
>();
const espnLeadersCache = new Map<
  string,
  CacheEntry<{ topScorers: PlayerStatItem[]; topAssists: PlayerStatItem[] }>
>();
const wikiPlayerPhotoCache = new Map<string, { url: string; expiresAt: number }>();
let wikiPhotoFetchChain: Promise<void> = Promise.resolve();

let latestRateLimitRemaining: number | null = null;
let apiFootballCooldownUntil = 0;
const apiFootballBlockedSeasons = new Map<number, number>(); // season -> expiresAt

const UKR_TEAM_LOGOS: Record<string, string> = {
  'Shakhtar Donetsk': 'https://r2.thesportsdb.com/images/media/team/badge/sqrxsr1421791799.png',
  'Shakhtar D': 'https://r2.thesportsdb.com/images/media/team/badge/sqrxsr1421791799.png',
  'Dynamo Kyiv': 'https://r2.thesportsdb.com/images/media/team/badge/ktbncx1781158762.png',
  'Zorya': 'https://r2.thesportsdb.com/images/media/team/badge/pvppfe1785305666.png',
  'Zorya Luhansk': 'https://r2.thesportsdb.com/images/media/team/badge/pvppfe1785305666.png',
  'Veres Rivne': 'https://r2.thesportsdb.com/images/media/team/badge/i0gdag1791992866.png',
  'Obolon Kyiv': 'https://r2.thesportsdb.com/images/media/team/badge/kp9xq81751734322.png',
  'Obolon': 'https://r2.thesportsdb.com/images/media/team/badge/kp9xq81751734322.png',
  'LNZ Cherkasy': 'https://r2.thesportsdb.com/images/media/team/badge/599dyl1660849995.png',
  'Polissya': 'https://r2.thesportsdb.com/images/media/team/badge/6r8o5l1725171180.png',
  'FC Polissya': 'https://r2.thesportsdb.com/images/media/team/badge/6r8o5l1725171180.png',
  'Polissya Zhytomyr': 'https://r2.thesportsdb.com/images/media/team/badge/6r8o5l1725171180.png',
  'Bukovyna': 'https://r2.thesportsdb.com/images/media/team/badge/tfjplc1660849983.png',
  'Bukovyna Chernivtsi': 'https://r2.thesportsdb.com/images/media/team/badge/tfjplc1660849983.png',
  'Chornomorets': 'https://r2.thesportsdb.com/images/media/team/badge/uvvsyw1447696161.png',
  'Chornomorets Odesa': 'https://r2.thesportsdb.com/images/media/team/badge/uvvsyw1447696161.png',
  'Epitsentr': 'https://r2.thesportsdb.com/images/media/team/badge/abxdfe1724215373.png',
  'Karpaty Lviv': 'https://r2.thesportsdb.com/images/media/team/badge/rsptsu1447696881.png',
  'Kharkiv': 'https://r2.thesportsdb.com/images/media/team/badge/f8b1r61782016714.png',
  'Metalist 1925 Kharkiv': 'https://r2.thesportsdb.com/images/media/team/badge/f8b1r61782016714.png',
  'Kolos Kovalivka': 'https://r2.thesportsdb.com/images/media/team/badge/42hl731573324390.png',
  'Kolos': 'https://r2.thesportsdb.com/images/media/team/badge/42hl731573324390.png',
  'Kryvbas KR': 'https://r2.thesportsdb.com/images/media/team/badge/2e11ks1681107496.png',
  'Kryvbas': 'https://r2.thesportsdb.com/images/media/team/badge/2e11ks1681107496.png',
  'Kudrivka': 'https://r2.thesportsdb.com/images/media/team/badge/2cijmk1724176898.png',
  'Livyi Bereh': 'https://r2.thesportsdb.com/images/media/team/badge/m5ilwc1690271500.png',
  'Livyi Bereh Kyiv': 'https://r2.thesportsdb.com/images/media/team/badge/m5ilwc1690271500.png',
};

const WIKI_TEAM_LOGO_ALLOWLIST: Record<string, string> = {
  'newroz': 'https://upload.wikimedia.org/wikipedia/en/thumb/e/e9/Newroz_SC_logo.svg/330px-Newroz_SC_logo.svg.png',
  'al-zawraa': 'https://upload.wikimedia.org/wikipedia/en/thumb/c/c0/Al-Zawraa_SC_logo.svg/330px-Al-Zawraa_SC_logo.svg.png',
  'erbil': 'https://upload.wikimedia.org/wikipedia/en/thumb/1/15/Erbil_SC_logo.svg/330px-Erbil_SC_logo.svg.png',
  'ghaz-al-shamal': 'https://upload.wikimedia.org/wikipedia/en/thumb/b/b9/Ghaz_Al-Shamal_SC_logo.svg/330px-Ghaz_Al-Shamal_SC_logo.svg.png',
  'zakho': 'https://upload.wikimedia.org/wikipedia/en/thumb/c/cc/Zakho_SC_logo.svg/330px-Zakho_SC_logo.svg.png',
  'al-talaba': 'https://upload.wikimedia.org/wikipedia/en/thumb/3/34/Al-Talaba_SC_logo.svg/330px-Al-Talaba_SC_logo.svg.png',
  'naft-maysan': 'https://upload.wikimedia.org/wikipedia/en/thumb/f/fe/Naft_Maysan_SC_logo.svg/330px-Naft_Maysan_SC_logo.svg.png',
  'karbala': 'https://upload.wikimedia.org/wikipedia/en/thumb/b/bd/Karbala_SC_logo.svg/330px-Karbala_SC_logo.svg.png',
  'al-shamal': 'https://upload.wikimedia.org/wikipedia/en/thumb/8/8f/Al-Shamal_SC_logo.svg/330px-Al-Shamal_SC_logo.svg.png',
  'neftchi-fergana': 'https://upload.wikimedia.org/wikipedia/en/thumb/7/71/Neftchi-2022-08.png/330px-Neftchi-2022-08.png',
  'shabab-al-ahli': 'https://upload.wikimedia.org/wikipedia/en/thumb/0/02/Shabab_Al_Ahli_logo.svg/330px-Shabab_Al_Ahli_logo.svg.png',
};

const IRQ_TEAM_LOGOS: Record<string, string> = {
  'Al-Karma': 'https://r2.thesportsdb.com/images/media/team/badge/ket79n1727194865.png',
  'Newroz': '/api/team-logo/newroz',
  'Al-Naft': 'https://r2.thesportsdb.com/images/media/team/badge/0ztynp1727195446.png',
  'Al-Zawraa': '/api/team-logo/al-zawraa',
  'Al-Shorta': 'https://r2.thesportsdb.com/images/media/team/badge/357uy81782794401.png',
  'Al-Jolan': 'https://r2.thesportsdb.com/images/media/team/badge/3m8aoq1786942038.png',
  'Erbil': '/api/team-logo/erbil',
  'Duhok': 'https://r2.thesportsdb.com/images/media/team/badge/4j4o8h1727195057.png',
  'Al-Minaa': 'https://r2.thesportsdb.com/images/media/team/badge/ih73d51792706401.png',
  'Al-Quwa Al-Jawiya': 'https://r2.thesportsdb.com/images/media/team/badge/oyq9801617889653.png',
  'Al-Quwa': 'https://r2.thesportsdb.com/images/media/team/badge/oyq9801617889653.png',
  'Ghaz Al-Shamal': '/api/team-logo/ghaz-al-shamal',
  'Al-Mosul': 'https://r2.thesportsdb.com/images/media/team/badge/7khvw01780420866.png',
  'Zakho': '/api/team-logo/zakho',
  'Al-Talaba': '/api/team-logo/al-talaba',
  'Diyala': 'https://r2.thesportsdb.com/images/media/team/badge/55dls91727194652.png',
  'Al-Gharraf': 'https://r2.thesportsdb.com/images/media/team/badge/yxrk491757871844.png',
  'Al-Karkh': 'https://r2.thesportsdb.com/images/media/team/badge/8rvvp81635870328.png',
  'Al-Kahrabaa': 'https://r2.thesportsdb.com/images/media/team/badge/rba8g11727195828.png',
  'Naft Maysan': '/api/team-logo/naft-maysan',
  'Karbala': '/api/team-logo/karbala',
};

const IRQ_CANONICAL_TEAM_NAME: Record<string, string> = {
  'Quwa Al Jawiya': 'Al-Quwa Al-Jawiya',
  'Al Quwa Al Jawiya': 'Al-Quwa Al-Jawiya',
  'Al Mosoul': 'Al-Mosul',
  "Mina'a Basra": 'Al-Minaa',
  'Al Shorta Baghdad': 'Al-Shorta',
  'Al Shorta': 'Al-Shorta',
  'Erbil FC': 'Erbil',
  'Al Zawraa Baghdad': 'Al-Zawraa',
  'Al Zawraa': 'Al-Zawraa',
  'Al Talaba Baghdad': 'Al-Talaba',
  'Al Talaba': 'Al-Talaba',
  'Al Garaf': 'Al-Gharraf',
  'Al Karma': 'Al-Karma',
  'Al Julan': 'Al-Jolan',
  'Karkh SC': 'Al-Karkh',
  'Al Karkh': 'Al-Karkh',
  'Al Kahrabaa': 'Al-Kahrabaa',
  'Gas Alshimal': 'Ghaz Al-Shamal',
  'Ghaz Al Shamal': 'Ghaz Al-Shamal',
  'Karbalaa': 'Karbala',
  'Al Naft': 'Al-Naft',
  'Zakho': 'Zakho',
  'Duhok': 'Duhok',
  'Diyala': 'Diyala',
  'Naft Maysan': 'Naft Maysan',
  'Newroz': 'Newroz',
};

function normalizeIraqTeamName(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return 'Unknown';
  if (IRQ_CANONICAL_TEAM_NAME[clean]) return IRQ_CANONICAL_TEAM_NAME[clean];
  const lower = clean.toLowerCase();
  for (const [alias, canonical] of Object.entries(IRQ_CANONICAL_TEAM_NAME)) {
    if (alias.toLowerCase() === lower) return canonical;
  }
  return clean;
}

function resolveIraqTeamLogo(name: string): string {
  const canonical = normalizeIraqTeamName(name);
  return IRQ_TEAM_LOGOS[canonical] || IRQ_TEAM_LOGOS[name] || '';
}

const AFC_TEAM_LOGOS: Record<string, string> = {
  'Jeonbuk Hyundai Motors': 'https://r2.thesportsdb.com/images/media/team/badge/8jif3b1747853225.png',
  'Jeonbuk': 'https://r2.thesportsdb.com/images/media/team/badge/8jif3b1747853225.png',
  'Cong An Ha Noi': 'https://r2.thesportsdb.com/images/media/team/badge/bwld2x1755751111.png',
  'Công An Hà Nội': 'https://r2.thesportsdb.com/images/media/team/badge/bwld2x1755751111.png',
  'Daejeon Hana Citizen FC': 'https://r2.thesportsdb.com/images/media/team/badge/o9z6eq1589558557.png',
  'Daejeon Hana Citizen': 'https://r2.thesportsdb.com/images/media/team/badge/o9z6eq1589558557.png',
  'Daejeon': 'https://r2.thesportsdb.com/images/media/team/badge/o9z6eq1589558557.png',
  'Pakhtakor': 'https://r2.thesportsdb.com/images/media/team/badge/k0d31l1782687509.png',
  'Tractor': 'https://r2.thesportsdb.com/images/media/team/badge/url13x1722468959.png',
  'Esteghlal FC': 'https://r2.thesportsdb.com/images/media/team/badge/kfsec31795880437.png',
  'Esteghlal': 'https://r2.thesportsdb.com/images/media/team/badge/kfsec31795880437.png',
  'Al-Shamal': '/api/team-logo/al-shamal',
  'Neftchi Fergana': '/api/team-logo/neftchi-fergana',
  'Shabab Al Ahli': '/api/team-logo/shabab-al-ahli',
};

const HOME_TEAM_STADIUMS: Record<string, string> = {
  // Ukrainian Premier League (2026-27)
  'Shakhtar Donetsk': 'Arena Lviv',
  'Shakhtar D': 'Arena Lviv',
  'Dynamo Kyiv': 'Stadion Dynamo imeni Lobanovskoho',
  'Zorya': 'Stadion Dynamo imeni Lobanovskoho',
  'Zorya Luhansk': 'Stadion Dynamo imeni Lobanovskoho',
  'Polissya': 'Tsentralnyi Stadion',
  'Polissya Zhytomyr': 'Tsentralnyi Stadion',
  'FC Polissya Zhytomyr': 'Tsentralnyi Stadion',
  'Karpaty Lviv': 'Stadion Ukraina',
  'Chornomorets': 'Stadion Chornomorets',
  'Chornomorets Odesa': 'Stadion Chornomorets',
  'Bukovyna': 'Stadion Bukovyna',
  'Bukovyna Chernivtsi': 'Stadion Bukovyna',
  'LNZ Cherkasy': 'Cherkasy Arena',
  'Veres Rivne': 'Stadion Avanhard',
  'Kudrivka': 'Stadion Avanhard',
  'FC Kudrivka': 'Stadion Avanhard',
  'Obolon Kyiv': 'Obolon Arena',
  'Obolon': 'Obolon Arena',
  'Kolos Kovalivka': 'Stadion Kolos',
  'Livyi Bereh': 'Arena Livyi Bereh',
  'Livyi Bereh Kyiv': 'Arena Livyi Bereh',
  'Kharkiv': 'Arena Livyi Bereh',
  'FC Kharkiv': 'Arena Livyi Bereh',
  'Metalist 1925 Kharkiv': 'Arena Livyi Bereh',
  'Kryvbas KR': 'Stadion Hirnyk',
  'Kryvbas Kryvyi Rih': 'Stadion Hirnyk',
  'Epitsentr': 'Stadion imeni Tonkocheyeva',
  'Epitsentr Kamianets-Podilskyi': 'Stadion imeni Tonkocheyeva',

  // Iraq Stars League (2026-27)
  'Al-Gharraf': 'Al-Nasiriya International Stadium',
  'Al-Jolan': 'Al-Jolan Stadium',
  'Al-Kahrabaa': 'Al-Zawraa Stadium',
  'Al-Karkh': 'Sharar Haidar Stadium',
  'Al-Karma': 'Al-Jolan Stadium',
  'Al-Minaa': 'Al-Minaa Olympic Stadium',
  'Al-Mosul': 'Franso Hariri Stadium',
  'Al-Naft': 'Sharar Haidar Stadium',
  'Al-Quwa Al-Jawiya': 'Al-Madina Stadium',
  'Al-Quwa': 'Al-Madina Stadium',
  'Al-Shorta': 'Al-Shorta Stadium',
  'Al-Talaba': 'Al-Madina Stadium',
  'Al-Zawraa': 'Al-Zawraa Stadium',
  'Diyala': 'Diyala Stadium',
  'Duhok': 'Duhok Stadium',
  'Erbil': 'Franso Hariri Stadium',
  'Ghaz Al-Shamal': 'Newroz Stadium',
  'Karbala': 'Karbala International Stadium',
  'Naft Maysan': 'Maysan Olympic Stadium',
  'Newroz': 'Newroz Stadium',
  'Zakho': 'Zakho International Stadium',
};

function resolveMatchVenue(homeTeamName: string, rawVenue?: string): string {
  const cleaned = (rawVenue || '').trim();
  if (cleaned) return cleaned;
  return HOME_TEAM_STADIUMS[homeTeamName.trim()] || '';
}

const SINGLE_YEAR_LEAGUE_IDS = new Set([1, 4, 9, 253, 71, 128]);

function formatSeasonLabel(
  seasonYear: number | null,
  leagueId: number,
  startDate?: string,
  endDate?: string
): string {
  if (startDate && endDate) {
    const sy = new Date(startDate).getUTCFullYear();
    const ey = new Date(endDate).getUTCFullYear();
    if (!Number.isNaN(sy) && !Number.isNaN(ey) && ey > sy) {
      return `${sy}-${ey}`;
    }
    if (!Number.isNaN(sy)) return String(sy);
  }
  const yr = seasonYear || getDefaultSeasonYear();
  if (SINGLE_YEAR_LEAGUE_IDS.has(leagueId)) {
    return String(yr);
  }
  return `${yr}-${yr + 1}`;
}

function computeCurrentRound(
  standings: StandingRow[],
  liveMatches: MatchItem[],
  upcomingMatches: MatchItem[],
  recentMatches: MatchItem[]
): number | null {
  for (const m of [...liveMatches, ...upcomingMatches, ...recentMatches]) {
    if (m.round) {
      const numMatch = m.round.match(/(\d+)\s*$/);
      if (numMatch) {
        const parsed = Number.parseInt(numMatch[1], 10);
        if (!Number.isNaN(parsed) && parsed > 0) return parsed;
      }
    }
  }
  if (standings.length === 0) return null;
  const counts = new Map<number, number>();
  let maxPlayed = 0;
  for (const row of standings) {
    if (row.played > maxPlayed) maxPlayed = row.played;
    counts.set(row.played, (counts.get(row.played) || 0) + 1);
  }
  if (maxPlayed === 0) return null;
  let modePlayed = maxPlayed;
  let modeFreq = 0;
  for (const [p, freq] of counts.entries()) {
    if (freq > modeFreq) {
      modeFreq = freq;
      modePlayed = p;
    }
  }
  const fourDaysMs = Date.now() + 4 * 24 * 60 * 60 * 1000;
  const hasImminentRound =
    liveMatches.length > 0 || upcomingMatches.some((m) => m.timestamp <= fourDaysMs);
  if (hasImminentRound && maxPlayed <= modePlayed + 1) {
    return modePlayed + 1;
  }
  return maxPlayed;
}

const logoBufferCache = new Map<string, { data: Buffer; contentType: string; expiresAt: number }>();
let wikiLogoFetchChain: Promise<void> = Promise.resolve();

function resolveFallbackTeamLogo(name: string): string {
  const clean = name.trim();
  return UKR_TEAM_LOGOS[clean] || IRQ_TEAM_LOGOS[clean] || AFC_TEAM_LOGOS[clean] || '';
}

function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/api/team-logo/')) return trimmed;
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('http://')) return trimmed.replace('http://', 'https://');
  return '';
}

function stripHtmlAndDecode(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function safeExternalUrl(url: unknown): string {
  if (typeof url !== 'string') return '#';
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '#';
  }
  return '#';
}

function formatYmdOffset(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

function getDefaultSeasonYear(): number {
  const now = new Date();
  // European / major seasons run Aug–May; e.g. Dec 2026 -> 2026, Feb 2027 -> 2026
  return now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

async function fetchJsonWithTimeout<T>(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs = 10000
): Promise<{ ok: boolean; status: number; data: T | null; headers: Headers }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        ...headers,
      },
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed: T | null = null;
    try {
      parsed = JSON.parse(text) as T;
    } catch {
      parsed = null;
    }
    return { ok: res.ok, status: res.status, data: parsed, headers: res.headers };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      headers: new Headers(),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callApiFootball<T>(endpointPath: string): Promise<{
  ok: boolean;
  data: T | null;
  error?: string;
}> {
  const cfg = getApiFootballConfig();
  if (!cfg.configured) {
    return { ok: false, data: null, error: 'API_FOOTBALL_KEY missing' };
  }

  if (Date.now() < apiFootballCooldownUntil) {
    return { ok: false, data: null, error: 'API-Football rate-limit cooldown active' };
  }

  const base = cfg.isRapidApi
    ? `https://${API_FOOTBALL_RAPID_HOST}/v3`
    : `https://${API_FOOTBALL_DIRECT_HOST}`;

  const url = `${base}${endpointPath}`;
  const authHeaders: Record<string, string> = cfg.isRapidApi
    ? {
        'x-rapidapi-key': cfg.key,
        'x-rapidapi-host': API_FOOTBALL_RAPID_HOST,
      }
    : {
        'x-apisports-key': cfg.key,
      };

  const res = await fetchJsonWithTimeout<{
    response?: T;
    errors?: Record<string, string> | string[];
  }>(url, authHeaders, 12000);

  const remainingHeader = res.headers.get('x-ratelimit-requests-remaining');
  if (remainingHeader !== null && !Number.isNaN(Number(remainingHeader))) {
    latestRateLimitRemaining = Number(remainingHeader);
  }

  if (!res.ok || !res.data) {
    return { ok: false, data: null, error: `HTTP ${res.status}` };
  }

  const errorsObj = res.data.errors;
  const hasErrors = Array.isArray(errorsObj)
    ? errorsObj.length > 0
    : Boolean(errorsObj && Object.keys(errorsObj).length > 0);

  const isEmptyResponse =
    res.data.response === undefined ||
    res.data.response === null ||
    (Array.isArray(res.data.response) && res.data.response.length === 0);

  if (hasErrors && isEmptyResponse) {
    const errText = JSON.stringify(errorsObj);
    const lowerErr = errText.toLowerCase();
    if (lowerErr.includes('suspended')) {
      apiFootballCooldownUntil = Date.now() + 6 * 60 * 60 * 1000;
    } else if (lowerErr.includes('ratelimit') || lowerErr.includes('minute')) {
      apiFootballCooldownUntil = Date.now() + 35 * 1000;
    }
    if (lowerErr.includes('do not have access to this season')) {
      const seasonMatch = endpointPath.match(/season=(\d{4})/);
      if (seasonMatch) {
        apiFootballBlockedSeasons.set(
          Number.parseInt(seasonMatch[1], 10),
          Date.now() + 6 * 60 * 60 * 1000
        );
      }
    }
    return { ok: false, data: null, error: errText };
  }

  return { ok: true, data: (res.data.response ?? null) as T | null };
}

const LIVE_STATUSES = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'SUSP', 'INT', 'LIVE']);
const FINISHED_STATUSES = new Set(['FT', 'AET', 'PEN']);

interface ApiFixtureRaw {
  fixture: {
    id: number;
    date: string;
    timestamp: number;
    venue?: { name?: string };
    status: { short: string; long: string; elapsed: number | null };
  };
  league: {
    id: number;
    name: string;
    logo: string;
    round?: string;
  };
  teams: {
    home: { id: number; name: string; logo: string; winner?: boolean | null };
    away: { id: number; name: string; logo: string; winner?: boolean | null };
  };
  goals: { home: number | null; away: number | null };
  events?: Array<{
    time?: { elapsed?: number; extra?: number | null };
    team?: { id?: number };
    player?: { name?: string };
    type?: string;
    detail?: string;
  }>;
}

function mapApiFixture(raw: ApiFixtureRaw): MatchItem {
  const short = raw.fixture.status.short || 'NS';
  return {
    id: raw.fixture.id,
    leagueId: raw.league.id,
    leagueName: raw.league.name,
    leagueLogo: sanitizeImageUrl(raw.league.logo),
    date: raw.fixture.date,
    timestamp: raw.fixture.timestamp * 1000,
    statusShort: short,
    statusLong: raw.fixture.status.long || short,
    elapsed: raw.fixture.status.elapsed,
    isLive: LIVE_STATUSES.has(short),
    isFinished: FINISHED_STATUSES.has(short),
    venue: raw.fixture.venue?.name || '',
    round: raw.league.round || '',
    homeTeam: {
      id: raw.teams.home.id,
      name: raw.teams.home.name,
      logo: sanitizeImageUrl(raw.teams.home.logo),
      winner: raw.teams.home.winner ?? null,
    },
    awayTeam: {
      id: raw.teams.away.id,
      name: raw.teams.away.name,
      logo: sanitizeImageUrl(raw.teams.away.logo),
      winner: raw.teams.away.winner ?? null,
    },
    goals: {
      home: raw.goals.home,
      away: raw.goals.away,
    },
    events: (raw.events || [])
      .filter((e) => e.type === 'Goal' || e.type === 'Card')
      .slice(-4)
      .map((e) => ({
        minute: e.time?.elapsed || 0,
        extraMinute: e.time?.extra ?? null,
        type: e.type || 'Event',
        detail: e.detail || '',
        playerName: e.player?.name || '',
        teamId: e.team?.id || 0,
      })),
  };
}

function computeBestTeam(
  standings: StandingRow[],
  cleanSheets?: number | null
): BestTeamStats | null {
  if (standings.length === 0) return null;
  const top = standings[0];
  const winRate = top.played > 0 ? Math.round((top.win / top.played) * 100) : 0;
  const goalsPerMatch = top.played > 0 ? (top.goalsFor / top.played).toFixed(2) : '0.00';
  return {
    teamId: top.teamId,
    teamName: top.teamName,
    teamLogo: top.teamLogo,
    rank: top.rank,
    points: top.points,
    played: top.played,
    win: top.win,
    draw: top.draw,
    loss: top.loss,
    goalsFor: top.goalsFor,
    goalsAgainst: top.goalsAgainst,
    goalDiff: top.goalDiff,
    winRate,
    goalsPerMatch,
    cleanSheets: cleanSheets ?? null,
    form: top.form,
  };
}

interface ClubProfileInfo {
  foundedYear: string | null;
  stadium: string | null;
  stadiumCapacity: string | null;
  manager: string | null;
  achievements: string[];
}

const clubProfileCache = new Map<string, { data: ClubProfileInfo; expiresAt: number }>();

function cleanWikiValue(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/<ref[\s\S]*?<\/ref>/gi, '')
    .replace(/<ref[^>]*\/>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]+)\]\]/g, '$1')
    .replace(/\{\{(?:nowrap|small|lang[^|]*)\|([^}]+)\}\}/gi, '$1')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/<br\s*\/?>/gi, ', ')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned === 'undefined') return null;
  return cleaned.split(',')[0].trim() || null;
}

const KNOWN_CLUB_TROPHIES: Record<string, string[]> = {
  'real madrid': [
    'crown|36|La Liga|لالیگا',
    'trophy|15|Champions League|پاڵەوانانی ئەوروپا',
    'award|20|Copa del Rey|جامی شا',
    'star|13|Supercopa|سوپەرکۆپا',
    'globe|5|Club World Cup|جامی جیهانی',
    'star|6|UEFA Super Cup|سوپەری ئەوروپا',
  ],
  'barcelona': [
    'crown|28|La Liga|لالیگا',
    'trophy|5|Champions League|پاڵەوانانی ئەوروپا',
    'award|32|Copa del Rey|جامی شا',
    'star|16|Supercopa|سوپەرکۆپا',
    'globe|3|Club World Cup|جامی جیهانی',
    'star|5|UEFA Super Cup|سوپەری ئەوروپا',
  ],
  'atletico madrid': [
    'crown|11|La Liga|لالیگا',
    'trophy|3|Europa League|یۆرۆپا لیگ',
    'award|10|Copa del Rey|جامی شا',
    'star|3|UEFA Super Cup|سوپەری ئەوروپا',
  ],
  'bayern munich': [
    'crown|34|Bundesliga|بوندسلیگا',
    'trophy|6|Champions League|پاڵەوانانی ئەوروپا',
    'award|20|DFB-Pokal|جامی ئەڵمانیا',
    'star|10|DFL-Supercup|سوپەری ئەڵمانیا',
    'globe|2|Club World Cup|جامی جیهانی',
    'star|2|UEFA Super Cup|سوپەری ئەوروپا',
  ],
  'borussia dortmund': [
    'crown|8|German Titles|خولی ئەڵمانیا',
    'trophy|1|Champions League|پاڵەوانانی ئەوروپا',
    'award|5|DFB-Pokal|جامی ئەڵمانیا',
    'star|6|DFL-Supercup|سوپەری ئەڵمانیا',
  ],
  'bayer leverkusen': [
    'crown|1|Bundesliga|بوندسلیگا',
    'trophy|1|UEFA Cup|جامی ئەوروپا',
    'award|2|DFB-Pokal|جامی ئەڵمانیا',
    'star|1|DFL-Supercup|سوپەری ئەڵمانیا',
  ],
  'arsenal': [
    'crown|13|League Titles|خولی ئینگلیزی',
    'award|14|FA Cup|جامی ئێف ئەی',
    'trophy|2|League Cup|جامی کاراباو',
    'star|17|Community Shield|قەڵغانی خێرخوازی',
  ],
  'liverpool': [
    'crown|20|League Titles|خولی ئینگلیزی',
    'trophy|6|Champions League|پاڵەوانانی ئەوروپا',
    'award|8|FA Cup|جامی ئێف ئەی',
    'trophy|10|League Cup|جامی کاراباو',
    'star|4|UEFA Super Cup|سوپەری ئەوروپا',
    'globe|1|Club World Cup|جامی جیهانی',
  ],
  'manchester city': [
    'crown|10|League Titles|خولی ئینگلیزی',
    'trophy|1|Champions League|پاڵەوانانی ئەوروپا',
    'award|7|FA Cup|جامی ئێف ئەی',
    'trophy|8|League Cup|جامی کاراباو',
    'globe|1|Club World Cup|جامی جیهانی',
    'star|7|Community Shield|قەڵغانی خێرخوازی',
  ],
  'manchester united': [
    'crown|20|League Titles|خولی ئینگلیزی',
    'trophy|3|Champions League|پاڵەوانانی ئەوروپا',
    'award|13|FA Cup|جامی ئێف ئەی',
    'trophy|6|League Cup|جامی کاراباو',
    'star|21|Community Shield|قەڵغانی خێرخوازی',
    'globe|1|Club World Cup|جامی جیهانی',
  ],
  'chelsea': [
    'crown|6|League Titles|خولی ئینگلیزی',
    'trophy|2|Champions League|پاڵەوانانی ئەوروپا',
    'trophy|2|Europa League|یۆرۆپا لیگ',
    'award|8|FA Cup|جامی ئێف ئەی',
    'trophy|5|League Cup|جامی کاراباو',
    'globe|1|Club World Cup|جامی جیهانی',
  ],
  'inter milan': [
    'crown|20|Serie A|سێریا ئەی',
    'trophy|3|Champions League|پاڵەوانانی ئەوروپا',
    'award|9|Coppa Italia|جامی ئیتاڵیا',
    'star|8|Supercoppa|سوپەری ئیتاڵیا',
    'trophy|3|UEFA Cup|جامی ئەوروپا',
  ],
  'ac milan': [
    'crown|19|Serie A|سێریا ئەی',
    'trophy|7|Champions League|پاڵەوانانی ئەوروپا',
    'award|5|Coppa Italia|جامی ئیتاڵیا',
    'star|8|Supercoppa|سوپەری ئیتاڵیا',
    'star|5|UEFA Super Cup|سوپەری ئەوروپا',
  ],
  'juventus': [
    'crown|36|Serie A|سێریا ئەی',
    'trophy|2|Champions League|پاڵەوانانی ئەوروپا',
    'award|15|Coppa Italia|جامی ئیتاڵیا',
    'star|9|Supercoppa|سوپەری ئیتاڵیا',
    'trophy|3|UEFA Cup|جامی ئەوروپا',
  ],
  'napoli': [
    'crown|4|Serie A|سێریا ئەی',
    'award|6|Coppa Italia|جامی ئیتاڵیا',
    'star|2|Supercoppa|سوپەری ئیتاڵیا',
    'trophy|1|UEFA Cup|جامی ئەوروپا',
  ],
  'lazio': [
    'crown|2|Serie A|سێریا ئەی',
    'award|7|Coppa Italia|جامی ئیتاڵیا',
    'star|5|Supercoppa|سوپەری ئیتاڵیا',
    'trophy|1|UEFA Super Cup|سوپەری ئەوروپا',
  ],
  'as roma': [
    'crown|3|Serie A|سێریا ئەی',
    'award|9|Coppa Italia|جامی ئیتاڵیا',
    'star|2|Supercoppa|سوپەری ئیتاڵیا',
    'trophy|1|Conference League|کۆنفرانس لیگ',
  ],
  'paris saint-germain': [
    'crown|13|Ligue 1|لیگ 1',
    'trophy|1|Champions League|پاڵەوانانی ئەوروپا',
    'award|16|Coupe de France|جامی فەرەنسا',
    'trophy|9|Coupe de la Ligue|جامی خول',
    'star|13|Trophée des Champions|سوپەری فەرەنسا',
  ],
  'al-hilal': [
    'crown|19|Saudi League|خولی سعودی',
    'trophy|4|AFC Champions League|پاڵەوانانی ئاسیا',
    'award|11|King Cup|جامی شا',
    'star|5|Saudi Super Cup|سوپەری سعودی',
    'trophy|2|Asian Super Cup|سوپەری ئاسیا',
  ],
  'al-nassr': [
    'crown|9|Saudi League|خولی سعودی',
    'award|6|King Cup|جامی شا',
    'star|2|Saudi Super Cup|سوپەری سعودی',
    'trophy|1|Arab Champions Cup|جامی عەرەب',
  ],
  'al-ittihad': [
    'crown|10|Saudi League|خولی سعودی',
    'trophy|2|AFC Champions League|پاڵەوانانی ئاسیا',
    'award|10|King Cup|جامی شا',
    'star|1|Saudi Super Cup|سوپەری سعودی',
  ],
  'shakhtar donetsk': [
    'crown|15|Ukrainian League|خولی ئۆکرانی',
    'award|14|Ukrainian Cup|جامی ئۆکرانیا',
    'star|9|Super Cup|سوپەری ئۆکرانیا',
    'trophy|1|UEFA Cup|جامی ئەوروپا',
  ],
  'dynamo kyiv': [
    'crown|16|Ukrainian League|خولی ئۆکرانی',
    'award|13|Ukrainian Cup|جامی ئۆکرانیا',
    'star|9|Super Cup|سوپەری ئۆکرانیا',
    'trophy|2|Cup Winners Cup|جامی براوەکانی ئەوروپا',
  ],
  'al-shorta': [
    'crown|7|Iraq League|خولی عێراق',
    'award|1|Iraq Cup|جامی عێراق',
    'star|1|Iraq Super Cup|سوپەری عێراق',
  ],
  'al-zawraa': [
    'crown|14|Iraq League|خولی عێراق',
    'award|16|Iraq Cup|جامی عێراق',
    'star|5|Iraq Super Cup|سوپەری عێراق',
  ],
  'al-quwa al-jawiya': [
    'crown|7|Iraq League|خولی عێراق',
    'trophy|3|AFC Cup|جامی ئاسیا',
    'award|6|Iraq Cup|جامی عێراق',
    'star|2|Iraq Super Cup|سوپەری عێراق',
  ],
  'erbil': [
    'crown|4|Iraq League|خولی عێراق',
  ],
  'duhok': [
    'crown|1|Iraq League|خولی عێراق',
    'trophy|1|Gulf Club Cup|جامی کەنداو',
  ],
};

const COMP_PATTERNS: Array<{
  regex: RegExp;
  kind: string;
  en: string;
  ku: string;
}> = [
  { regex: /uefa champions league|champions league|european cup/i, kind: 'trophy', en: 'Champions League', ku: 'پاڵەوانانی ئەوروپا' },
  { regex: /afc champions league/i, kind: 'trophy', en: 'AFC Champions League', ku: 'پاڵەوانانی ئاسیا' },
  { regex: /europa league|uefa cup/i, kind: 'trophy', en: 'Europa League', ku: 'یۆرۆپا لیگ' },
  { regex: /conference league/i, kind: 'trophy', en: 'Conference League', ku: 'کۆنفرانس لیگ' },
  { regex: /club world cup/i, kind: 'globe', en: 'Club World Cup', ku: 'جامی جیهانی' },
  { regex: /uefa super cup/i, kind: 'star', en: 'UEFA Super Cup', ku: 'سوپەری ئەوروپا' },
  { regex: /la liga/i, kind: 'crown', en: 'La Liga', ku: 'لالیگا' },
  { regex: /premier league|first division/i, kind: 'crown', en: 'League Titles', ku: 'نازناوی خول' },
  { regex: /serie a/i, kind: 'crown', en: 'Serie A', ku: 'سێریا ئەی' },
  { regex: /bundesliga/i, kind: 'crown', en: 'Bundesliga', ku: 'بوندسلیگا' },
  { regex: /ligue 1/i, kind: 'crown', en: 'Ligue 1', ku: 'لیگ 1' },
  { regex: /copa del rey/i, kind: 'award', en: 'Copa del Rey', ku: 'جامی شا' },
  { regex: /fa cup/i, kind: 'award', en: 'FA Cup', ku: 'جامی ئێف ئەی' },
  { regex: /league cup|efl cup/i, kind: 'trophy', en: 'League Cup', ku: 'جامی خول' },
  { regex: /coppa italia/i, kind: 'award', en: 'Coppa Italia', ku: 'جامی ئیتاڵیا' },
  { regex: /dfb-pokal/i, kind: 'award', en: 'DFB-Pokal', ku: 'جامی ئەڵمانیا' },
  { regex: /coupe de france/i, kind: 'award', en: 'Coupe de France', ku: 'جامی فەرەنسا' },
  { regex: /supercopa|supercup|supercoppa|community shield|trophée des champions/i, kind: 'star', en: 'Super Cup', ku: 'جامی سوپەر' },
  { regex: /league titles?|national championships?/i, kind: 'crown', en: 'League Titles', ku: 'نازناوی خول' },
  { regex: /trophies|major honours|major trophies/i, kind: 'trophy', en: 'Total Trophies', ku: 'کۆی نازناوەکان' },
];

const WORD_NUMBERS: Record<string, string> = {
  once: '1',
  one: '1',
  two: '2',
  twice: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
};

function buildCompactAchievements(teamName: string, extract: string): string[] {
  const norm = teamName
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|ssc|vfb|vfl)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const aliasMap: Record<string, string> = {
    'inter': 'inter milan',
    'internazionale': 'inter milan',
    'milan': 'ac milan',
    'roma': 'as roma',
    'atlético madrid': 'atletico madrid',
    'bayern': 'bayern munich',
    'bayern münchen': 'bayern munich',
    'psg': 'paris saint-germain',
    'man city': 'manchester city',
    'man united': 'manchester united',
    'man utd': 'manchester united',
    'al hilal': 'al-hilal',
    'al nassr': 'al-nassr',
    'al ittihad': 'al-ittihad',
    'al shorta': 'al-shorta',
    'al zawraa': 'al-zawraa',
    'al quwa al jawiya': 'al-quwa al-jawiya',
    'quwa al jawiya': 'al-quwa al-jawiya',
  };

  const canonicalKey = aliasMap[norm] || norm;
  if (KNOWN_CLUB_TROPHIES[canonicalKey]) {
    return KNOWN_CLUB_TROPHIES[canonicalKey].slice(0, 6);
  }
  if (KNOWN_CLUB_TROPHIES[teamName.trim().toLowerCase()]) {
    return KNOWN_CLUB_TROPHIES[teamName.trim().toLowerCase()].slice(0, 6);
  }

  if (!extract) return [];

  const results: string[] = [];
  const usedLabels = new Set<string>();

  for (const comp of COMP_PATTERNS) {
    if (results.length >= 6) break;
    const compMatch = extract.match(
      new RegExp(
        `(?:(\\d+|once|one|two|twice|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\\s+(?:[a-z\\s-]{0,18})?(${comp.regex.source})|(${comp.regex.source})(?:\\s*\\((\\d+)\\)|\\s+(once|one|two|twice|three|four|five|six|seven|eight|nine|ten)\\s+times?))`,
        'i'
      )
    );
    if (compMatch) {
      const rawNum = (compMatch[1] || compMatch[4] || compMatch[5] || '').toLowerCase();
      const count = WORD_NUMBERS[rawNum] || (/^\d+$/.test(rawNum) ? rawNum : '');
      if (count && !usedLabels.has(comp.en)) {
        usedLabels.add(comp.en);
        results.push(`${comp.kind}|${count}|${comp.en}|${comp.ku}`);
      }
    }
  }

  if (results.length === 0) {
    const totalMatch = extract.match(/(\d+)\s+(?:major\s+)?(?:trophies|honours|titles)/i);
    if (totalMatch?.[1]) {
      results.push(`trophy|${totalMatch[1]}|Major Trophies|نازناوی گەورە`);
    }
  }

  return results.slice(0, 6);
}

async function fetchClubProfile(teamName: string): Promise<ClubProfileInfo> {
  const cacheKey = teamName.trim().toLowerCase();
  const cached = clubProfileCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const profile: ClubProfileInfo = {
    foundedYear: null,
    stadium: null,
    stadiumCapacity: null,
    manager: null,
    achievements: [],
  };

  try {
    const searchQuery = `${teamName} football club`;
    const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      searchQuery
    )}&gsrlimit=1&prop=extracts|revisions&exintro=1&explaintext=1&rvprop=content&rvslots=main&rvsection=0&redirects=1&format=json`;

    const [wikiRes, sportsDbRes] = await Promise.all([
      fetchJsonWithTimeout<{
        query?: {
          pages?: Record<
            string,
            {
              title?: string;
              extract?: string;
              revisions?: Array<{ slots?: { main?: { '*'?: string } } }>;
            }
          >;
        };
      }>(
        wikiUrl,
        { 'User-Agent': 'KurdishFootballBroadcast/1.0 (https://github.com)' },
        2800
      ),
      fetchJsonWithTimeout<{
        teams?: Array<{
          strSport?: string;
          intFormedYear?: string;
          strStadium?: string;
          intStadiumCapacity?: string;
        }>;
      }>(
        `https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encodeURIComponent(
          teamName
        )}`,
        {},
        2500
      ),
    ]);

    const sportsTeam =
      sportsDbRes.data?.teams?.find((t) => t.strSport === 'Soccer') ||
      sportsDbRes.data?.teams?.[0];
    if (sportsTeam) {
      if (sportsTeam.intFormedYear && /^\d{4}$/.test(sportsTeam.intFormedYear)) {
        profile.foundedYear = sportsTeam.intFormedYear;
      }
      if (sportsTeam.strStadium) {
        profile.stadium = sportsTeam.strStadium;
      }
      if (sportsTeam.intStadiumCapacity && Number(sportsTeam.intStadiumCapacity) > 0) {
        profile.stadiumCapacity = Number(sportsTeam.intStadiumCapacity).toLocaleString('en-US');
      }
    }

    const pages = wikiRes.data?.query?.pages || {};
    const page = Object.values(pages)[0];
    if (page) {
      const infobox = page.revisions?.[0]?.slots?.main?.['*'] || '';
      const foundedMatch = infobox.match(/founded\s*=\s*[\s\S]{0,120}?((?:18|19|20)\d{2})/i);
      if (foundedMatch?.[1]) {
        profile.foundedYear = foundedMatch[1];
      }
      const groundMatch = infobox.match(/(?:ground|stadium)\s*=\s*([^\n]+)/i);
      const parsedGround = cleanWikiValue(groundMatch?.[1]);
      if (parsedGround) {
        profile.stadium = parsedGround;
      }
      const capMatch = infobox.match(/capacity\s*=\s*([\d,]{3,9})/i);
      if (capMatch?.[1]) {
        profile.stadiumCapacity = capMatch[1];
      }
      const mgrMatch = infobox.match(/(?:manager|coach)\s*=\s*([^\n]+)/i);
      const parsedMgr = cleanWikiValue(mgrMatch?.[1]);
      if (parsedMgr) {
        profile.manager = parsedMgr;
      }

      const extract = (page.extract || '').replace(/\s+/g, ' ').trim();
      profile.achievements = buildCompactAchievements(teamName, extract);
    } else {
      profile.achievements = buildCompactAchievements(teamName, '');
    }
  } catch {
    profile.achievements = buildCompactAchievements(teamName, '');
  }

  clubProfileCache.set(cacheKey, {
    data: profile,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  });
  return profile;
}

async function computeBestTeamWithProfile(
  standings: StandingRow[],
  cleanSheets?: number | null
): Promise<BestTeamStats | null> {
  const base = computeBestTeam(standings, cleanSheets);
  if (!base) return null;
  const profile = await fetchClubProfile(base.teamName);
  return {
    ...base,
    foundedYear: profile.foundedYear,
    stadium: profile.stadium,
    stadiumCapacity: profile.stadiumCapacity,
    manager: profile.manager,
    achievements: profile.achievements,
  };
}

function getLeagueQualificationFallback(leagueId: number, rank: number, totalTeams: number): string {
  if (leagueId === 140) {
    // La Liga (5 UCL spots with European Performance Spot, 6 UEL, 7 UECL, bottom 3 relegation)
    if (rank <= 5) return 'Champions League';
    if (rank === 6) return 'Europa League';
    if (rank === 7) return 'Conference League qualifying';
    if (totalTeams >= 18 && rank >= totalTeams - 2) return 'Relegation';
    return '';
  }
  if (leagueId === 39 || leagueId === 78 || leagueId === 135) {
    if (rank <= 4) return 'Champions League';
    if (rank === 5 || (leagueId !== 39 && rank === 6)) return 'Europa League';
    if (leagueId !== 39 && rank === 7) return 'Conference League qualifying';
    if (totalTeams === 18 && rank === 16) return 'Relegation playoff';
    if (totalTeams >= 16 && rank >= totalTeams - (totalTeams === 18 ? 1 : 2)) return 'Relegation';
    return '';
  }
  if (leagueId === 61) {
    if (rank <= 3) return 'Champions League';
    if (rank === 4) return 'Champions League qualifying';
    if (rank <= 6) return 'Europa League';
    if (rank === 7) return 'Conference League qualifying';
    if (totalTeams >= 18 && rank === totalTeams - 2) return 'Relegation playoff';
    if (totalTeams >= 18 && rank >= totalTeams - 1) return 'Relegation';
    return '';
  }
  if (leagueId === 88) {
    if (rank <= 2) return 'Champions League';
    if (rank === 3) return 'Champions League qualifying';
    if (rank === 4) return 'Europa League qualifying';
    if (rank === 5) return 'Conference League qualifying';
    if (totalTeams >= 16 && rank === totalTeams - 2) return 'Relegation playoffs';
    if (totalTeams >= 16 && rank >= totalTeams - 1) return 'Relegation';
    return '';
  }
  if (leagueId === 94 || leagueId === 203) {
    if (rank === 1) return 'Champions League';
    if (rank === 2) return 'Champions League qualifying';
    if (rank === 3) return 'Europa League qualifying';
    if (rank === 4) return 'Conference League qualifying';
    if (leagueId === 94 && totalTeams >= 16 && rank === totalTeams - 2) return 'Relegation playoff';
    if (totalTeams >= 16 && rank >= totalTeams - (leagueId === 94 ? 1 : 2)) return 'Relegation';
    return '';
  }
  if (leagueId === 333) {
    if (rank === 1) return 'Champions League qualifying';
    if (rank === 2 || rank === 3) return 'Conference League qualifying';
    if (totalTeams >= 14 && (rank === totalTeams - 3 || rank === totalTeams - 2)) return 'Relegation playoff';
    if (totalTeams >= 14 && rank >= totalTeams - 1) return 'Relegation';
    return '';
  }
  if (leagueId === 179) {
    if (rank <= 2) return 'Champions League qualifying';
    if (rank <= 4) return 'Conference League qualifying';
    if (totalTeams >= 10 && rank === totalTeams - 1) return 'Relegation playoff';
    if (totalTeams >= 10 && rank === totalTeams) return 'Relegation';
    return '';
  }
  if (leagueId === 307) {
    // Saudi Pro League: Top 3 AFC Champions League Elite, bottom 3 Relegation
    if (rank <= 3) return 'AFC Champions League Elite';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'Relegation';
    return '';
  }
  if (leagueId === 542) {
    // Iraq Stars League: Rank 1 AFC Champions League Elite, 2-3 Regional Cup, bottom 4 Relegation
    if (rank === 1) return 'AFC Champions League Elite';
    if (rank <= 3) return 'Arab Club Champions Cup';
    if (totalTeams >= 18 && rank >= totalTeams - 3) return 'Relegation';
    return '';
  }
  if (leagueId === 2 || leagueId === 3 || leagueId === 848) {
    if (rank <= 8) return 'Qualifies for round of 16';
    if (rank <= 24) return 'Knockout phase playoffs';
    return 'Eliminated';
  }
  if (leagueId === 40 || leagueId === 79 || leagueId === 141 || leagueId === 136 || leagueId === 62) {
    if (rank <= 2) return 'Promotion';
    if (rank <= 6) return 'Promotion playoffs';
    if (totalTeams >= 18 && rank >= totalTeams - 2) return 'Relegation';
    return '';
  }
  if (leagueId === 71) {
    if (rank <= 4) return 'Copa Libertadores';
    if (rank <= 6) return 'Copa Libertadores qualifiers';
    if (rank <= 12) return 'Copa Sudamericana';
    if (totalTeams >= 18 && rank >= totalTeams - 3) return 'Relegation';
    return '';
  }
  if (leagueId === 128) {
    if (rank <= 3) return 'Copa Libertadores';
    if (rank <= 9) return 'Copa Sudamericana';
    return '';
  }
  if (leagueId === 262) {
    if (rank <= 6) return 'Liguilla Quarter-finals';
    if (rank <= 10) return 'Play-In';
    return '';
  }
  if (leagueId === 253) {
    if (rank <= 7) return 'Playoffs';
    if (rank <= 9) return 'Wild Card';
    return '';
  }
  return '';
}

function parseRssXml(xml: string, sourceName: string): NewsItem[] {
  const items: NewsItem[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  let idx = 0;
  for (const match of itemMatches) {
    if (idx >= 25) break;
    const block = match[1] || '';
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
    const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
    const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const mediaMatch =
      block.match(/<media:thumbnail[^>]*url=["']([^"']+)["']/i) ||
      block.match(/<enclosure[^>]*url=["']([^"']+)["']/i);

    const title = stripHtmlAndDecode(titleMatch?.[1] || '');
    const summary = stripHtmlAndDecode(descMatch?.[1] || '');
    const url = safeExternalUrl(stripHtmlAndDecode(linkMatch?.[1] || ''));
    const pubDate = stripHtmlAndDecode(dateMatch?.[1] || '');
    const imageUrl = sanitizeImageUrl(mediaMatch?.[1] || '');

    if (title) {
      items.push({
        id: `${sourceName}-${idx}-${title.slice(0, 16)}`,
        title,
        summary,
        source: sourceName,
        publishedAt: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
        url,
        imageUrl: imageUrl || undefined,
      });
      idx += 1;
    }
  }
  return items;
}

async function fetchGlobalFootballNews(): Promise<NewsItem[]> {
  if (newsFeedCache.entry && Date.now() < newsFeedCache.entry.expiresAt) {
    return newsFeedCache.entry.data;
  }

  const feeds = [
    { url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', source: 'BBC Sport' },
    { url: 'https://www.espn.com/espn/rss/soccer/news', source: 'ESPN FC' },
  ];

  const results = await Promise.all(
    feeds.map(async (feed) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(feed.url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) return [];
        const text = await res.text();
        return parseRssXml(text, feed.source);
      } catch {
        return [];
      }
    })
  );

  const combined = results.flat().sort((a, b) => {
    return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
  });

  if (combined.length > 0) {
    newsFeedCache.entry = {
      data: combined,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
    };
    return combined;
  }

  return newsFeedCache.entry?.data || [];
}

async function fetchTransferHeadlines(): Promise<NewsItem[]> {
  if (transferNewsCache.entry && Date.now() < transferNewsCache.entry.expiresAt) {
    return transferNewsCache.entry.data;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch('https://feeds.bbci.co.uk/sport/football/gossip/rss.xml', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const xml = await res.text();
      const parsed = parseRssXml(xml, 'BBC Transfers')
        .slice(0, 8)
        .map((item) => ({
          ...item,
          title: item.title.replace(/\s*-\s*(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)'s gossip\s*$/i, '').trim(),
        }));
      if (parsed.length > 0) {
        transferNewsCache.entry = {
          data: parsed,
          fetchedAt: Date.now(),
          expiresAt: Date.now() + 15 * 60 * 1000,
        };
        return parsed;
      }
    }
  } catch {
    // ignore transient RSS failure
  }

  return transferNewsCache.entry?.data || [];
}

async function fetchEspnNews(espnSlug?: string): Promise<NewsItem[]> {
  if (!espnSlug) return [];
  interface EspnNewsResp {
    articles?: Array<{
      id?: number;
      headline?: string;
      description?: string;
      published?: string;
      links?: { web?: { href?: string } };
      images?: Array<{ url?: string }>;
    }>;
  }
  const res = await fetchJsonWithTimeout<EspnNewsResp>(
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(espnSlug)}/news`,
    {},
    8000
  );
  if (!res.ok || !res.data?.articles) return [];
  return res.data.articles.slice(0, 10).map((art, i) => ({
    id: `espn-${espnSlug}-${art.id || i}`,
    title: stripHtmlAndDecode(art.headline || ''),
    summary: stripHtmlAndDecode(art.description || ''),
    source: 'ESPN FC',
    publishedAt: art.published || new Date().toISOString(),
    url: safeExternalUrl(art.links?.web?.href || '#'),
    imageUrl: sanitizeImageUrl(art.images?.[0]?.url || '') || undefined,
  }));
}

async function queryWikiThumbnail(searchQuery: string): Promise<string> {
  const url =
    `https://en.wikipedia.org/w/api.php?action=query&generator=search` +
    `&gsrsearch=${encodeURIComponent(searchQuery)}` +
    `&gsrlimit=2&prop=pageimages&piprop=thumbnail&pithumbsize=320&format=json`;
  const res = await fetchJsonWithTimeout<{
    query?: {
      pages?: Record<string, { index?: number; thumbnail?: { source?: string } }>;
    };
  }>(url, { 'User-Agent': 'KurdishFootballBroadcastBot/1.0 (https://kurdfootball.app)' }, 5500);
  if (!res.ok || !res.data?.query?.pages) return '';
  const pages = Object.values(res.data.query.pages).sort(
    (a, b) => (a.index ?? 99) - (b.index ?? 99)
  );
  for (const p of pages) {
    const thumb = sanitizeImageUrl(p.thumbnail?.source || '');
    if (thumb) return thumb;
  }
  return '';
}

async function fetchPlayerPhotoFromWiki(playerName: string): Promise<string> {
  const cleanName = (playerName || '').trim();
  if (!cleanName || cleanName === 'Unknown') return '';

  const cacheKey = cleanName.toLowerCase();
  const cached = wikiPlayerPhotoCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.url;
  }

  const runFetch = async (): Promise<string> => {
    const innerCached = wikiPlayerPhotoCache.get(cacheKey);
    if (innerCached && Date.now() < innerCached.expiresAt) {
      return innerCached.url;
    }

    await new Promise((r) => setTimeout(r, 140));
    try {
      let thumb = await queryWikiThumbnail(`${cleanName} footballer`);
      if (!thumb) {
        await new Promise((r) => setTimeout(r, 120));
        thumb = await queryWikiThumbnail(cleanName);
      }
      setBoundedMap(wikiPlayerPhotoCache, cacheKey, {
        url: thumb,
        expiresAt: Date.now() + (thumb ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000),
      });
      return thumb;
    } catch {
      return '';
    }
  };

  const resultPromise = wikiPhotoFetchChain.then(runFetch, runFetch);
  wikiPhotoFetchChain = resultPromise.then(
    () => undefined,
    () => undefined
  );
  return resultPromise;
}

async function fetchEspnAthleteCards(
  athleteId: string,
  espnSlug: string
): Promise<{ yellowCards: number; redCards: number }> {
  if (!athleteId) return { yellowCards: 0, redCards: 0 };
  try {
    interface EspnAthleteStatsResp {
      categories?: Array<{
        names?: string[];
        statistics?: Array<{
          leagueSlug?: string;
          season?: { year?: number };
          stats?: string[];
        }>;
      }>;
    }
    const res = await fetchJsonWithTimeout<EspnAthleteStatsResp>(
      `https://site.web.api.espn.com/apis/common/v3/sports/soccer/athletes/${encodeURIComponent(athleteId)}/stats`,
      {},
      5500
    );
    const cat = res.data?.categories?.[0];
    if (!res.ok || !cat?.names || !Array.isArray(cat.statistics) || cat.statistics.length === 0) {
      return { yellowCards: 0, redCards: 0 };
    }
    const ycIdx = cat.names.indexOf('YC');
    const rcIdx = cat.names.indexOf('RC');
    const matchingRows = cat.statistics.filter((s) => s.leagueSlug === espnSlug);
    const targetRow =
      matchingRows.sort((a, b) => (b.season?.year || 0) - (a.season?.year || 0))[0] ||
      cat.statistics[0];
    const statsArr = targetRow?.stats || [];
    const yc = ycIdx >= 0 ? Number.parseInt(statsArr[ycIdx] || '0', 10) : 0;
    const rc = rcIdx >= 0 ? Number.parseInt(statsArr[rcIdx] || '0', 10) : 0;
    return {
      yellowCards: Number.isNaN(yc) ? 0 : yc,
      redCards: Number.isNaN(rc) ? 0 : rc,
    };
  } catch {
    return { yellowCards: 0, redCards: 0 };
  }
}

async function enrichEspnPlayers(
  players: PlayerStatItem[],
  espnSlug: string,
  fetchPhotoCount: number
): Promise<PlayerStatItem[]> {
  return Promise.all(
    players.map(async (p, idx) => {
      const cacheKey = `${espnSlug}:${p.playerId}`;
      const cached = espnAthleteExtrasCache.get(cacheKey);
      const needsPhoto = idx < fetchPhotoCount;

      if (cached && Date.now() < cached.expiresAt && (!needsPhoto || cached.photo)) {
        return {
          ...p,
          playerPhoto: cached.photo || p.playerPhoto,
          yellowCards: cached.yellowCards,
          redCards: cached.redCards,
        };
      }

      const [cards, wikiPhoto] = await Promise.all([
        fetchEspnAthleteCards(String(p.playerId), espnSlug),
        needsPhoto
          ? cached?.photo
            ? Promise.resolve(cached.photo)
            : fetchPlayerPhotoFromWiki(p.playerName)
          : Promise.resolve(cached?.photo || ''),
      ]);

      setBoundedMap(espnAthleteExtrasCache, cacheKey, {
        yellowCards: cards.yellowCards,
        redCards: cards.redCards,
        photo: wikiPhoto,
        expiresAt: Date.now() + 6 * 60 * 60 * 1000,
      });

      return {
        ...p,
        playerPhoto: wikiPhoto || p.playerPhoto,
        yellowCards: cards.yellowCards,
        redCards: cards.redCards,
      };
    })
  );
}

async function fetchEspnPlayerLeaders(
  espnSlug?: string
): Promise<{ topScorers: PlayerStatItem[]; topAssists: PlayerStatItem[] }> {
  if (!espnSlug) return { topScorers: [], topAssists: [] };

  const cached = espnLeadersCache.get(espnSlug);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  interface EspnStatsResp {
    stats?: Array<{
      name?: string;
      leaders?: Array<{
        value?: number;
        athlete?: {
          id?: string;
          displayName?: string;
          team?: {
            id?: string;
            displayName?: string;
            logos?: Array<{ href?: string }>;
          };
          statistics?: Array<{ name?: string; value?: number }>;
        };
      }>;
    }>;
  }

  const res = await fetchJsonWithTimeout<EspnStatsResp>(
    `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(espnSlug)}/statistics`,
    {},
    8000
  );

  if (!res.ok || !Array.isArray(res.data?.stats)) {
    return cached?.data || { topScorers: [], topAssists: [] };
  }

  const mapLeaders = (statName: string): PlayerStatItem[] => {
    const group = res.data?.stats?.find((s) => s.name === statName);
    if (!group?.leaders) return [];
    return group.leaders.slice(0, 10).map((entry, idx) => {
      const statsMap = new Map<string, number>();
      (entry.athlete?.statistics || []).forEach((st) => {
        if (st.name && typeof st.value === 'number') {
          statsMap.set(st.name, st.value);
        }
      });
      const tName = entry.athlete?.team?.displayName || '';
      return {
        playerId: Number(entry.athlete?.id || idx + 1),
        playerName: entry.athlete?.displayName || 'Unknown',
        teamId: Number(entry.athlete?.team?.id || 0),
        teamName: tName,
        teamLogo:
          sanitizeImageUrl(entry.athlete?.team?.logos?.[0]?.href || '') ||
          resolveFallbackTeamLogo(tName),
        goals: statsMap.get('totalGoals') ?? (statName === 'goalsLeaders' ? entry.value ?? 0 : 0),
        assists: statsMap.get('goalAssists') ?? (statName === 'assistsLeaders' ? entry.value ?? 0 : 0),
        appearances: statsMap.get('appearances') ?? 0,
        yellowCards: 0,
        redCards: 0,
        rating: null,
      };
    });
  };

  const topScorers = await enrichEspnPlayers(mapLeaders('goalsLeaders'), espnSlug, 10);
  const topAssists: PlayerStatItem[] = [];

  const payload = { topScorers, topAssists };
  if (topScorers.length > 0 || topAssists.length > 0) {
    espnLeadersCache.set(espnSlug, {
      data: payload,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + 20 * 60 * 1000,
    });
  }
  return payload;
}

interface EspnScoreboardResp {
  season?: { year?: number };
  leagues?: Array<{
    season?: { year?: number; startDate?: string; endDate?: string };
  }>;
  events?: Array<{
    id: string;
    date: string;
    name: string;
    status?: {
      type?: { state?: string; shortDetail?: string; description?: string; completed?: boolean };
      displayClock?: string;
    };
    competitions?: Array<{
      venue?: { fullName?: string };
      competitors?: Array<{
        id: string;
        homeAway: 'home' | 'away';
        winner?: boolean;
        score?: string;
        team?: { id: string; displayName?: string; shortDisplayName?: string; logo?: string };
      }>;
    }>;
  }>;
}

function mapEspnEvents(
  events: EspnScoreboardResp['events'],
  leagueId: number,
  leagueName: string,
  leagueLogo: string
): MatchItem[] {
  const mapped: MatchItem[] = [];
  (events || []).forEach((ev) => {
    const comp = ev.competitions?.[0];
    const home = comp?.competitors?.find((c) => c.homeAway === 'home');
    const away = comp?.competitors?.find((c) => c.homeAway === 'away');
    if (!home || !away) return;
    const state = ev.status?.type?.state || 'pre';
    const descLower = (ev.status?.type?.description || ev.status?.type?.shortDetail || '').toLowerCase();
    if (state === 'pre' && (descLower.includes('postponed') || descLower.includes('canceled') || descLower.includes('cancelled'))) {
      return;
    }
    const isLive = state === 'in';
    const isFinished = state === 'post' || Boolean(ev.status?.type?.completed);
    const clockNum = Number.parseInt(ev.status?.displayClock || '', 10);

    const homeName = home.team?.shortDisplayName || home.team?.displayName || 'Home';
    const awayName = away.team?.shortDisplayName || away.team?.displayName || 'Away';

    mapped.push({
      id: Number(ev.id) || stableHashId(ev.id || `${homeName}-${awayName}-${ev.date}`),
      leagueId,
      leagueName,
      leagueLogo,
      date: ev.date,
      timestamp: new Date(ev.date).getTime(),
      statusShort: isLive ? 'LIVE' : isFinished ? 'FT' : 'NS',
      statusLong: ev.status?.type?.shortDetail || ev.status?.type?.description || '',
      elapsed: isLive && !Number.isNaN(clockNum) ? clockNum : null,
      isLive,
      isFinished,
      venue: resolveMatchVenue(home.team?.displayName || homeName, comp?.venue?.fullName || ''),
      homeTeam: {
        id: Number(home.team?.id || 0),
        name: homeName,
        logo:
          sanitizeImageUrl(home.team?.logo || '') ||
          resolveFallbackTeamLogo(homeName) ||
          resolveFallbackTeamLogo(home.team?.displayName || ''),
        winner: home.winner ?? null,
      },
      awayTeam: {
        id: Number(away.team?.id || 0),
        name: awayName,
        logo:
          sanitizeImageUrl(away.team?.logo || '') ||
          resolveFallbackTeamLogo(awayName) ||
          resolveFallbackTeamLogo(away.team?.displayName || ''),
        winner: away.winner ?? null,
      },
      goals: {
        home: isLive || isFinished ? Number(home.score ?? 0) : null,
        away: isLive || isFinished ? Number(away.score ?? 0) : null,
      },
    });
  });
  return mapped;
}

function parseBbcInitialData(html: string): Record<string, { data?: unknown }> | null {
  const m = html.match(/window\.__INITIAL_DATA__="(.*?)";/);
  if (!m?.[1]) return null;
  try {
    const unescaped = JSON.parse(`"${m[1]}"`) as string;
    const parsed = JSON.parse(unescaped) as { data?: Record<string, { data?: unknown }> };
    return parsed?.data || null;
  } catch {
    return null;
  }
}

async function fetchTextWithTimeout(url: string, timeoutMs = 9500): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; KurdishFootballBroadcast/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: controller.signal,
    });
    if (!res.ok) return '';
    return await res.text();
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

function stableHashId(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h) || 1;
}

async function fetchBbcFallbackBundle(
  leagueId: number,
  bbcSlug: string,
  apiNote?: string
): Promise<LeagueBundle> {
  const known = ALL_KNOWN_LEAGUES.find((l) => l.id === leagueId);
  const cfg = getApiFootballConfig();

  const now = new Date();
  const currYm = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const prevYm = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const twoWeeksLater = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const nextYm = `${twoWeeksLater.getUTCFullYear()}-${String(twoWeeksLater.getUTCMonth() + 1).padStart(2, '0')}`;

  const [tableHtml, currFixturesHtml, prevFixturesHtml, nextFixturesHtml, scorersHtml, rssNews, transferHeadlines] =
    await Promise.all([
      fetchTextWithTimeout(`https://www.bbc.com/sport/football/${encodeURIComponent(bbcSlug)}/table`),
      fetchTextWithTimeout(
        `https://www.bbc.com/sport/football/${encodeURIComponent(bbcSlug)}/scores-fixtures/${currYm}`
      ),
      fetchTextWithTimeout(
        `https://www.bbc.com/sport/football/${encodeURIComponent(bbcSlug)}/scores-fixtures/${prevYm}`
      ),
      nextYm !== currYm
        ? fetchTextWithTimeout(
            `https://www.bbc.com/sport/football/${encodeURIComponent(bbcSlug)}/scores-fixtures/${nextYm}`
          )
        : Promise.resolve(''),
      fetchTextWithTimeout(
        `https://www.bbc.com/sport/football/${encodeURIComponent(bbcSlug)}/top-scorers`
      ),
      fetchGlobalFootballNews(),
      fetchTransferHeadlines(),
    ]);

  const standings: StandingRow[] = [];
  const tableData = parseBbcInitialData(tableHtml);
  if (tableData) {
    const tableKey = Object.keys(tableData).find((k) => k.startsWith('football-table'));
    const tbl = (tableKey ? tableData[tableKey]?.data : null) as {
      tournaments?: Array<{
        stages?: Array<{
          rounds?: Array<{
            participants?: Array<{
              urn?: string;
              rank?: number;
              name?: string;
              shortName?: string;
              rankStatus?: string;
              points?: number;
              matchesPlayed?: number;
              wins?: number;
              draws?: number;
              losses?: number;
              goalsScoredFor?: number;
              goalsScoredAgainst?: number;
              goalDifference?: number;
              formGuide?: Array<{ value?: string }>;
            }>;
          }>;
        }>;
      }>;
    } | null;

    const participants = tbl?.tournaments?.[0]?.stages?.[0]?.rounds?.[0]?.participants || [];
    participants.forEach((p, idx) => {
      const name = p.name || p.shortName || 'Unknown';
      const logo = resolveFallbackTeamLogo(name) || resolveFallbackTeamLogo(p.shortName || '');
      standings.push({
        rank: p.rank || idx + 1,
        teamId: stableHashId(p.urn || name),
        teamName: name,
        teamLogo: logo,
        played: p.matchesPlayed ?? 0,
        win: p.wins ?? 0,
        draw: p.draws ?? 0,
        loss: p.losses ?? 0,
        goalsFor: p.goalsScoredFor ?? 0,
        goalsAgainst: p.goalsScoredAgainst ?? 0,
        goalDiff: p.goalDifference ?? 0,
        points: p.points ?? 0,
        form: (p.formGuide || []).map((f) => f.value || '').join(''),
        description: p.rankStatus || '',
      });
    });
  }

  interface BbcEventRaw {
    id?: string;
    startDateTime?: string;
    status?: string;
    winner?: string;
    periodLabel?: { value?: string };
    home?: { id?: string; fullName?: string; shortName?: string; score?: string };
    away?: { id?: string; fullName?: string; shortName?: string; score?: string };
  }

  const allEvents: BbcEventRaw[] = [];
  const seenEventIds = new Set<string>();
  for (const html of [currFixturesHtml, prevFixturesHtml, nextFixturesHtml]) {
    const fData = parseBbcInitialData(html);
    if (!fData) continue;
    const fk = Object.keys(fData).find((k) => k.startsWith('sport-data-scores-fixtures'));
    const eg = (fk ? (fData[fk]?.data as { eventGroups?: Array<{ secondaryGroups?: Array<{ events?: BbcEventRaw[] }> }> })?.eventGroups : null) || [];
    for (const grp of eg) {
      for (const sg of grp.secondaryGroups || []) {
        for (const ev of sg.events || []) {
          if (ev.id && !seenEventIds.has(ev.id)) {
            seenEventIds.add(ev.id);
            allEvents.push(ev);
          }
        }
      }
    }
  }

  const mappedMatches: MatchItem[] = [];
  for (const ev of allEvents) {
    if (!ev.home || !ev.away || !ev.startDateTime) continue;
    if (ev.status === 'Postponed' || ev.status === 'Cancelled') continue;
    const isLive = ev.status === 'MidEvent' || ev.status === 'Live';
    const isFinished = ev.status === 'PostEvent';
    const homeName = ev.home.fullName || ev.home.shortName || 'Home';
    const awayName = ev.away.fullName || ev.away.shortName || 'Away';
    const homeLogo =
      resolveFallbackTeamLogo(homeName) || resolveFallbackTeamLogo(ev.home.shortName || '');
    const awayLogo =
      resolveFallbackTeamLogo(awayName) || resolveFallbackTeamLogo(ev.away.shortName || '');
    const homeScore =
      ev.home.score !== undefined ? Number.parseInt(String(ev.home.score), 10) : null;
    const awayScore =
      ev.away.score !== undefined ? Number.parseInt(String(ev.away.score), 10) : null;

    mappedMatches.push({
      id: stableHashId(ev.id || `${homeName}-${awayName}-${ev.startDateTime}`),
      leagueId,
      leagueName: known?.nameEn || bbcSlug,
      leagueLogo: known?.logo || '',
      date: ev.startDateTime,
      timestamp: new Date(ev.startDateTime).getTime(),
      statusShort: isLive ? 'LIVE' : isFinished ? 'FT' : 'NS',
      statusLong: ev.periodLabel?.value || ev.status || '',
      elapsed: null,
      isLive,
      isFinished,
      venue: resolveMatchVenue(homeName, ''),
      homeTeam: {
        id: stableHashId(ev.home.id || homeName),
        name: homeName,
        logo: homeLogo,
        winner: ev.winner === 'home' ? true : ev.winner === 'away' ? false : null,
      },
      awayTeam: {
        id: stableHashId(ev.away.id || awayName),
        name: awayName,
        logo: awayLogo,
        winner: ev.winner === 'away' ? true : ev.winner === 'home' ? false : null,
      },
      goals: {
        home: isLive || isFinished ? (Number.isNaN(homeScore as number) ? 0 : homeScore) : null,
        away: isLive || isFinished ? (Number.isNaN(awayScore as number) ? 0 : awayScore) : null,
      },
    });
  }

  const liveMatches = mappedMatches.filter((m) => m.isLive);
  const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const allFinished = mappedMatches
    .filter((m) => m.isFinished)
    .sort((a, b) => b.timestamp - a.timestamp);
  const recentWindow = allFinished.filter((m) => m.timestamp >= fourteenDaysAgo);
  const recentMatches = (recentWindow.length > 0 ? recentWindow : allFinished).slice(0, 15);
  const upcomingMatches = mappedMatches
    .filter((m) => !m.isLive && !m.isFinished && m.timestamp >= Date.now() - 3 * 60 * 60 * 1000)
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(0, 15);

  interface BbcScorerRaw {
    playerUrn?: string;
    fullName?: string;
    goals?: number;
    assists?: number;
    played?: number;
    teamsSummary?: { fullNames?: string; shortNames?: string };
  }
  let topScorers: PlayerStatItem[] = [];
  const topAssists: PlayerStatItem[] = [];
  const scorersData = parseBbcInitialData(scorersHtml);
  if (scorersData) {
    const sk = Object.keys(scorersData).find((k) => k.startsWith('football-top-scorers'));
    const sObj = (sk ? scorersData[sk]?.data : null) as {
      topScorers?: BbcScorerRaw[];
      topAssists?: BbcScorerRaw[];
    } | null;
    const mapBbcPlayer = (p: BbcScorerRaw): PlayerStatItem => {
      const tName = p.teamsSummary?.shortNames || p.teamsSummary?.fullNames || '';
      return {
        playerId: stableHashId(p.playerUrn || p.fullName || 'p'),
        playerName: p.fullName || 'Unknown',
        teamId: stableHashId(tName || 't'),
        teamName: tName,
        teamLogo: resolveFallbackTeamLogo(tName),
        goals: p.goals ?? 0,
        assists: p.assists ?? 0,
        appearances: p.played ?? 0,
        yellowCards: 0,
        redCards: 0,
        rating: null,
      };
    };
    const rawScorers = (sObj?.topScorers || []).slice(0, 10).map(mapBbcPlayer);
    topScorers = await Promise.all(
      rawScorers.map(async (p) => {
        const photo = await fetchPlayerPhotoFromWiki(p.playerName);
        return photo ? { ...p, playerPhoto: photo } : p;
      })
    );
  }

  const keywords = [
    ...(known?.keywords || []),
    ...standings.slice(0, 6).map((s) => s.teamName.toLowerCase()),
  ];
  const filteredNews = rssNews.filter((n) => {
    const hay = `${n.title} ${n.summary}`.toLowerCase();
    return keywords.some((kw) => kw && hay.includes(kw));
  });

  const bbcSeason = getDefaultSeasonYear();
  return {
    leagueId,
    season: bbcSeason,
    seasonLabel: formatSeasonLabel(bbcSeason, leagueId),
    currentRound: computeCurrentRound(standings, liveMatches, upcomingMatches, recentMatches),
    standings,
    liveMatches,
    recentMatches,
    upcomingMatches,
    topScorers,
    topAssists,
    bestTeam: await computeBestTeamWithProfile(standings, null),
    injuries: [],
    transfers: [],
    transferHeadlines,
    news: (filteredNews.length >= 2 ? filteredNews : rssNews).slice(0, 8),
    meta: {
      source: 'public-feed',
      apiFootballConfigured: cfg.configured,
      fetchedAt: Date.now(),
      isStale: false,
      rateLimitRemaining: latestRateLimitRemaining,
      note: apiNote || 'BBC Sport real-time feed active',
    },
  };
}

function stripWikiMarkers(text: string): string {
  return text
    .replace(/&#91;.*?&#93;|\[.*?\]/g, '')
    .replace(/\u2212|&#8722;|&minus;/g, '-')
    .replace(/\s*\([A-Z]\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseWikiTableGrid(tableHtml: string): string[][] {
  const rows = [...tableHtml.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  const grid: string[][] = [];
  const pendingRowspans: Array<Array<{ text: string; remaining: number }>> = [];

  rows.forEach((rowMatch, rIdx) => {
    const cells = [...rowMatch[1].matchAll(/<t[dh]([^>]*)>([\s\S]*?)<\/t[dh]>/gi)];
    const rowOut: string[] = [];
    let cIdx = 0;

    const fillPending = () => {
      while (pendingRowspans[rIdx]?.[cIdx]) {
        const entry = pendingRowspans[rIdx][cIdx];
        rowOut.push(entry.text);
        if (entry.remaining > 1) {
          pendingRowspans[rIdx + 1] = pendingRowspans[rIdx + 1] || [];
          pendingRowspans[rIdx + 1][cIdx] = {
            text: entry.text,
            remaining: entry.remaining - 1,
          };
        }
        cIdx += 1;
      }
    };

    for (const cell of cells) {
      fillPending();
      const attrs = cell[1] || '';
      const text = stripWikiMarkers(stripHtmlAndDecode(cell[2] || ''));
      const rsMatch = attrs.match(/rowspan\s*=\s*["']?(\d+)/i);
      const csMatch = attrs.match(/colspan\s*=\s*["']?(\d+)/i);
      const rowspan = rsMatch ? Math.max(1, Number.parseInt(rsMatch[1], 10)) : 1;
      const colspan = csMatch ? Math.max(1, Number.parseInt(csMatch[1], 10)) : 1;

      for (let cs = 0; cs < colspan; cs += 1) {
        rowOut.push(text);
        if (rowspan > 1) {
          pendingRowspans[rIdx + 1] = pendingRowspans[rIdx + 1] || [];
          pendingRowspans[rIdx + 1][cIdx] = {
            text,
            remaining: rowspan - 1,
          };
        }
        cIdx += 1;
      }
    }
    fillPending();
    if (rowOut.length > 0) {
      grid.push(rowOut);
    }
  });

  return grid;
}

interface Scores365GameRaw {
  id: number;
  startTime: string;
  statusGroup: number; // 2=Scheduled, 3=Live, 4=Ended
  statusText?: string;
  shortStatusText?: string;
  gameTime?: number;
  roundNum?: number;
  venue?: { name?: string };
  homeCompetitor?: { id?: number; name?: string; score?: number };
  awayCompetitor?: { id?: number; name?: string; score?: number };
}

interface Scores365GamesResp {
  games?: Scores365GameRaw[];
}

interface Scores365StandingsResp {
  standings?: Array<{
    rows?: Array<{
      position?: number;
      gamesPlayed?: number;
      gamesWon?: number;
      gamesEven?: number;
      gamesLost?: number;
      for?: number;
      against?: number;
      ratio?: number;
      points?: number;
      competitor?: { id?: number; name?: string };
    }>;
  }>;
}

function map365ScoresGame(
  g: Scores365GameRaw,
  leagueId: number,
  leagueName: string,
  leagueLogo: string
): MatchItem | null {
  if (!g?.id || !g.startTime || !g.homeCompetitor?.name || !g.awayCompetitor?.name) {
    return null;
  }
  const statusLower = (g.statusText || '').toLowerCase();
  if (statusLower.includes('postponed') || statusLower.includes('cancel')) {
    return null;
  }

  const isLive = g.statusGroup === 3;
  const isFinished = g.statusGroup === 4;
  const homeName = normalizeIraqTeamName(g.homeCompetitor.name);
  const awayName = normalizeIraqTeamName(g.awayCompetitor.name);
  const rawHomeScore = typeof g.homeCompetitor.score === 'number' ? g.homeCompetitor.score : -1;
  const rawAwayScore = typeof g.awayCompetitor.score === 'number' ? g.awayCompetitor.score : -1;
  const hasScore = (isLive || isFinished) && rawHomeScore >= 0 && rawAwayScore >= 0;

  return {
    id: g.id,
    leagueId,
    leagueName,
    leagueLogo,
    date: g.startTime,
    timestamp: new Date(g.startTime).getTime(),
    statusShort: isLive ? 'LIVE' : isFinished ? 'FT' : 'NS',
    statusLong: g.statusText || g.shortStatusText || (isLive ? 'Live' : isFinished ? 'Full Time' : 'Scheduled'),
    elapsed: isLive && typeof g.gameTime === 'number' && g.gameTime >= 0 ? g.gameTime : null,
    isLive,
    isFinished,
    venue: resolveMatchVenue(homeName, g.venue?.name || ''),
    round: typeof g.roundNum === 'number' && g.roundNum > 0 ? `Round ${g.roundNum}` : '',
    homeTeam: {
      id: stableHashId(homeName),
      name: homeName,
      logo: resolveIraqTeamLogo(homeName),
      winner: isFinished && hasScore ? (rawHomeScore > rawAwayScore ? true : rawHomeScore < rawAwayScore ? false : null) : null,
    },
    awayTeam: {
      id: stableHashId(awayName),
      name: awayName,
      logo: resolveIraqTeamLogo(awayName),
      winner: isFinished && hasScore ? (rawAwayScore > rawHomeScore ? true : rawAwayScore < rawHomeScore ? false : null) : null,
    },
    goals: {
      home: hasScore ? rawHomeScore : null,
      away: hasScore ? rawAwayScore : null,
    },
  };
}

async function fetchIraq365LiveMatches(
  leagueId: number,
  leagueName: string,
  leagueLogo: string
): Promise<MatchItem[]> {
  const res = await fetchJsonWithTimeout<Scores365GamesResp>(
    'https://webws.365scores.com/web/games/current/?competitions=6822',
    {},
    6500
  );
  if (!res.ok || !Array.isArray(res.data?.games)) return [];
  return res.data.games
    .filter((g) => g.statusGroup === 3)
    .map((g) => map365ScoresGame(g, leagueId, leagueName, leagueLogo))
    .filter((m): m is MatchItem => Boolean(m));
}

async function fetchIraqStarsLeagueBundle(
  leagueId: number,
  apiNote?: string
): Promise<LeagueBundle> {
  const known = ALL_KNOWN_LEAGUES.find((l) => l.id === leagueId);
  const cfg = getApiFootballConfig();
  const ua = 'KurdishFootballBroadcastBot/1.0 (https://kurdfootball.app)';
  const leagueName = known?.nameEn || 'Iraq Stars League';
  const leagueLogo = known?.logo || '';

  const [
    wikiRes,
    scoresCurrentRes,
    scoresFixturesRes,
    scoresResultsRes,
    scoresStandingsRes,
    iraqNewsXml,
    globalNews,
    transferHeadlines,
  ] = await Promise.all([
    fetchJsonWithTimeout<{ parse?: { text?: { '*'?: string } } }>(
      'https://en.wikipedia.org/w/api.php?action=parse&page=2026%E2%80%9327_Iraq_Stars_League&prop=text&format=json',
      { 'User-Agent': ua },
      10000
    ),
    fetchJsonWithTimeout<Scores365GamesResp>(
      'https://webws.365scores.com/web/games/current/?competitions=6822',
      {},
      7500
    ),
    fetchJsonWithTimeout<Scores365GamesResp>(
      'https://webws.365scores.com/web/games/fixtures/?competitions=6822',
      {},
      7500
    ),
    fetchJsonWithTimeout<Scores365GamesResp>(
      'https://webws.365scores.com/web/games/results/?competitions=6822',
      {},
      7500
    ),
    fetchJsonWithTimeout<Scores365StandingsResp>(
      'https://webws.365scores.com/web/standings/?competitions=6822',
      {},
      7500
    ),
    (async () => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const r = await fetch(
          'https://news.google.com/rss/search?q=%22Iraq+Stars+League%22+football&hl=en-US&gl=US&ceid=US:en',
          { signal: controller.signal }
        );
        clearTimeout(timer);
        return r.ok ? await r.text() : '';
      } catch {
        return '';
      }
    })(),
    fetchGlobalFootballNews(),
    fetchTransferHeadlines(),
  ]);

  const html = wikiRes.data?.parse?.text?.['*'] || '';
  const wikitables = [...html.matchAll(/<table[^>]*wikitable[^>]*>([\s\S]*?)<\/table>/gi)].map(
    (m) => m[1]
  );

  const standings: StandingRow[] = [];
  const standingsHtml = wikitables.find(
    (t) => /Pos/i.test(t) && /Team/i.test(t) && /Pts/i.test(t)
  );
  if (standingsHtml) {
    const grid = parseWikiTableGrid(standingsHtml);
    for (let i = 1; i < grid.length; i += 1) {
      const cols = grid[i];
      if (cols.length < 10) continue;
      const rank = Number.parseInt(cols[0], 10);
      const teamName = normalizeIraqTeamName(cols[1]);
      if (Number.isNaN(rank) || !teamName) continue;
      standings.push({
        rank,
        teamId: stableHashId(teamName),
        teamName,
        teamLogo: resolveIraqTeamLogo(teamName),
        played: Number.parseInt(cols[2], 10) || 0,
        win: Number.parseInt(cols[3], 10) || 0,
        draw: Number.parseInt(cols[4], 10) || 0,
        loss: Number.parseInt(cols[5], 10) || 0,
        goalsFor: Number.parseInt(cols[6], 10) || 0,
        goalsAgainst: Number.parseInt(cols[7], 10) || 0,
        goalDiff: Number.parseInt(cols[8], 10) || 0,
        points: Number.parseInt(cols[9], 10) || 0,
        form: '',
        description: cols[10] || '',
      });
    }
  }

  // Fallback to 365Scores live standings if Wikipedia standings table was unavailable
  if (standings.length === 0 && Array.isArray(scoresStandingsRes.data?.standings?.[0]?.rows)) {
    const totalRows = scoresStandingsRes.data.standings[0].rows.length;
    for (const [idx, row] of scoresStandingsRes.data.standings[0].rows.entries()) {
      const teamName = normalizeIraqTeamName(row.competitor?.name || '');
      if (!teamName) continue;
      const rank = row.position || idx + 1;
      standings.push({
        rank,
        teamId: stableHashId(teamName),
        teamName,
        teamLogo: resolveIraqTeamLogo(teamName),
        played: row.gamesPlayed ?? 0,
        win: row.gamesWon ?? 0,
        draw: row.gamesEven ?? 0,
        loss: row.gamesLost ?? 0,
        goalsFor: row.for ?? 0,
        goalsAgainst: row.against ?? 0,
        goalDiff: row.ratio ?? (row.for ?? 0) - (row.against ?? 0),
        points: row.points ?? 0,
        form: '',
        description: getLeagueQualificationFallback(542, rank, totalRows),
      });
    }
  }

  // Merge real-time 365Scores games (live, upcoming, and completed with exact dates & venues)
  const gameMap = new Map<number, MatchItem>();
  const combinedRawGames = [
    ...(scoresCurrentRes.data?.games || []),
    ...(scoresFixturesRes.data?.games || []),
    ...(scoresResultsRes.data?.games || []),
  ];

  for (const g of combinedRawGames) {
    const mapped = map365ScoresGame(g, leagueId, leagueName, leagueLogo);
    if (!mapped) continue;
    const prev = gameMap.get(mapped.id);
    // Prefer live or finished entries, or entries with explicit stadium venue
    if (!prev || mapped.isLive || (mapped.isFinished && !prev.isFinished) || (!prev.venue && mapped.venue)) {
      gameMap.set(mapped.id, mapped);
    }
  }

  const all365Matches = Array.from(gameMap.values());
  const liveMatches = all365Matches
    .filter((m) => m.isLive)
    .sort((a, b) => a.timestamp - b.timestamp);

  const upcomingMatches = all365Matches
    .filter((m) => !m.isLive && !m.isFinished && m.timestamp >= Date.now() - 3 * 60 * 60 * 1000)
    .sort((a, b) => a.timestamp - b.timestamp)
    .slice(0, 15);

  let recentMatches = all365Matches
    .filter((m) => m.isFinished)
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 15);

  // Fallback to Wikipedia results matrix ONLY if 365Scores returned no completed matches
  if (recentMatches.length === 0) {
    const datedScoreMap = new Map<string, string>();
    const featuredHtml = wikitables.find((t) => /Against/i.test(t) && /Date/i.test(t));
    if (featuredHtml) {
      const fGrid = parseWikiTableGrid(featuredHtml);
      for (let i = 1; i < fGrid.length; i += 1) {
        const [, forTeam, againstTeam, , dateStr] = fGrid[i];
        if (forTeam && againstTeam && dateStr) {
          const parsedTs = Date.parse(dateStr);
          if (!Number.isNaN(parsedTs)) {
            datedScoreMap.set(`${forTeam}::${againstTeam}`, new Date(parsedTs).toISOString());
            datedScoreMap.set(`${againstTeam}::${forTeam}`, new Date(parsedTs).toISOString());
          }
        }
      }
    }

    const resultsHtml = wikitables.find((t) => /Home\s*\\\s*Away/i.test(t));
    if (resultsHtml) {
      const rGrid = parseWikiTableGrid(resultsHtml);
      const colTeamNames: string[] = [];
      for (let r = 1; r < rGrid.length; r += 1) {
        if (rGrid[r]?.[0]) colTeamNames.push(rGrid[r][0]);
      }
      const extracted: MatchItem[] = [];
      for (let r = 1; r < rGrid.length; r += 1) {
        const homeName = normalizeIraqTeamName(rGrid[r]?.[0] || '');
        if (!homeName) continue;
        for (let c = 1; c < rGrid[r].length; c += 1) {
          const awayName = normalizeIraqTeamName(colTeamNames[c - 1] || '');
          if (!awayName || homeName === awayName) continue;
          const cellVal = rGrid[r][c] || '';
          const sm = cellVal.match(/^(\d+)\s*[–-]\s*(\d+)$/);
          if (!sm) continue;
          const hg = Number.parseInt(sm[1], 10);
          const ag = Number.parseInt(sm[2], 10);
          const datedIso =
            datedScoreMap.get(`${homeName}::${awayName}`) ||
            new Date(Date.now() - (extracted.length + 1) * 18 * 60 * 60 * 1000).toISOString();
          extracted.push({
            id: stableHashId(`irq-${homeName}-${awayName}`),
            leagueId,
            leagueName,
            leagueLogo,
            date: datedIso,
            timestamp: new Date(datedIso).getTime(),
            statusShort: 'FT',
            statusLong: 'Full Time',
            elapsed: null,
            isLive: false,
            isFinished: true,
            venue: resolveMatchVenue(homeName, ''),
            homeTeam: {
              id: stableHashId(homeName),
              name: homeName,
              logo: resolveIraqTeamLogo(homeName),
              winner: hg > ag ? true : hg < ag ? false : null,
            },
            awayTeam: {
              id: stableHashId(awayName),
              name: awayName,
              logo: resolveIraqTeamLogo(awayName),
              winner: ag > hg ? true : ag < hg ? false : null,
            },
            goals: { home: hg, away: ag },
          });
        }
      }
      extracted.sort((a, b) => b.timestamp - a.timestamp);
      recentMatches = extracted.slice(0, 15);
    }
  }

  let topScorers: PlayerStatItem[] = [];
  const scorersHtml = wikitables.find(
    (t) => /Player/i.test(t) && /Club/i.test(t) && /Goals/i.test(t)
  );
  if (scorersHtml) {
    const sGrid = parseWikiTableGrid(scorersHtml);
    for (let i = 1; i < sGrid.length; i += 1) {
      const cols = sGrid[i];
      if (cols.length < 4) continue;
      const playerName = cols[1];
      const clubName = normalizeIraqTeamName(cols[2]);
      const goals = Number.parseInt(cols[3], 10);
      if (!playerName || Number.isNaN(goals)) continue;
      topScorers.push({
        playerId: stableHashId(playerName),
        playerName,
        teamId: stableHashId(clubName),
        teamName: clubName,
        teamLogo: resolveIraqTeamLogo(clubName),
        goals,
        assists: 0,
        appearances: standings.find((s) => s.teamName === clubName)?.played || 15,
        yellowCards: 0,
        redCards: 0,
        rating: null,
      });
    }
    const sliced = topScorers.slice(0, 10);
    topScorers = await Promise.all(
      sliced.map(async (p) => {
        const photo = await fetchPlayerPhotoFromWiki(p.playerName);
        return photo ? { ...p, playerPhoto: photo } : p;
      })
    );
  }

  const parsedIraqNews = iraqNewsXml
    ? parseRssXml(iraqNewsXml, 'Iraq Sports').filter(
        (n) => !/transfermarkt|forza football/i.test(n.title)
      )
    : [];
  const news =
    parsedIraqNews.length > 0 ? parsedIraqNews.slice(0, 8) : globalNews.slice(0, 8);

  const iraqSeason = getDefaultSeasonYear();
  return {
    leagueId,
    season: iraqSeason,
    seasonLabel: formatSeasonLabel(iraqSeason, leagueId),
    currentRound: computeCurrentRound(standings, liveMatches, upcomingMatches, recentMatches),
    standings,
    liveMatches,
    recentMatches,
    upcomingMatches,
    topScorers,
    topAssists: [],
    bestTeam: await computeBestTeamWithProfile(standings, null),
    injuries: [],
    transfers: [],
    transferHeadlines,
    news,
    meta: {
      source: 'public-feed',
      apiFootballConfigured: cfg.configured,
      fetchedAt: Date.now(),
      isStale: false,
      rateLimitRemaining: latestRateLimitRemaining,
      note: apiNote || 'Iraq Stars League live 2026–27 fixtures, live & standings feed active',
    },
  };
}

async function fetchEspnFallbackBundle(
  leagueId: number,
  apiNote?: string
): Promise<LeagueBundle> {
  if (leagueId === 542) {
    return fetchIraqStarsLeagueBundle(leagueId, apiNote);
  }

  const known = ALL_KNOWN_LEAGUES.find((l) => l.id === leagueId);
  const slug = known?.espnSlug;
  const cfg = getApiFootballConfig();

  if (!slug && known?.bbcSlug) {
    return fetchBbcFallbackBundle(leagueId, known.bbcSlug, apiNote);
  }

  if (!slug) {
    const [rssNews, transferHeadlines] = await Promise.all([
      fetchGlobalFootballNews(),
      fetchTransferHeadlines(),
    ]);
    const fallbackSeason = getDefaultSeasonYear();
    return {
      leagueId,
      season: fallbackSeason,
      seasonLabel: formatSeasonLabel(fallbackSeason, leagueId),
      currentRound: null,
      standings: [],
      liveMatches: [],
      recentMatches: [],
      upcomingMatches: [],
      topScorers: [],
      topAssists: [],
      bestTeam: null,
      injuries: [],
      transfers: [],
      transferHeadlines,
      news: rssNews.slice(0, 8),
      meta: {
        source: 'public-feed',
        apiFootballConfigured: cfg.configured,
        fetchedAt: Date.now(),
        isStale: false,
        rateLimitRemaining: latestRateLimitRemaining,
        note: apiNote || 'API-Football paid season required for this league',
      },
    };
  }

  interface EspnStandingsResp {
    children?: Array<{
      standings?: {
        entries?: Array<{
          team?: { id: string; displayName?: string; logos?: Array<{ href?: string }> };
          note?: { color?: string; description?: string; rank?: number };
          stats?: Array<{ name?: string; value?: number }>;
        }>;
      };
    }>;
  }

  const dateOffsets = [-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7];
  const [scoreboardList, standingsRes, leaderStats, espnNews, rssNews, transferHeadlines] = await Promise.all([
    Promise.all(
      dateOffsets.map((offset) =>
        fetchJsonWithTimeout<EspnScoreboardResp>(
          offset === 0
            ? `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(slug)}/scoreboard`
            : `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(slug)}/scoreboard?dates=${formatYmdOffset(offset)}`,
          {},
          8500
        )
      )
    ),
    fetchJsonWithTimeout<EspnStandingsResp>(
      `https://site.api.espn.com/apis/v2/sports/soccer/${encodeURIComponent(slug)}/standings`,
      {},
      9500
    ),
    fetchEspnPlayerLeaders(slug),
    fetchEspnNews(slug),
    fetchGlobalFootballNews(),
    fetchTransferHeadlines(),
  ]);

  const standings: StandingRow[] = [];
  const entries = standingsRes.data?.children?.[0]?.standings?.entries || [];
  entries.forEach((entry, idx) => {
    const statMap = new Map<string, number>();
    (entry.stats || []).forEach((s) => {
      if (s.name && typeof s.value === 'number') {
        statMap.set(s.name, s.value);
      }
    });
    const teamName = entry.team?.displayName || 'Unknown';
    const rank = statMap.get('rank') || idx + 1;
    const rawDesc = (entry.note?.description || '').trim();
    standings.push({
      rank,
      teamId: Number(entry.team?.id || idx + 1),
      teamName,
      teamLogo:
        sanitizeImageUrl(entry.team?.logos?.[0]?.href || '') ||
        resolveFallbackTeamLogo(teamName),
      played: statMap.get('gamesPlayed') || 0,
      win: statMap.get('wins') || 0,
      draw: statMap.get('ties') || 0,
      loss: statMap.get('losses') || 0,
      goalsFor: statMap.get('pointsFor') || 0,
      goalsAgainst: statMap.get('pointsAgainst') || 0,
      goalDiff: statMap.get('pointDifferential') || 0,
      points: statMap.get('points') || 0,
      form: '',
      description: rawDesc || getLeagueQualificationFallback(leagueId, rank, entries.length),
    });
  });

  const seenMatchIds = new Set<number>();
  const allMatches: MatchItem[] = [];
  let detectedSeason: number | null = null;
  let seasonStartDate: string | undefined;
  let seasonEndDate: string | undefined;

  for (const sb of scoreboardList) {
    if (!detectedSeason && sb.data?.season?.year) {
      detectedSeason = sb.data.season.year;
    }
    if (!seasonStartDate && sb.data?.leagues?.[0]?.season?.startDate) {
      seasonStartDate = sb.data.leagues[0].season.startDate;
      seasonEndDate = sb.data.leagues[0].season.endDate;
    }
    const mapped = mapEspnEvents(sb.data?.events, leagueId, known?.nameEn || '', known?.logo || '');
    for (const m of mapped) {
      if (!seenMatchIds.has(m.id)) {
        seenMatchIds.add(m.id);
        allMatches.push(m);
      }
    }
  }

  const threeHoursAgoMs = Date.now() - 3 * 60 * 60 * 1000;
  const liveMatches = allMatches.filter((m) => m.isLive);
  let allFinished = allMatches
    .filter((m) => m.isFinished)
    .sort((a, b) => b.timestamp - a.timestamp);
  let upcomingList = allMatches
    .filter((m) => !m.isLive && !m.isFinished && m.timestamp >= threeHoursAgoMs)
    .sort((a, b) => a.timestamp - b.timestamp);

  // For cup/UEFA leagues with bi-weekly matchdays (e.g. Champions League), expand window if empty
  if (allFinished.length === 0 || upcomingList.length === 0) {
    const extraOffsets: number[] = [];
    if (allFinished.length === 0) extraOffsets.push(-14, -13, -12, -11, -10, -9, -8);
    if (upcomingList.length === 0) extraOffsets.push(8, 9, 10, 11, 12, 13, 14);
    const extraBoards = await Promise.all(
      extraOffsets.map((offset) =>
        fetchJsonWithTimeout<EspnScoreboardResp>(
          `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(slug)}/scoreboard?dates=${formatYmdOffset(offset)}`,
          {},
          7500
        )
      )
    );
    for (const sb of extraBoards) {
      const mapped = mapEspnEvents(sb.data?.events, leagueId, known?.nameEn || '', known?.logo || '');
      for (const m of mapped) {
        if (!seenMatchIds.has(m.id)) {
          seenMatchIds.add(m.id);
          allMatches.push(m);
        }
      }
    }
    allFinished = allMatches
      .filter((m) => m.isFinished)
      .sort((a, b) => b.timestamp - a.timestamp);
    upcomingList = allMatches
      .filter((m) => !m.isLive && !m.isFinished && m.timestamp >= threeHoursAgoMs)
      .sort((a, b) => a.timestamp - b.timestamp);
  }

  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const lastWeekFinished = allFinished.filter((m) => m.timestamp >= sevenDaysAgoMs);
  const recentMatches = (lastWeekFinished.length > 0 ? lastWeekFinished : allFinished).slice(0, 15);
  const upcomingMatches = upcomingList.slice(0, 15);

  const mergedNews = espnNews.length > 0 ? espnNews : rssNews.slice(0, 8);

  return {
    leagueId,
    season: detectedSeason,
    seasonLabel: formatSeasonLabel(detectedSeason, leagueId, seasonStartDate, seasonEndDate),
    currentRound: computeCurrentRound(standings, liveMatches, upcomingMatches, recentMatches),
    standings,
    liveMatches,
    recentMatches,
    upcomingMatches,
    topScorers: leaderStats.topScorers,
    topAssists: leaderStats.topAssists,
    bestTeam: await computeBestTeamWithProfile(standings, null),
    injuries: [],
    transfers: [],
    transferHeadlines,
    news: mergedNews.slice(0, 8),
    meta: {
      source: 'public-feed',
      apiFootballConfigured: cfg.configured,
      fetchedAt: Date.now(),
      isStale: false,
      rateLimitRemaining: latestRateLimitRemaining,
      note: apiNote || 'Public real-time feed active',
    },
  };
}

async function fetchApiFootballTransfersForTeams(
  leagueId: number,
  teamIds: number[]
): Promise<TransferItem[]> {
  const cached = transfersCache.get(leagueId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }
  if (teamIds.length === 0) return cached?.data || [];

  interface ApiTransferResp {
    player: { id: number; name: string };
    transfers: Array<{
      date: string;
      type: string;
      teams: {
        in: { id: number; name: string; logo: string };
        out: { id: number; name: string; logo: string };
      };
    }>;
  }

  const res = await callApiFootball<ApiTransferResp[]>(`/transfers?team=${teamIds[0]}`);
  if (!res.ok || !Array.isArray(res.data)) {
    return cached?.data || [];
  }

  const items: TransferItem[] = [];
  for (const entry of res.data) {
    const latest = entry.transfers?.[0];
    if (!latest?.date || !latest?.teams?.in?.name || !latest?.teams?.out?.name) continue;
    items.push({
      id: `${entry.player.id}-${latest.date}-${latest.teams.in.id}`,
      playerId: entry.player.id,
      playerName: entry.player.name,
      date: latest.date,
      type: latest.type || 'Transfer',
      teamOut: {
        id: latest.teams.out.id,
        name: latest.teams.out.name,
        logo: sanitizeImageUrl(latest.teams.out.logo),
      },
      teamIn: {
        id: latest.teams.in.id,
        name: latest.teams.in.name,
        logo: sanitizeImageUrl(latest.teams.in.logo),
      },
    });
  }

  const sorted = items
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10);

  if (sorted.length > 0) {
    transfersCache.set(leagueId, {
      data: sorted,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + 6 * 60 * 60 * 1000,
    });
    return sorted;
  }

  return cached?.data || [];
}

async function fetchApiFootballPlayerLeaders(
  leagueId: number,
  season: number
): Promise<{ topScorers: PlayerStatItem[]; topAssists: PlayerStatItem[] }> {
  const cached = playerLeadersCache.get(leagueId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  interface ApiPlayerLeaderRaw {
    player: { id: number; name: string; photo: string };
    statistics: Array<{
      team?: { id?: number; name?: string; logo?: string };
      games?: { appearences?: number | null; rating?: string | null };
      goals?: { total?: number | null; assists?: number | null };
      cards?: { yellow?: number | null; yellowred?: number | null; red?: number | null };
    }>;
  }

  const scorersRes = await callApiFootball<ApiPlayerLeaderRaw[]>(
    `/players/topscorers?league=${leagueId}&season=${season}`
  );

  const mapped: PlayerStatItem[] = (scorersRes.data || []).slice(0, 12).map((item) => {
    const stat = item.statistics?.[0];
    const rawRating = stat?.games?.rating ? Number.parseFloat(stat.games.rating) : NaN;
    return {
      playerId: item.player.id,
      playerName: item.player.name,
      playerPhoto: sanitizeImageUrl(item.player.photo),
      teamId: stat?.team?.id || 0,
      teamName: stat?.team?.name || '',
      teamLogo: sanitizeImageUrl(stat?.team?.logo || ''),
      goals: stat?.goals?.total ?? 0,
      assists: stat?.goals?.assists ?? 0,
      appearances: stat?.games?.appearences ?? 0,
      yellowCards: stat?.cards?.yellow ?? 0,
      redCards: (stat?.cards?.red ?? 0) + (stat?.cards?.yellowred ?? 0),
      rating: !Number.isNaN(rawRating) ? rawRating.toFixed(2) : null,
    };
  });

  const enrichedScorers = await Promise.all(
    mapped.slice(0, 10).map(async (p) => {
      if (p.playerPhoto) return p;
      const photo = await fetchPlayerPhotoFromWiki(p.playerName);
      return photo ? { ...p, playerPhoto: photo } : p;
    })
  );

  const payload = {
    topScorers: enrichedScorers,
    topAssists: [],
  };

  if (payload.topScorers.length > 0) {
    playerLeadersCache.set(leagueId, {
      data: payload,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + 6 * 60 * 60 * 1000,
    });
    return payload;
  }

  return cached?.data || { topScorers: [], topAssists: [] };
}

async function fetchApiFootballInjuries(
  leagueId: number,
  season: number
): Promise<InjuryItem[]> {
  const cached = injuriesCache.get(leagueId);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  interface ApiInjuryRaw {
    player: { id: number; name: string; type?: string; reason?: string };
    team: { name: string; logo: string };
    fixture?: { date?: string; timestamp?: number };
  }

  const res = await callApiFootball<ApiInjuryRaw[]>(
    `/injuries?league=${leagueId}&season=${season}`
  );
  if (!res.ok || !Array.isArray(res.data)) {
    return cached?.data || [];
  }

  const sorted = [...res.data].sort(
    (a, b) => (b.fixture?.timestamp || 0) - (a.fixture?.timestamp || 0)
  );
  const seen = new Set<number>();
  const items: InjuryItem[] = [];

  for (const row of sorted) {
    if (!row.player?.id || seen.has(row.player.id)) continue;
    seen.add(row.player.id);
    items.push({
      id: `${row.player.id}-${row.fixture?.timestamp || 0}`,
      playerName: row.player.name,
      teamName: row.team?.name || '',
      teamLogo: sanitizeImageUrl(row.team?.logo || ''),
      type: row.player.type || 'Missing Fixture',
      reason: row.player.reason || 'Injury / Suspension',
      date: row.fixture?.date ? row.fixture.date.slice(0, 10) : '',
    });
    if (items.length >= 12) break;
  }

  if (items.length > 0) {
    injuriesCache.set(leagueId, {
      data: items,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + 6 * 60 * 60 * 1000,
    });
    return items;
  }

  return cached?.data || [];
}

async function fetchLeagueBundle(leagueId: number): Promise<LeagueBundle> {
  const existing = bundleCache.get(leagueId);
  if (existing && Date.now() < existing.expiresAt) {
    return existing.data;
  }

  const inflight = inFlightBundles.get(leagueId);
  if (inflight) {
    return inflight;
  }

  const work = (async (): Promise<LeagueBundle> => {
    const cfg = getApiFootballConfig();
    const season = getDefaultSeasonYear();
    const seasonBlockedUntil = apiFootballBlockedSeasons.get(season) || 0;

    if (!cfg.configured || Date.now() < apiFootballCooldownUntil || Date.now() < seasonBlockedUntil) {
      const fallback = await fetchEspnFallbackBundle(
        leagueId,
        !cfg.configured
          ? undefined
          : Date.now() < seasonBlockedUntil
            ? 'API-Football Free Plan restricts 2026 season; live public feed active'
            : 'API-Football cooldown; serving public live feed'
      );
      setBoundedMap(bundleCache, leagueId, {
        data: fallback,
        fetchedAt: Date.now(),
        expiresAt: Date.now() + (fallback.liveMatches.length > 0 ? 45 * 1000 : 2 * 60 * 1000),
      });
      return fallback;
    }

    const known = ALL_KNOWN_LEAGUES.find((l) => l.id === leagueId);

    interface ApiStandingsResp {
      league?: {
        standings?: Array<
          Array<{
            rank: number;
            team: { id: number; name: string; logo: string };
            points: number;
            goalsDiff: number;
            form?: string;
            description?: string;
            all: {
              played: number;
              win: number;
              draw: number;
              lose: number;
              goals: { for: number; against: number };
            };
          }>
        >;
      };
    }

    // Core 3 requests (safe under 10 req/min free tier) + free RSS/ESPN news
    const [standingsRes, nextFixturesRes, lastFixturesRes, espnNews, rssNews, transferHeadlines] = await Promise.all([
      callApiFootball<ApiStandingsResp[]>(`/standings?league=${leagueId}&season=${season}`),
      callApiFootball<ApiFixtureRaw[]>(`/fixtures?league=${leagueId}&season=${season}&next=15`),
      callApiFootball<ApiFixtureRaw[]>(`/fixtures?league=${leagueId}&season=${season}&last=15`),
      fetchEspnNews(known?.espnSlug),
      fetchGlobalFootballNews(),
      fetchTransferHeadlines(),
    ]);

    const rawStandingsGroup = standingsRes.data?.[0]?.league?.standings?.[0] || [];
    const standings: StandingRow[] = rawStandingsGroup.map((row) => ({
      rank: row.rank,
      teamId: row.team.id,
      teamName: row.team.name,
      teamLogo: sanitizeImageUrl(row.team.logo),
      played: row.all.played,
      win: row.all.win,
      draw: row.all.draw,
      loss: row.all.lose,
      goalsFor: row.all.goals.for,
      goalsAgainst: row.all.goals.against,
      goalDiff: row.goalsDiff,
      points: row.points,
      form: row.form || '',
      description: row.description || '',
    }));

    const upcomingMatches = (nextFixturesRes.data || []).map(mapApiFixture);
    const allLastMatches = (lastFixturesRes.data || []).map(mapApiFixture);
    const weekCutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const weekMatches = allLastMatches.filter((m) => m.timestamp >= weekCutoffMs);
    const recentMatches = weekMatches.length > 0 ? weekMatches : allLastMatches;

    // Use shared global live cache instead of per-league live calls
    const globalLive = await fetchGlobalLiveMatches();
    const liveMatches = globalLive.matches.filter((m) => m.leagueId === leagueId);

    const hasAnyApiData =
      standings.length > 0 || upcomingMatches.length > 0 || recentMatches.length > 0;

    // If API-Football failed (e.g. free plan season restriction or quota reached), gracefully serve stale cache or real public feed
    if (!hasAnyApiData) {
      if (existing) {
        return {
          ...existing.data,
          meta: {
            ...existing.data.meta,
            isStale: true,
            note: standingsRes.error || 'Serving cached data while API-Football recovers',
          },
        };
      }
      const fallback = await fetchEspnFallbackBundle(
        leagueId,
        standingsRes.error || nextFixturesRes.error || 'API-Football unavailable for this season'
      );
      setBoundedMap(bundleCache, leagueId, {
        data: fallback,
        fetchedAt: Date.now(),
        expiresAt: Date.now() + (fallback.liveMatches.length > 0 ? 45 * 1000 : 2 * 60 * 1000),
      });
      return fallback;
    }

    // Fetch supplementary stats/injuries/transfers only if quota allows and cached 6h
    const [leaders, injuries, transfers] = await Promise.all([
      fetchApiFootballPlayerLeaders(leagueId, season),
      fetchApiFootballInjuries(leagueId, season),
      fetchApiFootballTransfersForTeams(
        leagueId,
        standings.slice(0, 1).map((s) => s.teamId)
      ),
    ]);

    const keywords = [
      ...(known?.keywords || []),
      ...standings.slice(0, 6).map((s) => s.teamName.toLowerCase()),
    ];
    const filteredRss = rssNews.filter((item) => {
      const hay = `${item.title} ${item.summary}`.toLowerCase();
      return keywords.some((kw) => kw && hay.includes(kw));
    });
    const news =
      espnNews.length > 0
        ? espnNews
        : filteredRss.length >= 3
          ? filteredRss.slice(0, 8)
          : rssNews.slice(0, 8);

    const ttlMs = liveMatches.length > 0 ? 90 * 1000 : 15 * 60 * 1000;
    const bundle: LeagueBundle = {
      leagueId,
      season,
      seasonLabel: formatSeasonLabel(season, leagueId),
      currentRound: computeCurrentRound(standings, liveMatches, upcomingMatches, recentMatches),
      standings,
      liveMatches,
      recentMatches,
      upcomingMatches,
      topScorers: leaders.topScorers,
      topAssists: leaders.topAssists,
      bestTeam: await computeBestTeamWithProfile(standings, null),
      injuries,
      transfers,
      transferHeadlines,
      news,
      meta: {
        source: 'api-football',
        apiFootballConfigured: true,
        fetchedAt: Date.now(),
        isStale: false,
        rateLimitRemaining: latestRateLimitRemaining,
      },
    };

    bundleCache.set(leagueId, {
      data: bundle,
      fetchedAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
    });
    return bundle;
  })();

  inFlightBundles.set(leagueId, work);
  try {
    return await work;
  } finally {
    inFlightBundles.delete(leagueId);
  }
}

async function fetchGlobalLiveMatches(): Promise<LiveGlobalResponse> {
  if (liveGlobalCache.entry && Date.now() < liveGlobalCache.entry.expiresAt) {
    return liveGlobalCache.entry.data;
  }

  const cfg = getApiFootballConfig();
  if (cfg.configured && Date.now() >= apiFootballCooldownUntil) {
    const res = await callApiFootball<ApiFixtureRaw[]>('/fixtures?live=all');
    if (res.ok && Array.isArray(res.data)) {
      const trackedIds = new Set(DEFAULT_LEAGUES.map((l) => l.id));
      const allMapped = res.data.map(mapApiFixture);
      const sorted = allMapped.sort((a, b) => {
        const aTracked = trackedIds.has(a.leagueId) ? 0 : 1;
        const bTracked = trackedIds.has(b.leagueId) ? 0 : 1;
        return aTracked - bTracked;
      });

      const payload: LiveGlobalResponse = {
        matches: sorted.slice(0, 24),
        fetchedAt: Date.now(),
        source: 'api-football',
        apiFootballConfigured: true,
        isStale: false,
      };
      liveGlobalCache.entry = {
        data: payload,
        fetchedAt: Date.now(),
        expiresAt: Date.now() + 60 * 1000,
      };
      return payload;
    }

    if (liveGlobalCache.entry) {
      return { ...liveGlobalCache.entry.data, isStale: true };
    }
  }

  const espnLeagues = DEFAULT_LEAGUES.filter((l) => l.espnSlug);
  const iraqLeague = ALL_KNOWN_LEAGUES.find((l) => l.id === 542);
  const allLive: MatchItem[] = [];
  await Promise.all([
    ...espnLeagues.map(async (league) => {
      if (!league.espnSlug) return;
      const sb = await fetchJsonWithTimeout<EspnScoreboardResp>(
        `https://site.api.espn.com/apis/site/v2/sports/soccer/${encodeURIComponent(league.espnSlug)}/scoreboard`,
        {},
        7000
      );
      const mapped = mapEspnEvents(sb.data?.events, league.id, league.nameEn, league.logo);
      allLive.push(...mapped.filter((m) => m.isLive));
    }),
    fetchIraq365LiveMatches(
      542,
      iraqLeague?.nameEn || 'Iraq Stars League',
      iraqLeague?.logo || ''
    ).then((iraqLive) => {
      allLive.push(...iraqLive);
    }),
  ]);

  const payload: LiveGlobalResponse = {
    matches: allLive,
    fetchedAt: Date.now(),
    source: 'public-feed',
    apiFootballConfigured: cfg.configured,
    isStale: false,
  };
  liveGlobalCache.entry = {
    data: payload,
    fetchedAt: Date.now(),
    expiresAt: Date.now() + 60 * 1000,
  };
  return payload;
}

let cachedApiApp: express.Express | null = null;

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    const cfg = getApiFootballConfig();
    res.json({
      ok: true,
      apiFootballConfigured: cfg.configured,
      geminiConfigured: isGeminiTranslationAvailable(),
      translationError: getLastTranslationError(),
      host: cfg.host,
      rateLimitRemaining: latestRateLimitRemaining,
      timestamp: Date.now(),
    });
  });

  app.get('/api/live', async (_req: Request, res: Response) => {
    try {
      const data = await fetchGlobalLiveMatches();
      res.json(data);
    } catch {
      res.status(500).json({ error: 'Failed to load live matches' });
    }
  });

  app.get('/api/league/:id/bundle', async (req: Request, res: Response) => {
    try {
      const leagueId = Number.parseInt(String(req.params.id), 10);
      if (!Number.isInteger(leagueId) || leagueId < 1 || leagueId > 99999) {
        res.status(400).json({ error: 'Invalid league ID' });
        return;
      }
      const lang = req.query.lang === 'en' ? 'en' : 'ckb';
      const bundle = await fetchLeagueBundle(leagueId);
      if (lang === 'en') {
        res.json(bundle);
        return;
      }

      const cachedKu = soraniBundleCache.get(leagueId);
      if (cachedKu && cachedKu.sourceFetchedAt === bundle.meta.fetchedAt) {
        res.json(cachedKu.data);
        return;
      }

      const { bundle: translated, fullyTranslated } = await translateBundleToSorani(bundle);
      if (fullyTranslated) {
        setBoundedMap(soraniBundleCache, leagueId, {
          sourceFetchedAt: bundle.meta.fetchedAt,
          data: translated,
        });
      }
      res.json(translated);
    } catch {
      res.status(500).json({ error: 'Failed to load league bundle' });
    }
  });

  app.get('/api/team-logo/:slug', async (req: Request, res: Response) => {
    const slug = String(req.params.slug || '').trim().toLowerCase();
    const targetUrl = WIKI_TEAM_LOGO_ALLOWLIST[slug];
    if (!targetUrl) {
      res.status(404).end();
      return;
    }

    const cached = logoBufferCache.get(slug);
    if (cached && Date.now() < cached.expiresAt) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.data);
      return;
    }

    const runFetch = async () => {
      const innerCached = logoBufferCache.get(slug);
      if (innerCached && Date.now() < innerCached.expiresAt) {
        return innerCached;
      }
      await new Promise((r) => setTimeout(r, 260));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const upstream = await fetch(targetUrl, {
          headers: {
            'User-Agent': 'KurdishFootballBroadcastBot/1.0 (https://kurdfootball.app)',
          },
          signal: controller.signal,
        });
        if (!upstream.ok) return null;
        const arrBuf = await upstream.arrayBuffer();
        if (arrBuf.byteLength === 0) return null;
        const entry = {
          data: Buffer.from(arrBuf),
          contentType: upstream.headers.get('content-type') || 'image/png',
          expiresAt: Date.now() + 24 * 60 * 60 * 1000,
        };
        setBoundedMap(logoBufferCache, slug, entry);
        return entry;
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      const resultPromise = wikiLogoFetchChain.then(runFetch, runFetch);
      wikiLogoFetchChain = resultPromise.then(
        () => undefined,
        () => undefined
      );
      const entry = await resultPromise;
      if (!entry) {
        res.status(502).end();
        return;
      }
      res.setHeader('Content-Type', entry.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(entry.data);
    } catch {
      res.status(502).end();
    }
  });

  app.get('/api/leagues/search', async (req: Request, res: Response) => {
    try {
      const query = String(req.query.q || '').trim();
      if (query.length < 2 || query.length > 60) {
        res.status(400).json({ error: 'Search query must be 2–60 characters' });
        return;
      }

      const lower = query.toLowerCase();
      const catalogMatches: ApiLeagueSearchResult[] = ALL_KNOWN_LEAGUES.filter(
        (l) =>
          l.nameEn.toLowerCase().includes(lower) ||
          l.countryEn.toLowerCase().includes(lower) ||
          l.nameKu.includes(query) ||
          l.countryKu.includes(query) ||
          String(l.id) === query ||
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

      const cfg = getApiFootballConfig();
      if (cfg.configured && Date.now() >= apiFootballCooldownUntil) {
        interface ApiLeagueSearchRaw {
          league: { id: number; name: string; type: string; logo: string };
          country: { name: string };
        }
        const resp = await callApiFootball<ApiLeagueSearchRaw[]>(
          `/leagues?search=${encodeURIComponent(query)}`
        );
        if (resp.ok && Array.isArray(resp.data)) {
          const seen = new Set(catalogMatches.map((m) => m.id));
          const merged = [...catalogMatches];
          for (const item of resp.data.slice(0, 15)) {
            if (seen.has(item.league.id)) continue;
            seen.add(item.league.id);
            merged.push({
              id: item.league.id,
              name: item.league.name,
              country: item.country.name,
              logo: sanitizeImageUrl(item.league.logo),
              type: item.league.type,
            });
          }
          res.json({ results: merged.slice(0, 20), source: 'combined' });
          return;
        }
      }

      res.json({ results: catalogMatches, source: 'catalog' });
    } catch {
      res.status(500).json({ error: 'Search failed' });
    }
  });

  return app;
}

export function getApiApp(): express.Express {
  if (!cachedApiApp) {
    cachedApiApp = createApiApp();
  }
  return cachedApiApp;
}

async function startStandaloneServer() {
  const app = getApiApp();

  if (!isProduction) {
    let viteMiddleware: ((req: Request, res: Response, next: (err?: unknown) => void) => void) | null =
      null;
    const viteReady = (async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      viteMiddleware = vite.middlewares;
    })();

    app.use(async (req: Request, res: Response, next) => {
      try {
        if (!viteMiddleware) {
          await viteReady;
        }
        if (viteMiddleware) {
          viteMiddleware(req, res, next);
        } else {
          next();
        }
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Broadcast server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startStandaloneServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
