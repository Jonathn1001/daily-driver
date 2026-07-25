import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HomePage from './HomePage';
import { renderWithProviders } from '../test/render';
import api from '../lib/api';
import type { ApiReview } from '../lib/types';

vi.mock('../lib/api', () => ({ default: { get: vi.fn() } }));

const mockedApi = api as unknown as { get: Mock };

const categories = [
  { id: 1, name: 'Monitor', slug: 'monitor' },
  { id: 2, name: 'Keyboard', slug: 'keyboard' },
];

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
  user: { id: 1, username: 'owner', nickname: 'Owner', avatar: '' },
  category: categories[0],
} as ApiReview;

const respond = (reviews: ApiReview[]) => {
  mockedApi.get.mockImplementation((url: string) =>
    Promise.resolve({
      data: { data: url === '/categories' ? categories : reviews },
    }),
  );
};

const renderPage = () => renderWithProviders(<HomePage />);

describe('HomePage', () => {
  beforeEach(() => {
    mockedApi.get.mockReset();
  });

  it('renders a review from the feed', async () => {
    respond([review]);
    renderPage();

    expect(
      await screen.findByText('Still going after two years'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/bought it in 2024 and it has not skipped a beat/i),
    ).toBeInTheDocument();
  });

  it('links each card to its detail route', async () => {
    respond([review]);
    renderPage();

    const link = await screen.findByRole('link', { name: /still going/i });
    expect(link).toHaveAttribute('href', '/review/7');
  });

  it('says so when the feed is empty', async () => {
    respond([]);
    renderPage();

    expect(await screen.findByText('No reviews yet.')).toBeInTheDocument();
  });

  it('surfaces a feed error', async () => {
    mockedApi.get.mockImplementation((url: string) =>
      url === '/categories'
        ? Promise.resolve({ data: { data: categories } })
        : Promise.reject(new Error('boom')),
    );
    renderPage();

    expect(
      await screen.findByText('Failed to load reviews'),
    ).toBeInTheDocument();
  });

  it('refetches through the category filter', async () => {
    respond([review]);
    renderPage();
    await screen.findByText('Still going after two years');

    // FeedControls renders the categories as filter buttons.
    await userEvent.click(screen.getByRole('button', { name: 'Keyboard' }));

    const calls = mockedApi.get.mock.calls as [
      string,
      { params?: Record<string, unknown> }?,
    ][];
    expect(
      calls.some(
        ([url, config]) =>
          url === '/reviews' && config?.params?.categoryId === 2,
      ),
    ).toBe(true);
  });
});
