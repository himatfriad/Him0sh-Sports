import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { ALL_KNOWN_LEAGUES, DEFAULT_LEAGUES } from '../data/leagues.ts';
import { OperationType, db, handleFirestoreError } from '../firebase.ts';
import type { FontFamilyMode, LeagueConfig, ScreenMode, ThemeMode } from '../types/football.ts';

export interface BroadcastSettings {
  rotationSeconds: number;
  screenMode: ScreenMode;
  lang: 'ckb' | 'en';
  themeMode: ThemeMode;
  fontFamily: FontFamilyMode;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const MAX_SYNCED_LEAGUES = 100;

function sanitizeString(value: unknown, maxLength: number, fallback = ''): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const chosen = raw.length > 0 ? raw : fallback;
  return chosen.slice(0, maxLength);
}

export function sanitizeBroadcastSettings(input: Partial<BroadcastSettings>): BroadcastSettings {
  const rawSec = typeof input.rotationSeconds === 'number' ? Math.round(input.rotationSeconds) : 60;
  const rotationSeconds = Math.min(300, Math.max(15, Number.isFinite(rawSec) ? rawSec : 60));

  const screenMode: ScreenMode =
    input.screenMode === '16x9' || input.screenMode === 'desktop' || input.screenMode === 'mobile'
      ? input.screenMode
      : '16x9';

  const lang: 'ckb' | 'en' = input.lang === 'en' ? 'en' : 'ckb';
  const themeMode: ThemeMode = input.themeMode === 'light' ? 'light' : 'dark';
  const fontFamily: FontFamilyMode = input.fontFamily === 'times' ? 'times' : 'kurdistan24';

  return { rotationSeconds, screenMode, lang, themeMode, fontFamily };
}

function buildTrackedLeagueFields(
  uid: string,
  league: LeagueConfig,
  sortOrder: number
) {
  const leagueId = Math.min(999999, Math.max(1, Math.trunc(league.id)));
  const clampedSort = Math.min(200, Math.max(0, Math.trunc(sortOrder)));
  const fallbackLabel = `League ${leagueId}`;
  const theme = league.theme || {
    primary: league.accentColor || '#10B981',
    secondary: '#34D399',
    surfaceTint: 'rgba(16, 185, 129, 0.09)',
    borderAccent: 'rgba(16, 185, 129, 0.36)',
  };

  return {
    ownerId: sanitizeString(uid, 128),
    leagueId,
    nameKu: sanitizeString(league.nameKu, 120, fallbackLabel),
    nameEn: sanitizeString(league.nameEn, 120, fallbackLabel),
    countryKu: sanitizeString(league.countryKu, 80, ''),
    countryEn: sanitizeString(league.countryEn, 80, ''),
    espnSlug: sanitizeString(league.espnSlug, 80, ''),
    bbcSlug: sanitizeString(league.bbcSlug, 120, ''),
    logo: sanitizeString(league.logo, 300, ''),
    accentColor: sanitizeString(league.accentColor, 32, '#10B981'),
    primaryColor: sanitizeString(theme.primary, 32, '#10B981'),
    secondaryColor: sanitizeString(theme.secondary, 32, '#34D399'),
    surfaceTint: sanitizeString(theme.surfaceTint, 64, 'rgba(16, 185, 129, 0.09)'),
    borderAccent: sanitizeString(theme.borderAccent, 64, 'rgba(16, 185, 129, 0.36)'),
    enabled: Boolean(league.enabled),
    sortOrder: clampedSort,
  };
}

interface StoredTrackedLeagueDoc {
  leagueId: number;
  nameKu: string;
  nameEn: string;
  countryKu: string;
  countryEn: string;
  espnSlug: string;
  bbcSlug: string;
  logo: string;
  accentColor: string;
  primaryColor: string;
  secondaryColor: string;
  surfaceTint: string;
  borderAccent: string;
  enabled: boolean;
  sortOrder: number;
}

const KNOWN_LEAGUE_MAP = new Map(ALL_KNOWN_LEAGUES.map((item) => [item.id, item]));

function toLeagueConfig(docData: StoredTrackedLeagueDoc): LeagueConfig {
  const known = KNOWN_LEAGUE_MAP.get(docData.leagueId);
  return {
    id: docData.leagueId,
    nameKu: known?.nameKu || docData.nameKu,
    nameEn: known?.nameEn || docData.nameEn,
    countryKu: known?.countryKu || docData.countryKu,
    countryEn: known?.countryEn || docData.countryEn,
    espnSlug: docData.espnSlug || known?.espnSlug,
    bbcSlug: docData.bbcSlug || known?.bbcSlug,
    logo: known?.logo || docData.logo,
    accentColor: docData.accentColor || known?.accentColor || '#10B981',
    theme: {
      primary: docData.primaryColor || known?.theme.primary || '#10B981',
      secondary: docData.secondaryColor || known?.theme.secondary || '#34D399',
      surfaceTint: docData.surfaceTint || known?.theme.surfaceTint || 'rgba(16, 185, 129, 0.09)',
      borderAccent: docData.borderAccent || known?.theme.borderAccent || 'rgba(16, 185, 129, 0.36)',
    },
    enabled: Boolean(docData.enabled),
    keywords: known?.keywords || [docData.nameEn.toLowerCase(), docData.countryEn.toLowerCase()],
  };
}

