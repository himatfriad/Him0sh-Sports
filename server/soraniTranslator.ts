import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { SORANI_CLUB_GLOSSARY, SORANI_VENUE_GLOSSARY } from '../src/data/soraniGlossary.ts';
import type { LeagueBundle } from '../src/types/football.ts';

const MAX_CACHE_SIZE = 5000;
const soraniCache = new Map<string, string>();

const EASTERN_TO_WESTERN_DIGITS: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

export function toWesternDigits(text: string): string {
  if (!text) return text;
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (ch) => EASTERN_TO_WESTERN_DIGITS[ch] ?? ch);
}

function normalizeLookupKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|sl|ss|rcd|rc|cd|ud|sd|ca|vfb|vfl|rb|tsg|sv|fsv|bsc|afc|sfc|kv|krc|kaa|gnk|fk|sk|bk|if|ik)\b/g, ' ')
    .replace(/\b1\.\s*/g, ' ')
    .replace(/[.'"-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const normalizedGlossaryCache = new Map<string, string>();

// Pre-seed curated club & stadium glossaries into exact & normalized caches
for (const [en, ku] of Object.entries(SORANI_CLUB_GLOSSARY)) {
  const cleanKu = toWesternDigits(ku);
  soraniCache.set(en, cleanKu);
  soraniCache.set(en.toLowerCase(), cleanKu);
  const norm = normalizeLookupKey(en);
  if (norm) normalizedGlossaryCache.set(norm, cleanKu);
}
for (const [en, ku] of Object.entries(SORANI_VENUE_GLOSSARY)) {
  const cleanKu = toWesternDigits(ku);
  soraniCache.set(en, cleanKu);
  soraniCache.set(en.toLowerCase(), cleanKu);
  const norm = normalizeLookupKey(en);
  if (norm) normalizedGlossaryCache.set(norm, cleanKu);
}

function findCachedSorani(text: string): string | undefined {
  if (!text) return undefined;
  const trimmed = text.trim();
  const exact = soraniCache.get(trimmed) || soraniCache.get(trimmed.toLowerCase());
  if (exact) return exact;
  const norm = normalizeLookupKey(trimmed);
  if (norm) {
    const fromNorm = normalizedGlossaryCache.get(norm);
    if (fromNorm) return fromNorm;
  }
  return undefined;
}

let lastTranslationError: string | undefined;
let geminiCooldownUntil = 0;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function setBoundedCache(key: string, value: string) {
  if (soraniCache.size >= MAX_CACHE_SIZE) {
    const firstKey = soraniCache.keys().next().value;
    if (firstKey !== undefined) {
      soraniCache.delete(firstKey);
    }
  }
  soraniCache.set(key, value);
}

export function isGeminiTranslationAvailable(): boolean {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

export function getLastTranslationError(): string | undefined {
  return lastTranslationError;
}

const SYSTEM_PROMPT =
  'You are a professional Central Kurdish (Sorani) sports TV broadcast translator. ' +
  'Translate every item into natural, accurate Central Kurdish (Sorani, Arabic script with Kurdish letters ک، گ، ڤ، پ، چ، ژ، ڵ، ڕ، ۆ، ێ). ' +
  'Rules: ' +
  '1) For kind="team": use standard Kurdish sports broadcast club names (e.g. "Real Madrid" -> "ڕیاڵ مەدرید", "Al-Hilal" -> "هیلال"). ' +
  '2) For kind="player": accurately transliterate the player name into Kurdish Sorani script (e.g. "Kylian Mbappé" -> "کیلیان مباپێ", "Raphinha" -> "ڕافینیا", "Lamine Yamal" -> "لامین یامال"). ' +
  '3) For kind="news": translate the football news headline/summary into crisp, natural Kurdish Sorani sports journalism. ' +
  '4) For kind="injury": translate injury/suspension reason into natural Kurdish Sorani (e.g. "Knee Injury" -> "پێکانی ئەژنۆ", "Suspended" -> "ڕاگیراوە"). ' +
  '5) For kind="venue": translate or transliterate football stadium names naturally into Kurdish Sorani (e.g. "Old Trafford" -> "ئۆڵد ترافۆرد", "King Power Stadium" -> "یاریگای کینگ پاوەر"). ' +
  '6) CRITICAL: Always write every number and digit using Western/English digits (0, 1, 2, 3, 4, 5, 6, 7, 8, 9) and NEVER use Arabic-Indic or Kurdish digits (٠-٩ or ۰-۹). ' +
  'Return ONLY the JSON array matching the schema with each id and its Kurdish Sorani translation ku.';

async function requestTranslationWithModel(
  ai: GoogleGenAI,
  model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
  batchList: Array<{ id: number; kind: string; text: string }>
) {
  return ai.models.generateContent({
    model,
    contents: JSON.stringify(batchList),
    config: {
      thinkingConfig: {
        thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
      },
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.INTEGER },
            ku: { type: Type.STRING },
          },
          required: ['id', 'ku'],
        },
      },
    },
  });
}

