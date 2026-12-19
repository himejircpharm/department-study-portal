import type { VideoItem, VideoNote } from '../types/portal';

interface ExportableNoteEntry {
  videoId: string;
  title: string;
  category: string;
  level: string;
  speaker: string;
  updatedAt: string;
  text: string;
}

function collectExportEntries(
  videos: VideoItem[],
  notes: Record<string, VideoNote>,
): ExportableNoteEntry[] {
  const videoMap = new Map(videos.map((v) => [v.id, v]));
  const entries: ExportableNoteEntry[] = [];

  for (const [videoId, note] of Object.entries(notes)) {
    if (!note || typeof note.text !== 'string' || note.text.trim() === '') {
      continue;
    }
    const video = videoMap.get(videoId);
    entries.push({
      videoId,
      title: video?.title ?? videoId,
      category: video?.category ?? '未分類',
      level: video?.level ?? '',
      speaker: video?.speaker ?? '',
      updatedAt: note.updatedAt,
      text: note.text.trim(),
    });
  }

  return entries.sort(
    (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0),
  );
}

function formatExportDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!ms) return '';
  return new Date(ms).toLocaleString('ja-JP');
}

export function buildNotesMarkdown(
  videos: VideoItem[],
  notes: Record<string, VideoNote>,
): string {
  const entries = collectExportEntries(videos, notes);
  const generatedAt = new Date().toLocaleString('ja-JP');

  const lines: string[] = [
    '# 部内研修用ポータルサイト 自分用メモ一覧',
    '',
    `- 出力日時: ${generatedAt}`,
    `- メモ件数: ${entries.length} 件`,
    '',
  ];

  for (const entry of entries) {
    lines.push('---');
    lines.push('');
    lines.push(`## ${entry.title}`);
    lines.push('');
    const metaParts = [`カテゴリ: ${entry.category}`];
    if (entry.level) metaParts.push(`難易度: ${entry.level}`);
    if (entry.speaker) metaParts.push(`講師/作成: ${entry.speaker}`);
    const updated = formatExportDate(entry.updatedAt);
    if (updated) metaParts.push(`最終更新: ${updated}`);
    lines.push(metaParts.map((part) => `- ${part}`).join('\n'));
    lines.push('');
    lines.push(entry.text);
    lines.push('');
  }

  return `${lines.join('\n').trim()}\n`;
}

export function buildNotesPlainText(
  videos: VideoItem[],
  notes: Record<string, VideoNote>,
): string {
  const entries = collectExportEntries(videos, notes);
  const generatedAt = new Date().toLocaleString('ja-JP');

  const lines: string[] = [
    '部内研修用ポータルサイト 自分用メモ一覧',
    `出力日時: ${generatedAt}`,
    `メモ件数: ${entries.length} 件`,
    '',
  ];

  for (const entry of entries) {
    lines.push('========================================');
    lines.push(entry.title);
    const metaParts = [`カテゴリ: ${entry.category}`];
    if (entry.level) metaParts.push(`難易度: ${entry.level}`);
    if (entry.speaker) metaParts.push(`講師/作成: ${entry.speaker}`);
    const updated = formatExportDate(entry.updatedAt);
    if (updated) metaParts.push(`最終更新: ${updated}`);
    lines.push(metaParts.join(' / '));
    lines.push('----------------------------------------');
    lines.push(entry.text);
    lines.push('');
  }

  return `${lines.join('\n').trim()}\n`;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
