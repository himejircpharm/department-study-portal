import type {
  RecentHistoryItem,
  SyncMode,
  TrackingEventType,
  VideoNote,
} from '../types/portal';

export interface TrackingPayload {
  eventType: TrackingEventType;
  syncMode?: SyncMode;
  clientId: string;
  userName: string;
  videoId?: string;
  videoTitle?: string;
  category?: string;
  watchedCount: number;
  totalVideos: number;
  watchedIds: string[];
  favoriteIds?: string[];
  notes?: Record<string, VideoNote>;
  recentHistory?: RecentHistoryItem[];
  timestamp: string;
}

// Chromium 等の keepalive=true における 64KiB 制限への安全マージン
const KEEPALIVE_MAX_BYTES = 50_000;

/**
 * Google Apps Script Webアプリへ学習イベントと進捗同期データを送信する。
 * CORSプリフライトを避けるため text/plain + no-cors で送信し、失敗してもUIは止めない。
 */
export function sendTrackingEvent(
  endpoint: string | undefined,
  payload: TrackingPayload,
): void {
  const trimmed = endpoint?.trim();
  if (!trimmed) return;

  try {
    const body = JSON.stringify(payload);
    const byteLength = new TextEncoder().encode(body).byteLength;

    void fetch(trimmed, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body,
      keepalive: byteLength <= KEEPALIVE_MAX_BYTES,
    }).catch(() => {
      // ネットワークエラー時は無視する
    });
  } catch {
    // 送信失敗時もアプリ動作を妨げない
  }
}
