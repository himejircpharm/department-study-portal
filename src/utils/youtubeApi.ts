export interface YTPlayerInstance {
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  destroy: () => void;
}

export interface YTPlayerOptions {
  host?: string;
  videoId: string;
  width?: string | number;
  height?: string | number;
  playerVars?: {
    rel?: 0 | 1;
    playsinline?: 0 | 1;
    start?: number;
    autoplay?: 0 | 1;
  };
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
    onError?: (event: { target: YTPlayerInstance; data: number }) => void;
  };
}

export interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: YTPlayerOptions,
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;

/**
 * YouTube IFrame Player API をシングルトンで非同期読み込みする。
 * 読み込み失敗やタイムアウト時は reject し、通常 iframe へフォールバックできるようにする。
 */
export function loadYouTubeIframeApi(timeoutMs = 6000): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is not available'));
  }

  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }

  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<YTNamespace>((resolve, reject) => {
    let settled = false;
    const prevReady = window.onYouTubeIframeAPIReady;

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      apiLoadPromise = null;
      reject(new Error('YouTube IFrame API load timeout'));
    }, timeoutMs);

    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') {
        try {
          prevReady();
        } catch {
          // 既存コールバックの例外は無視
        }
      }
      if (settled) return;
      window.clearTimeout(timer);
      if (window.YT && typeof window.YT.Player === 'function') {
        settled = true;
        resolve(window.YT);
      } else {
        settled = true;
        apiLoadPromise = null;
        reject(new Error('YouTube IFrame API unavailable after ready'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        apiLoadPromise = null;
        reject(new Error('Failed to load YouTube IFrame API script'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}

/**
 * 秒数を MM:SS（1時間以上は H:MM:SS）形式に整形する。
 */
export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (hours > 0) {
    return `${hours}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export interface NoteTimestampItem {
  label: string;
  seconds: number;
}

/**
 * メモ本文から MM:SS または H:MM:SS 形式のタイムスタンプを抽出する（重複除外・昇順）。
 */
export function extractNoteTimestamps(text: string): NoteTimestampItem[] {
  if (!text) return [];
  const pattern = /(?<![\d:])(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?![\d:])/g;
  const seen = new Set<number>();
  const items: NoteTimestampItem[] = [];

  for (const match of text.matchAll(pattern)) {
    const hours = match[1] ? Number(match[1]) : 0;
    const mins = Number(match[2]);
    const secs = Number(match[3]);
    if (mins >= 60 || secs >= 60) continue;

    const totalSeconds = hours * 3600 + mins * 60 + secs;
    if (seen.has(totalSeconds)) continue;
    seen.add(totalSeconds);

    items.push({
      label: formatTimestamp(totalSeconds),
      seconds: totalSeconds,
    });
  }

  return items.sort((a, b) => a.seconds - b.seconds);
}