async function translateBatchToSorani(
  entries: Array<{ text: string; kind: 'team' | 'player' | 'news' | 'injury' | 'venue' }>
): Promise<boolean> {
  const uncached = entries.filter((e) => e.text && !findCachedSorani(e.text));
  if (uncached.length === 0) {
    lastTranslationError = undefined;
    return true;
  }

  if (Date.now() < geminiCooldownUntil) {
    return false;
  }

  const ai = getGeminiClient();
  if (!ai) {
    lastTranslationError = 'GEMINI_API_KEY not configured for dynamic news/player translation';
    return false;
  }

  const uniqueMap = new Map<string, 'team' | 'player' | 'news' | 'injury' | 'venue'>();
  for (const item of uncached) {
    if (!uniqueMap.has(item.text)) {
      uniqueMap.set(item.text, item.kind);
    }
  }

  const allItems = Array.from(uniqueMap.entries()).map(([text, kind]) => ({ kind, text }));
  const models: Array<'gemini-4-hydrogen' | 'gemini-3.1-flash-lite'> = [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ];

  const CHUNK_SIZE = 45;
  let allSucceeded = true;

  for (let start = 0; start < allItems.length; start += CHUNK_SIZE) {
    if (Date.now() < geminiCooldownUntil) {
      allSucceeded = false;
      break;
    }

    const batchList = allItems.slice(start, start + CHUNK_SIZE).map((item, idx) => ({
      id: idx,
      kind: item.kind,
      text: item.text,
    }));

    let chunkTranslated = false;
    let hitQuotaAll = false;

    for (const model of models) {
      try {
        const response = await requestTranslationWithModel(ai, model, batchList);
        const raw = (response.text ?? '[]').trim();
        const parsed = JSON.parse(raw) as Array<{ id: number; ku: string }>;
        if (Array.isArray(parsed) && parsed.length > 0) {
          for (const row of parsed) {
            const orig = batchList[row.id];
            if (orig && typeof row.ku === 'string' && row.ku.trim().length > 0) {
              setBoundedCache(orig.text, toWesternDigits(row.ku.trim()));
            }
          }
          lastTranslationError = undefined;
          chunkTranslated = true;
          break;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Translation error';
        lastTranslationError = msg;
        if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
          hitQuotaAll = true;
          continue;
        }
        hitQuotaAll = false;
        // On 503 UNAVAILABLE or transient error, try next model after short delay
        await new Promise((r) => setTimeout(r, 400));
      }
    }

    if (hitQuotaAll && !chunkTranslated) {
      geminiCooldownUntil = Date.now() + 60 * 1000;
    }

    if (!chunkTranslated) {
      allSucceeded = false;
      break;
    }
  }

  return allSucceeded;
}

function getKu(text: string): string {
  if (!text) return text;
  const found = findCachedSorani(text);
  return toWesternDigits(found || text);
}

