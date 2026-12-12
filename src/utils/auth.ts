import type {
  DecryptedPortalBundle,
  EncryptedPortalPayload,
} from '../types/portal';

export interface AuthSuccessResponse {
  status: 'ok';
  staffId: string;
  decryptionKey: string;
}

export interface AuthDeniedResponse {
  status: 'denied' | 'error';
  reason?: string;
  message?: string;
}

export type AuthResponse = AuthSuccessResponse | AuthDeniedResponse;

/**
 * 全角数字を半角に変換し、前後の空白を除去する。
 */
export function normalizeStaffId(input: string): string {
  return input
    .trim()
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

export function isValidStaffId(staffId: string): boolean {
  return /^\d{6}$/.test(staffId);
}

/**
 * GAS ウェブアプリへ職員番号を送信して認証と復号キーを取得する。
 */
export async function authenticateStaffId(
  endpoint: string,
  staffId: string,
): Promise<AuthResponse> {
  const res = await fetch(endpoint.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    redirect: 'follow',
    body: JSON.stringify({
      action: 'auth',
      staffId,
    }),
  });

  if (!res.ok) {
    throw new Error(`認証サーバーエラー (HTTP ${res.status})`);
  }

  const data = (await res.json()) as Partial<AuthResponse>;
  if (
    data.status === 'ok' &&
    typeof data.decryptionKey === 'string' &&
    data.decryptionKey
  ) {
    return {
      status: 'ok',
      staffId: typeof data.staffId === 'string' ? data.staffId : staffId,
      decryptionKey: data.decryptionKey,
    };
  }

  return {
    status: data.status === 'error' ? 'error' : 'denied',
    reason: 'reason' in data && typeof data.reason === 'string' ? data.reason : undefined,
    message:
      'message' in data && typeof data.message === 'string'
        ? data.message
        : '認証に失敗しました。',
  };
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * AES-256-GCM で暗号化されたポータルデータを Web Crypto API で復号する。
 */
export async function decryptPortalBundle(
  payload: EncryptedPortalPayload,
  base64Key: string,
): Promise<DecryptedPortalBundle> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('お使いのブラウザは暗号化データの復号に対応していません。');
  }

  const keyBytes = base64ToUint8Array(base64Key.trim());
  const ivBytes = base64ToUint8Array(payload.iv);
  const cipherBytes = base64ToUint8Array(payload.data);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );

  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes.buffer as ArrayBuffer },
    cryptoKey,
    cipherBytes.buffer as ArrayBuffer,
  );

  const jsonText = new TextDecoder('utf-8').decode(decryptedBuffer);
  const parsed = JSON.parse(jsonText) as Partial<DecryptedPortalBundle>;

  return {
    videos: Array.isArray(parsed.videos) ? parsed.videos : [],
    courses: Array.isArray(parsed.courses) ? parsed.courses : [],
    playlistId: typeof parsed.playlistId === 'string' ? parsed.playlistId : '',
    playlistUrl: typeof parsed.playlistUrl === 'string' ? parsed.playlistUrl : '',
  };
}
