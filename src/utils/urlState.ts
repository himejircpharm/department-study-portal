import type {
  ActiveTab,
  ContentTypeFilter,
  DurationFilter,
  SortOption,
  StatusFilter,
} from '../types/portal';

export interface PortalUrlState {
  activeTab: ActiveTab;
  videoId: string | null;
  courseId: string | null;
  searchQuery: string;
  contentTypeFilter: ContentTypeFilter;
  selectedCategory: string;
  selectedTag: string | null;
  statusFilter: StatusFilter;
  durationFilter: DurationFilter;
  sortBy: SortOption;
}

const VALID_CONTENT_TYPES = new Set<ContentTypeFilter>(['all', 'video', 'slide']);
const VALID_STATUSES = new Set<StatusFilter>([
  'all',
  'unwatched',
  'watched',
  'favorite',
  'noted',
]);
const VALID_DURATIONS = new Set<DurationFilter>([
  'all',
  'short',
  'medium',
  'long',
]);
const VALID_SORTS = new Set<SortOption>([
  'newest',
  'oldest',
  'duration',
  'title',
]);

export function parsePortalUrlState(): PortalUrlState {
  const defaults: PortalUrlState = {
    activeTab: 'library',
    videoId: null,
    courseId: null,
    searchQuery: '',
    contentTypeFilter: 'all',
    selectedCategory: 'all',
    selectedTag: null,
    statusFilter: 'all',
    durationFilter: 'all',
    sortBy: 'newest',
  };

  if (typeof window === 'undefined') {
    return defaults;
  }

  const rawHash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const source =
    rawHash.trim() !== ''
      ? rawHash
      : window.location.search.startsWith('?')
        ? window.location.search.slice(1)
        : '';

  if (!source) {
    return defaults;
  }

  const params = new URLSearchParams(source);
  const courseId = params.get('course')?.trim() || null;
  const tabParam = params.get('tab');
  const activeTab: ActiveTab =
    tabParam === 'courses' || courseId ? 'courses' : 'library';

  const typeParam = params.get('type') as ContentTypeFilter | null;
  const statusParam = params.get('status') as StatusFilter | null;
  const durParam = params.get('dur') as DurationFilter | null;
  const sortParam = params.get('sort') as SortOption | null;

  return {
    activeTab,
    videoId: params.get('video')?.trim() || null,
    courseId,
    searchQuery: params.get('q') ?? '',
    contentTypeFilter:
      typeParam && VALID_CONTENT_TYPES.has(typeParam) ? typeParam : 'all',
    selectedCategory: params.get('cat')?.trim() || 'all',
    selectedTag: params.get('tag')?.trim() || null,
    statusFilter:
      statusParam && VALID_STATUSES.has(statusParam) ? statusParam : 'all',
    durationFilter:
      durParam && VALID_DURATIONS.has(durParam) ? durParam : 'all',
    sortBy: sortParam && VALID_SORTS.has(sortParam) ? sortParam : 'newest',
  };
}

export function serializePortalUrlHash(state: PortalUrlState): string {
  const params = new URLSearchParams();

  if (state.activeTab === 'courses') {
    params.set('tab', 'courses');
  }
  if (state.courseId && state.activeTab === 'courses') {
    params.set('course', state.courseId);
  }
  if (state.videoId) {
    params.set('video', state.videoId);
  }
  if (state.searchQuery.trim() !== '') {
    params.set('q', state.searchQuery.trim());
  }
  if (state.contentTypeFilter !== 'all') {
    params.set('type', state.contentTypeFilter);
  }
  if (state.selectedCategory !== 'all') {
    params.set('cat', state.selectedCategory);
  }
  if (state.selectedTag) {
    params.set('tag', state.selectedTag);
  }
  if (state.statusFilter !== 'all') {
    params.set('status', state.statusFilter);
  }
  if (state.durationFilter !== 'all') {
    params.set('dur', state.durationFilter);
  }
  if (state.sortBy !== 'newest') {
    params.set('sort', state.sortBy);
  }

  const serialized = params.toString();
  return serialized ? `#${serialized}` : '';
}

function getBasePageUrl(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

export function buildVideoShareUrl(videoId: string): string {
  const params = new URLSearchParams({ video: videoId });
  return `${getBasePageUrl()}#${params.toString()}`;
}

export function buildCourseShareUrl(courseId: string): string {
  const params = new URLSearchParams({ tab: 'courses', course: courseId });
  return `${getBasePageUrl()}#${params.toString()}`;
}

export function buildViewShareUrl(state: PortalUrlState): string {
  const hash = serializePortalUrlHash(state);
  return `${getBasePageUrl()}${hash}`;
}
