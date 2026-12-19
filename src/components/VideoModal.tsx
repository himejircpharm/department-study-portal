import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  Info,
  Layers,
  PlayCircle,
  Presentation,
  RotateCcw,
  Star,
  User,
  X,
} from 'lucide-react';
import type { PlaybackPosition, VideoItem, VideoNote } from '../types/portal';
import { getContentType, resolveSlideEmbed } from '../utils/slides';
import { buildVideoShareUrl } from '../utils/urlState';
import { extractYouTubeVideoId } from '../utils/youtube';
import { extractNoteTimestamps, formatTimestamp } from '../utils/youtubeApi';
import { CopyLinkButton } from './CopyLinkButton';
import { YouTubePlayer, type YouTubePlayerHandle } from './YouTubePlayer';

export interface CourseStepNav {
  courseId: string;
  courseTitle: string;
  currentIndex: number;
  total: number;
  prevVideo: VideoItem | null;
  nextVideo: VideoItem | null;
}

interface VideoModalProps {
  video: VideoItem | null;
  isWatched: boolean;
  isFavorite: boolean;
  note?: VideoNote;
  savedPosition?: PlaybackPosition;
  courseNav?: CourseStepNav | null;
  onClose: () => void;
  onToggleWatched: (videoId: string) => void;
  onToggleFavorite: (videoId: string) => void;
  onUpdateNote: (videoId: string, text: string) => void;
  onSavePosition?: (videoId: string, seconds: number, duration?: number) => void;
  onAutoComplete?: (videoId: string) => void;
  onNavigateVideo?: (video: VideoItem) => void;
  onSelectCategory?: (category: string) => void;
  onSelectTag?: (tag: string) => void;
}

