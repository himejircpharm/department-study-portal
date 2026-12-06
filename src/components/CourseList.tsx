import { Check, ChevronRight, GraduationCap } from 'lucide-react';
import type { CourseItem, VideoItem } from '../types/portal';

interface CourseListProps {
  courses: CourseItem[];
  videos: VideoItem[];
  watchedIds: string[];
  onOpenVideo: (video: VideoItem) => void;
}

export function CourseList({
  courses,
  videos,
  watchedIds,
  onOpenVideo,
}: CourseListProps) {
  const videoMap = new Map(videos.map((v) => [v.id, v]));

  if (courses.length === 0) {
    return (
      <div className="empty-state">
        <GraduationCap size={36} />
        <p>学習コースはまだ登録されていません。</p>
      </div>
    );
  }

  return (
    <div className="courses-stack">
      {courses.map((course) => {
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

        return (
          <section key={course.id} className="course-card">
            <div className="course-header">
              <div>
                <h2>{course.title}</h2>
                <p>{course.description}</p>
              </div>
              <div className="course-meta-pills">
                <span className="meta-pill">{course.level}</span>
                <span className="meta-pill">{course.estimatedTime}</span>
                <span className="meta-pill">
                  進捗: {doneCount}/{courseVideos.length}本 ({percent}%)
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
              <div className="progress-fill" style={{ width: `${percent}%` }} />
            </div>

            <div className="course-steps">
              {courseVideos.map((video, index) => {
                const isDone = watchedIds.includes(video.id);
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
                        <div className="step-info-title">{video.title}</div>
                        <div className="step-info-sub">
                          {video.category}
                          {video.duration ? ` ・ ${video.duration}` : ''}
                          {video.speaker ? ` ・ 講師: ${video.speaker}` : ''}
                        </div>
                      </div>
                    </div>
                    <ChevronRight size={18} color="var(--text-muted)" />
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
