import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from './AuthContext';
import { useAuth } from './auth-context';
import api from '../lib/api';
import type { ApiUser } from '../lib/types';

const navigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual =
    await vi.importActual<typeof import('react-router-dom')>(
      'react-router-dom',
    );
  return { ...actual, useNavigate: () => navigate };
});

vi.mock('../lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn() },
}));

// Axios' overloaded signatures defeat vi.mocked(), so reach for the mocks
// through a narrow cast instead.
const mockedApi = api as unknown as { get: Mock; post: Mock };

const user: ApiUser = {
  id: 1,
  username: 'owner',
  nickname: 'Owner',
  avatar: '',
};

/** Surfaces the context so assertions can read it from the DOM. */
function Probe() {
  const { user, isLoggedIn, login, logout } = useAuth();
  return (
    <div>
      <span data-testid="state">{isLoggedIn ? 'in' : 'out'}</span>
      <span data-testid="nickname">{user?.nickname ?? '-'}</span>
      <button
        onClick={() => void login({ username: 'owner', password: 'pw' })}
      >
        login
      </button>
      <button onClick={logout}>logout</button>
    </div>
  );
}

const renderProvider = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </MemoryRouter>,
  );

describe('AuthProvider', () => {
  beforeEach(() => {
    mockedApi.get.mockReset();
    mockedApi.post.mockReset();
  });

  it('starts logged out when no token is stored', async () => {
    renderProvider();

    expect(await screen.findByTestId('state')).toHaveTextContent('out');
    expect(mockedApi.get).not.toHaveBeenCalled();
  });

  it('restores the session from a stored token', async () => {
    localStorage.setItem('accessToken', 'stored.jwt');
    mockedApi.get.mockResolvedValue({ data: { data: user } });

    renderProvider();

    expect(await screen.findByTestId('state')).toHaveTextContent('in');
    expect(screen.getByTestId('nickname')).toHaveTextContent('Owner');
    expect(mockedApi.get).toHaveBeenCalledWith('/users/me');
  });

  it('discards a token the API rejects', async () => {
    localStorage.setItem('accessToken', 'expired.jwt');
    mockedApi.get.mockRejectedValue(new Error('401'));

    renderProvider();

    expect(await screen.findByTestId('state')).toHaveTextContent('out');
    expect(localStorage.getItem('accessToken')).toBeNull();
  });

  it('stores the token and loads the profile on login', async () => {
    mockedApi.post.mockResolvedValue({
      data: { data: { accessToken: 'fresh.jwt' } },
    });
    mockedApi.get.mockResolvedValue({ data: { data: user } });

    renderProvider();
    await userEvent.click(await screen.findByText('login'));

    await waitFor(() =>
      expect(localStorage.getItem('accessToken')).toBe('fresh.jwt'),
    );
    expect(mockedApi.post).toHaveBeenCalledWith('/auth/login', {
      username: 'owner',
      password: 'pw',
    });
    expect(screen.getByTestId('state')).toHaveTextContent('in');
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('clears the token on logout', async () => {
    localStorage.setItem('accessToken', 'stored.jwt');
    mockedApi.get.mockResolvedValue({ data: { data: user } });

    renderProvider();
    await userEvent.click(await screen.findByText('logout'));

    expect(localStorage.getItem('accessToken')).toBeNull();
    expect(screen.getByTestId('state')).toHaveTextContent('out');
  });
});