export function VideoModal({
  video,
  isWatched,
  isFavorite,
  note,
  savedPosition,
  courseNav = null,
  onClose,
  onToggleWatched,
  onToggleFavorite,
  onUpdateNote,
  onSavePosition,
  onAutoComplete,
  onNavigateVideo,
  onSelectCategory,
  onSelectTag,
}: VideoModalProps) {
  const playerRef = useRef<YouTubePlayerHandle | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [autoCompletedNotice, setAutoCompletedNotice] = useState(false);
  const [dismissedResumeForId, setDismissedResumeForId] = useState<string | null>(
    null,
  );
  const [initialStartByVideoId, setInitialStartByVideoId] = useState<
    Record<string, number>
  >({});

  useEffect(() => {
    setAutoCompletedNotice(false);
  }, [video?.id]);

  // 動画モーダルを開いた瞬間の保存秒数を固定し、再生中の自動保存でプレイヤーが再マウントされないようにする
  useEffect(() => {
    if (!video) return;
    setInitialStartByVideoId((prev) => {
      if (Object.prototype.hasOwnProperty.call(prev, video.id)) return prev;
      const validSaved =
        savedPosition &&
        savedPosition.seconds >= 10 &&
        (!savedPosition.duration ||
          savedPosition.duration - savedPosition.seconds > 15)
          ? savedPosition.seconds
          : 0;
      return { ...prev, [video.id]: validSaved };
    });
  }, [video, savedPosition]);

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

  const noteTimestamps = useMemo(
    () => extractNoteTimestamps(note?.text ?? ''),
    [note?.text],
  );

  if (!video) return null;

  const contentType = getContentType(video);
  const isSlide = contentType === 'slide';
  const youtubeId = isSlide ? null : extractYouTubeVideoId(video.youtubeUrl);
  const slideEmbed = isSlide ? resolveSlideEmbed(video.slideUrl) : null;

  const initialStartSeconds = initialStartByVideoId[video.id] ?? 0;
  const showResumeBanner =
    !isSlide &&
    Boolean(youtubeId) &&
    initialStartSeconds >= 10 &&
    dismissedResumeForId !== video.id;

  function handleInsertTimestamp() {
    if (!video) return;
    const current = playerRef.current?.getCurrentTime();
    const label = formatTimestamp(
      typeof current === 'number' && current >= 0 ? current : 0,
    );
    const stamp = `[${label}] `;
    const currentText = note?.text ?? '';
    const textarea = noteTextareaRef.current;

    if (
      textarea &&
      typeof textarea.selectionStart === 'number' &&
      typeof textarea.selectionEnd === 'number'
    ) {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const prefix =
        start > 0 && currentText[start - 1] !== '\n' && currentText[start - 1] !== ' '
          ? '\n'
          : '';
      const nextText = `${currentText.slice(0, start)}${prefix}${stamp}${currentText.slice(end)}`;
      onUpdateNote(video.id, nextText);
      const nextCursor = start + prefix.length + stamp.length;
      window.requestAnimationFrame(() => {
        textarea.focus();
        textarea.setSelectionRange(nextCursor, nextCursor);
      });
      return;
    }

    const sep = currentText && !currentText.endsWith('\n') ? '\n' : '';
    onUpdateNote(video.id, `${currentText}${sep}${stamp}`);
  }

  function handleRestartFromBeginning() {
    if (!video) return;
    playerRef.current?.seekTo(0);
    onSavePosition?.(video.id, 0);
    setDismissedResumeForId(video.id);
    setInitialStartByVideoId((prev) => ({ ...prev, [video.id]: 0 }));
  }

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
            <YouTubePlayer
              ref={playerRef}
              videoId={youtubeId}
              title={video.title}
              initialStartSeconds={initialStartSeconds}
              isWatched={isWatched}
              onSavePosition={(seconds, duration) =>
                onSavePosition?.(video.id, seconds, duration)
              }
              onAutoComplete={() => {
                setAutoCompletedNotice(true);
                onAutoComplete?.(video.id);
              }}
            />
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

          {showResumeBanner && (
            <div className="resume-position-bar" role="status">
              <span className="resume-position-text">
                <Clock size={15} aria-hidden="true" />
                前回の続き（{formatTimestamp(initialStartSeconds)}）から再生します
              </span>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={handleRestartFromBeginning}
              >
                <RotateCcw size={13} />
                最初から再生
              </button>
            </div>
          )}

          {autoCompletedNotice && (
            <div className="auto-complete-banner" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>90%以上視聴したため自動で「視聴済み」にしました。</span>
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

            <div className="modal-external-actions">
              <CopyLinkButton
                url={buildVideoShareUrl(video.id)}
                label="共有リンクをコピー"
              />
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
          </div>

          {courseNav && onNavigateVideo && (
            <div className="modal-course-nav" aria-label="コース内の前後ステップ移動">
              <div className="modal-course-nav-info">
                <GraduationCap size={16} aria-hidden="true" />
                <span className="modal-course-nav-title">
                  {courseNav.courseTitle}
                </span>
                <span className="modal-course-nav-step">
                  ステップ {courseNav.currentIndex + 1} / {courseNav.total}
                </span>
              </div>
              <div className="modal-course-nav-btns">
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={!courseNav.prevVideo}
                  onClick={() =>
                    courseNav.prevVideo && onNavigateVideo(courseNav.prevVideo)
                  }
                  title={courseNav.prevVideo?.title}
                >
                  <ChevronLeft size={15} />
                  前の講義
                </button>
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  disabled={!courseNav.nextVideo}
                  onClick={() =>
                    courseNav.nextVideo && onNavigateVideo(courseNav.nextVideo)
                  }
                  title={courseNav.nextVideo?.title}
                >
                  次の講義へ
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}

          {!isWatched && !autoCompletedNotice && (
            <div className="watch-complete-hint" role="note">
              <Info size={16} aria-hidden="true" />
              <span>
                {isSlide
                  ? '自動では閲覧完了になりません。閲覧が終わったら「閲覧済みにする」ボタンを押してください。'
                  : '90%以上視聴すると自動で「視聴済み」になります（手動切り替えも可能です）。'}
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
                {onSelectCategory ? (
                  <button
                    type="button"
                    className="category-badge interactive"
                    onClick={() => {
                      onSelectCategory(video.category);
                      onClose();
                    }}
                    title={`カテゴリ「${video.category}」の一覧を表示`}
                  >
                    {video.category}
                  </button>
                ) : (
                  <span className="category-badge">{video.category}</span>
                )}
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
                  {video.tags.map((tag) =>
                    onSelectTag ? (
                      <button
                        key={tag}
                        type="button"
                        className="tag-mini interactive"
                        onClick={() => {
                          onSelectTag(tag);
                          onClose();
                        }}
                        title={`タグ「#${tag}」で絞り込む`}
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
              <div className="note-section-header">
                <h3>
                  <FileText size={16} />
                  自分用メモ（自動保存）
                </h3>
                {!isSlide && youtubeId && (
                  <button
                    type="button"
                    className="timestamp-insert-btn"
                    onClick={handleInsertTimestamp}
                    title="現在の動画再生時刻をメモに挿入"
                  >
                    <Clock size={13} />
                    今の再生時刻を挿入
                  </button>
                )}
              </div>
              <textarea
                ref={noteTextareaRef}
                className="note-textarea"
                placeholder="学んだことや実務で試したいことをメモできます（例: 14:20 と書くとクリックでその場面へジャンプできます）..."
                value={note?.text ?? ''}
                onChange={(e) => onUpdateNote(video.id, e.target.value)}
              />
              {!isSlide && youtubeId && noteTimestamps.length > 0 && (
                <div className="note-timestamps-row" aria-label="メモ内のタイムスタンプ">
                  <span className="note-timestamps-label">ジャンプ:</span>
                  {noteTimestamps.map((ts) => (
                    <button
                      key={ts.seconds}
                      type="button"
                      className="note-timestamp-chip"
                      onClick={() => playerRef.current?.seekTo(ts.seconds)}
                    >
                      <PlayCircle size={12} aria-hidden="true" />
                      {ts.label}
                    </button>
                  ))}
                </div>
              )}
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
