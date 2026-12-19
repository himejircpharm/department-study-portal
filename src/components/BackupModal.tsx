import { useEffect, useRef, useState } from 'react';
import { Download, FileText, RotateCcw, Upload, X } from 'lucide-react';
import type { UserProgressState, VideoItem } from '../types/portal';
import {
  buildNotesMarkdown,
  buildNotesPlainText,
  downloadTextFile,
} from '../utils/noteExport';

interface BackupModalProps {
  isOpen: boolean;
  progress: UserProgressState;
  videos?: VideoItem[];
  onClose: () => void;
  onImport: (data: unknown) => void;
  onReset: () => void;
}

export function BackupModal({
  isOpen,
  progress,
  videos = [],
  onClose,
  onImport,
  onReset,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  function handleExport() {
    const blob = new Blob([JSON.stringify(progress, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `study-portal-progress-${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage('学習データ（JSON）をダウンロードしました。');
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      onImport(parsed);
      setMessage('バックアップファイルから学習データを復元しました。');
    } catch {
      setMessage('ファイルの読み込みに失敗しました。正しいJSONファイルを選択してください。');
    } finally {
      e.target.value = '';
    }
  }

  const noteCount = Object.values(progress.notes).filter((n) =>
    n.text.trim(),
  ).length;

  function handleExportNotesMarkdown() {
    const content = buildNotesMarkdown(videos, progress.notes);
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `study-portal-notes-${dateStr}.md`,
      content,
      'text/markdown;charset=utf-8',
    );
    setMessage('自分用メモをMarkdown (.md) でダウンロードしました。');
  }

  function handleExportNotesText() {
    const content = buildNotesPlainText(videos, progress.notes);
    const dateStr = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `study-portal-notes-${dateStr}.txt`,
      content,
      'text/plain;charset=utf-8',
    );
    setMessage('自分用メモをテキスト (.txt) でダウンロードしました。');
  }

  function handleReset() {
    if (
      window.confirm(
        'このブラウザに保存されている視聴済み・お気に入り・メモをすべて初期化しますか？',
      )
    ) {
      onReset();
      setMessage('学習データを初期化しました。');
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel narrow">
        <div className="modal-header">
          <h2 id="backup-modal-title">学習データのバックアップ・復元</h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="モーダルを閉じる"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            視聴済みチェック・お気に入り・自分用メモはお使いのブラウザ内に保存されています。PCの移行や別ブラウザで引き継ぎたい場合は、JSONファイルとして書き出して読み込めます。
          </p>

          <div className="info-section" style={{ fontSize: '0.86rem' }}>
            <div>視聴済み動画: {progress.watchedIds.length} 本</div>
            <div>お気に入り: {progress.favoriteIds.length} 本</div>
            <div>保存済みメモ: {noteCount} 件</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button type="button" className="btn-primary" onClick={handleExport}>
              <Download size={16} />
              学習データをJSONでダウンロード
            </button>

            <button
              type="button"
              className="btn-secondary"
              disabled={noteCount === 0}
              onClick={handleExportNotesMarkdown}
            >
              <FileText size={16} />
              メモをMarkdown (.md) で一括出力
            </button>

            <button
              type="button"
              className="btn-secondary"
              disabled={noteCount === 0}
              onClick={handleExportNotesText}
            >
              <FileText size={16} />
              メモをテキスト (.txt) で一括出力
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} />
              JSONファイルから復元する
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />

            <button
              type="button"
              className="btn-secondary"
              style={{ color: 'var(--color-danger)' }}
              onClick={handleReset}
            >
              <RotateCcw size={16} />
              このブラウザの学習データをリセット
            </button>
          </div>

          {message && (
            <p
              style={{
                margin: 0,
                fontSize: '0.84rem',
                color: 'var(--color-primary)',
                fontWeight: 600,
              }}
            >
              {message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
