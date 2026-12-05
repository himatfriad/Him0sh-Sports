export type ScreenMode = '16x9' | 'desktop' | 'mobile';
export type ThemeMode = 'dark' | 'light';
export type FontFamilyMode = 'kurdistan24' | 'times';

export interface LeagueTheme {
  primary: string;
  secondary: string;
  surfaceTint: string;
  borderAccent: string;
}

export interface LeagueConfig {
  id: number;
  nameKu: string;
  nameEn: string;
  countryKu: string;
  countryEn: string;
  espnSlug?: string;
  bbcSlug?: string;
  logo: string;
  accentColor: string;
  theme: LeagueTheme;
  enabled: boolean;
  keywords: string[];
}

export interface StandingRow {
  rank: number;
  teamId: number;
  teamName: string;
  teamLogo: string;
  played: number;
  win: number;
  draw: number;
  loss: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form: string;
  description?: string;
}

export interface MatchEventItem {
  minute: number;
  extraMinute?: number | null;
  type: 'Goal' | 'Card' | 'Subst' | 'Var' | string;
  detail: string;
  playerName: string;
  teamId: number;
}

export interface MatchItem {
  id: number;
  leagueId: number;
  leagueName: string;
  leagueLogo: string;
  date: string;
  timestamp: number;
  statusShort: string;
  statusLong: string;
  elapsed: number | null;
  isLive: boolean;
  isFinished: boolean;
  venue?: string;
  round?: string;
  homeTeam: {
    id: number;
    name: string;
    logo: string;
    winner?: boolean | null;
  };
  awayTeam: {
    id: number;
    name: string;
    logo: string;
    winner?: boolean | null;
  };
  goals: {
    home: number | null;
    away: number | null;
  };
  events?: MatchEventItem[];
}

export interface PlayerStatItem {
  playerId: number;
  playerName: string;
  playerPhoto?: string;
  teamId: number;
  teamName: string;
  teamLogo: string;
  goals: number;
  assists: number;
  appearances: number;
  yellowCards: number;
  redCards: number;
  rating: string | null;
}

export interface BestTeamStats {
  teamId: number;
  teamName: string;
  teamLogo: string;
  rank: number;
  points: number;
  played: number;
  win: number;
  draw: number;
  loss: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  winRate: number;
  goalsPerMatch: string;
  cleanSheets?: number | null;
  form: string;
  foundedYear?: string | null;
  stadium?: string | null;
  stadiumCapacity?: string | null;
  manager?: string | null;
  achievements?: string[];
}

export interface InjuryItem {
  id: string;
  playerName: string;
  teamName: string;
  teamLogo: string;
  type: string;
  reason: string;
  date: string;
}

export interface TransferItem {
  id: string;
  playerId: number;
  playerName: string;
  date: string;
  type: string;
  teamOut: {
    id: number;
    name: string;
    logo: string;
  };
  teamIn: {
    id: number;
    name: string;
    logo: string;
  };
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  publishedAt: string;
  url: string;
  imageUrl?: string;
}

export type DataSourceMode = 'api-football' | 'public-feed' | 'error';

export interface LeagueBundle {
  leagueId: number;
  season: number | null;
  seasonLabel?: string;
  currentRound?: number | null;
  standings: StandingRow[];
  liveMatches: MatchItem[];
  recentMatches: MatchItem[];
  upcomingMatches: MatchItem[];
  topScorers: PlayerStatItem[];
  topAssists: PlayerStatItem[];
  bestTeam: BestTeamStats | null;
  injuries: InjuryItem[];
  transfers: TransferItem[];
  transferHeadlines?: NewsItem[];
  news: NewsItem[];
  meta: {
    source: DataSourceMode;
    apiFootballConfigured: boolean;
    fetchedAt: number;
    isStale: boolean;
    rateLimitRemaining?: number | null;
    note?: string;
  };
}

export interface LiveGlobalResponse {
  matches: MatchItem[];
  fetchedAt: number;
  source: DataSourceMode;
  apiFootballConfigured: boolean;
  isStale: boolean;
}

export interface ApiLeagueSearchResult {
  id: number;
  name: string;
  country: string;
  logo: string;
  type: string;
  espnSlug?: string;
  bbcSlug?: string;
  nameKu?: string;
  countryKu?: string;
}
