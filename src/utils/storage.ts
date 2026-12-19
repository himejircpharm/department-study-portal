import type {
  PlaybackPosition,
  RecentHistoryItem,
  RemoteProgressPayload,
  ThemeMode,
  UserProfile,
  UserProgressState,
  VideoNote,
} from '../types/portal';
import { normalizeStaffId } from './auth';

const LEGACY_PROGRESS_STORAGE_KEY = 'dept_study_portal_progress_v1';
const SCOPED_PROGRESS_PREFIX = 'dept_study_portal_progress_v2:';
const LEGACY_OWNER_STORAGE_KEY = 'dept_study_portal_progress_owner_v1';
const THEME_STORAGE_KEY = 'dept_study_portal_theme_v1';
const PROFILE_STORAGE_KEY = 'dept_study_portal_profile_v1';
const MAX_RECENT_HISTORY = 12;

function generateClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserProfile>;
      if (parsed && typeof parsed.clientId === 'string' && parsed.clientId) {
        return {
          clientId: parsed.clientId,
          userName: typeof parsed.userName === 'string' ? parsed.userName : '',
          skippedPrompt: Boolean(parsed.skippedPrompt),
        };
      }
    }
  } catch {
    // ignore
  }
  const initial: UserProfile = {
    clientId: generateClientId(),
    userName: '',
    skippedPrompt: false,
  };
  saveUserProfile(initial);
  return initial;
}

export function saveUserProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function createEmptyProgress(): UserProgressState {
  return {
    watchedIds: [],
    favoriteIds: [],
    notes: {},
    recentHistory: [],
    playbackPositions: {},
  };
}

export function sanitizePlaybackPositions(
  input: unknown,
): Record<string, PlaybackPosition> {
  const result: Record<string, PlaybackPosition> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return result;
  }

  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const id = key.trim();
    if (!id || !value || typeof value !== 'object') continue;
    const obj = value as Record<string, unknown>;
    const seconds =
      typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)
        ? Math.floor(obj.seconds)
        : 0;
    if (seconds <= 0) continue;

    const duration =
      typeof obj.duration === 'number' &&
      Number.isFinite(obj.duration) &&
      obj.duration > 0
        ? Math.floor(obj.duration)
        : undefined;

    result[id] = {
      seconds,
      ...(duration !== undefined ? { duration } : {}),
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt
          ? obj.updatedAt
          : new Date().toISOString(),
    };
  }

  return result;
}

function getScopedProgressKey(staffId?: string): string {
  const normalized = normalizeStaffId(staffId ?? '');
  return `${SCOPED_PROGRESS_PREFIX}${normalized || '__anon__'}`;
}

export function sanitizeRecentHistory(input: unknown): RecentHistoryItem[] {
  if (!Array.isArray(input)) return [];
  const byVideo = new Map<string, RecentHistoryItem>();

  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const videoId = typeof obj.videoId === 'string' ? obj.videoId.trim() : '';
    if (!videoId) continue;
    const openedAt =
      typeof obj.openedAt === 'string' && obj.openedAt
        ? obj.openedAt
        : new Date().toISOString();
    const prev = byVideo.get(videoId);
    if (
      !prev ||
      (Date.parse(openedAt) || 0) >= (Date.parse(prev.openedAt) || 0)
    ) {
      byVideo.set(videoId, { videoId, openedAt });
    }
  }

  return Array.from(byVideo.values())
    .sort((a, b) => (Date.parse(b.openedAt) || 0) - (Date.parse(a.openedAt) || 0))
    .slice(0, MAX_RECENT_HISTORY);
}

