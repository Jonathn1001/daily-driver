import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { AuthContext, type AuthContextType } from '../context/auth-context';
import type { ApiUser } from '../lib/types';

export const testUser: ApiUser = {
  id: 1,
  username: 'owner',
  nickname: 'Owner',
  avatar: '',
};

interface Options {
  /** Pass a user to render as logged in. */
  user?: ApiUser | null;
  route?: string;
  login?: AuthContextType['login'];
  logout?: AuthContextType['logout'];
}

/**
 * Renders a page inside the router and auth context it expects. Pages reach for
 * `useAuth` through the shared layout, so rendering one bare throws.
 */
export function renderWithProviders(
  ui: ReactElement,
  { user = null, route = '/', login, logout }: Options = {},
) {
  const value: AuthContextType = {
    user,
    isLoggedIn: !!user,
    isLoading: false,
    login: login ?? vi.fn().mockResolvedValue(undefined),
    logout: logout ?? vi.fn(),
  };

  return {
    ...render(
      <AuthContext.Provider value={value}>
        <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
      </AuthContext.Provider>,
    ),
    context: value,
  };
}