export async function ensureUserCloudProfile(
  uid: string,
  initialSettings: BroadcastSettings,
  initialLeagues: LeagueConfig[]
): Promise<{ seeded: boolean }> {
  if (!VALID_ID_REGEX.test(uid)) {
    throw new Error('Invalid user identifier');
  }
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let exists = false;
  try {
    const snap = await getDoc(userRef);
    exists = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (exists) {
    return { seeded: false };
  }

  const sanitizedSettings = sanitizeBroadcastSettings(initialSettings);
  const cappedLeagues = initialLeagues.slice(0, MAX_SYNCED_LEAGUES);
  const batch = writeBatch(db);

  batch.set(userRef, {
    ownerId: uid,
    ...sanitizedSettings,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  cappedLeagues.forEach((league, idx) => {
    const payload = buildTrackedLeagueFields(uid, league, idx);
    const leagueRef = doc(db, 'users', uid, 'trackedLeagues', String(payload.leagueId));
    batch.set(leagueRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
    return { seeded: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeUserSettings(
  uid: string,
  onSettings: (settings: BroadcastSettings) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  return onSnapshot(
    userRef,
    (snapshot) => {
      if (!snapshot.exists()) return;
      const data = snapshot.data() as Partial<BroadcastSettings>;
      onSettings(sanitizeBroadcastSettings(data));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, userPath);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export function subscribeTrackedLeagues(
  uid: string,
  onLeagues: (leagues: LeagueConfig[], syncedIds: Set<number>) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const collectionPath = `users/${uid}/trackedLeagues`;
  const leaguesQuery = query(
    collection(db, 'users', uid, 'trackedLeagues'),
    where('ownerId', '==', uid),
    limit(MAX_SYNCED_LEAGUES)
  );

  return onSnapshot(
    leaguesQuery,
    (snapshot) => {
      if (snapshot.empty) return;
      const docs = snapshot.docs
        .map((d) => d.data() as StoredTrackedLeagueDoc)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const syncedIds = new Set(docs.map((d) => d.leagueId));
      onLeagues(docs.map(toLeagueConfig), syncedIds);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function saveUserSettingsToCloud(
  uid: string,
  settings: BroadcastSettings
): Promise<void> {
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);
  const sanitized = sanitizeBroadcastSettings(settings);

  try {
    await updateDoc(userRef, {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function toggleTrackedLeagueInCloud(
  uid: string,
  league: LeagueConfig,
  enabled: boolean,
  sortOrder: number
): Promise<void> {
  const payload = buildTrackedLeagueFields(uid, { ...league, enabled }, sortOrder);
  const docPath = `users/${uid}/trackedLeagues/${payload.leagueId}`;
  const leagueRef = doc(db, 'users', uid, 'trackedLeagues', String(payload.leagueId));

  try {
    const snap = await getDoc(leagueRef);
    if (snap.exists()) {
      await updateDoc(leagueRef, {
        enabled: payload.enabled,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(leagueRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function addTrackedLeagueToCloud(
  uid: string,
  league: LeagueConfig,
  sortOrder: number
): Promise<void> {
  const payload = buildTrackedLeagueFields(uid, { ...league, enabled: true }, sortOrder);
  const docPath = `users/${uid}/trackedLeagues/${payload.leagueId}`;
  const leagueRef = doc(db, 'users', uid, 'trackedLeagues', String(payload.leagueId));

  try {
    const snap = await getDoc(leagueRef);
    if (snap.exists()) {
      const { ownerId: _o, leagueId: _l, ...updatable } = payload;
      await updateDoc(leagueRef, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(leagueRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function resetTrackedLeaguesInCloud(
  uid: string,
  existingCloudIds: Set<number>
): Promise<void> {
  const collectionPath = `users/${uid}/trackedLeagues`;
  const defaultIds = new Set(DEFAULT_LEAGUES.map((l) => l.id));
  const batch = writeBatch(db);

  for (const existingId of existingCloudIds) {
    if (!defaultIds.has(existingId)) {
      batch.delete(doc(db, 'users', uid, 'trackedLeagues', String(existingId)));
    }
  }

  DEFAULT_LEAGUES.forEach((league, idx) => {
    const payload = buildTrackedLeagueFields(uid, league, idx);
    const leagueRef = doc(db, 'users', uid, 'trackedLeagues', String(payload.leagueId));
    if (existingCloudIds.has(payload.leagueId)) {
      const { ownerId: _o, leagueId: _l, ...updatable } = payload;
      batch.update(leagueRef, {
        ...updatable,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(leagueRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, collectionPath);
  }
}
