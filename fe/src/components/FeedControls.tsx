import type { ApiCategory } from '../lib/types';

interface FeedControlsProps {
  categories: ApiCategory[];
  selectedCategoryId: number | undefined;
  onCategoryChange: (id: number | undefined) => void;
  sort: 'newest' | 'oldest';
  onSortChange: (sort: 'newest' | 'oldest') => void;
}

export default function FeedControls({
  categories,
  selectedCategoryId,
  onCategoryChange,
  sort,
  onSortChange,
}: FeedControlsProps) {
  return (
    <div className="flex flex-col gap-3 mb-4">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => onCategoryChange(undefined)}
          className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
            !selectedCategoryId
              ? 'bg-indigo-600 text-white'
              : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
          }`}
        >
          All
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => onCategoryChange(cat.id)}
            className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${
              selectedCategoryId === cat.id
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-gray-400">Sort:</span>
        <button
          onClick={() => onSortChange('newest')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            sort === 'newest' ? 'bg-gray-600 text-white' : 'text-gray-400 hover:bg-gray-700'
          }`}
        >
          Newest
        </button>
        <button
          onClick={() => onSortChange('oldest')}
          className={`px-3 py-1 rounded-md font-medium transition-colors ${
            sort === 'oldest' ? 'bg-gray-600 text-white' : 'text-gray-400 hover:bg-gray-700'
          }`}
        >
          Oldest
        </button>
      </div>
    </div>
  );
}
