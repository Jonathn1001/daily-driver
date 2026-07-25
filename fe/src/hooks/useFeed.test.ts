import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useFeed } from './useFeed';
import api from '../lib/api';

vi.mock('../lib/api', () => ({ default: { get: vi.fn() } }));

// Axios' overloaded signatures defeat vi.mocked(), so reach for the mock
// through a narrow cast instead.
const mockedApi = api as unknown as { get: Mock };

const categories = [{ id: 1, name: 'Monitor', slug: 'monitor' }];
const reviews = [{ id: 7, title: 'A year with it' }];

/** Routes each call by URL so the two effects can resolve independently. */
const respondOk = () => {
  mockedApi.get.mockImplementation((url: string) =>
    Promise.resolve({
      data: { data: url === '/categories' ? categories : reviews },
    }),
  );
};

type GetCall = [string, { params: Record<string, unknown> }?];

const reviewParams = () =>
  (mockedApi.get.mock.calls as GetCall[])
    .filter(([url]) => url === '/reviews')
    .map(([, config]) => config?.params);

describe('useFeed', () => {
  beforeEach(() => {
    mockedApi.get.mockReset();
  });

  it('loads categories and reviews on mount, newest first', async () => {
    respondOk();

    const { result } = renderHook(() => useFeed());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.categories).toEqual(categories);
    expect(result.current.reviews).toEqual(reviews);
    expect(reviewParams()).toEqual([{ sort: 'newest' }]);
  });

  it('refetches with a category filter when one is chosen', async () => {
    respondOk();

    const { result } = renderHook(() => useFeed());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setCategoryId(1));

    await waitFor(() =>
      expect(reviewParams()).toContainEqual({ sort: 'newest', categoryId: 1 }),
    );
  });

  it('omits categoryId when the filter is cleared', async () => {
    respondOk();

    const { result } = renderHook(() => useFeed());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setCategoryId(1));
    await waitFor(() => expect(reviewParams()).toHaveLength(2));
    act(() => result.current.setCategoryId(undefined));

    await waitFor(() => expect(reviewParams()).toHaveLength(3));
    expect(reviewParams()[2]).toEqual({ sort: 'newest' });
  });

  it('refetches when the sort changes', async () => {
    respondOk();

    const { result } = renderHook(() => useFeed());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.setSort('oldest'));

    await waitFor(() =>
      expect(reviewParams()).toContainEqual({ sort: 'oldest' }),
    );
  });

  it('surfaces an error when the review request fails', async () => {
    mockedApi.get.mockImplementation((url: string) =>
      url === '/categories'
        ? Promise.resolve({ data: { data: categories } })
        : Promise.reject(new Error('boom')),
    );

    const { result } = renderHook(() => useFeed());

    await waitFor(() =>
      expect(result.current.error).toBe('Failed to load reviews'),
    );
    expect(result.current.loading).toBe(false);
  });

  it('surfaces an error when the category request fails', async () => {
    mockedApi.get.mockImplementation((url: string) =>
      url === '/categories'
        ? Promise.reject(new Error('boom'))
        : Promise.resolve({ data: { data: reviews } }),
    );

    const { result } = renderHook(() => useFeed());

    await waitFor(() =>
      expect(result.current.error).toBe('Failed to load categories'),
    );
  });
});
