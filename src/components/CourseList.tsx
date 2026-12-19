import { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GraduationCap,
  PlayCircle,
} from 'lucide-react';
import type { CourseItem, VideoItem } from '../types/portal';
import { getContentType } from '../utils/slides';
import { buildCourseShareUrl } from '../utils/urlState';
import { CopyLinkButton } from './CopyLinkButton';

interface CourseListProps {
  courses: CourseItem[];
  videos: VideoItem[];
  watchedIds: string[];
  focusedCourseId?: string | null;
  onFocusCourseChange?: (courseId: string | null) => void;
  onOpenVideo: (video: VideoItem) => void;
}

const DEFAULT_LEVEL_ORDER = ['初級', '中級', '上級'];

function getLevelClass(level: string): string {
  if (level === '初級') return 'beginner';
  if (level === '中級') return 'intermediate';
  if (level === '上級') return 'advanced';
  return 'default';
}

export function CourseList({
  courses,
  videos,
  watchedIds,
  focusedCourseId = null,
  onFocusCourseChange,
  onOpenVideo,
}: CourseListProps) {
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() =>
    focusedCourseId ? { [focusedCourseId]: true } : {},
  );

  useEffect(() => {
    if (!focusedCourseId) return;
    setExpandedIds((prev) =>
      prev[focusedCourseId] ? prev : { ...prev, [focusedCourseId]: true },
    );
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`course-card-${focusedCourseId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusedCourseId]);

  function toggleCourse(courseId: string) {
    setExpandedIds((prev) => {
      const nextOpen = !prev[courseId];
      onFocusCourseChange?.(nextOpen ? courseId : null);
      return {
        ...prev,
        [courseId]: nextOpen,
      };
    });
  }

  const videoMap = useMemo(
    () => new Map(videos.map((v) => [v.id, v])),
    [videos],
  );

  const levelOptions = useMemo(() => {
    const extraLevels = Array.from(
      new Set(
        courses
          .map((c) => c.level)
          .filter((lvl) => lvl && !DEFAULT_LEVEL_ORDER.includes(lvl)),
      ),
    );
    return [...DEFAULT_LEVEL_ORDER, ...extraLevels];
  }, [courses]);

  const filteredCourses = useMemo(() => {
    if (selectedLevel === 'all') return courses;
    return courses.filter((course) => course.level === selectedLevel);
  }, [courses, selectedLevel]);

  const allExpanded =
    filteredCourses.length > 0 &&
    filteredCourses.every((course) => Boolean(expandedIds[course.id]));

  function handleToggleAll() {
    const nextState = !allExpanded;
    if (!nextState) {
      onFocusCourseChange?.(null);
    }
    setExpandedIds((prev) => {
      const updated = { ...prev };
      for (const course of filteredCourses) {
        updated[course.id] = nextState;
      }
      return updated;
    });
  }

  if (courses.length === 0) {
    return (
      <div className="empty-state">
        <GraduationCap size={36} />
        <p>学習コースはまだ登録されていません。</p>
      </div>
    );
  }

  return (
    <div>
      <section className="filter-panel" aria-label="学習コースの難易度絞り込み">
        <div
          className="tags-row"
          style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}
        >
          <span className="tags-label">難易度で絞り込み:</span>
          <button
            type="button"
            className={`tag-chip ${selectedLevel === 'all' ? 'active' : ''}`}
            onClick={() => setSelectedLevel('all')}
          >
            すべて ({courses.length})
          </button>
          {levelOptions.map((level) => {
            const count = courses.filter((c) => c.level === level).length;
            return (
              <button
                key={level}
                type="button"
                className={`tag-chip ${selectedLevel === level ? 'active' : ''}`}
                onClick={() =>
                  setSelectedLevel(selectedLevel === level ? 'all' : level)
                }
              >
                {level} ({count})
              </button>
            );
          })}
        </div>
      </section>

      <div className="filter-meta">
        <span>
          {filteredCourses.length} / {courses.length} コースを表示中
        </span>
        <div className="filter-meta-actions">
          {filteredCourses.length > 0 && (
            <button
              type="button"
              className="link-btn"
              onClick={handleToggleAll}
            >
              {allExpanded ? 'すべて折りたたむ' : 'すべて展開'}
            </button>
          )}
          {selectedLevel !== 'all' && (
            <button
              type="button"
              className="link-btn"
              onClick={() => setSelectedLevel('all')}
            >
              すべて表示に戻す
            </button>
          )}
        </div>
      </div>

      {filteredCourses.length === 0 ? (
        <div className="empty-state">
          <GraduationCap size={36} />
          <p>「{selectedLevel}」に該当する学習コースはまだありません。</p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setSelectedLevel('all')}
          >
            すべてのコースを表示する
          </button>
        </div>
      ) : (
        <div className="courses-stack">
          {filteredCourses.map((course) => {
            const courseVideos = course.videoIds
              .map((id) => videoMap.get(id))
              .filter((v): v is VideoItem => Boolean(v));
            const doneCount = courseVideos.filter((v) =>
              watchedIds.includes(v.id),
            ).length;
            const totalCount = courseVideos.length;
            const remainingCount = Math.max(0, totalCount - doneCount);
            const percent =
              totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
            const isCompleted = totalCount > 0 && doneCount === totalCount;
            const isInProgress = doneCount > 0 && !isCompleted;
            const nextStepIndex = courseVideos.findIndex(
              (v) => !watchedIds.includes(v.id),
            );
            const nextVideo =
              nextStepIndex >= 0 ? courseVideos[nextStepIndex] : null;
            const isExpanded = Boolean(expandedIds[course.id]);

            return (
              <section
                key={course.id}
                id={`course-card-${course.id}`}
                className={`course-card ${isCompleted ? 'is-completed' : ''} ${
                  focusedCourseId === course.id ? 'is-focused' : ''
                }`}
              >
                <button
                  type="button"
                  className="course-toggle-btn"
                  aria-expanded={isExpanded}
                  aria-controls={`course-body-${course.id}`}
                  onClick={() => toggleCourse(course.id)}
                >
                  <div className="course-header-main">
                    <div className="course-title-row">
                      {course.level && (
                        <span
                          className={`course-level-badge ${getLevelClass(course.level)}`}
                        >
                          {course.level}
                        </span>
                      )}
                      <h2>{course.title}</h2>
                      {isCompleted && (
                        <span className="course-status-pill completed">
                          <Award size={13} /> 修了
                        </span>
                      )}
                      {isInProgress && (
                        <span className="course-status-pill in-progress">
                          受講中
                        </span>
                      )}
                    </div>

                    <div className="course-collapsed-meta">
                      <span>全{totalCount}件</span>
                      {course.estimatedTime && (
                        <span>・ {course.estimatedTime}</span>
                      )}
                      <span>
                        ・{' '}
                        {isCompleted
                          ? 'すべて完了'
                          : `残り${remainingCount}件`}
                      </span>
                    </div>
                  </div>

                  <div className="course-header-right">
                    <div className="course-collapsed-progress">
                      <div className="course-collapsed-progress-top">
                        <span className="course-collapsed-counts">
                          {doneCount}/{totalCount}件
                        </span>
                        <span
                          className={`course-collapsed-pct ${
                            isCompleted ? 'completed' : ''
                          }`}
                        >
                          {percent}%
                        </span>
                      </div>
                      <div
                        className="progress-track course-collapsed-track"
                        role="progressbar"
                        aria-valuenow={percent}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${course.title} の進捗`}
                      >
                        <div
                          className={`progress-fill ${
                            isCompleted ? 'completed' : ''
                          }`}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>

                    <span className="course-toggle-icon">
                      {isExpanded ? (
                        <ChevronUp size={18} />
                      ) : (
                        <ChevronDown size={18} />
                      )}
                    </span>
                  </div>
                </button>

                {isExpanded && (
                  <div id={`course-body-${course.id}`} className="course-body">
                    <div className="course-body-header">
                      <p className="course-body-desc">{course.description}</p>
                      <div className="course-body-actions">
                        {nextVideo && (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => onOpenVideo(nextVideo)}
                          >
                            <PlayCircle size={15} />
                            <span>
                              {doneCount === 0
                                ? '第1回から始める'
                                : `続きを開く（ステップ ${nextStepIndex + 1}）`}
                            </span>
                          </button>
                        )}
                        <CopyLinkButton
                          url={buildCourseShareUrl(course.id)}
                          label="コースURLをコピー"
                          size="sm"
                        />
                      </div>
                    </div>

                    <div className="course-steps">
                      {courseVideos.map((video, index) => {
                        const isDone = watchedIds.includes(video.id);
                        const isNext = index === nextStepIndex;
                        const contentType = getContentType(video);
                        const isSlide = contentType === 'slide';
                        return (
                          <button
                            key={video.id}
                            type="button"
                            className={`course-step-item ${
                              isNext ? 'next-up' : ''
                            }`}
                            onClick={() => onOpenVideo(video)}
                          >
                            <div className="course-step-left">
                              <span
                                className={`step-num ${isDone ? 'done' : ''}`}
                              >
                                {isDone ? <Check size={14} /> : index + 1}
                              </span>
                              <div>
                                <div className="step-info-title">
                                  <span
                                    className={`step-type-badge ${contentType}`}
                                  >
                                    {isSlide ? 'スライド' : '動画'}
                                  </span>
                                  <span>{video.title}</span>
                                  {isNext && doneCount > 0 && (
                                    <span className="step-next-badge">
                                      次の講義
                                    </span>
                                  )}
                                </div>
                                <div className="step-info-sub">
                                  {video.category}
                                  {isSlide && video.pageCount
                                    ? ` ・ ${video.pageCount}枚`
                                    : ''}
                                  {video.duration ? ` ・ ${video.duration}` : ''}
                                  {video.speaker
                                    ? ` ・ ${isSlide ? '作成' : '講師'}: ${video.speaker}`
                                    : ''}
                                </div>
                              </div>
                            </div>
                            <ChevronRight size={18} color="var(--text-muted)" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
