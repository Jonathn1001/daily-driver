import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AxiosError } from 'axios';
import LoginPage from './LoginPage';
import { AuthContext, type AuthContextType } from '../context/auth-context';

const renderPage = (login: AuthContextType['login']) =>
  render(
    <AuthContext.Provider
      value={{
        user: null,
        isLoggedIn: false,
        isLoading: false,
        login,
        logout: () => undefined,
      }}
    >
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );

const submitCredentials = async () => {
  await userEvent.type(screen.getByLabelText(/username or email/i), 'owner');
  await userEvent.type(screen.getByLabelText('Password'), 'sup3r-secret');
  // The submit button's label is the app's Vietnamese UI copy; the GitHub
  // button shares the prefix, so match it exactly.
  await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
};

describe('LoginPage', () => {
  it('submits the credentials to the auth context', async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    renderPage(login);

    await submitCredentials();

    await waitFor(() =>
      expect(login).toHaveBeenCalledWith({
        username: 'owner',
        password: 'sup3r-secret',
      }),
    );
  });

  it('shows the API message when the login is rejected', async () => {
    const login = vi.fn().mockRejectedValue(
      new AxiosError('Request failed', undefined, undefined, undefined, {
        status: 401,
        data: { message: 'Your account is inactive.' },
        statusText: 'Unauthorized',
        headers: {},
        config: { headers: {} },
      } as never),
    );
    renderPage(login);

    await submitCredentials();

    expect(
      await screen.findByText('Your account is inactive.'),
    ).toBeInTheDocument();
  });

  it('falls back to a generic message for an unrecognized failure', async () => {
    const login = vi.fn().mockRejectedValue(new Error('network down'));
    renderPage(login);

    await submitCredentials();

    expect(
      await screen.findByText(/invalid credentials\. please try again\./i),
    ).toBeInTheDocument();
  });

  it('requires both fields before calling the context', async () => {
    const login = vi.fn();
    renderPage(login);

    await userEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(login).not.toHaveBeenCalled();
  });
});
