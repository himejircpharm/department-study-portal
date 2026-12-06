import { useCallback, useEffect, useState } from 'react';
import type { UserProgressState } from '../types/portal';
import {
  loadUserProgress,
  sanitizeProgress,
  saveUserProgress,
} from '../utils/storage';

export function useUserProgress() {
  const [progress, setProgress] = useState<UserProgressState>(() => loadUserProgress());

  useEffect(() => {
    saveUserProgress(progress);
  }, [progress]);

  const toggleWatched = useCallback((videoId: string) => {
    setProgress((prev) => {
      const exists = prev.watchedIds.includes(videoId);
      const watchedIds = exists
        ? prev.watchedIds.filter((id) => id !== videoId)
        : [...prev.watchedIds, videoId];
      return { ...prev, watchedIds };
    });
  }, []);

  const toggleFavorite = useCallback((videoId: string) => {
    setProgress((prev) => {
      const exists = prev.favoriteIds.includes(videoId);
      const favoriteIds = exists
        ? prev.favoriteIds.filter((id) => id !== videoId)
        : [...prev.favoriteIds, videoId];
      return { ...prev, favoriteIds };
    });
  }, []);

  const updateNote = useCallback((videoId: string, text: string) => {
    setProgress((prev) => {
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
  }, []);

  const importProgress = useCallback((rawData: unknown) => {
    const sanitized = sanitizeProgress(rawData);
    setProgress(sanitized);
  }, []);

  const resetProgress = useCallback(() => {
    setProgress({ watchedIds: [], favoriteIds: [], notes: {} });
  }, []);

  return {
    progress,
    toggleWatched,
    toggleFavorite,
    updateNote,
    importProgress,
    resetProgress,
  };
}
