import { useCallback, useEffect, useRef, useState } from 'react';
import type { RemoteProgressPayload, UserProgressState } from '../types/portal';
import { normalizeStaffId } from '../utils/auth';
import {
  clearAnonymousProgress,
  createEmptyProgress,
  loadUserProgress,
  mergeProgressStates,
  sanitizeProgress,
  sanitizeRecentHistory,
  saveUserProgress,
} from '../utils/storage';

export function useUserProgress(staffId: string) {
  const normalizedStaff = normalizeStaffId(staffId);
  const [progress, setProgress] = useState<UserProgressState>(() =>
    loadUserProgress(normalizedStaff),
  );
  const activeScopeRef = useRef<string>(normalizedStaff);
  const progressRef = useRef<UserProgressState>(progress);
  progressRef.current = progress;

  // 職員番号が切り替わった際（別ユーザーでのログインやログアウト時）に対象スコープのデータを読み込む
  useEffect(() => {
    if (activeScopeRef.current === normalizedStaff) return;
    const prevScope = activeScopeRef.current;
    activeScopeRef.current = normalizedStaff;

    let nextState = loadUserProgress(normalizedStaff);
    // 未設定状態（匿名）から職員番号を設定した場合は匿名時の進捗を引き継ぐ
    if (!prevScope && normalizedStaff) {
      const anonState = loadUserProgress('');
      const hasAnonData =
        anonState.watchedIds.length > 0 ||
        anonState.favoriteIds.length > 0 ||
        Object.keys(anonState.notes).length > 0 ||
        anonState.recentHistory.length > 0;
      if (hasAnonData) {
        nextState = mergeProgressStates(nextState, anonState).merged;
        if (Object.keys(anonState.playbackPositions).length > 0) {
          nextState = {
            ...nextState,
            playbackPositions: {
              ...anonState.playbackPositions,
              ...nextState.playbackPositions,
            },
          };
        }
        clearAnonymousProgress();
      }
    }

    progressRef.current = nextState;
    setProgress(nextState);
    saveUserProgress(nextState, normalizedStaff);
  }, [normalizedStaff]);

  useEffect(() => {
    saveUserProgress(progress, activeScopeRef.current);
  }, [progress]);

  const commitState = useCallback(
    (updater: (prev: UserProgressState) => UserProgressState): UserProgressState => {
      const next = updater(progressRef.current);
      progressRef.current = next;
      setProgress(next);
      saveUserProgress(next, activeScopeRef.current);
      return next;
    },
    [],
  );

  const toggleWatched = useCallback(
    (videoId: string): { next: UserProgressState; nowWatched: boolean } => {
      let nowWatched = false;
      const next = commitState((prev) => {
        const exists = prev.watchedIds.includes(videoId);
        nowWatched = !exists;
        const watchedIds = exists
          ? prev.watchedIds.filter((id) => id !== videoId)
          : [...prev.watchedIds, videoId];
        return { ...prev, watchedIds };
      });
      return { next, nowWatched };
    },
    [commitState],
  );

  const markWatched = useCallback(
    (videoId: string): { next: UserProgressState; changed: boolean } => {
      if (progressRef.current.watchedIds.includes(videoId)) {
        return { next: progressRef.current, changed: false };
      }
      const next = commitState((prev) => {
        if (prev.watchedIds.includes(videoId)) {
          return prev;
        }
        return {
          ...prev,
          watchedIds: [...prev.watchedIds, videoId],
        };
      });
      return { next, changed: true };
    },
    [commitState],
  );

  const toggleFavorite = useCallback(
    (videoId: string): UserProgressState => {
      return commitState((prev) => {
        const exists = prev.favoriteIds.includes(videoId);
        const favoriteIds = exists
          ? prev.favoriteIds.filter((id) => id !== videoId)
          : [...prev.favoriteIds, videoId];
        return { ...prev, favoriteIds };
      });
    },
    [commitState],
  );

  const updateNote = useCallback(
    (videoId: string, text: string): UserProgressState => {
      return commitState((prev) => {
        const nextNotes = { ...prev.notes };
        if (text.trim() === '') {
          delete nextNotes[videoId];
        } else {
          nextNotes[videoId] = {
            text,
            updatedAt: new Date().toISOString(),
          };
        }
        return { ...prev, notes: nextNotes };
      });
    },
    [commitState],
  );

  const updatePlaybackPosition = useCallback(
    (videoId: string, seconds: number, duration?: number): UserProgressState => {
      const safeSeconds = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
      const safeDuration =
        typeof duration === 'number' && Number.isFinite(duration) && duration > 0
          ? Math.floor(duration)
          : undefined;

      const current = progressRef.current.playbackPositions[videoId];
      if (safeSeconds <= 0) {
        if (!current) return progressRef.current;
        return commitState((prev) => {
          const nextPositions = { ...prev.playbackPositions };
          delete nextPositions[videoId];
          return { ...prev, playbackPositions: nextPositions };
        });
      }

      if (
        current &&
        Math.abs(current.seconds - safeSeconds) < 2 &&
        current.duration === safeDuration
      ) {
        return progressRef.current;
      }

      return commitState((prev) => ({
        ...prev,
        playbackPositions: {
          ...prev.playbackPositions,
          [videoId]: {
            seconds: safeSeconds,
            ...(safeDuration !== undefined ? { duration: safeDuration } : {}),
            updatedAt: new Date().toISOString(),
          },
        },
      }));
    },
    [commitState],
  );

  const recordRecentOpen = useCallback(
    (videoId: string): UserProgressState => {
      return commitState((prev) => {
        const recentHistory = sanitizeRecentHistory([
          { videoId, openedAt: new Date().toISOString() },
          ...prev.recentHistory,
        ]);
        return { ...prev, recentHistory };
      });
    },
    [commitState],
  );

  const importProgress = useCallback(
    (rawData: unknown): UserProgressState => {
      const sanitized = sanitizeProgress(rawData);
      return commitState(() => sanitized);
    },
    [commitState],
  );

  const resetProgress = useCallback((): UserProgressState => {
    return commitState(() => createEmptyProgress());
  }, [commitState]);

  /**
   * ログイン成功時や職員番号設定時にサーバー側の進捗データをマージする。
   */
  const syncRemoteProgress = useCallback(
    (
      targetStaffId: string,
      remote?: RemoteProgressPayload | null,
    ): { merged: UserProgressState; localHadUnsyncedData: boolean } => {
      const targetScope = normalizeStaffId(targetStaffId);
      const prevScope = activeScopeRef.current;
      activeScopeRef.current = targetScope;

      let baseLocal = loadUserProgress(targetScope);
      if (!prevScope && targetScope) {
        const anonState = loadUserProgress('');
        const hasAnonData =
          anonState.watchedIds.length > 0 ||
          anonState.favoriteIds.length > 0 ||
          Object.keys(anonState.notes).length > 0 ||
          anonState.recentHistory.length > 0;
        if (hasAnonData) {
          baseLocal = mergeProgressStates(baseLocal, anonState).merged;
          clearAnonymousProgress();
        }
      }

      const { merged, localHadUnsyncedData } = mergeProgressStates(
        baseLocal,
        remote,
      );
      progressRef.current = merged;
      setProgress(merged);
      saveUserProgress(merged, targetScope);

      return { merged, localHadUnsyncedData };
    },
    [],
  );

  return {
    progress,
    toggleWatched,
    markWatched,
    toggleFavorite,
    updateNote,
    updatePlaybackPosition,
    recordRecentOpen,
    importProgress,
    resetProgress,
    syncRemoteProgress,
  };
}
