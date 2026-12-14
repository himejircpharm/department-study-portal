import type { ContentType, VideoItem } from '../types/portal';

export interface SlideEmbedInfo {
  embedUrl: string;
  openUrl: string;
  provider: 'google-slides' | 'google-drive' | 'external';
  label: string;
}

/**
 * コンテンツ種別を判定する（未指定時は youtubeUrl / slideUrl から自動判定）。
 */
export function getContentType(item: VideoItem): ContentType {
  if (item.contentType === 'slide' || item.contentType === 'video') {
    return item.contentType;
  }
  const hasYoutube = Boolean(item.youtubeUrl?.trim());
  const hasSlide = Boolean(item.slideUrl?.trim());
  if (!hasYoutube && hasSlide) {
    return 'slide';
  }
  return 'video';
}

/**
 * Googleスライド・Googleドライブ等の共有URLを埋め込み用URLへ変換する。
 * http/https 以外の危険なスキームは拒否して null を返す。
 */
export function resolveSlideEmbed(rawUrl?: string): SlideEmbedInfo | null {
  const trimmed = rawUrl?.trim() ?? '';
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname;

  if (host === 'docs.google.com') {
    const pubMatch = pathname.match(/^\/presentation\/d\/e\/([^/]+)/);
    if (pubMatch) {
      const pubId = pubMatch[1];
      return {
        embedUrl: `https://docs.google.com/presentation/d/e/${encodeURIComponent(pubId)}/embed?start=false&loop=false&delayms=3000`,
        openUrl: trimmed,
        provider: 'google-slides',
        label: 'Googleスライドで開く',
      };
    }

    const slideMatch = pathname.match(/^\/presentation\/d\/([^/]+)/);
    if (slideMatch) {
      const slideId = slideMatch[1];
      return {
        embedUrl: `https://docs.google.com/presentation/d/${encodeURIComponent(slideId)}/embed?start=false&loop=false&delayms=3000`,
        openUrl: trimmed,
        provider: 'google-slides',
        label: 'Googleスライドで開く',
      };
    }
  }

  if (host === 'drive.google.com') {
    const fileMatch = pathname.match(/^\/file\/d\/([^/]+)/);
    const idParam = parsed.searchParams.get('id');
    const driveId = fileMatch?.[1] ?? (pathname === '/open' || pathname === '/uc' ? idParam : null);

    if (driveId) {
      return {
        embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
        openUrl: trimmed,
        provider: 'google-drive',
        label: 'Googleドライブで開く',
      };
    }
  }

  return {
    embedUrl: trimmed,
    openUrl: trimmed,
    provider: 'external',
    label: 'スライドを別タブで開く',
  };
}

/**
 * サムネイル画像URLの安全性を確認する（http/https または ./ 相対パスのみ許可）。
 */
export function getSafeThumbnailUrl(rawUrl?: string): string | null {
  const trimmed = rawUrl?.trim() ?? '';
  if (!trimmed) return null;

  if (trimmed.startsWith('./')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    return null;
  }

  return null;
}
