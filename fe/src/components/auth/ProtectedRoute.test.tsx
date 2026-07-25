import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { AuthContext, type AuthContextType } from '../../context/auth-context';

const contextValue = (isLoggedIn: boolean): AuthContextType => ({
  user: isLoggedIn
    ? { id: 1, username: 'owner', nickname: 'Owner', avatar: '' }
    : null,
  isLoggedIn,
  isLoading: false,
  login: () => Promise.resolve(),
  logout: () => undefined,
});

const renderAt = (isLoggedIn: boolean) =>
  render(
    <AuthContext.Provider value={contextValue(isLoggedIn)}>
      <MemoryRouter initialEntries={['/private']}>
        <Routes>
          <Route path="/login" element={<p>login page</p>} />
          <Route
            path="/private"
            element={
              <ProtectedRoute>
                <p>secret</p>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );

describe('ProtectedRoute', () => {
  it('renders the route for a logged-in user', () => {
    renderAt(true);

    expect(screen.getByText('secret')).toBeInTheDocument();
  });

  it('redirects a logged-out user to the login page', () => {
    renderAt(false);

    expect(screen.queryByText('secret')).not.toBeInTheDocument();
    expect(screen.getByText('login page')).toBeInTheDocument();
  });
});
