import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  GraduationCap,
  Info,
  LayoutGrid,
  ListVideo,
  VideoOff,
} from 'lucide-react';
import { BackupModal } from './components/BackupModal';
import { CourseList } from './components/CourseList';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { PlaylistView } from './components/PlaylistView';
import { ProfileModal } from './components/ProfileModal';
import { ProgressSummary } from './components/ProgressSummary';
import { VideoCard } from './components/VideoCard';
import { VideoModal } from './components/VideoModal';
import { usePortalData } from './hooks/usePortalData';
import { useTheme } from './hooks/useTheme';
import { useUserProgress } from './hooks/useUserProgress';
import type {
  ActiveTab,
  SortOption,
  StatusFilter,
  TrackingEventType,
  UserProfile,
  VideoItem,
} from './types/portal';
import { loadUserProfile, saveUserProfile } from './utils/storage';
import { sendTrackingEvent } from './utils/tracking';

function parseDurationSeconds(duration: string): number {
  const parts = duration.split(':').map((n) => Number(n));
  if (parts.some((n) => Number.isNaN(n))) return Number.MAX_SAFE_INTEGER;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return Number.MAX_SAFE_INTEGER;
}

export function App() {
  const { config, videos, courses, loading, error } = usePortalData();
  const {
    progress,
    toggleWatched,
    toggleFavorite,
    updateNote,
    importProgress,
    resetProgress,
  } = useUserProgress();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<ActiveTab>('library');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [isBackupOpen, setIsBackupOpen] = useState(false);

  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    loadUserProfile(),
  );
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isFirstVisitPrompt, setIsFirstVisitPrompt] = useState(false);

  useEffect(() => {
    saveUserProfile(userProfile);
  }, [userProfile]);

  useEffect(() => {
    if (
      !loading &&
      config &&
      config.trackingEndpoint?.trim() &&
      !userProfile.userName &&
      !userProfile.skippedPrompt
    ) {
      setIsFirstVisitPrompt(true);
      setIsProfileOpen(true);
    }
  }, [loading, config, userProfile.userName, userProfile.skippedPrompt]);

  const emitTracking = useCallback(
    (
      eventType: TrackingEventType,
      overrideWatchedIds?: string[],
      overrideUserName?: string,
      video?: VideoItem,
    ) => {
      if (!config?.trackingEndpoint?.trim()) return;
      const validIds = new Set(videos.map((v) => v.id));
      const nextWatched = (overrideWatchedIds ?? progress.watchedIds).filter(
        (id) => validIds.has(id),
      );
      sendTrackingEvent(config.trackingEndpoint, {
        eventType,
        clientId: userProfile.clientId,
        userName: overrideUserName ?? userProfile.userName,
        videoId: video?.id,
        videoTitle: video?.title,
        category: video?.category,
        watchedCount: nextWatched.length,
        totalVideos: videos.length,
        watchedIds: nextWatched,
        timestamp: new Date().toISOString(),
      });
    },
    [config?.trackingEndpoint, videos, progress.watchedIds, userProfile],
  );

  useEffect(() => {
    if (loading || !config?.trackingEndpoint?.trim()) return;
    try {
      const visitKey = 'dept_study_portal_visited_session';
      if (sessionStorage.getItem(visitKey)) return;
      sessionStorage.setItem(visitKey, '1');
    } catch {
      // ignore
    }
    emitTracking('visit');
  }, [loading, config?.trackingEndpoint, emitTracking]);

  const handleOpenVideo = useCallback(
    (video: VideoItem) => {
      setSelectedVideoId(video.id);
      emitTracking('video_open', undefined, undefined, video);
    },
    [emitTracking],
  );

  const handleToggleWatched = useCallback(
    (videoId: string) => {
      const currentlyWatched = progress.watchedIds.includes(videoId);
      const nextWatchedIds = currentlyWatched
        ? progress.watchedIds.filter((id) => id !== videoId)
        : [...progress.watchedIds, videoId];
      toggleWatched(videoId);
      const targetVideo = videos.find((v) => v.id === videoId);
      emitTracking(
        currentlyWatched ? 'unwatched' : 'watched',
        nextWatchedIds,
        undefined,
        targetVideo,
      );
    },
    [progress.watchedIds, toggleWatched, videos, emitTracking],
  );

  const handleSaveProfile = useCallback(
    (name: string) => {
      setUserProfile((prev) => ({
        ...prev,
        userName: name,
        skippedPrompt: false,
      }));
      setIsProfileOpen(false);
      setIsFirstVisitPrompt(false);
      emitTracking('profile_set', undefined, name);
    },
    [emitTracking],
  );

  const handleSkipProfile = useCallback(() => {
    setUserProfile((prev) => ({
      ...prev,
      skippedPrompt: true,
    }));
    setIsProfileOpen(false);
    setIsFirstVisitPrompt(false);
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(videos.map((v) => v.category).filter(Boolean))),
    [videos],
  );

  const allTags = useMemo(
    () => Array.from(new Set(videos.flatMap((v) => v.tags))),
    [videos],
  );

  const hasOnlySamples = useMemo(
    () => videos.length > 0 && videos.every((v) => v.isSample),
    [videos],
  );

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched = videos.filter((video) => {
      if (selectedCategory !== 'all' && video.category !== selectedCategory) {
        return false;
      }
      if (selectedTag && !video.tags.includes(selectedTag)) {
        return false;
      }

      const isWatched = progress.watchedIds.includes(video.id);
      const isFavorite = progress.favoriteIds.includes(video.id);
      const hasNote = Boolean(progress.notes[video.id]?.text.trim());

      if (statusFilter === 'watched' && !isWatched) return false;
      if (statusFilter === 'unwatched' && isWatched) return false;
      if (statusFilter === 'favorite' && !isFavorite) return false;
      if (statusFilter === 'noted' && !hasNote) return false;

      if (q) {
        const haystack = [
          video.title,
          video.description,
          video.speaker,
          video.category,
          ...video.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return [...matched].sort((a, b) => {
      if (sortBy === 'newest') {
        return (b.publishedAt || '').localeCompare(a.publishedAt || '');
      }
      if (sortBy === 'oldest') {
        return (a.publishedAt || '').localeCompare(b.publishedAt || '');
      }
      if (sortBy === 'duration') {
        return (
          parseDurationSeconds(a.duration) - parseDurationSeconds(b.duration)
        );
      }
      return a.title.localeCompare(b.title, 'ja');
    });
  }, [
    videos,
    searchQuery,
    selectedCategory,
    selectedTag,
    statusFilter,
    sortBy,
    progress,
  ]);

  const selectedVideo: VideoItem | null = useMemo(
    () => videos.find((v) => v.id === selectedVideoId) ?? null,
    [videos, selectedVideoId],
  );

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCategory !== 'all' ||
    selectedTag !== null ||
    statusFilter !== 'all';

  function resetFilters() {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedTag(null);
    setStatusFilter('all');
  }

  if (loading) {
    return (
      <div className="app-shell">
        <main className="main-content container">
          <div className="empty-state">ポータルデータを読み込み中です...</div>
        </main>
      </div>
    );
  }

  if (error || !config) {
    return (
      <div className="app-shell">
        <main className="main-content container">
          <div className="empty-state">
            <p>{error ?? '設定データを読み込めませんでした。'}</p>
          </div>
        </main>
      </div>
    );
  }

  const watchedCount = videos.filter((v) =>
    progress.watchedIds.includes(v.id),
  ).length;
  const favoriteCount = videos.filter((v) =>
    progress.favoriteIds.includes(v.id),
  ).length;
  const notedCount = videos.filter((v) =>
    Boolean(progress.notes[v.id]?.text.trim()),
  ).length;

  return (
    <div className="app-shell">
      <Header
        config={config}
        theme={theme}
        userName={userProfile.userName}
        onToggleTheme={toggleTheme}
        onOpenBackup={() => setIsBackupOpen(true)}
        onOpenProfile={() => {
          setIsFirstVisitPrompt(false);
          setIsProfileOpen(true);
        }}
      />

      <nav className="nav-tabs-bar" aria-label="メインメニュー">
        <div className="container nav-tabs">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'library' ? 'active' : ''}`}
            onClick={() => setActiveTab('library')}
          >
            <LayoutGrid size={17} />
            <span>動画ライブラリ</span>
            <span className="tab-count">{videos.length}</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'courses' ? 'active' : ''}`}
            onClick={() => setActiveTab('courses')}
          >
            <GraduationCap size={17} />
            <span>学習コース</span>
            <span className="tab-count">{courses.length}</span>
          </button>

          <button
            type="button"
            className={`nav-tab ${activeTab === 'playlist' ? 'active' : ''}`}
            onClick={() => setActiveTab('playlist')}
          >
            <ListVideo size={17} />
            <span>再生リスト丸ごと視聴</span>
          </button>
        </div>
      </nav>

      <main className="main-content">
        <div className="container">
          {hasOnlySamples && activeTab !== 'playlist' && (
            <div className="notice-banner">
              <div className="notice-banner-content">
                <Info size={18} />
                <p>
                  現在は見本データが表示されています。実際の限定公開動画をすぐに視聴したい場合は「再生リスト丸ごと視聴」をご利用ください。個別動画は
                  <code>public/data/videos.json</code> にURLを追記すると反映されます。
                </p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setActiveTab('playlist')}
              >
                <ListVideo size={16} />
                再生リストを開く
              </button>
            </div>
          )}

          {activeTab === 'library' && (
            <>
              <ProgressSummary
                totalVideos={videos.length}
                watchedCount={watchedCount}
                favoriteCount={favoriteCount}
                notedCount={notedCount}
                activeStatusFilter={statusFilter}
                onSelectStatusFilter={setStatusFilter}
              />

              <FilterBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                categories={categories}
                selectedCategory={selectedCategory}
                onCategoryChange={setSelectedCategory}
                statusFilter={statusFilter}
                onStatusChange={setStatusFilter}
                sortBy={sortBy}
                onSortChange={setSortBy}
                allTags={allTags}
                selectedTag={selectedTag}
                onSelectTag={setSelectedTag}
              />

              <div className="filter-meta">
                <span>
                  {filteredVideos.length} / {videos.length} 本の動画を表示中
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={resetFilters}
                  >
                    絞り込みをリセット
                  </button>
                )}
              </div>

              {filteredVideos.length > 0 ? (
                <div className="video-grid">
                  {filteredVideos.map((video) => (
                    <VideoCard
                      key={video.id}
                      video={video}
                      isWatched={progress.watchedIds.includes(video.id)}
                      isFavorite={progress.favoriteIds.includes(video.id)}
                      hasNote={Boolean(progress.notes[video.id]?.text.trim())}
                      onOpen={handleOpenVideo}
                      onToggleWatched={handleToggleWatched}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              ) : (
                <div className="empty-state">
                  <VideoOff size={36} />
                  <p>条件に一致する動画が見つかりませんでした。</p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={resetFilters}
                    >
                      条件をリセットする
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {activeTab === 'courses' && (
            <CourseList
              courses={courses}
              videos={videos}
              watchedIds={progress.watchedIds}
              onOpenVideo={handleOpenVideo}
            />
          )}

          {activeTab === 'playlist' && <PlaylistView config={config} />}
        </div>
      </main>

      <footer className="site-footer">
        <div className="container">
          {config.siteTitle}（{config.departmentName}） — 視聴履歴・メモはお使いのブラウザに保存されます
        </div>
      </footer>

      <VideoModal
        video={selectedVideo}
        isWatched={
          selectedVideo
            ? progress.watchedIds.includes(selectedVideo.id)
            : false
        }
        isFavorite={
          selectedVideo
            ? progress.favoriteIds.includes(selectedVideo.id)
            : false
        }
        note={selectedVideo ? progress.notes[selectedVideo.id] : undefined}
        onClose={() => setSelectedVideoId(null)}
        onToggleWatched={handleToggleWatched}
        onToggleFavorite={toggleFavorite}
        onUpdateNote={updateNote}
        onOpenPlaylistTab={() => setActiveTab('playlist')}
      />

      <ProfileModal
        isOpen={isProfileOpen}
        currentName={userProfile.userName}
        isFirstVisitPrompt={isFirstVisitPrompt}
        onSave={handleSaveProfile}
        onSkip={handleSkipProfile}
        onClose={() => setIsProfileOpen(false)}
      />

      <BackupModal
        isOpen={isBackupOpen}
        progress={progress}
        onClose={() => setIsBackupOpen(false)}
        onImport={importProgress}
        onReset={resetProgress}
      />
    </div>
  );
}

export default App;
