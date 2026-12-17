import { CheckCircle2, FileText, Info, Star } from 'lucide-react';
import type { StatusFilter } from '../types/portal';

interface ProgressSummaryProps {
  totalVideos: number;
  watchedCount: number;
  favoriteCount: number;
  notedCount: number;
  activeStatusFilter: StatusFilter;
  onSelectStatusFilter: (status: StatusFilter) => void;
}

export function ProgressSummary({
  totalVideos,
  watchedCount,
  favoriteCount,
  notedCount,
  activeStatusFilter,
  onSelectStatusFilter,
}: ProgressSummaryProps) {
  const percentage =
    totalVideos > 0 ? Math.round((watchedCount / totalVideos) * 100) : 0;

  return (
    <section className="summary-grid" aria-label="学習進捗サマリー">
      <div className="summary-card">
        <div className="summary-label">
          <span>全体の学習進捗（ブラウザに保存）</span>
          <CheckCircle2 size={16} />
        </div>
        <div className="summary-value-row">
          <span className="summary-value">{percentage}%</span>
          <span className="summary-sub">
            {watchedCount} / {totalVideos} 件完了
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="progress-fill" style={{ width: `${percentage}%` }} />
        </div>
        <p className="summary-hint">
          <Info size={14} aria-hidden="true" />
          <span>
            自動では完了になりません。視聴・閲覧後に「視聴済みにする／閲覧済みにする」ボタンを押すと進捗に反映されます。
          </span>
        </p>
      </div>

      <button
        type="button"
        className={`summary-card clickable ${
          activeStatusFilter === 'favorite' ? 'active-filter' : ''
        }`}
        onClick={() =>
          onSelectStatusFilter(
            activeStatusFilter === 'favorite' ? 'all' : 'favorite',
          )
        }
      >
        <div className="summary-label">
          <span>お気に入り・後で見る</span>
          <Star size={16} />
        </div>
        <div className="summary-value-row">
          <span className="summary-value">{favoriteCount}</span>
          <span className="summary-sub">件登録中（クリックで絞り込み）</span>
        </div>
      </button>

      <button
        type="button"
        className={`summary-card clickable ${
          activeStatusFilter === 'noted' ? 'active-filter' : ''
        }`}
        onClick={() =>
          onSelectStatusFilter(activeStatusFilter === 'noted' ? 'all' : 'noted')
        }
      >
        <div className="summary-label">
          <span>自分用メモあり</span>
          <FileText size={16} />
        </div>
        <div className="summary-value-row">
          <span className="summary-value">{notedCount}</span>
          <span className="summary-sub">件にメモ（クリックで絞り込み）</span>
        </div>
      </button>
    </section>
  );
}
