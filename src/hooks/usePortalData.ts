import { useCallback, useEffect, useState } from 'react';
import type {
  CourseItem,
  EncryptedPortalPayload,
  PortalConfig,
  VideoItem,
} from '../types/portal';
import { decryptPortalBundle } from '../utils/auth';

interface PortalDataState {
  config: PortalConfig | null;
  videos: VideoItem[];
  courses: CourseItem[];
  loading: boolean;
  error: string | null;
  dataReady: boolean;
}

export function usePortalData() {
  const [state, setState] = useState<PortalDataState>({
    config: null,
    videos: [],
    courses: [],
    loading: true,
    error: null,
    dataReady: false,
  });

  useEffect(() => {
    let cancelled = false;

    async function fetchConfigAndPublicData() {
      try {
        const configRes = await fetch('./data/portal-config.json');
        if (!configRes.ok) {
          throw new Error('設定データの読み込みに失敗しました。');
        }
        const config = (await configRes.json()) as PortalConfig;

        if (config.authRequired) {
          if (!cancelled) {
            setState({
              config,
              videos: [],
              courses: [],
              loading: false,
              error: null,
              dataReady: false,
            });
          }
          return;
        }

        const [videosRes, coursesRes] = await Promise.all([
          fetch('./data/videos.json'),
          fetch('./data/courses.json'),
        ]);

        if (!videosRes.ok || !coursesRes.ok) {
          throw new Error('動画データの読み込みに失敗しました。');
        }

        const [videos, courses] = (await Promise.all([
          videosRes.json(),
          coursesRes.json(),
        ])) as [VideoItem[], CourseItem[]];

        if (!cancelled) {
          setState({
            config,
            videos: Array.isArray(videos) ? videos : [],
            courses: Array.isArray(courses) ? courses : [],
            loading: false,
            error: null,
            dataReady: true,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setState((prev) => ({
            ...prev,
            loading: false,
            error:
              err instanceof Error
                ? err.message
                : 'データの読み込み中にエラーが発生しました。',
          }));
        }
      }
    }

    fetchConfigAndPublicData();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadEncryptedData = useCallback(async (decryptionKey: string) => {
    const res = await fetch('./data/portal-data.enc.json');
    if (!res.ok) {
      throw new Error('暗号化データの読み込みに失敗しました。');
    }
    const payload = (await res.json()) as EncryptedPortalPayload;
    const bundle = await decryptPortalBundle(payload, decryptionKey);

    setState((prev) => ({
      ...prev,
      config: prev.config
        ? {
            ...prev.config,
            playlistId: bundle.playlistId || prev.config.playlistId,
            playlistUrl: bundle.playlistUrl || prev.config.playlistUrl,
          }
        : prev.config,
      videos: bundle.videos,
      courses: bundle.courses,
      dataReady: true,
      error: null,
    }));
  }, []);

  const clearPortalData = useCallback(() => {
    setState((prev) => ({
      ...prev,
      config: prev.config
        ? {
            ...prev.config,
            playlistId: '',
            playlistUrl: '',
          }
        : prev.config,
      videos: [],
      courses: [],
      dataReady: false,
    }));
  }, []);

  return {
    ...state,
    loadEncryptedData,
    clearPortalData,
  };
}
