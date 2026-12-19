export interface PortalConfig {
  siteTitle: string;
  siteDescription: string;
  departmentName: string;
  playlistId: string;
  playlistUrl: string;
  trackingEndpoint?: string;
  authRequired?: boolean;
}

export interface EncryptedPortalPayload {
  v: number;
  alg: string;
  iv: string;
  data: string;
}

export interface DecryptedPortalBundle {
  videos: VideoItem[];
  courses: CourseItem[];
  playlistId: string;
  playlistUrl: string;
}

export interface UserProfile {
  clientId: string;
  userName: string;
  skippedPrompt?: boolean;
}

export type TrackingEventType =
  | 'visit'
  | 'video_open'
  | 'watched'
  | 'unwatched'
  | 'profile_set'
  | 'progress_sync';

export type SyncMode = 'merge' | 'replace';

export interface VideoResource {
  label: string;
  url: string;
}

export type ContentType = 'video' | 'slide';
export type ContentTypeFilter = 'all' | ContentType;

export type VideoLevel = '初級' | '中級' | '上級';

export interface VideoItem {
  id: string;
  contentType?: ContentType;
  youtubeUrl?: string;
  slideUrl?: string;
  thumbnailUrl?: string;
  pageCount?: number;
  title: string;
  description: string;
  category: string;
  tags: string[];
  duration: string;
  speaker: string;
  publishedAt: string;
  level: VideoLevel | string;
  isSample?: boolean;
  resources: VideoResource[];
}

export interface CourseItem {
  id: string;
  title: string;
  description: string;
  level: string;
  estimatedTime: string;
  videoIds: string[];
}

export interface VideoNote {
  text: string;
  updatedAt: string;
}

export interface RecentHistoryItem {
  videoId: string;
  openedAt: string;
}

export interface PlaybackPosition {
  seconds: number;
  duration?: number;
  updatedAt: string;
}

export interface UserProgressState {
  watchedIds: string[];
  favoriteIds: string[];
  notes: Record<string, VideoNote>;
  recentHistory: RecentHistoryItem[];
  playbackPositions: Record<string, PlaybackPosition>;
}

export interface RemoteProgressPayload {
  watchedIds?: string[];
  favoriteIds?: string[];
  notes?: Record<string, VideoNote>;
  recentHistory?: RecentHistoryItem[];
  updatedAt?: string;
}

export type DurationFilter = 'all' | 'short' | 'medium' | 'long';
export type StatusFilter = 'all' | 'unwatched' | 'watched' | 'favorite' | 'noted';
export type SortOption = 'newest' | 'oldest' | 'title' | 'duration';
export type ActiveTab = 'library' | 'courses';
export type ThemeMode = 'light' | 'dark';
