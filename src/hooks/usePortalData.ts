import { useEffect, useState } from 'react';
import type { CourseItem, PortalConfig, VideoItem } from '../types/portal';

interface PortalDataState {
  config: PortalConfig | null;
  videos: VideoItem[];
  courses: CourseItem[];
  loading: boolean;
  error: string | null;
}

export function usePortalData(): PortalDataState {
  const [state, setState] = useState<PortalDataState>({
    config: null,
    videos: [],
    courses: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    async function fetchAll() {
      try {
        const [configRes, videosRes, coursesRes] = await Promise.all([
          fetch('./data/portal-config.json'),
          fetch('./data/videos.json'),
          fetch('./data/courses.json'),
        ]);

        if (!configRes.ok || !videosRes.ok || !coursesRes.ok) {
          throw new Error('設定データまたは動画データの読み込みに失敗しました。');
        }

        const [config, videos, courses] = (await Promise.all([
          configRes.json(),
          videosRes.json(),
          coursesRes.json(),
        ])) as [PortalConfig, VideoItem[], CourseItem[]];

        if (!cancelled) {
          setState({
            config,
            videos: Array.isArray(videos) ? videos : [],
            courses: Array.isArray(courses) ? courses : [],
            loading: false,
            error: null,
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

    fetchAll();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
