import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  GraduationCap,
  History,
  PlayCircle,
  Presentation,
  Sparkles,
} from 'lucide-react';
import type {
  CourseItem,
  PlaybackPosition,
  RecentHistoryItem,
  VideoItem,
} from '../types/portal';
import { getContentType } from '../utils/slides';
import { formatTimestamp } from '../utils/youtubeApi';

interface ContinueLearningProps {
  videos: VideoItem[];
  courses: CourseItem[];
  watchedIds: string[];
  recentHistory: RecentHistoryItem[];
  playbackPositions?: Record<string, PlaybackPosition>;
  onOpenVideo: (video: VideoItem) => void;
  onOpenCourse: (courseId: string) => void;
}

interface PickupCardItem {
  key: string;
  kind: 'recent-unwatched' | 'course-next' | 'starter' | 'recent-review';
  badgeLabel: string;
  subContext: string;
  video: VideoItem;
  courseId?: string;
  coursePercent?: number;
}

function formatRecentDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return `今日 ${d.toLocaleTimeString('ja-JP', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  }
  return d.toLocaleDateString('ja-JP', {
    month: 'numeric',
    day: 'numeric',
  });
}

export function ContinueLearning({
  videos,
  courses,
  watchedIds,
  recentHistory,
  playbackPositions = {},
  onOpenVideo,
  onOpenCourse,
}: ContinueLearningProps) {
  const [collapsed, setCollapsed] = useState(false);

  const { items, sectionTitle, isStarter } = useMemo(() => {
    const videoMap = new Map(videos.map((v) => [v.id, v]));
    const watchedSet = new Set(watchedIds);
    const recentIndexMap = new Map(
      recentHistory.map((r, idx) => [r.videoId, idx]),
    );

    const cards: PickupCardItem[] = [];
    const usedVideoIds = new Set<string>();

    // 1. 直近で開いたがまだ完了にしていない講義（最大2件）
    for (const entry of recentHistory) {
      if (cards.length >= 2) break;
      const video = videoMap.get(entry.videoId);
      if (!video || watchedSet.has(video.id) || usedVideoIds.has(video.id)) {
        continue;
      }
      const dateLabel = formatRecentDate(entry.openedAt);
      cards.push({
        key: `recent-${video.id}`,
        kind: 'recent-unwatched',
        badgeLabel: '前回の続き（未完了）',
        subContext: dateLabel ? `最終閲覧: ${dateLabel}` : video.category,
        video,
      });
      usedVideoIds.add(video.id);
    }

    // 2. 受講中コース（1件以上完了かつ未完走）の次の未完了ステップ
    const inProgressCourses = courses
      .map((course) => {
        const courseVideos = course.videoIds
          .map((id) => videoMap.get(id))
          .filter((v): v is VideoItem => Boolean(v));
        const doneCount = courseVideos.filter((v) =>
          watchedSet.has(v.id),
        ).length;
        const nextIndex = courseVideos.findIndex(
          (v) => !watchedSet.has(v.id),
        );
        const bestRecentRank = courseVideos.reduce((best, v) => {
          const rank = recentIndexMap.get(v.id);
          return rank !== undefined && rank < best ? rank : best;
        }, Number.MAX_SAFE_INTEGER);
        return {
          course,
          courseVideos,
          doneCount,
          nextIndex,
          bestRecentRank,
        };
      })
      .filter(
        (c) =>
          c.courseVideos.length > 0 &&
          c.doneCount > 0 &&
          c.doneCount < c.courseVideos.length &&
          c.nextIndex >= 0,
      )
      .sort((a, b) => a.bestRecentRank - b.bestRecentRank);

    for (const item of inProgressCourses) {
      if (cards.length >= 3) break;
      const nextVideo = item.courseVideos[item.nextIndex];
      if (!nextVideo || usedVideoIds.has(nextVideo.id)) continue;
      const pct = Math.round(
        (item.doneCount / item.courseVideos.length) * 100,
      );
      cards.push({
        key: `course-${item.course.id}`,
        kind: 'course-next',
        badgeLabel: `コースの次のステップ（${item.nextIndex + 1}/${item.courseVideos.length}）`,
        subContext: `${item.course.title}（${pct}%完了）`,
        video: nextVideo,
        courseId: item.course.id,
        coursePercent: pct,
      });
      usedVideoIds.add(nextVideo.id);
    }

    // 3. まだ未完了のピックアップがないが閲覧履歴がある場合（復習用として最新2件）
    if (cards.length === 0 && recentHistory.length > 0) {
      for (const entry of recentHistory) {
        if (cards.length >= 2) break;
        const video = videoMap.get(entry.videoId);
        if (!video || usedVideoIds.has(video.id)) continue;
        const dateLabel = formatRecentDate(entry.openedAt);
        cards.push({
          key: `review-${video.id}`,
          kind: 'recent-review',
          badgeLabel: '最近閲覧した講義',
          subContext: dateLabel ? `最終閲覧: ${dateLabel}` : video.category,
          video,
        });
        usedVideoIds.add(video.id);
      }
    }

    if (cards.length > 0) {
      return {
        items: cards,
        sectionTitle: '続きから見る',
        isStarter: false,
      };
    }

    // 4. 初回訪問・未受講時は初級コースの第1回をおすすめ表示
    if (watchedIds.length === 0) {
      const starterCourses = courses.filter((c) => c.level === '初級');
      const targetCourses =
        starterCourses.length > 0 ? starterCourses : courses;
      for (const course of targetCourses) {
        if (cards.length >= 3) break;
        const firstVideo = course.videoIds
          .map((id) => videoMap.get(id))
          .find((v): v is VideoItem => Boolean(v));
        if (!firstVideo || usedVideoIds.has(firstVideo.id)) continue;
        cards.push({
          key: `starter-${course.id}`,
          kind: 'starter',
          badgeLabel: `${course.level || '入門'}コース 第1回`,
          subContext: `${course.title}（${course.estimatedTime}）`,
          video: firstVideo,
          courseId: course.id,
        });
        usedVideoIds.add(firstVideo.id);
      }
    }

    return {
      items: cards,
      sectionTitle: 'まずはここから（おすすめ入門講義）',
      isStarter: true,
    };
  }, [videos, courses, watchedIds, recentHistory]);

  if (items.length === 0) {
    return null;
  }

  return (
    <section className="continue-section" aria-label={sectionTitle}>
      <div className="continue-header">
        <div className="continue-title-wrap">
          {isStarter ? (
            <Sparkles size={17} className="continue-title-icon" />
          ) : (
            <History size={17} className="continue-title-icon" />
          )}
          <h2>{sectionTitle}</h2>
          <span className="continue-count-badge">{items.length}件</span>
        </div>

        <button
          type="button"
          className="continue-collapse-btn"
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((prev) => !prev)}
        >
          <span>{collapsed ? '表示する' : '折りたたむ'}</span>
          {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      </div>

      {!collapsed && (
        <div className="continue-grid">
          {items.map((item) => {
            const contentType = getContentType(item.video);
            const isSlide = contentType === 'slide';
            const savedPos = playbackPositions[item.video.id];
            const showResumeTime =
              !isSlide &&
              !watchedIds.includes(item.video.id) &&
              Boolean(savedPos) &&
              (savedPos?.seconds ?? 0) >= 10 &&
              (!savedPos?.duration || savedPos.duration - savedPos.seconds > 15);

            return (
              <div key={item.key} className="continue-card">
                <div className="continue-card-top">
                  <span className={`continue-kind-badge ${item.kind}`}>
                    {item.kind === 'course-next' && <GraduationCap size={12} />}
                    {item.badgeLabel}
                  </span>
                  {showResumeTime && savedPos ? (
                    <span className="continue-resume-chip">
                      <Clock size={12} />
                      続き {formatTimestamp(savedPos.seconds)} から
                    </span>
                  ) : (
                    item.video.duration && (
                      <span className="continue-duration">
                        <Clock size={12} />
                        {item.video.duration}
                      </span>
                    )
                  )}
                </div>

                <button
                  type="button"
                  className="continue-main-btn"
                  onClick={() => onOpenVideo(item.video)}
                >
                  <span className={`continue-media-icon ${contentType}`}>
                    {isSlide ? (
                      <Presentation size={18} />
                    ) : (
                      <PlayCircle size={18} />
                    )}
                  </span>
                  <span className="continue-text-col">
                    <span className="continue-video-title">
                      {item.video.title}
                    </span>
                    <span className="continue-sub-context">
                      {item.subContext}
                    </span>
                  </span>
                  <ArrowRight size={16} className="continue-arrow" />
                </button>

                {item.coursePercent !== undefined && (
                  <div className="continue-course-footer">
                    <div
                      className="progress-track mini"
                      role="progressbar"
                      aria-valuenow={item.coursePercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label="コース進捗"
                    >
                      <div
                        className="progress-fill"
                        style={{ width: `${item.coursePercent}%` }}
                      />
                    </div>
                    {item.courseId && (
                      <button
                        type="button"
                        className="link-btn continue-course-link"
                        onClick={() => onOpenCourse(item.courseId!)}
                      >
                        コース一覧で見る
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
