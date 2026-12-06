import { Search } from 'lucide-react';
import type { SortOption, StatusFilter } from '../types/portal';

interface FilterBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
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
  return (
    <section className="filter-panel" aria-label="検索と絞り込み">
      <div className="filter-row">
        <div className="search-input-wrap">
          <Search size={16} />
          <input
            type="search"
            className="text-input"
            placeholder="タイトル・概要・講師名・タグで検索..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="キーワード検索"
          />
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
          aria-label="視聴状態で絞り込み"
        >
          <option value="all">すべて表示</option>
          <option value="unwatched">未視聴のみ</option>
          <option value="watched">視聴済みのみ</option>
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
          <option value="duration">短い動画順</option>
          <option value="title">タイトル順</option>
        </select>
      </div>

      {allTags.length > 0 && (
        <div className="tags-row">
          <span className="tags-label">タグ:</span>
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
    </section>
  );
}
