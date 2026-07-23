import { useState, type ReactNode, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import type { User } from '../lib/mockData';
import axios from 'axios';
import { AuthContext, type LoginCredentials } from './auth-context';

const API_BASE_URL = 'http://localhost:3000';

const setAuthToken = (token: string | null) => {
  if (token) {
    axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  } else {
    delete axios.defaults.headers.common['Authorization'];
  }
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  // Kiểm tra token khi start app
  useEffect(() => {
    const loadUserFromToken = async () => {
      const token = localStorage.getItem('accessToken');
      if (token) {
        setAuthToken(token);
        try {
          const response = await axios.get(`${API_BASE_URL}/users/me`);
          setUser(response.data.data);
        } catch {
          // Token không hợp lệ hoặc hết hạn
          localStorage.removeItem('accessToken');
          setAuthToken(null);
        }
      }
      setIsLoading(false);
    };
    void loadUserFromToken();
  }, []);

  const login = async (credentials: LoginCredentials) => {
    const response = await axios.post(`${API_BASE_URL}/auth/login`, credentials);
    const { accessToken } = response.data.data;

    localStorage.setItem('accessToken', accessToken);
    setAuthToken(accessToken);

    // Lấy thông tin người dùng sau khi login thành công
    const userResponse = await axios.get(`${API_BASE_URL}/users/me`);
    setUser(userResponse.data.data);

    navigate('/');
  };

  const logout = () => {
    localStorage.removeItem('accessToken');
    setAuthToken(null);
    setUser(null);
    navigate('/');
  };

  const value = {
    user,
    isLoggedIn: !!user,
    isLoading,
    login,
    logout,
  };

  if (isLoading) {
    return <div>Loading Application...</div>;
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
