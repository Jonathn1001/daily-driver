import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import RegisterPage from './RegisterPage';
import { renderWithProviders } from '../test/render';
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

const mockedApi = api as unknown as { post: Mock };

const conflict = (message: string) =>
  new AxiosError('Request failed', undefined, undefined, undefined, {
    status: 409,
    data: { message },
    statusText: 'Conflict',
    headers: {},
    config: { headers: {} },
  } as never);

const requestOtp = async (email = 'owner@example.test') => {
  await userEvent.type(screen.getByLabelText('Email'), email);
  await userEvent.click(
    screen.getByRole('button', { name: 'Gửi mã xác thực' }),
  );
};

describe('RegisterPage', () => {
  beforeEach(() => {
    mockedApi.post.mockReset();
    navigate.mockReset();
    vi.spyOn(window, 'alert').mockImplementation(() => undefined);
  });

  it('requests an OTP for the email and advances to step two', async () => {
    mockedApi.post.mockResolvedValue({ data: {} });
    renderWithProviders(<RegisterPage />);

    await requestOtp();

    await waitFor(() =>
      expect(mockedApi.post).toHaveBeenCalledWith('/auth/send-otp', {
        email: 'owner@example.test',
      }),
    );
    expect(await screen.findByLabelText(/mã otp/i)).toBeInTheDocument();
  });

  it('stays on step one and shows why when the email is taken', async () => {
    mockedApi.post.mockRejectedValue(conflict('Email already in use.'));
    renderWithProviders(<RegisterPage />);

    await requestOtp();

    expect(await screen.findByText('Email already in use.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/mã otp/i)).not.toBeInTheDocument();
  });

  it('registers with the email captured in step one, then goes to login', async () => {
    mockedApi.post.mockResolvedValue({ data: {} });
    renderWithProviders(<RegisterPage />);

    await requestOtp();
    await screen.findByLabelText(/mã otp/i);

    await userEvent.type(screen.getByLabelText(/mã otp/i), '123456');
    await userEvent.type(screen.getByLabelText(/^username/i), 'owner');
    await userEvent.type(screen.getByLabelText(/nickname/i), 'Owner');
    await userEvent.type(screen.getByLabelText(/password/i), 'sup3r-secret');
    await userEvent.click(
      screen.getByRole('button', { name: 'Hoàn tất đăng ký' }),
    );

    await waitFor(() =>
      expect(mockedApi.post).toHaveBeenCalledWith('/auth/register', {
        email: 'owner@example.test',
        otp: '123456',
        username: 'owner',
        nickname: 'Owner',
        password: 'sup3r-secret',
      }),
    );
    expect(navigate).toHaveBeenCalledWith('/login');
  });

  it('surfaces a rejected OTP without leaving step two', async () => {
    mockedApi.post.mockResolvedValueOnce({ data: {} });
    renderWithProviders(<RegisterPage />);

    await requestOtp();
    await screen.findByLabelText(/mã otp/i);

    mockedApi.post.mockRejectedValueOnce(conflict('Invalid OTP.'));
    await userEvent.type(screen.getByLabelText(/mã otp/i), '000000');
    await userEvent.type(screen.getByLabelText(/^username/i), 'owner');
    await userEvent.type(screen.getByLabelText(/nickname/i), 'Owner');
    await userEvent.type(screen.getByLabelText(/password/i), 'sup3r-secret');
    await userEvent.click(
      screen.getByRole('button', { name: 'Hoàn tất đăng ký' }),
    );

    expect(await screen.findByText('Invalid OTP.')).toBeInTheDocument();
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/mã otp/i)).toBeInTheDocument();
  });
});
