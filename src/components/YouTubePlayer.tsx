import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { getYouTubeEmbedUrl } from '../utils/youtube';
import {
  loadYouTubeIframeApi,
  type YTPlayerInstance,
} from '../utils/youtubeApi';

export interface YouTubePlayerHandle {
  getCurrentTime: () => number | null;
  seekTo: (seconds: number) => void;
}

interface YouTubePlayerProps {
  videoId: string;
  title: string;
  initialStartSeconds?: number;
  isWatched: boolean;
  onSavePosition: (seconds: number, duration?: number) => void;
  onAutoComplete: () => void;
}

export const YouTubePlayer = forwardRef<YouTubePlayerHandle, YouTubePlayerProps>(
  function YouTubePlayer(
    {
      videoId,
      title,
      initialStartSeconds = 0,
      isWatched,
      onSavePosition,
      onAutoComplete,
    },
    ref,
  ) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const intervalRef = useRef<number | null>(null);
    const autoCompletedRef = useRef(false);
    const [useFallback, setUseFallback] = useState(false);

    const isWatchedRef = useRef(isWatched);
    isWatchedRef.current = isWatched;

    const onSavePositionRef = useRef(onSavePosition);
    onSavePositionRef.current = onSavePosition;

    const onAutoCompleteRef = useRef(onAutoComplete);
    onAutoCompleteRef.current = onAutoComplete;

    useImperativeHandle(
      ref,
      () => ({
        getCurrentTime: () => {
          const player = playerRef.current;
          if (!player || typeof player.getCurrentTime !== 'function') {
            return null;
          }
          try {
            const t = player.getCurrentTime();
            return Number.isFinite(t) ? t : null;
          } catch {
            return null;
          }
        },
        seekTo: (seconds: number) => {
          const player = playerRef.current;
          if (!player || typeof player.seekTo !== 'function') {
            return;
          }
          try {
            player.seekTo(Math.max(0, seconds), true);
          } catch {
            // ignore
          }
        },
      }),
      [],
    );

    useEffect(() => {
      let cancelled = false;
      autoCompletedRef.current = false;
      setUseFallback(false);

      const clearPolling = () => {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      };

      const checkAndPersist = (resetIfEnded = false) => {
        const player = playerRef.current;
        if (!player) return;
        try {
          const current = player.getCurrentTime();
          const duration = player.getDuration();
          if (!Number.isFinite(current)) return;

          if (resetIfEnded) {
            onSavePositionRef.current(0, Number.isFinite(duration) ? duration : undefined);
            return;
          }

          const safeDuration =
            Number.isFinite(duration) && duration > 0 ? duration : undefined;

          if (
            safeDuration &&
            current / safeDuration >= 0.9 &&
            !isWatchedRef.current &&
            !autoCompletedRef.current
          ) {
            autoCompletedRef.current = true;
            onAutoCompleteRef.current();
          }

          if (safeDuration && safeDuration - current <= 15 && current > 0) {
            onSavePositionRef.current(0, safeDuration);
          } else if (current >= 5) {
            onSavePositionRef.current(current, safeDuration);
          }
        } catch {
          // ignore player readiness errors
        }
      };

      const handlePageHide = () => {
        checkAndPersist(false);
      };
      window.addEventListener('pagehide', handlePageHide);

      loadYouTubeIframeApi()
        .then((YT) => {
          if (cancelled) return;
          const host = hostRef.current;
          if (!host) return;

          const mountEl = document.createElement('div');
          mountEl.style.width = '100%';
          mountEl.style.height = '100%';
          host.replaceChildren(mountEl);

          const startAt =
            initialStartSeconds >= 1 ? Math.floor(initialStartSeconds) : undefined;

          playerRef.current = new YT.Player(mountEl, {
            host: 'https://www.youtube-nocookie.com',
            videoId,
            width: '100%',
            height: '100%',
            playerVars: {
              rel: 0,
              playsinline: 1,
              ...(startAt ? { start: startAt } : {}),
            },
            events: {
              onStateChange: (event) => {
                if (cancelled) return;
                // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
                if (event.data === 1) {
                  clearPolling();
                  intervalRef.current = window.setInterval(() => {
                    checkAndPersist(false);
                  }, 5000);
                } else if (event.data === 2) {
                  clearPolling();
                  checkAndPersist(false);
                } else if (event.data === 0) {
                  clearPolling();
                  if (!isWatchedRef.current && !autoCompletedRef.current) {
                    autoCompletedRef.current = true;
                    onAutoCompleteRef.current();
                  }
                  checkAndPersist(true);
                } else {
                  clearPolling();
                }
              },
            },
          });
        })
        .catch(() => {
          if (!cancelled) {
            setUseFallback(true);
          }
        });

      return () => {
        cancelled = true;
        window.removeEventListener('pagehide', handlePageHide);
        clearPolling();
        checkAndPersist(false);
        const player = playerRef.current;
        playerRef.current = null;
        if (player && typeof player.destroy === 'function') {
          try {
            player.destroy();
          } catch {
            // ignore
          }
        }
        hostRef.current?.replaceChildren();
      };
    }, [videoId, initialStartSeconds]);

    if (useFallback) {
      const startSuffix =
        initialStartSeconds >= 1 ? `&start=${Math.floor(initialStartSeconds)}` : '';
      return (
        <div className="player-frame-wrap">
          <iframe
            src={`${getYouTubeEmbedUrl(videoId)}${startSuffix}`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      );
    }

    return <div ref={hostRef} className="player-frame-wrap" aria-label={title} />;
  },
);
