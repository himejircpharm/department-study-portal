import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  GraduationCap,
  LayoutGrid,
  VideoOff,
} from 'lucide-react';
import { BackupModal } from './components/BackupModal';
import { CourseList } from './components/CourseList';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { LoginScreen } from './components/LoginScreen';
import { ProfileModal } from './components/ProfileModal';
import { ProgressSummary } from './components/ProgressSummary';
import { VideoCard } from './components/VideoCard';
import { VideoModal } from './components/VideoModal';
import { usePortalData } from './hooks/usePortalData';
import { useTheme } from './hooks/useTheme';
import { useUserProgress } from './hooks/useUserProgress';
import type {
  ActiveTab,
  ContentTypeFilter,
  SortOption,
  StatusFilter,
  TrackingEventType,
  UserProfile,
  VideoItem,
} from './types/portal';
import {
  authenticateStaffId,
  isValidStaffId,
  normalizeStaffId,
} from './utils/auth';
import { getContentType } from './utils/slides';
import { loadUserProfile, saveUserProfile } from './utils/storage';
import { sendTrackingEvent } from './utils/tracking';

function parseDurationSeconds(duration: string): number {
  const trimmed = duration.trim();
  if (!trimmed) return Number.MAX_SAFE_INTEGER;
  const minMatch = trimmed.match(/(\d+)\s*分/);
  if (minMatch) {
    return Number(minMatch[1]) * 60;
  }
  const parts = trimmed.split(':').map((n) => Number(n));
  if (parts.some((n) => Number.isNaN(n))) return Number.MAX_SAFE_INTEGER;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return Number.MAX_SAFE_INTEGER;
}

