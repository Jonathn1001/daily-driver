import { createContext, useContext } from 'react';
import type { ApiUser } from '../lib/types';

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthContextType {
  user: ApiUser | null;
  isLoggedIn: boolean;
  isLoading: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
