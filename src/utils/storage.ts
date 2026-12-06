import type {
  ThemeMode,
  UserProfile,
  UserProgressState,
  VideoNote,
} from '../types/portal';

const PROGRESS_STORAGE_KEY = 'dept_study_portal_progress_v1';
const THEME_STORAGE_KEY = 'dept_study_portal_theme_v1';
const PROFILE_STORAGE_KEY = 'dept_study_portal_profile_v1';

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

const DEFAULT_PROGRESS: UserProgressState = {
  watchedIds: [],
  favoriteIds: [],
  notes: {},
};

export function loadUserProgress(): UserProgressState {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed: unknown = JSON.parse(raw);
    return sanitizeProgress(parsed);
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveUserProgress(state: UserProgressState): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // localStorage が利用できない環境では黙殺する
  }
}

export function sanitizeProgress(input: unknown): UserProgressState {
  if (!input || typeof input !== 'object') {
    return DEFAULT_PROGRESS;
  }
  const obj = input as Record<string, unknown>;

  const watchedIds = Array.isArray(obj.watchedIds)
    ? Array.from(new Set(obj.watchedIds.filter((v): v is string => typeof v === 'string')))
    : [];

  const favoriteIds = Array.isArray(obj.favoriteIds)
    ? Array.from(new Set(obj.favoriteIds.filter((v): v is string => typeof v === 'string')))
    : [];

  const notes: Record<string, VideoNote> = {};
  if (obj.notes && typeof obj.notes === 'object' && !Array.isArray(obj.notes)) {
    for (const [key, value] of Object.entries(obj.notes as Record<string, unknown>)) {
      if (value && typeof value === 'object') {
        const noteObj = value as Record<string, unknown>;
        if (typeof noteObj.text === 'string' && noteObj.text.trim() !== '') {
          notes[key] = {
            text: noteObj.text,
            updatedAt:
              typeof noteObj.updatedAt === 'string'
                ? noteObj.updatedAt
                : new Date().toISOString(),
          };
        }
      }
    }
  }

  return { watchedIds, favoriteIds, notes };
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
