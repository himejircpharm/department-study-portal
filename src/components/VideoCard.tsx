import { useEffect, useState } from 'react';
import { Check, Clock, FileText, PlayCircle, Presentation, Star } from 'lucide-react';
import type { PlaybackPosition, VideoItem } from '../types/portal';
import { getContentType, getSafeThumbnailUrl } from '../utils/slides';
import { formatTimestamp } from '../utils/youtubeApi';
import {
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
} from '../utils/youtube';

interface VideoCardProps {
  video: VideoItem;
  isWatched: boolean;
  isFavorite: boolean;
  hasNote: boolean;
  savedPosition?: PlaybackPosition;
  noteSnippet?: string | null;
  selectedCategory?: string;
  selectedTag?: string | null;
  onOpen: (video: VideoItem) => void;
  onToggleWatched: (videoId: string) => void;
  onToggleFavorite: (videoId: string) => void;
  onSelectCategory?: (category: string) => void;
  onSelectTag?: (tag: string) => void;
}

export function VideoCard({
  video,
  isWatched,
  isFavorite,
  hasNote,
  savedPosition,
  noteSnippet,
  selectedCategory,
  selectedTag,
  onOpen,
  onToggleWatched,
  onToggleFavorite,
  onSelectCategory,
  onSelectTag,
}: VideoCardProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [video.id, video.thumbnailUrl]);

  const contentType = getContentType(video);
  const isSlide = contentType === 'slide';
  const youtubeId = isSlide ? null : extractYouTubeVideoId(video.youtubeUrl);
  const safeThumbnailUrl = getSafeThumbnailUrl(video.thumbnailUrl);

  const slideMetaBadge =
    isSlide && video.pageCount && video.duration
      ? `${video.pageCount}枚 ・ ${video.duration}`
      : isSlide && video.pageCount
        ? `${video.pageCount}枚`
        : video.duration;

  const hasResumePosition =
    !isWatched &&
    !isSlide &&
    Boolean(savedPosition) &&
    (savedPosition?.seconds ?? 0) >= 10 &&
    (!savedPosition?.duration ||
      savedPosition.duration - savedPosition.seconds > 15);

  return (
    <article className="video-card">
      <button
        type="button"
        className="video-thumb-btn"
        onClick={() => onOpen(video)}
        aria-label={`${video.title} を${isSlide ? '閲覧' : '再生'}・詳細を開く`}
      >
        {isSlide ? (
          safeThumbnailUrl && !imgError ? (
            <img
              src={safeThumbnailUrl}
              alt={video.title}
              className="video-thumb-img"
              loading="lazy"
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="slide-thumb-cover">
              <Presentation size={34} />
              <span className="slide-thumb-category">{video.category}</span>
              <span className="slide-thumb-label">スライド資料</span>
            </div>
          )
        ) : youtubeId ? (
          <img
            src={getYouTubeThumbnailUrl(youtubeId)}
            alt={video.title}
            className="video-thumb-img"
            loading="lazy"
          />
        ) : (
          <div className="video-thumb-placeholder">
            <PlayCircle size={36} />
            <span>
              {video.isSample
                ? '見本データ（YouTube URL設定でサムネイル表示）'
                : '動画を開く'}
            </span>
          </div>
        )}

        {isWatched && (
          <span className="watched-overlay-badge">
            <Check size={12} /> {isSlide ? '閲覧済み' : '視聴済み'}
          </span>
        )}
        {hasResumePosition && savedPosition && (
          <span className="resume-overlay-badge">
            <Clock size={12} /> 続き {formatTimestamp(savedPosition.seconds)}
          </span>
        )}
        {isSlide && (
          <span className="slide-thumb-type-badge">
            <Presentation size={12} /> スライド
          </span>
        )}
        {video.isSample && !youtubeId && !isSlide && (
          <span className="sample-overlay-badge">見本</span>
        )}
        {slideMetaBadge && (
          <span className="duration-badge">{slideMetaBadge}</span>
        )}
      </button>

      <div className="video-card-body">
        <div className="video-card-meta-top">
          <div className="video-card-badges">
            {onSelectCategory ? (
              <button
                type="button"
                className={`category-badge interactive ${
                  selectedCategory === video.category ? 'active' : ''
                }`}
                onClick={() => onSelectCategory(video.category)}
                title={
                  selectedCategory === video.category
                    ? `カテゴリ「${video.category}」の絞り込みを解除`
                    : `カテゴリ「${video.category}」で絞り込む`
                }
              >
                {video.category}
              </button>
            ) : (
              <span className="category-badge">{video.category}</span>
            )}
            {isSlide && (
              <span className="content-type-badge slide">スライド</span>
            )}
          </div>
          <span className="level-badge">
            {video.level}
            {video.publishedAt ? ` ・ ${video.publishedAt}` : ''}
          </span>
        </div>

        <button
          type="button"
          className="video-card-title"
          onClick={() => onOpen(video)}
        >
          {video.title}
        </button>

        <p className="video-card-desc">{video.description}</p>

        {noteSnippet && (
          <div className="video-card-note-match" title={noteSnippet}>
            <FileText size={13} aria-hidden="true" />
            <span>メモ一致: {noteSnippet}</span>
          </div>
        )}

        {video.tags.length > 0 && (
          <div className="video-tags-mini">
            {video.tags.slice(0, 4).map((tag) =>
              onSelectTag ? (
                <button
                  key={tag}
                  type="button"
                  className={`tag-mini interactive ${
                    selectedTag === tag ? 'active' : ''
                  }`}
                  onClick={() => onSelectTag(tag)}
                  title={
                    selectedTag === tag
                      ? `タグ「#${tag}」の絞り込みを解除`
                      : `タグ「#${tag}」で絞り込む`
                  }
                >
                  #{tag}
                </button>
              ) : (
                <span key={tag} className="tag-mini">
                  #{tag}
                </span>
              ),
            )}
          </div>
        )}

        <div className="video-card-footer">
          <span className="speaker-info" title={video.speaker}>
            {video.speaker
              ? `${isSlide ? '作成' : '講師'}: ${video.speaker}`
              : ''}
          </span>

          <div className="card-action-group">
            {hasNote && (
              <span
                className="note-indicator"
                title="自分用メモあり"
                aria-label="自分用メモあり"
              >
                <FileText size={15} />
              </span>
            )}
            <button
              type="button"
              className={`mini-action-btn ${isWatched ? 'watched-active' : ''}`}
              onClick={() => onToggleWatched(video.id)}
              title={
                isWatched
                  ? isSlide
                    ? '未閲覧に戻す'
                    : '未視聴に戻す'
                  : isSlide
                    ? '閲覧済みにする'
                    : '視聴済みにする'
              }
            >
              <Check size={13} />
              <span>{isWatched ? '済' : '完了'}</span>
            </button>
            <button
              type="button"
              className={`mini-action-btn ${isFavorite ? 'fav-active' : ''}`}
              onClick={() => onToggleFavorite(video.id)}
              title={
                isFavorite ? 'お気に入りから外す' : 'お気に入りに追加'
              }
              aria-label="お気に入り切り替え"
            >
              <Star
                size={13}
                fill={isFavorite ? 'currentColor' : 'none'}
              />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
