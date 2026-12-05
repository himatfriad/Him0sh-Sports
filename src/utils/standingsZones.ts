import type { StandingRow } from '../types/football.ts';

export type ZoneTier = 'primary' | 'secondary' | 'relegation' | 'none';

export function getFallbackZoneByLeague(
  leagueId: number,
  rank: number,
  totalTeams: number
): ZoneTier {
  if (leagueId === 140) {
    if (rank <= 5) return 'primary';
    if (rank === 6 || rank === 7) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 39 || leagueId === 78 || leagueId === 135) {
    if (rank <= 4) return 'primary';
    if (rank === 5 || (leagueId !== 39 && rank <= 7)) return 'secondary';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 61) {
    if (rank <= 4) return 'primary';
    if (rank <= 7) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 88) {
    if (rank <= 3) return 'primary';
    if (rank <= 5) return 'secondary';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 94 || leagueId === 203 || leagueId === 179) {
    if (rank <= 2) return 'primary';
    if (rank <= 4) return 'secondary';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
    if (totalTeams >= 10 && totalTeams < 16 && rank >= totalTeams - 1) return 'relegation';
    return 'none';
  }
  if (leagueId === 333) {
    if (rank === 1) return 'primary';
    if (rank === 2 || rank === 3) return 'secondary';
    if (totalTeams >= 14 && rank >= totalTeams - 3) return 'relegation';
    return 'none';
  }
  if (leagueId === 307) {
    if (rank <= 3) return 'primary';
    if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 542) {
    if (rank === 1) return 'primary';
    if (rank <= 3) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 3) return 'relegation';
    return 'none';
  }
  if (leagueId === 2 || leagueId === 3 || leagueId === 848) {
    if (rank <= 8) return 'primary';
    if (rank <= 24) return 'secondary';
    return 'relegation';
  }
  if (
    leagueId === 40 ||
    leagueId === 79 ||
    leagueId === 141 ||
    leagueId === 136 ||
    leagueId === 62
  ) {
    if (rank <= 2) return 'primary';
    if (rank <= 6) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 2) return 'relegation';
    return 'none';
  }
  if (leagueId === 71) {
    if (rank <= 4) return 'primary';
    if (rank <= 12) return 'secondary';
    if (totalTeams >= 18 && rank >= totalTeams - 3) return 'relegation';
    return 'none';
  }
  if (leagueId === 128) {
    if (rank <= 3) return 'primary';
    if (rank <= 9) return 'secondary';
    return 'none';
  }
  if (leagueId === 262) {
    if (rank <= 6) return 'primary';
    if (rank <= 10) return 'secondary';
    return 'none';
  }
  if (leagueId === 253) {
    if (rank <= 7) return 'primary';
    if (rank <= 9) return 'secondary';
    return 'none';
  }
  if (rank <= 4) return 'primary';
  if (rank <= 6) return 'secondary';
  if (totalTeams >= 16 && rank >= totalTeams - 2) return 'relegation';
  return 'none';
}

export function classifyStandingZone(
  row: StandingRow,
  leagueId: number,
  totalTeams: number,
  hasAnyDescription: boolean
): ZoneTier {
  const d = (row.description || '').trim().toLowerCase();
  if (d) {
    if (d.includes('relegat') || d.includes('eliminated')) {
      return 'relegation';
    }
    if (
      d.includes('champions league') ||
      d.includes('round of 16') ||
      (d.includes('libertadores') && !d.includes('qualif')) ||
      (d.includes('promotion') && !d.includes('playoff') && !d.includes('play-off')) ||
      d.includes('championship playoffs') ||
      d.includes('liguilla') ||
      d === 'playoffs'
    ) {
      return 'primary';
    }
    if (
      d.includes('europa') ||
      d.includes('conference') ||
      d.includes('sudamericana') ||
      d.includes('arab club') ||
      d.includes('gulf club') ||
      d.includes('afc cup') ||
      d.includes('afc champions league two') ||
      d.includes('knockout phase') ||
      d.includes('promotion playoff') ||
      d.includes('promotion play-off') ||
      d.includes('european playoffs') ||
      d.includes('libertadores qual') ||
      d.includes('play-in') ||
      d.includes('wild card')
    ) {
      return 'secondary';
    }
    return 'none';
  }

  if (!hasAnyDescription) {
    return getFallbackZoneByLeague(leagueId, row.rank, totalTeams);
  }
  return 'none';
}

export function formatRankRanges(ranks: number[]): string {
  if (ranks.length === 0) return '';
  const sorted = [...new Set(ranks)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      parts.push(start === end ? String(start) : `${start}-${end}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  parts.push(start === end ? String(start) : `${start}-${end}`);
  return parts.join(', ');
}

export function getZoneLegendLabels(leagueId: number, lang: 'ckb' | 'en') {
  if (leagueId === 2 || leagueId === 3 || leagueId === 848) {
    return {
      primary: lang === 'ckb' ? 'قۆناغی 16' : 'R16',
      secondary: lang === 'ckb' ? 'پلەیئۆف' : 'Play-offs',
      relegation: lang === 'ckb' ? 'دەرچوون' : 'Elim.',
    };
  }
  if (leagueId === 307 || leagueId === 542 || leagueId === 17) {
    return {
      primary: lang === 'ckb' ? 'چامپیۆنزلیگی ئاسیا' : 'AFC Elite',
      secondary: lang === 'ckb' ? 'جامی یانەکان' : 'Regional',
      relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
    };
  }
  if (
    leagueId === 40 ||
    leagueId === 79 ||
    leagueId === 141 ||
    leagueId === 136 ||
    leagueId === 62
  ) {
    return {
      primary: lang === 'ckb' ? 'سەرکەوتن' : 'Promotion',
      secondary: lang === 'ckb' ? 'پلەیئۆف' : 'Play-offs',
      relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
    };
  }
  if (leagueId === 71 || leagueId === 128 || leagueId === 253 || leagueId === 262) {
    return {
      primary: lang === 'ckb' ? 'پاڵەوانان / سەرکەوتن' : 'Champions / PO',
      secondary: lang === 'ckb' ? 'ئەمەریکا / پاڵاوتن' : 'Continental / Qual',
      relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
    };
  }
  if (leagueId === 144) {
    return {
      primary: lang === 'ckb' ? 'پلەیئۆفی پاڵەوانیەتی' : 'Title PO',
      secondary: lang === 'ckb' ? 'پلەیئۆفی ئەوروپا' : 'Euro PO',
      relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
    };
  }
  return {
    primary: lang === 'ckb' ? 'چامپیۆنزلیگ' : 'UCL',
    secondary: lang === 'ckb' ? 'ئەوروپا / کۆنفرانس' : 'UEL / UECL',
    relegation: lang === 'ckb' ? 'دابەزین' : 'Relegation',
  };
}
