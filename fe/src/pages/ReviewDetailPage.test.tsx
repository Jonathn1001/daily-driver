import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import ReviewDetailPage from './ReviewDetailPage';
import { renderWithProviders, testUser } from '../test/render';
import api from '../lib/api';
import type { ApiComment, ApiReview } from '../lib/types';

vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const mockedApi = api as unknown as { get: Mock; post: Mock };

const review = {
  id: 7,
  title: 'Still going after two years',
  content: 'Bought it in 2024 and it has not skipped a beat.',
  rating: 5,
  upvotes: 3,
  commentsCount: 1,
  productName: 'Dell U2723QE',
  purchaseDate: '01/2024',
  vendor: 'Dell',
  createdAt: '2026-07-01T00:00:00.000Z',
  user: testUser,
  category: { id: 1, name: 'Monitor', slug: 'monitor' },
} as ApiReview;

const comment: ApiComment = {
  id: 11,
  content: 'How is the coil whine?',
  likes: 0,
  createdAt: '2026-07-02T00:00:00.000Z',
  user: { id: 2, username: 'asker', nickname: 'Asker', avatar: '' },
  replies: [],
};

// MainSidebar fetches /categories on its own, so every URL the tree touches
// has to be answered — handing it the review object made it throw and take the
// whole tree down with it.
const respondOk = (comments: ApiComment[] = [comment]) => {
  mockedApi.get.mockImplementation((url: string) => {
    if (url === '/categories') {
      return Promise.resolve({ data: { data: [review.category] } });
    }
    return Promise.resolve({
      data: { data: url.endsWith('/comments') ? comments : review },
    });
  });
};

const renderPage = (loggedIn: boolean) =>
  renderWithProviders(
    <Routes>
      <Route path="/review/:reviewId" element={<ReviewDetailPage />} />
    </Routes>,
    { route: '/review/7', user: loggedIn ? testUser : null },
  );

describe('ReviewDetailPage', () => {
  beforeEach(() => {
    mockedApi.get.mockReset();
    mockedApi.post.mockReset();
  });

  it('loads the review and its comments for the id in the route', async () => {
    respondOk();
    renderPage(false);

    expect(
      await screen.findByText('Still going after two years'),
    ).toBeInTheDocument();
    expect(screen.getByText('How is the coil whine?')).toBeInTheDocument();
    expect(mockedApi.get).toHaveBeenCalledWith('/reviews/7');
    expect(mockedApi.get).toHaveBeenCalledWith('/reviews/7/comments');
  });

  it('reports a review that does not exist', async () => {
    mockedApi.get.mockImplementation((url: string) =>
      url === '/categories'
        ? Promise.resolve({ data: { data: [] } })
        : Promise.reject(new Error('404')),
    );
    renderPage(false);

    expect(await screen.findByText('Review not found!')).toBeInTheDocument();
  });

  it('prompts a logged-out visitor to sign in instead of showing the form', async () => {
    respondOk();
    renderPage(false);

    await screen.findByText('Still going after two years');
    expect(
      screen.getByRole('link', { name: 'Đăng nhập' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText('Viết bình luận của bạn...'),
    ).not.toBeInTheDocument();
  });

  it('posts a comment and appends it without refetching', async () => {
    respondOk();
    mockedApi.post.mockResolvedValue({
      data: {
        data: {
          id: 12,
          content: 'No whine at all.',
          likes: 0,
          createdAt: '2026-07-03T00:00:00.000Z',
          user: testUser,
        },
      },
    });
    renderPage(true);

    await screen.findByText('Still going after two years');
    await userEvent.type(
      screen.getByPlaceholderText('Viết bình luận của bạn...'),
      'No whine at all.',
    );
    await userEvent.click(
      screen.getByRole('button', { name: /^bình luận$/i }),
    );

    await waitFor(() =>
      expect(mockedApi.post).toHaveBeenCalledWith('/reviews/7/comments', {
        content: 'No whine at all.',
        parentId: undefined,
      }),
    );
    expect(await screen.findByText('No whine at all.')).toBeInTheDocument();
    // The counter is bumped locally rather than by re-reading the review.
    expect(await screen.findByText(/2 Bình luận/)).toBeInTheDocument();
    // Two calls for the page itself (review + comments); the rest belong to
    // the sidebar. The counter came from local state, not a refetch.
    expect(
      (mockedApi.get.mock.calls as [string][]).filter(([url]) =>
        url.startsWith('/reviews/7'),
      ),
    ).toHaveLength(2);
  });
});
