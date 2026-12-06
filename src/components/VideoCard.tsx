import { Check, FileText, PlayCircle, Star } from 'lucide-react';
import type { VideoItem } from '../types/portal';
import {
  extractYouTubeVideoId,
  getYouTubeThumbnailUrl,
} from '../utils/youtube';

interface VideoCardProps {
  video: VideoItem;
  isWatched: boolean;
  isFavorite: boolean;
  hasNote: boolean;
  onOpen: (video: VideoItem) => void;
  onToggleWatched: (videoId: string) => void;
  onToggleFavorite: (videoId: string) => void;
}

export function VideoCard({
  video,
  isWatched,
  isFavorite,
  hasNote,
  onOpen,
  onToggleWatched,
  onToggleFavorite,
}: VideoCardProps) {
  const youtubeId = extractYouTubeVideoId(video.youtubeUrl);

  return (
    <article className="video-card">
      <button
        type="button"
        className="video-thumb-btn"
        onClick={() => onOpen(video)}
        aria-label={`${video.title} を再生・詳細を開く`}
      >
        {youtubeId ? (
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
            <Check size={12} /> 視聴済み
          </span>
        )}
        {video.isSample && !youtubeId && (
          <span className="sample-overlay-badge">見本</span>
        )}
        {video.duration && (
          <span className="duration-badge">{video.duration}</span>
        )}
      </button>

      <div className="video-card-body">
        <div className="video-card-meta-top">
          <span className="category-badge">{video.category}</span>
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

        {video.tags.length > 0 && (
          <div className="video-tags-mini">
            {video.tags.slice(0, 4).map((tag) => (
              <span key={tag} className="tag-mini">
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="video-card-footer">
          <span className="speaker-info" title={video.speaker}>
            {video.speaker ? `講師: ${video.speaker}` : ''}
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
              title={isWatched ? '未視聴に戻す' : '視聴済みにする'}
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
