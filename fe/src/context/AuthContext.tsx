import { useState, type ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../lib/api';
import { AuthContext, type LoginCredentials } from './auth-context';
import type { ApiUser } from '../lib/types';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<ApiUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const loadUser = async () => {
      const token = localStorage.getItem('accessToken');
      if (token) {
        try {
          const res = await api.get<{ data: ApiUser }>('/users/me');
          setUser(res.data.data);
        } catch {
          localStorage.removeItem('accessToken');
        }
      }
      setIsLoading(false);
    };
    void loadUser();
  }, []);

  const login = async (credentials: LoginCredentials) => {
    const res = await api.post<{ data: { accessToken: string } }>(
      '/auth/login',
      credentials,
    );
    localStorage.setItem('accessToken', res.data.data.accessToken);
    const me = await api.get<{ data: ApiUser }>('/users/me');
    setUser(me.data.data);
    navigate('/');
  };

  const logout = () => {
    localStorage.removeItem('accessToken');
    setUser(null);
    navigate('/');
  };

  const value = { user, isLoggedIn: !!user, isLoading, login, logout };

  if (isLoading) {
    return <div>Loading Application...</div>;
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
