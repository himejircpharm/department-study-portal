import { useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Info,
  Layers,
  PlayCircle,
  Presentation,
  Star,
  User,
  X,
} from 'lucide-react';
import type { VideoItem, VideoNote } from '../types/portal';
import { getContentType, resolveSlideEmbed } from '../utils/slides';
import { extractYouTubeVideoId, getYouTubeEmbedUrl } from '../utils/youtube';

interface VideoModalProps {
  video: VideoItem | null;
  isWatched: boolean;
  isFavorite: boolean;
  note?: VideoNote;
  onClose: () => void;
  onToggleWatched: (videoId: string) => void;
  onToggleFavorite: (videoId: string) => void;
  onUpdateNote: (videoId: string, text: string) => void;
}

export function VideoModal({
  video,
  isWatched,
  isFavorite,
  note,
  onClose,
  onToggleWatched,
  onToggleFavorite,
  onUpdateNote,
}: VideoModalProps) {
  useEffect(() => {
    if (!video) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [video, onClose]);

  if (!video) return null;

  const contentType = getContentType(video);
  const isSlide = contentType === 'slide';
  const youtubeId = isSlide ? null : extractYouTubeVideoId(video.youtubeUrl);
  const slideEmbed = isSlide ? resolveSlideEmbed(video.slideUrl) : null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="video-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="video-modal-title">{video.title}</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="モーダルを閉じる"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {isSlide ? (
            slideEmbed ? (
              <div
                className={`player-frame-wrap ${
                  slideEmbed.provider === 'google-drive'
                    ? 'slide-drive-frame'
                    : ''
                }`}
              >
                <iframe
                  src={slideEmbed.embedUrl}
                  title={video.title}
                  allowFullScreen
                />
              </div>
            ) : (
              <div className="sample-player-box">
                <Presentation size={42} />
                <p>
                  有効なスライド URL が設定されていません。設定ファイル（
                  <code>private/videos.json</code>
                  ）の <code>slideUrl</code> に Googleスライドまたは Googleドライブの共有 URL を登録すると、このエリアにスライドビューアが表示されます。
                </p>
              </div>
            )
          ) : youtubeId ? (
            <div className="player-frame-wrap">
              <iframe
                src={getYouTubeEmbedUrl(youtubeId)}
                title={video.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          ) : (
            <div className="sample-player-box">
              <PlayCircle size={42} />
              <p>
                有効な YouTube 動画 URL が設定されていません。設定ファイル（
                <code>private/videos.json</code>
                ）に YouTube 動画 URL を登録すると、このエリアに動画プレイヤーが表示されます。
              </p>
            </div>
          )}

          <div className="modal-controls-row">
            <div className="modal-action-btns">
              <button
                type="button"
                className={`toggle-pill-btn ${
                  isWatched ? 'watched-active' : ''
                }`}
                onClick={() => onToggleWatched(video.id)}
              >
                <CheckCircle2 size={16} />
                <span>
                  {isSlide
                    ? isWatched
                      ? '閲覧済み'
                      : '閲覧済みにする'
                    : isWatched
                      ? '視聴済み'
                      : '視聴済みにする'}
                </span>
              </button>
              <button
                type="button"
                className={`toggle-pill-btn ${isFavorite ? 'fav-active' : ''}`}
                onClick={() => onToggleFavorite(video.id)}
              >
                <Star
                  size={16}
                  fill={isFavorite ? 'currentColor' : 'none'}
                />
                <span>{isFavorite ? 'お気に入り登録済み' : 'お気に入りに追加'}</span>
              </button>
            </div>

            {isSlide
              ? slideEmbed && (
                  <a
                    href={slideEmbed.openUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                  >
                    <ExternalLink size={15} />
                    {slideEmbed.label}
                  </a>
                )
              : youtubeId &&
                video.youtubeUrl && (
                  <a
                    href={video.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary"
                  >
                    <ExternalLink size={15} />
                    YouTubeで開く
                  </a>
                )}
          </div>

          {!isWatched && (
            <div className="watch-complete-hint" role="note">
              <Info size={16} aria-hidden="true" />
              <span>
                {isSlide
                  ? '自動では閲覧完了になりません。閲覧が終わったら「閲覧済みにする」ボタンを押してください。'
                  : '自動では視聴完了になりません。視聴が終わったら「視聴済みにする」ボタンを押してください。'}
              </span>
            </div>
          )}

          <div className="modal-info-grid">
            <div className="info-section">
              <h3>{isSlide ? 'スライドの概要・補足情報' : '動画の概要・補足情報'}</h3>
              <div className="info-meta-list">
                <span className={`content-type-badge ${contentType}`}>
                  {isSlide ? 'スライド' : '動画'}
                </span>
                <span className="category-badge">{video.category}</span>
                {video.level && <span>難易度: {video.level}</span>}
                {isSlide && video.pageCount && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Layers size={14} /> {video.pageCount}枚
                  </span>
                )}
                {video.duration && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={14} /> {video.duration}
                  </span>
                )}
                {video.speaker && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <User size={14} /> {video.speaker}
                  </span>
                )}
                {video.publishedAt && <span>公開: {video.publishedAt}</span>}
              </div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                {video.description}
              </p>

              {video.tags.length > 0 && (
                <div className="video-tags-mini" style={{ marginTop: 12 }}>
                  {video.tags.map((tag) => (
                    <span key={tag} className="tag-mini">
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {video.resources.length > 0 && (
                <div className="resource-list">
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginTop: 6 }}>
                    関連資料・参考リンク
                  </div>
                  {video.resources.map((res, idx) => (
                    <a
                      key={`${res.url}-${idx}`}
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="resource-link"
                    >
                      <span>{res.label}</span>
                      <ExternalLink size={14} />
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="info-section">
              <h3>
                <FileText size={16} />
                自分用メモ（自動保存）
              </h3>
              <textarea
                className="note-textarea"
                placeholder="学んだことや実務で試したいことをメモできます（お使いのブラウザに保存されます）..."
                value={note?.text ?? ''}
                onChange={(e) => onUpdateNote(video.id, e.target.value)}
              />
              <div className="note-status">
                <span>ブラウザ（localStorage）に自動保存</span>
                {note?.updatedAt && (
                  <span>
                    最終更新:{' '}
                    {new Date(note.updatedAt).toLocaleString('ja-JP')}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
