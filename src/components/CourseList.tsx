import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GraduationCap,
} from 'lucide-react';
import type { CourseItem, VideoItem } from '../types/portal';
import { getContentType } from '../utils/slides';

interface CourseListProps {
  courses: CourseItem[];
  videos: VideoItem[];
  watchedIds: string[];
  onOpenVideo: (video: VideoItem) => void;
}

const DEFAULT_LEVEL_ORDER = ['初級', '中級', '上級'];

export function CourseList({
  courses,
  videos,
  watchedIds,
  onOpenVideo,
}: CourseListProps) {
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  function toggleCourse(courseId: string) {
    setExpandedIds((prev) => ({
      ...prev,
      [courseId]: !prev[courseId],
    }));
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
            const percent =
              courseVideos.length > 0
                ? Math.round((doneCount / courseVideos.length) * 100)
                : 0;
            const isExpanded = Boolean(expandedIds[course.id]);

            return (
              <section key={course.id} className="course-card">
                <button
                  type="button"
                  className="course-toggle-btn"
                  aria-expanded={isExpanded}
                  aria-controls={`course-body-${course.id}`}
                  onClick={() => toggleCourse(course.id)}
                >
                  <h2>{course.title}</h2>
                  <span className="course-toggle-icon">
                    {isExpanded ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div id={`course-body-${course.id}`} className="course-body">
                    <div className="course-body-header">
                      <p className="course-body-desc">{course.description}</p>
                      <div className="course-meta-pills">
                        <span className="meta-pill">{course.level}</span>
                        <span className="meta-pill">{course.estimatedTime}</span>
                        <span className="meta-pill">
                          進捗: {doneCount}/{courseVideos.length}件 ({percent}%)
                        </span>
                      </div>
                    </div>

                    <div
                      className="progress-track"
                      role="progressbar"
                      aria-valuenow={percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className="progress-fill"
                        style={{ width: `${percent}%` }}
                      />
                    </div>

                    <div className="course-steps">
                      {courseVideos.map((video, index) => {
                        const isDone = watchedIds.includes(video.id);
                        const contentType = getContentType(video);
                        const isSlide = contentType === 'slide';
                        return (
                          <button
                            key={video.id}
                            type="button"
                            className="course-step-item"
                            onClick={() => onOpenVideo(video)}
                          >
                            <div className="course-step-left">
                              <span className={`step-num ${isDone ? 'done' : ''}`}>
                                {isDone ? <Check size={14} /> : index + 1}
                              </span>
                              <div>
                                <div className="step-info-title">
                                  <span className={`step-type-badge ${contentType}`}>
                                    {isSlide ? 'スライド' : '動画'}
                                  </span>
                                  <span>{video.title}</span>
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
