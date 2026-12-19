import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  FileText,
  GraduationCap,
  LayoutGrid,
  VideoOff,
} from 'lucide-react';
import { BackupModal } from './components/BackupModal';
import { ContinueLearning } from './components/ContinueLearning';
import { CopyLinkButton } from './components/CopyLinkButton';
import { CourseList } from './components/CourseList';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { LoginScreen } from './components/LoginScreen';
import { ProfileModal } from './components/ProfileModal';
import { ProgressSummary } from './components/ProgressSummary';
import { VideoCard } from './components/VideoCard';
import { VideoModal, type CourseStepNav } from './components/VideoModal';
import { usePortalData } from './hooks/usePortalData';
import { useTheme } from './hooks/useTheme';
import { useUserProgress } from './hooks/useUserProgress';
import type {
  ActiveTab,
  ContentTypeFilter,
  DurationFilter,
  SortOption,
  StatusFilter,
  SyncMode,
  TrackingEventType,
  UserProfile,
  UserProgressState,
  VideoItem,
} from './types/portal';
import {
  authenticateStaffId,
  isValidStaffId,
  normalizeStaffId,
  pullRemoteProgress,
} from './utils/auth';
import {
  getDurationBucket,
  matchesDurationFilter,
  parseDurationSeconds,
} from './utils/duration';
import { getContentType } from './utils/slides';
import { buildNotesMarkdown, downloadTextFile } from './utils/noteExport';
import { loadUserProfile, saveUserProfile } from './utils/storage';
import { sendTrackingEvent } from './utils/tracking';
import {
  buildViewShareUrl,
  parsePortalUrlState,
  serializePortalUrlHash,
  type PortalUrlState,
} from './utils/urlState';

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

  const [userProfile, setUserProfile] = useState<UserProfile>(() =>
    loadUserProfile(),
  );
  const activeStaffId = normalizeStaffId(userProfile.userName);

  const {
    progress,
    toggleWatched,
    markWatched,
    toggleFavorite,
    updateNote,
    updatePlaybackPosition,
    recordRecentOpen,
    importProgress,
    resetProgress,
    syncRemoteProgress,
  } = useUserProgress(activeStaffId);
  const { theme, toggleTheme } = useTheme();

  const initialUrlState = useMemo(() => parsePortalUrlState(), []);

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    initialUrlState.activeTab,
  );
  const [searchQuery, setSearchQuery] = useState(initialUrlState.searchQuery);
  const [contentTypeFilter, setContentTypeFilter] =
    useState<ContentTypeFilter>(initialUrlState.contentTypeFilter);
  const [selectedCategory, setSelectedCategory] = useState(
    initialUrlState.selectedCategory,
  );
  const [selectedTag, setSelectedTag] = useState<string | null>(
    initialUrlState.selectedTag,
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    initialUrlState.statusFilter,
  );
  const [durationFilter, setDurationFilter] = useState<DurationFilter>(
    initialUrlState.durationFilter,
  );
  const [sortBy, setSortBy] = useState<SortOption>(initialUrlState.sortBy);

  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(
    initialUrlState.videoId,
  );
  const [focusedCourseId, setFocusedCourseId] = useState<string | null>(
    initialUrlState.courseId,
  );
  const [isBackupOpen, setIsBackupOpen] = useState(false);

  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isFirstVisitPrompt, setIsFirstVisitPrompt] = useState(false);

  const [authChecking, setAuthChecking] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authRetryUntil, setAuthRetryUntil] = useState<number | null>(null);

  const autoAuthAttemptedRef = useRef(false);
  const nonAuthSyncAttemptedRef = useRef<string>('');
  const initialDeepLinkHandledRef = useRef(false);
  const isPopStateApplyingRef = useRef(false);
  const prevNavKeyRef = useRef<string>(
    `${initialUrlState.activeTab}|${initialUrlState.videoId ?? ''}`,
  );

  const latestProgressRef = useRef<UserProgressState>(progress);
  latestProgressRef.current = progress;
  const noteSyncTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    saveUserProfile(userProfile);
  }, [userProfile]);

  const emitTracking = useCallback(
    (
      eventType: TrackingEventType,
      options?: {
        syncMode?: SyncMode;
        nextProgress?: UserProgressState;
        overrideUserName?: string;
        video?: VideoItem;
      },
    ) => {
      if (!config?.trackingEndpoint?.trim()) return;
      const snapshot = options?.nextProgress ?? latestProgressRef.current;
      const validIds = new Set(videos.map((v) => v.id));
      const filterValid = (ids: string[]) =>
        validIds.size > 0 ? ids.filter((id) => validIds.has(id)) : ids;

      const watchedIds = filterValid(snapshot.watchedIds);
      const favoriteIds = filterValid(snapshot.favoriteIds);

      sendTrackingEvent(config.trackingEndpoint, {
        eventType,
        syncMode: options?.syncMode ?? 'merge',
        clientId: userProfile.clientId,
        userName: options?.overrideUserName ?? userProfile.userName,
        videoId: options?.video?.id,
        videoTitle: options?.video?.title,
        category: options?.video?.category,
        watchedCount: watchedIds.length,
        totalVideos: videos.length,
        watchedIds,
        favoriteIds,
        notes: snapshot.notes,
        recentHistory: snapshot.recentHistory,
        timestamp: new Date().toISOString(),
      });
    },
    [config?.trackingEndpoint, videos, userProfile],
  );

  const flushPendingNoteSync = useCallback(() => {
    if (noteSyncTimerRef.current !== null) {
      window.clearTimeout(noteSyncTimerRef.current);
      noteSyncTimerRef.current = null;
      emitTracking('progress_sync', {
        syncMode: 'replace',
        nextProgress: latestProgressRef.current,
      });
    }
  }, [emitTracking]);

  useEffect(() => {
    const handlePageHide = () => {
      flushPendingNoteSync();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [flushPendingNoteSync]);

  // 認証必須モードでの自動ログイン＋クラウド進捗マージ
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

    authenticateStaffId(endpoint, savedId, userProfile.clientId)
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 'ok') {
          setAuthRetryUntil(null);
          syncRemoteProgress(res.staffId, res.remoteProgress);
          await loadEncryptedData(res.decryptionKey);
          if (!cancelled && res.staffId !== userProfile.userName) {
            setUserProfile((prev) => ({
              ...prev,
              userName: res.staffId,
              skippedPrompt: false,
            }));
          }
        } else {
          if (res.status === 'denied' && res.retryAfterSeconds && res.retryAfterSeconds > 0) {
            setAuthRetryUntil(Date.now() + res.retryAfterSeconds * 1000);
          } else if (res.status === 'denied') {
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
  }, [
    loading,
    config,
    userProfile.userName,
    userProfile.clientId,
    loadEncryptedData,
    syncRemoteProgress,
  ]);

  // 認証なしモードで職員番号が登録されている場合のクラウド進捗プル同期
  useEffect(() => {
    if (
      loading ||
      !dataReady ||
      !config ||
      config.authRequired ||
      !config.trackingEndpoint?.trim() ||
      !activeStaffId
    ) {
      return;
    }
    if (nonAuthSyncAttemptedRef.current === activeStaffId) {
      return;
    }
    nonAuthSyncAttemptedRef.current = activeStaffId;

    let cancelled = false;
    pullRemoteProgress(config.trackingEndpoint, activeStaffId, userProfile.clientId).then(
      (remote) => {
        if (cancelled || !remote) return;
        const { merged, localHadUnsyncedData } = syncRemoteProgress(
          activeStaffId,
          remote,
        );
        if (localHadUnsyncedData) {
          emitTracking('progress_sync', {
            syncMode: 'merge',
            nextProgress: merged,
          });
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [
    loading,
    dataReady,
    config,
    activeStaffId,
    syncRemoteProgress,
    emitTracking,
  ]);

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

  // セッション初回訪問イベント（マージ完了後のデータを merge モードで送信）
  useEffect(() => {
    if (loading || !dataReady || !config?.trackingEndpoint?.trim()) return;
    try {
      const visitKey = 'dept_study_portal_visited_session';
      if (sessionStorage.getItem(visitKey)) return;
      sessionStorage.setItem(visitKey, '1');
    } catch {
      // ignore
    }
    emitTracking('visit', { syncMode: 'merge' });
  }, [loading, dataReady, config?.trackingEndpoint, emitTracking]);

  // URL直リンク（#video=...）で開かれた場合の閲覧履歴記録
  useEffect(() => {
    if (!dataReady || initialDeepLinkHandledRef.current) return;
    initialDeepLinkHandledRef.current = true;
    if (selectedVideoId) {
      const target = videos.find((v) => v.id === selectedVideoId);
      if (target) {
        const next = recordRecentOpen(target.id);
        emitTracking('video_open', {
          syncMode: 'merge',
          nextProgress: next,
          video: target,
        });
      }
    }
  }, [dataReady, selectedVideoId, videos, recordRecentOpen, emitTracking]);

  // ブラウザの戻る・進む・URLハッシュ変更への追従
  useEffect(() => {
    function syncFromBrowserUrl() {
      const parsed = parsePortalUrlState();
      isPopStateApplyingRef.current = true;
      setActiveTab(parsed.activeTab);
      setSelectedVideoId(parsed.videoId);
      setFocusedCourseId(parsed.courseId);
      setSearchQuery(parsed.searchQuery);
      setContentTypeFilter(parsed.contentTypeFilter);
      setSelectedCategory(parsed.selectedCategory);
      setSelectedTag(parsed.selectedTag);
      setStatusFilter(parsed.statusFilter);
      setDurationFilter(parsed.durationFilter);
      setSortBy(parsed.sortBy);
      prevNavKeyRef.current = `${parsed.activeTab}|${parsed.videoId ?? ''}`;
    }

    window.addEventListener('popstate', syncFromBrowserUrl);
    window.addEventListener('hashchange', syncFromBrowserUrl);
    return () => {
      window.removeEventListener('popstate', syncFromBrowserUrl);
      window.removeEventListener('hashchange', syncFromBrowserUrl);
    };
  }, []);

  const currentUrlState = useMemo<PortalUrlState>(
    () => ({
      activeTab,
      videoId: selectedVideoId,
      courseId: focusedCourseId,
      searchQuery,
      contentTypeFilter,
      selectedCategory,
      selectedTag,
      statusFilter,
      durationFilter,
      sortBy,
    }),
    [
      activeTab,
      selectedVideoId,
      focusedCourseId,
      searchQuery,
      contentTypeFilter,
      selectedCategory,
      selectedTag,
      statusFilter,
      durationFilter,
      sortBy,
    ],
  );

  // 状態変更をURLハッシュへ反映（ログイン前は共有リンクを消さないよう dataReady 後に動作）
  useEffect(() => {
    if (!dataReady) return;

    const nextHash = serializePortalUrlHash(currentUrlState);
    const currentHash =
      window.location.hash === '#' ? '' : window.location.hash;
    const navKey = `${activeTab}|${selectedVideoId ?? ''}`;
    const isMajorNavigation = prevNavKeyRef.current !== navKey;
    prevNavKeyRef.current = navKey;

    if (isPopStateApplyingRef.current) {
      isPopStateApplyingRef.current = false;
      return;
    }

    if (currentHash === nextHash && !window.location.search) {
      return;
    }

    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const targetUrl = `${baseUrl}${nextHash}`;
    if (isMajorNavigation) {
      window.history.pushState(null, '', targetUrl);
    } else {
      window.history.replaceState(null, '', targetUrl);
    }
  }, [dataReady, currentUrlState, activeTab, selectedVideoId]);

  const handleOpenVideo = useCallback(
    (video: VideoItem) => {
      setSelectedVideoId(video.id);
      const next = recordRecentOpen(video.id);
      emitTracking('video_open', {
        syncMode: 'merge',
        nextProgress: next,
        video,
      });
    },
    [recordRecentOpen, emitTracking],
  );

  const handleCloseVideoModal = useCallback(() => {
    flushPendingNoteSync();
    setSelectedVideoId(null);
  }, [flushPendingNoteSync]);

  const handleToggleWatched = useCallback(
    (videoId: string) => {
      const { next, nowWatched } = toggleWatched(videoId);
      const targetVideo = videos.find((v) => v.id === videoId);
      emitTracking(nowWatched ? 'watched' : 'unwatched', {
        syncMode: 'replace',
        nextProgress: next,
        video: targetVideo,
      });
    },
    [toggleWatched, videos, emitTracking],
  );

  const handleAutoCompleteVideo = useCallback(
    (videoId: string) => {
      const { next, changed } = markWatched(videoId);
      if (!changed) return;
      const targetVideo = videos.find((v) => v.id === videoId);
      emitTracking('watched', {
        syncMode: 'replace',
        nextProgress: next,
        video: targetVideo,
      });
    },
    [markWatched, videos, emitTracking],
  );

  const handleSavePlaybackPosition = useCallback(
    (videoId: string, seconds: number, duration?: number) => {
      updatePlaybackPosition(videoId, seconds, duration);
    },
    [updatePlaybackPosition],
  );

  const handleNavigateVideo = useCallback(
    (nextVideo: VideoItem) => {
      flushPendingNoteSync();
      handleOpenVideo(nextVideo);
    },
    [flushPendingNoteSync, handleOpenVideo],
  );

  const handleExportNotesQuick = useCallback(() => {
    const content = buildNotesMarkdown(videos, latestProgressRef.current.notes);
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `study-portal-notes-${dateStr}.md`,
      content,
      'text/markdown;charset=utf-8',
    );
  }, [videos]);

  const handleToggleFavorite = useCallback(
    (videoId: string) => {
      const next = toggleFavorite(videoId);
      const targetVideo = videos.find((v) => v.id === videoId);
      emitTracking('progress_sync', {
        syncMode: 'replace',
        nextProgress: next,
        video: targetVideo,
      });
    },
    [toggleFavorite, videos, emitTracking],
  );

  const handleUpdateNote = useCallback(
    (videoId: string, text: string) => {
      updateNote(videoId, text);
      if (noteSyncTimerRef.current !== null) {
        window.clearTimeout(noteSyncTimerRef.current);
      }
      noteSyncTimerRef.current = window.setTimeout(() => {
        noteSyncTimerRef.current = null;
        emitTracking('progress_sync', {
          syncMode: 'replace',
          nextProgress: latestProgressRef.current,
        });
      }, 1200);
    },
    [updateNote, emitTracking],
  );

  const handleImportProgress = useCallback(
    (rawData: unknown) => {
      const next = importProgress(rawData);
      emitTracking('progress_sync', {
        syncMode: 'replace',
        nextProgress: next,
      });
    },
    [importProgress, emitTracking],
  );

  const handleResetProgress = useCallback(() => {
    const next = resetProgress();
    emitTracking('progress_sync', {
      syncMode: 'replace',
      nextProgress: next,
    });
  }, [resetProgress, emitTracking]);

  const handleSaveProfile = useCallback(
    (name: string) => {
      const normalized = normalizeStaffId(name);
      setUserProfile((prev) => ({
        ...prev,
        userName: normalized,
        skippedPrompt: false,
      }));
      setIsProfileOpen(false);
      setIsFirstVisitPrompt(false);
      emitTracking('profile_set', {
        syncMode: 'merge',
        overrideUserName: normalized,
      });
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
        const res = await authenticateStaffId(endpoint, staffId, userProfile.clientId);
        if (res.status === 'ok') {
          setAuthRetryUntil(null);
          syncRemoteProgress(res.staffId, res.remoteProgress);
          await loadEncryptedData(res.decryptionKey);
          setUserProfile((prev) => ({
            ...prev,
            userName: res.staffId,
            skippedPrompt: false,
          }));
        } else {
          if (res.status === 'denied' && res.retryAfterSeconds && res.retryAfterSeconds > 0) {
            setAuthRetryUntil(Date.now() + res.retryAfterSeconds * 1000);
          }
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
    [config?.trackingEndpoint, userProfile.clientId, loadEncryptedData, syncRemoteProgress],
  );

  const handleLogout = useCallback(() => {
    flushPendingNoteSync();
    setUserProfile((prev) => ({
      ...prev,
      userName: '',
    }));
    setSelectedVideoId(null);
    setAuthError(null);
    setAuthRetryUntil(null);
    clearPortalData();
    try {
      sessionStorage.removeItem('dept_study_portal_visited_session');
    } catch {
      // ignore
    }
  }, [clearPortalData, flushPendingNoteSync]);

  const handleSelectTagFromCard = useCallback((tag: string) => {
    setActiveTab('library');
    setSelectedTag((prev) => (prev === tag ? null : tag));
  }, []);

  const handleSelectTagFromModal = useCallback((tag: string) => {
    setActiveTab('library');
    setSelectedTag(tag);
  }, []);

  const handleSelectCategoryFromCard = useCallback((category: string) => {
    setActiveTab('library');
    setSelectedCategory((prev) => (prev === category ? 'all' : category));
  }, []);

  const handleSelectCategoryFromModal = useCallback((category: string) => {
    setActiveTab('library');
    setSelectedCategory(category);
  }, []);

  const handleOpenCourseFromContinue = useCallback((courseId: string) => {
    setActiveTab('courses');
    setFocusedCourseId(courseId);
  }, []);

  const categories = useMemo(
    () => Array.from(new Set(videos.map((v) => v.category).filter(Boolean))),
    [videos],
  );

  const allTags = useMemo(
    () => Array.from(new Set(videos.flatMap((v) => v.tags))),
    [videos],
  );

  const { videoCount, slideCount, durationCounts } = useMemo(() => {
    let vCount = 0;
    let sCount = 0;
    const dCounts = { short: 0, medium: 0, long: 0 };

    for (const item of videos) {
      if (getContentType(item) === 'slide') {
        sCount += 1;
      } else {
        vCount += 1;
      }
      const bucket = getDurationBucket(item.duration);
      if (bucket) {
        dCounts[bucket] += 1;
      }
    }
    return {
      videoCount: vCount,
      slideCount: sCount,
      durationCounts: dCounts,
    };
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
      if (!matchesDurationFilter(video.duration, durationFilter)) {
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
        const noteText = progress.notes[video.id]?.text ?? '';
        const haystack = [
          video.title,
          video.description,
          video.speaker,
          video.category,
          ...video.tags,
          noteText,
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
    durationFilter,
    statusFilter,
    sortBy,
    progress,
  ]);

  const selectedVideo: VideoItem | null = useMemo(
    () => videos.find((v) => v.id === selectedVideoId) ?? null,
    [videos, selectedVideoId],
  );

  const isAnyModalOpen =
    Boolean(selectedVideo) || isProfileOpen || isBackupOpen;

  // モーダル表示中の背面スクロール固定（スマホの誤スクロール防止）
  useEffect(() => {
    if (!isAnyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [isAnyModalOpen]);

  // 「/」キーで検索欄へ即フォーカス
  useEffect(() => {
    if (!dataReady) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (isAnyModalOpen) return;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      e.preventDefault();
      if (activeTab !== 'library') {
        setActiveTab('library');
        window.requestAnimationFrame(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        });
      } else {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dataReady, isAnyModalOpen, activeTab]);

  // 先頭へ戻るボタンの表示制御
  useEffect(() => {
    function handleScroll() {
      setShowScrollTop(window.scrollY > 480);
    }
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const selectedVideoCourseNav: CourseStepNav | null = useMemo(() => {
    if (!selectedVideo) return null;
    const videoMap = new Map(videos.map((v) => [v.id, v]));
    const candidateCourses = focusedCourseId
      ? [
          ...courses.filter((c) => c.id === focusedCourseId),
          ...courses.filter((c) => c.id !== focusedCourseId),
        ]
      : courses;

    for (const course of candidateCourses) {
      const courseVideos = course.videoIds
        .map((id) => videoMap.get(id))
        .filter((v): v is VideoItem => Boolean(v));
      const idx = courseVideos.findIndex((v) => v.id === selectedVideo.id);
      if (idx >= 0) {
        return {
          courseId: course.id,
          courseTitle: course.title,
          currentIndex: idx,
          total: courseVideos.length,
          prevVideo: idx > 0 ? courseVideos[idx - 1] : null,
          nextVideo: idx < courseVideos.length - 1 ? courseVideos[idx + 1] : null,
        };
      }
    }
    return null;
  }, [selectedVideo, courses, videos, focusedCourseId]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    contentTypeFilter !== 'all' ||
    selectedCategory !== 'all' ||
    selectedTag !== null ||
    durationFilter !== 'all' ||
    statusFilter !== 'all';

  function resetFilters() {
    setSearchQuery('');
    setContentTypeFilter('all');
    setSelectedCategory('all');
    setSelectedTag(null);
    setDurationFilter('all');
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
        initialStaffId={activeStaffId}
        externalError={authError}
        retryAfterUntil={authRetryUntil}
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
  const cloudSyncActive = Boolean(
    config.trackingEndpoint?.trim() && activeStaffId,
  );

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
                cloudSyncActive={cloudSyncActive}
                activeStatusFilter={statusFilter}
                onSelectStatusFilter={setStatusFilter}
              />

              {!hasActiveFilters && (
                <ContinueLearning
                  videos={videos}
                  courses={courses}
                  watchedIds={progress.watchedIds}
                  recentHistory={progress.recentHistory}
                  playbackPositions={progress.playbackPositions}
                  onOpenVideo={handleOpenVideo}
                  onOpenCourse={handleOpenCourseFromContinue}
                />
              )}

              <FilterBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                searchInputRef={searchInputRef}
                contentTypeFilter={contentTypeFilter}
                onContentTypeChange={setContentTypeFilter}
                durationFilter={durationFilter}
                onDurationChange={setDurationFilter}
                durationCounts={durationCounts}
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
                <div className="filter-meta-actions">
                  {statusFilter === 'noted' && notedCount > 0 && (
                    <button
                      type="button"
                      className="link-btn inline-icon-link"
                      onClick={handleExportNotesQuick}
                    >
                      <FileText size={14} aria-hidden="true" />
                      メモをMarkdown出力
                    </button>
                  )}
                  {hasActiveFilters && (
                    <>
                      <CopyLinkButton
                        url={buildViewShareUrl({
                          ...currentUrlState,
                          videoId: null,
                        })}
                        label="絞り込みURLをコピー"
                        variant="ghost"
                        size="sm"
                      />
                      <button
                        type="button"
                        className="link-btn"
                        onClick={resetFilters}
                      >
                        絞り込みをリセット
                      </button>
                    </>
                  )}
                </div>
              </div>

              {filteredVideos.length > 0 ? (
                <div className="video-grid">
                  {filteredVideos.map((video) => {
                    const trimmedQuery = searchQuery.trim().toLowerCase();
                    const noteText = progress.notes[video.id]?.text ?? '';
                    let noteSnippet: string | null = null;
                    if (trimmedQuery && noteText) {
                      const matchIdx = noteText.toLowerCase().indexOf(trimmedQuery);
                      if (matchIdx >= 0) {
                        const start = Math.max(0, matchIdx - 14);
                        const end = Math.min(
                          noteText.length,
                          matchIdx + trimmedQuery.length + 28,
                        );
                        const prefix = start > 0 ? '…' : '';
                        const suffix = end < noteText.length ? '…' : '';
                        noteSnippet = `${prefix}${noteText
                          .slice(start, end)
                          .replace(/\s+/g, ' ')}${suffix}`;
                      }
                    }

                    return (
                      <VideoCard
                        key={video.id}
                        video={video}
                        isWatched={progress.watchedIds.includes(video.id)}
                        isFavorite={progress.favoriteIds.includes(video.id)}
                        hasNote={Boolean(noteText.trim())}
                        savedPosition={progress.playbackPositions[video.id]}
                        noteSnippet={noteSnippet}
                        selectedCategory={selectedCategory}
                        selectedTag={selectedTag}
                        onOpen={handleOpenVideo}
                        onToggleWatched={handleToggleWatched}
                        onToggleFavorite={handleToggleFavorite}
                        onSelectCategory={handleSelectCategoryFromCard}
                        onSelectTag={handleSelectTagFromCard}
                      />
                    );
                  })}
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
              focusedCourseId={focusedCourseId}
              onFocusCourseChange={setFocusedCourseId}
              onOpenVideo={handleOpenVideo}
            />
          )}
        </div>
      </main>

      <footer className="site-footer">
        <div className="container">
          {config.siteTitle}（{config.departmentName}） —{' '}
          {cloudSyncActive
            ? '学習履歴・お気に入り・メモは職員番号に紐づけて端末間同期・ブラウザ保存されます'
            : '学習履歴・メモはお使いのブラウザに保存されます'}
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
        savedPosition={
          selectedVideo
            ? progress.playbackPositions[selectedVideo.id]
            : undefined
        }
        courseNav={selectedVideoCourseNav}
        onClose={handleCloseVideoModal}
        onToggleWatched={handleToggleWatched}
        onToggleFavorite={handleToggleFavorite}
        onUpdateNote={handleUpdateNote}
        onSavePosition={handleSavePlaybackPosition}
        onAutoComplete={handleAutoCompleteVideo}
        onNavigateVideo={handleNavigateVideo}
        onSelectCategory={handleSelectCategoryFromModal}
        onSelectTag={handleSelectTagFromModal}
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
        videos={videos}
        onClose={() => setIsBackupOpen(false)}
        onImport={handleImportProgress}
        onReset={handleResetProgress}
      />

      {showScrollTop && (
        <button
          type="button"
          className="scroll-top-btn"
          onClick={() => {
            const prefersReduced =
              typeof window !== 'undefined' &&
              window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({
              top: 0,
              behavior: prefersReduced ? 'auto' : 'smooth',
            });
          }}
          aria-label="ページの先頭へ戻る"
          title="ページの先頭へ戻る"
        >
          <ArrowUp size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export default App;
