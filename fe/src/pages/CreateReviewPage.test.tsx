import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import CreateReviewPage from './CreateReviewPage';
import { renderWithProviders, testUser } from '../test/render';
import api from '../lib/api';

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>(
      'react-router-dom',
    );
  return { ...actual, useNavigate: () => navigate };
});

vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

const mockedApi = api as unknown as { get: Mock; post: Mock };

const categories = [
  { id: 1, name: 'Monitor', slug: 'monitor' },
  { id: 2, name: 'Keyboard', slug: 'keyboard' },
];

const renderPage = () =>
  renderWithProviders(<CreateReviewPage />, { user: testUser });

const fillForm = async () => {
  await userEvent.type(screen.getByLabelText(/tên sản phẩm/i), 'Dell U2723QE');
  await userEvent.selectOptions(screen.getByLabelText(/danh mục/i), '1');
  await userEvent.type(screen.getByLabelText(/tiêu đề/i), 'Two years in');
  await userEvent.type(
    screen.getByLabelText(/nội dung/i),
    'Still perfect after two years of daily use.',
  );
  await userEvent.type(screen.getByLabelText(/đánh giá \(1-5 sao\)/i), '5');
  // A date input ignores typed text in jsdom; set the value directly.
  fireEvent.change(screen.getByLabelText(/ngày mua/i), {
    target: { value: '2024-01-15' },
  });
  await userEvent.type(screen.getByLabelText(/nơi mua/i), 'Dell');
};

const submit = () =>
  userEvent.click(screen.getByRole('button', { name: 'Gửi bài đánh giá' }));

describe('CreateReviewPage', () => {
  beforeEach(() => {
    mockedApi.get.mockReset();
    mockedApi.post.mockReset();
    navigate.mockReset();
    mockedApi.get.mockResolvedValue({ data: { data: categories } });
  });

  it('offers the categories fetched from the API', async () => {
    renderPage();

    expect(await screen.findByRole('option', { name: 'Monitor' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Keyboard' })).toBeInTheDocument();
    expect(mockedApi.get).toHaveBeenCalledWith('/categories');
  });

  it('posts the review and navigates to the created one', async () => {
    mockedApi.post.mockResolvedValue({ data: { data: { id: 42 } } });
    renderPage();
    await screen.findByRole('option', { name: 'Monitor' });

    await fillForm();
    await submit();

    await waitFor(() => expect(mockedApi.post).toHaveBeenCalledTimes(1));
    const [url, payload] = mockedApi.post.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(url).toBe('/reviews');
    // valueAsNumber on the select — the API rejects a string categoryId.
    expect(payload.categoryId).toBe(1);
    expect(payload.productName).toBe('Dell U2723QE');
    expect(payload.rating).toBe(5);
    expect(payload.purchaseDate).toBe('2024-01-15');
    expect(navigate).toHaveBeenCalledWith('/review/42');
  });

  it('does not submit while required fields are empty', async () => {
    renderPage();
    await screen.findByRole('option', { name: 'Monitor' });

    await submit();

    expect(mockedApi.post).not.toHaveBeenCalled();
  });

  it('surfaces the API message when the post fails', async () => {
    mockedApi.post.mockRejectedValue(
      new AxiosError('Request failed', undefined, undefined, undefined, {
        status: 400,
        data: { message: 'rating must not be greater than 5' },
        statusText: 'Bad Request',
        headers: {},
        config: { headers: {} },
      } as never),
    );
    renderPage();
    await screen.findByRole('option', { name: 'Monitor' });

    await fillForm();
    await submit();

    expect(
      await screen.findByText('rating must not be greater than 5'),
    ).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('reports a failure to load the categories', async () => {
    mockedApi.get.mockRejectedValue(new Error('boom'));
    renderPage();

    expect(
      await screen.findByText('Failed to load categories'),
    ).toBeInTheDocument();
  });
});
