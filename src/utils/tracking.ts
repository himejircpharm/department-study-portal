import type { TrackingEventType } from '../types/portal';

export interface TrackingPayload {
  eventType: TrackingEventType;
  clientId: string;
  userName: string;
  videoId?: string;
  videoTitle?: string;
  category?: string;
  watchedCount: number;
  totalVideos: number;
  watchedIds: string[];
  timestamp: string;
}

/**
 * Google Apps Script Webアプリへ学習イベントを送信する。
 * CORSプリフライトを避けるため text/plain + no-cors で送信し、失敗してもUIは止めない。
 */
export function sendTrackingEvent(
  endpoint: string | undefined,
  payload: TrackingPayload,
): void {
  const trimmed = endpoint?.trim();
  if (!trimmed) return;

  try {
    void fetch(trimmed, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // ネットワークエラー時は無視する
    });
  } catch {
    // 送信失敗時もアプリ動作を妨げない
  }
}
