import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  PlayCircle,
  Presentation,
  Search,
  X,
} from 'lucide-react';
import type {
  ContentTypeFilter,
  DurationFilter,
  SortOption,
  StatusFilter,
} from '../types/portal';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  contentTypeFilter: ContentTypeFilter;
  onContentTypeChange: (value: ContentTypeFilter) => void;
  durationFilter: DurationFilter;
  onDurationChange: (value: DurationFilter) => void;
  durationCounts: {
    short: number;
    medium: number;
    long: number;
  };
  totalCount: number;
  videoCount: number;
  slideCount: number;
  categories: string[];
  selectedCategory: string;
  onCategoryChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusChange: (value: StatusFilter) => void;
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
  allTags: string[];
  selectedTag: string | null;
  onSelectTag: (tag: string | null) => void;
}

export function FilterBar({
  searchQuery,
  onSearchChange,
  searchInputRef,
  contentTypeFilter,
  onContentTypeChange,
  durationFilter,
  onDurationChange,
  durationCounts,
  totalCount,
  videoCount,
  slideCount,
  categories,
  selectedCategory,
  onCategoryChange,
  statusFilter,
  onStatusChange,
  sortBy,
  onSortChange,
  allTags,
  selectedTag,
  onSelectTag,
}: FilterBarProps) {
  const [isTagsExpanded, setIsTagsExpanded] = useState(false);
  const internalSearchRef = useRef<HTMLInputElement | null>(null);
  const inputRef = searchInputRef ?? internalSearchRef;

  return (
    <section className="filter-panel" aria-label="検索と絞り込み">
      <div className="filter-row">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            ref={inputRef}
            type="search"
            className="text-input search-input-with-hint"
            placeholder="タイトル・概要・講師名・タグ・自分用メモで検索..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && searchQuery) {
                e.preventDefault();
                onSearchChange('');
              }
            }}
            aria-label="キーワード検索"
          />
          {!searchQuery && (
            <kbd className="search-kbd-hint" aria-hidden="true">
              /
            </kbd>
          )}
        </div>

        <select
          className="select-input"
          value={selectedCategory}
          onChange={(e) => onCategoryChange(e.target.value)}
          aria-label="カテゴリで絞り込み"
        >
          <option value="all">すべてのカテゴリ</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          className="select-input"
          value={statusFilter}
          onChange={(e) => onStatusChange(e.target.value as StatusFilter)}
          aria-label="学習状態で絞り込み"
        >
          <option value="all">すべて表示</option>
          <option value="unwatched">未完了（未視聴・未閲覧）</option>
          <option value="watched">完了済み（視聴・閲覧済み）</option>
          <option value="favorite">お気に入りのみ</option>
          <option value="noted">メモありのみ</option>
        </select>

        <select
          className="select-input"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as SortOption)}
          aria-label="並び替え"
        >
          <option value="newest">新しい順</option>
          <option value="oldest">古い順</option>
          <option value="duration">短い順</option>
          <option value="title">タイトル順</option>
        </select>
      </div>

      <div className="tags-row type-filter-row">
        <span className="tags-label">種別:</span>
        <button
          type="button"
          className={`tag-chip ${contentTypeFilter === 'all' ? 'active' : ''}`}
          onClick={() => onContentTypeChange('all')}
        >
          すべて ({totalCount})
        </button>
        <button
          type="button"
          className={`tag-chip ${contentTypeFilter === 'video' ? 'active' : ''}`}
          onClick={() =>
            onContentTypeChange(contentTypeFilter === 'video' ? 'all' : 'video')
          }
        >
          <PlayCircle size={13} /> 動画 ({videoCount})
        </button>
        <button
          type="button"
          className={`tag-chip ${contentTypeFilter === 'slide' ? 'active' : ''}`}
          onClick={() =>
            onContentTypeChange(contentTypeFilter === 'slide' ? 'all' : 'slide')
          }
        >
          <Presentation size={13} /> スライド ({slideCount})
        </button>
      </div>

      <div className="tags-row duration-filter-row">
        <span className="tags-label">隙間時間・長さ:</span>
        <button
          type="button"
          className={`tag-chip ${durationFilter === 'all' ? 'active' : ''}`}
          onClick={() => onDurationChange('all')}
        >
          すべて
        </button>
        <button
          type="button"
          className={`tag-chip ${durationFilter === 'short' ? 'active' : ''}`}
          onClick={() =>
            onDurationChange(durationFilter === 'short' ? 'all' : 'short')
          }
        >
          <Clock size={13} /> 15分以内・隙間時間 ({durationCounts.short})
        </button>
        <button
          type="button"
          className={`tag-chip ${durationFilter === 'medium' ? 'active' : ''}`}
          onClick={() =>
            onDurationChange(durationFilter === 'medium' ? 'all' : 'medium')
          }
        >
          <Clock size={13} /> 15〜30分 ({durationCounts.medium})
        </button>
        <button
          type="button"
          className={`tag-chip ${durationFilter === 'long' ? 'active' : ''}`}
          onClick={() =>
            onDurationChange(durationFilter === 'long' ? 'all' : 'long')
          }
        >
          <Clock size={13} /> 30分超・じっくり ({durationCounts.long})
        </button>
      </div>

      {allTags.length > 0 && (
        <div className="tags-section">
          <div className="tags-header">
            <button
              type="button"
              className="tags-toggle-btn"
              aria-expanded={isTagsExpanded}
              aria-controls="tag-filter-list"
              onClick={() => setIsTagsExpanded((prev) => !prev)}
            >
              <span>タグ</span>
              <span className="tags-toggle-count">({allTags.length})</span>
              {isTagsExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>

            {!isTagsExpanded && selectedTag !== null && (
              <button
                type="button"
                className="tag-chip active"
                onClick={() => onSelectTag(null)}
                aria-label={`タグ「${selectedTag}」の絞り込みを解除`}
              >
                #{selectedTag}
                <X size={12} />
              </button>
            )}
          </div>

          {isTagsExpanded && (
            <div id="tag-filter-list" className="tags-list">
              <button
                type="button"
                className={`tag-chip ${selectedTag === null ? 'active' : ''}`}
                onClick={() => onSelectTag(null)}
              >
                すべて
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`tag-chip ${selectedTag === tag ? 'active' : ''}`}
                  onClick={() => onSelectTag(selectedTag === tag ? null : tag)}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
