import type { DurationFilter } from '../types/portal';

export function parseDurationSeconds(duration: string): number {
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

export function getDurationBucket(
  duration: string,
): Exclude<DurationFilter, 'all'> | null {
  const seconds = parseDurationSeconds(duration);
  if (seconds === Number.MAX_SAFE_INTEGER || seconds < 0) {
    return null;
  }
  if (seconds <= 15 * 60) return 'short';
  if (seconds <= 30 * 60) return 'medium';
  return 'long';
}

export function matchesDurationFilter(
  duration: string,
  filter: DurationFilter,
): boolean {
  if (filter === 'all') return true;
  return getDurationBucket(duration) === filter;
}
