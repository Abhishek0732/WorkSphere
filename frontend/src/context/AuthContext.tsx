import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/endpoints';
import { setAccessToken, requestTokenRefresh } from '../api/client';
import type { User } from '../types';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<void>;
  register: (name: string, email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Restore user from sessionStorage immediately so there is zero redirect flicker on page refresh
  const [user, setUser] = useState<User | null>(() => {
    try {
      const cached = sessionStorage.getItem('worksphere_user');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });

  // If user & token already exist in session, we do not block initial rendering
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    return !sessionStorage.getItem('worksphere_token') || !sessionStorage.getItem('worksphere_user');
  });

  const initAuth = async () => {
    try {
      const token = await requestTokenRefresh();
      if (token) {
        const cached = sessionStorage.getItem('worksphere_user');
        if (cached) {
          setUser(JSON.parse(cached));
        }
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    initAuth();

    const handleAuthExpired = () => {
      setAccessToken(null);
      sessionStorage.removeItem('worksphere_user');
      setUser(null);
    };

    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, []);

  const login = async (email: string, pass: string) => {
    const res = await authApi.login({ email, password: pass });
    setAccessToken(res.accessToken);
    sessionStorage.setItem('worksphere_user', JSON.stringify(res.user));
    setUser(res.user);
  };

  const register = async (name: string, email: string, pass: string) => {
    const res = await authApi.register({ name, email, password: pass });
    setAccessToken(res.accessToken);
    sessionStorage.setItem('worksphere_user', JSON.stringify(res.user));
    setUser(res.user);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore network errors on logout
    } finally {
      setAccessToken(null);
      sessionStorage.removeItem('worksphere_user');
      setUser(null);
    }
  };

  const refreshUser = async () => {
    try {
      const me = await authApi.me();
      const updatedUser: User = {
        id: me.id,
        name: me.name,
        email: me.email,
        role: me.role,
        status: me.status,
        avatarUrl: me.avatarUrl,
        createdAt: me.createdAt,
      };
      sessionStorage.setItem('worksphere_user', JSON.stringify(updatedUser));
      setUser(updatedUser);
    } catch {
      // ignore
    }
  };

  const isAuthenticated = Boolean(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