export function App() {
  const {
    config,
    videos,
    courses,
    loading,
    error,
    dataReady,
    loadEncryptedData,
    clearPortalData,
  } = usePortalData();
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
  const [contentTypeFilter, setContentTypeFilter] =
    useState<ContentTypeFilter>('all');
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

  const [authChecking, setAuthChecking] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const autoAuthAttemptedRef = useRef(false);

  useEffect(() => {
    saveUserProfile(userProfile);
  }, [userProfile]);

  useEffect(() => {
    if (loading || !config?.authRequired || autoAuthAttemptedRef.current) {
      return;
    }
    autoAuthAttemptedRef.current = true;

    const savedId = normalizeStaffId(userProfile.userName);
    if (!isValidStaffId(savedId)) {
      return;
    }

    const endpoint = config.trackingEndpoint?.trim();
    if (!endpoint) {
      setAuthError('認証用エンドポイントが設定されていません。');
      return;
    }

    let cancelled = false;
    setAuthChecking(true);
    setAuthError(null);

    authenticateStaffId(endpoint, savedId)
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 'ok') {
          await loadEncryptedData(res.decryptionKey);
          if (!cancelled && savedId !== userProfile.userName) {
            setUserProfile((prev) => ({
              ...prev,
              userName: savedId,
              skippedPrompt: false,
            }));
          }
        } else {
          if (res.status === 'denied') {
            setUserProfile((prev) => ({
              ...prev,
              userName: '',
            }));
          }
          setAuthError(
            res.message ??
              '認証を確認できませんでした。再度ログインしてください。',
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthError(
            '認証サーバーとの通信に失敗しました。通信環境をご確認のうえ再度ログインしてください。',
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAuthChecking(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loading, config, userProfile.userName, loadEncryptedData]);

  useEffect(() => {
    if (
      !loading &&
      config &&
      !config.authRequired &&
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
    if (loading || !dataReady || !config?.trackingEndpoint?.trim()) return;
    try {
      const visitKey = 'dept_study_portal_visited_session';
      if (sessionStorage.getItem(visitKey)) return;
      sessionStorage.setItem(visitKey, '1');
    } catch {
      // ignore
    }
    emitTracking('visit');
  }, [loading, dataReady, config?.trackingEndpoint, emitTracking]);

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

  const handleLogin = useCallback(
    async (staffId: string) => {
      const endpoint = config?.trackingEndpoint?.trim();
      if (!endpoint) {
        setAuthError('認証用エンドポイントが設定されていません。');
        return;
      }

      setAuthSubmitting(true);
      setAuthError(null);

      try {
        const res = await authenticateStaffId(endpoint, staffId);
        if (res.status === 'ok') {
          await loadEncryptedData(res.decryptionKey);
          setUserProfile((prev) => ({
            ...prev,
            userName: res.staffId,
            skippedPrompt: false,
          }));
        } else {
          setAuthError(
            res.message ??
              '入力された職員番号は登録されていません。管理担当者までお問い合わせください。',
          );
        }
      } catch (err) {
        setAuthError(
          err instanceof Error && err.message
            ? err.message
            : '認証サーバーとの通信に失敗しました。しばらく待ってから再度お試しください。',
        );
      } finally {
        setAuthSubmitting(false);
      }
    },
    [config?.trackingEndpoint, loadEncryptedData],
  );

  const handleLogout = useCallback(() => {
    setUserProfile((prev) => ({
      ...prev,
      userName: '',
    }));
    setSelectedVideoId(null);
    setAuthError(null);
    clearPortalData();
    try {
      sessionStorage.removeItem('dept_study_portal_visited_session');
    } catch {
      // ignore
    }
  }, [clearPortalData]);

  const categories = useMemo(
    () => Array.from(new Set(videos.map((v) => v.category).filter(Boolean))),
    [videos],
  );

  const allTags = useMemo(
    () => Array.from(new Set(videos.flatMap((v) => v.tags))),
    [videos],
  );

  const { videoCount, slideCount } = useMemo(() => {
    let vCount = 0;
    let sCount = 0;
    for (const item of videos) {
      if (getContentType(item) === 'slide') {
        sCount += 1;
      } else {
        vCount += 1;
      }
    }
    return { videoCount: vCount, slideCount: sCount };
  }, [videos]);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched = videos.filter((video) => {
      if (
        contentTypeFilter !== 'all' &&
        getContentType(video) !== contentTypeFilter
      ) {
        return false;
      }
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
    contentTypeFilter,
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
    contentTypeFilter !== 'all' ||
    selectedCategory !== 'all' ||
    selectedTag !== null ||
    statusFilter !== 'all';

  function resetFilters() {
    setSearchQuery('');
    setContentTypeFilter('all');
    setSelectedCategory('all');
    setSelectedTag(null);
    setStatusFilter('all');
  }

  if (loading || authChecking) {
    return (
      <div className="app-shell">
        <main className="main-content container">
          <div className="empty-state">
            {authChecking
              ? '職員番号を確認しています...'
              : 'ポータルデータを読み込み中です...'}
          </div>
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

  if (config.authRequired && !dataReady) {
    return (
      <LoginScreen
        config={config}
        theme={theme}
        initialStaffId={normalizeStaffId(userProfile.userName)}
        externalError={authError}
        submitting={authSubmitting}
        onToggleTheme={toggleTheme}
        onLogin={handleLogin}
      />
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
        authRequired={Boolean(config.authRequired)}
        onToggleTheme={toggleTheme}
        onOpenBackup={() => setIsBackupOpen(true)}
        onOpenProfile={() => {
          setIsFirstVisitPrompt(false);
          setIsProfileOpen(true);
        }}
        onLogout={handleLogout}
      />

      <nav className="nav-tabs-bar" aria-label="メインメニュー">
        <div className="container nav-tabs">
          <button
            type="button"
            className={`nav-tab ${activeTab === 'library' ? 'active' : ''}`}
            onClick={() => setActiveTab('library')}
          >
            <LayoutGrid size={17} />
            <span>コンテンツライブラリ</span>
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
        </div>
      </nav>

      <main className="main-content">
        <div className="container">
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
                contentTypeFilter={contentTypeFilter}
                onContentTypeChange={setContentTypeFilter}
                totalCount={videos.length}
                videoCount={videoCount}
                slideCount={slideCount}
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
                  {filteredVideos.length} / {videos.length} 件のコンテンツを表示中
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
                  <p>条件に一致するコンテンツが見つかりませんでした。</p>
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
        </div>
      </main>

      <footer className="site-footer">
        <div className="container">
          {config.siteTitle}（{config.departmentName}） — 学習履歴・メモはお使いのブラウザに保存されます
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