export async function translateBundleToSorani(
  bundle: LeagueBundle
): Promise<{ bundle: LeagueBundle; fullyTranslated: boolean }> {
  const requests: Array<{ text: string; kind: 'team' | 'player' | 'news' | 'injury' | 'venue' }> = [];

  for (const s of bundle.standings) {
    requests.push({ text: s.teamName, kind: 'team' });
  }
  if (bundle.bestTeam) {
    requests.push({ text: bundle.bestTeam.teamName, kind: 'team' });
    if (bundle.bestTeam.stadium) {
      requests.push({ text: bundle.bestTeam.stadium, kind: 'venue' });
    }
  }

  for (const m of [...bundle.liveMatches, ...bundle.upcomingMatches, ...bundle.recentMatches]) {
    requests.push({ text: m.homeTeam.name, kind: 'team' });
    requests.push({ text: m.awayTeam.name, kind: 'team' });
    if (m.venue) requests.push({ text: m.venue, kind: 'venue' });
    for (const ev of m.events || []) {
      if (ev.playerName) requests.push({ text: ev.playerName, kind: 'player' });
    }
  }

  for (const p of [...bundle.topScorers, ...bundle.topAssists]) {
    requests.push({ text: p.playerName, kind: 'player' });
    if (p.teamName) requests.push({ text: p.teamName, kind: 'team' });
  }

  for (const tr of bundle.transfers) {
    requests.push({ text: tr.playerName, kind: 'player' });
    requests.push({ text: tr.teamIn.name, kind: 'team' });
    requests.push({ text: tr.teamOut.name, kind: 'team' });
  }

  for (const inj of bundle.injuries) {
    requests.push({ text: inj.playerName, kind: 'player' });
    requests.push({ text: inj.teamName, kind: 'team' });
    requests.push({ text: inj.reason, kind: 'injury' });
  }

  for (const n of bundle.news) {
    requests.push({ text: n.title, kind: 'news' });
  }

  for (const th of bundle.transferHeadlines || []) {
    requests.push({ text: th.title, kind: 'news' });
  }

  const fullyTranslated = await translateBatchToSorani(requests);

  const mapMatch = (m: LeagueBundle['upcomingMatches'][number]) => ({
    ...m,
    venue: m.venue ? getKu(m.venue) : '',
    homeTeam: { ...m.homeTeam, name: getKu(m.homeTeam.name) },
    awayTeam: { ...m.awayTeam, name: getKu(m.awayTeam.name) },
    events: m.events?.map((ev) => ({ ...ev, playerName: getKu(ev.playerName) })),
  });

  const translatedBundle: LeagueBundle = {
    ...bundle,
    standings: bundle.standings.map((s) => ({
      ...s,
      teamName: getKu(s.teamName),
    })),
    liveMatches: bundle.liveMatches.map(mapMatch),
    recentMatches: bundle.recentMatches.map(mapMatch),
    upcomingMatches: bundle.upcomingMatches.map(mapMatch),
    topScorers: bundle.topScorers.map((p) => ({
      ...p,
      playerName: getKu(p.playerName),
      teamName: getKu(p.teamName),
    })),
    topAssists: bundle.topAssists.map((p) => ({
      ...p,
      playerName: getKu(p.playerName),
      teamName: getKu(p.teamName),
    })),
    bestTeam: bundle.bestTeam
      ? {
          ...bundle.bestTeam,
          teamName: getKu(bundle.bestTeam.teamName),
          stadium: bundle.bestTeam.stadium ? getKu(bundle.bestTeam.stadium) : bundle.bestTeam.stadium,
        }
      : null,
    transfers: bundle.transfers.map((tr) => ({
      ...tr,
      playerName: getKu(tr.playerName),
      teamIn: { ...tr.teamIn, name: getKu(tr.teamIn.name) },
      teamOut: { ...tr.teamOut, name: getKu(tr.teamOut.name) },
    })),
    injuries: bundle.injuries.map((inj) => ({
      ...inj,
      playerName: getKu(inj.playerName),
      teamName: getKu(inj.teamName),
      reason: getKu(inj.reason),
    })),
    transferHeadlines: (bundle.transferHeadlines || []).map((th) => ({
      ...th,
      title: getKu(th.title),
    })),
    news: bundle.news.map((n) => ({
      ...n,
      title: getKu(n.title),
    })),
  };

  return { bundle: translatedBundle, fullyTranslated };
}