export function sanitizeProgress(input: unknown): UserProgressState {
  if (!input || typeof input !== 'object') {
    return createEmptyProgress();
  }
  const obj = input as Record<string, unknown>;

  const watchedIds = Array.isArray(obj.watchedIds)
    ? Array.from(
        new Set(
          obj.watchedIds
            .filter((v): v is string => typeof v === 'string')
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      )
    : [];

  const favoriteIds = Array.isArray(obj.favoriteIds)
    ? Array.from(
        new Set(
          obj.favoriteIds
            .filter((v): v is string => typeof v === 'string')
            .map((v) => v.trim())
            .filter(Boolean),
        ),
      )
    : [];

  const notes: Record<string, VideoNote> = {};
  if (obj.notes && typeof obj.notes === 'object' && !Array.isArray(obj.notes)) {
    for (const [key, value] of Object.entries(
      obj.notes as Record<string, unknown>,
    )) {
      if (value && typeof value === 'object') {
        const noteObj = value as Record<string, unknown>;
        if (typeof noteObj.text === 'string' && noteObj.text.trim() !== '') {
          notes[key] = {
            text: noteObj.text,
            updatedAt:
              typeof noteObj.updatedAt === 'string' && noteObj.updatedAt
                ? noteObj.updatedAt
                : new Date().toISOString(),
          };
        }
      }
    }
  }

  const recentHistory = sanitizeRecentHistory(obj.recentHistory);
  const playbackPositions = sanitizePlaybackPositions(obj.playbackPositions);

  return { watchedIds, favoriteIds, notes, recentHistory, playbackPositions };
}

export function loadUserProgress(staffId?: string): UserProgressState {
  const normalizedStaff = normalizeStaffId(staffId ?? '');
  const scopedKey = getScopedProgressKey(normalizedStaff);

  try {
    const scopedRaw = localStorage.getItem(scopedKey);
    if (scopedRaw) {
      return sanitizeProgress(JSON.parse(scopedRaw));
    }

    // 旧バージョン（単一キー）からの自動マイグレーション
    const legacyRaw = localStorage.getItem(LEGACY_PROGRESS_STORAGE_KEY);
    if (legacyRaw) {
      const legacyOwner = normalizeStaffId(
        localStorage.getItem(LEGACY_OWNER_STORAGE_KEY) ?? '',
      );
      let profileStaff = '';
      try {
        const profRaw = localStorage.getItem(PROFILE_STORAGE_KEY);
        if (profRaw) {
          const prof = JSON.parse(profRaw) as Partial<UserProfile>;
          profileStaff = normalizeStaffId(prof.userName ?? '');
        }
      } catch {
        // ignore
      }
      const effectiveOwner = legacyOwner || profileStaff;

      if (
        (normalizedStaff && (!effectiveOwner || effectiveOwner === normalizedStaff)) ||
        (!normalizedStaff && !effectiveOwner)
      ) {
        const migrated = sanitizeProgress(JSON.parse(legacyRaw));
        localStorage.setItem(scopedKey, JSON.stringify(migrated));
        if (normalizedStaff) {
          localStorage.setItem(LEGACY_OWNER_STORAGE_KEY, normalizedStaff);
        }
        return migrated;
      }
    }
  } catch {
    return createEmptyProgress();
  }

  return createEmptyProgress();
}

export function saveUserProgress(
  state: UserProgressState,
  staffId?: string,
): void {
  const normalizedStaff = normalizeStaffId(staffId ?? '');
  const scopedKey = getScopedProgressKey(normalizedStaff);
  try {
    localStorage.setItem(scopedKey, JSON.stringify(state));
    if (normalizedStaff) {
      localStorage.setItem(LEGACY_OWNER_STORAGE_KEY, normalizedStaff);
    }
  } catch {
    // localStorage が利用できない環境では黙殺する
  }
}

export function clearAnonymousProgress(): void {
  try {
    localStorage.removeItem(getScopedProgressKey(''));
  } catch {
    // ignore
  }
}

/**
 * ローカル進捗とサーバー（GAS）上の進捗を統合する。
 * - 視聴済み・お気に入りは和集合
 * - メモは videoId ごとに updatedAt が新しい方を採用
 * - 閲覧履歴は openedAt の新しい順で統合
 */
export function mergeProgressStates(
  local: UserProgressState,
  remote?: RemoteProgressPayload | null,
): { merged: UserProgressState; localHadUnsyncedData: boolean } {
  if (!remote) {
    return { merged: local, localHadUnsyncedData: false };
  }

  const remoteWatched = Array.isArray(remote.watchedIds)
    ? remote.watchedIds.map((id) => String(id).trim()).filter(Boolean)
    : [];
  const remoteFavorites = Array.isArray(remote.favoriteIds)
    ? remote.favoriteIds.map((id) => String(id).trim()).filter(Boolean)
    : [];
  const remoteNotes =
    remote.notes && typeof remote.notes === 'object' ? remote.notes : {};
  const remoteRecent = sanitizeRecentHistory(remote.recentHistory);

  const remoteWatchedSet = new Set(remoteWatched);
  const remoteFavSet = new Set(remoteFavorites);

  let localHadUnsyncedData = false;
  for (const id of local.watchedIds) {
    if (!remoteWatchedSet.has(id)) {
      localHadUnsyncedData = true;
      break;
    }
  }
  if (!localHadUnsyncedData) {
    for (const id of local.favoriteIds) {
      if (!remoteFavSet.has(id)) {
        localHadUnsyncedData = true;
        break;
      }
    }
  }

  const watchedIds = Array.from(new Set([...local.watchedIds, ...remoteWatched]));
  const favoriteIds = Array.from(
    new Set([...local.favoriteIds, ...remoteFavorites]),
  );

  const notes: Record<string, VideoNote> = {};
  const allNoteKeys = new Set([
    ...Object.keys(local.notes),
    ...Object.keys(remoteNotes),
  ]);
  for (const key of allNoteKeys) {
    const lNote = local.notes[key];
    const rRaw = remoteNotes[key];
    const rNote =
      rRaw && typeof rRaw.text === 'string' && rRaw.text.trim() !== ''
        ? {
            text: rRaw.text,
            updatedAt:
              typeof rRaw.updatedAt === 'string' && rRaw.updatedAt
                ? rRaw.updatedAt
                : '',
          }
        : undefined;

    if (lNote && !rNote) {
      notes[key] = lNote;
      localHadUnsyncedData = true;
    } else if (!lNote && rNote) {
      notes[key] = rNote;
    } else if (lNote && rNote) {
      const lTime = Date.parse(lNote.updatedAt) || 0;
      const rTime = Date.parse(rNote.updatedAt) || 0;
      if (lTime > rTime) {
        notes[key] = lNote;
        localHadUnsyncedData = true;
      } else {
        notes[key] = rNote;
      }
    }
  }

  const recentHistory = sanitizeRecentHistory([
    ...local.recentHistory,
    ...remoteRecent,
  ]);

  return {
    merged: {
      watchedIds,
      favoriteIds,
      notes,
      recentHistory,
      playbackPositions: local.playbackPositions,
    },
    localHadUnsyncedData,
  };
}

export function loadThemePreference(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      return saved;
    }
  } catch {
    // ignore
  }

  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
}

export function saveThemePreference(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}
