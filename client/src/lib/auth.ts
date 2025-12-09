import * as React from 'react';
import type { User } from '@shared/schema';

const { useState, useEffect, createContext, useContext } = React;

const AUTH_STORAGE_KEY = 'auth-user';
const isBrowser = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

const readStoredUser = (): User | null => {
  if (!isBrowser) return null;

  const savedUser = window.localStorage.getItem(AUTH_STORAGE_KEY);
  if (!savedUser) return null;

  try {
    return JSON.parse(savedUser);
  } catch {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    return null;
  }
};

interface AuthContextType {
  user: User | null;
  setUser: (user: User | null) => void;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const useAuthState = () => {
  const [user, setUser] = useState<User | null>(() => {
    // Try to load user from localStorage on initial load
    const savedUser = localStorage.getItem('auth-user');
    if (savedUser) {
      try {
        return JSON.parse(savedUser);
      } catch {
        localStorage.removeItem('auth-user');
        return null;
      }
    }
    return null;
  });

  useEffect(() => {
    // Save user to localStorage whenever it changes
    if (user) {
      localStorage.setItem('auth-user', JSON.stringify(user));
    } else {
      localStorage.removeItem('auth-user');
    }
  }, [user]);

  const logout = () => {
    setUser(null);
    localStorage.removeItem('auth-user');
  };

  return { user, setUser, logout };
};
