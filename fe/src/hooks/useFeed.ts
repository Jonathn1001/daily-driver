import { useState, useEffect } from 'react';
import api from '../lib/api';
import type { ApiCategory, ApiReview } from '../lib/types';

export function useFeed() {
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [reviews, setReviews] = useState<ApiReview[]>([]);
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ data: ApiCategory[] }>('/categories')
      .then((r) => setCategories(r.data.data))
      .catch(() => setError('Failed to load categories'));
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const params: Record<string, string | number> = { sort };
    if (categoryId) params.categoryId = categoryId;
    api
      .get<{ data: ApiReview[] }>('/reviews', { params })
      .then((r) => setReviews(r.data.data))
      .catch(() => setError('Failed to load reviews'))
      .finally(() => setLoading(false));
  }, [categoryId, sort]);

  return { categories, reviews, categoryId, setCategoryId, sort, setSort, loading, error };
}
