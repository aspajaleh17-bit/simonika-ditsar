import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { SubditItem, ThresholdConfig, UserSession } from '../shared/types';

interface AuthContextValue {
  user: UserSession | null;
  isDemoSession: boolean;
  years: Array<{ id: string; year: number; label: string; is_active: number }>;
  subdits: SubditItem[];
  thresholds: ThresholdConfig;
  unreadNotifCount: number;
  selectedYear: number;
  selectedMonth: number;
  setSelectedYear: (y: number) => void;
  setSelectedMonth: (m: number) => void;
  loginWithPassword: (email: string, password: string) => Promise<void>;
  loginWithDemoAccount: (userId: string) => Promise<void>;
  logout: () => void;
  refreshMetadata: () => Promise<void>;
  updateUserLocal: (u: UserSession) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [years, setYears] = useState<Array<{ id: string; year: number; label: string; is_active: number }>>([]);
  const [subdits, setSubdits] = useState<SubditItem[]>([]);
  const [thresholds, setThresholds] = useState<ThresholdConfig>({ minOnTrack: 90, maxOnTrack: 110 });
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [selectedYear, setSelectedYear] = useState(2027);
  const [selectedMonth, setSelectedMonth] = useState(3);

  const refreshMetadata = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiRequest<{
        years: Array<{ id: string; year: number; label: string; is_active: number }>;
        subdits: Array<Record<string, unknown>>;
        thresholds: ThresholdConfig;
        unreadNotifCount: number;
      }>('/meta/filters');
      setYears(data.years);
      setSubdits(
        data.subdits.map((s) => ({
          id: String(s.id),
          code: String(s.code),
          name: String(s.name),
          shortName: String(s.short_name),
          isTu: Number(s.is_tu) === 1,
          isActive: Number(s.is_active) === 1,
        }))
      );
      setThresholds(data.thresholds);
      setUnreadNotifCount(data.unreadNotifCount);
    } catch {
      // handled silently on meta refresh
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void refreshMetadata();
    }
  }, [user, refreshMetadata]);

  const loginWithPassword = async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: UserSession }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.token);
    setUser(res.user);
    setIsDemoSession(false);
  };

  const loginWithDemoAccount = async (userId: string) => {
    const res = await apiRequest<{ token: string; user: UserSession; isDemoSession?: boolean }>(
      '/auth/demo-login',
      {
        method: 'POST',
        body: JSON.stringify({ userId }),
      }
    );
    setAuthToken(res.token);
    setUser(res.user);
    setIsDemoSession(Boolean(res.isDemoSession));
  };

  const logout = () => {
    setAuthToken(null);
    setUser(null);
    setIsDemoSession(false);
    setUnreadNotifCount(0);
  };

  const updateUserLocal = (u: UserSession) => {
    setUser(u);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isDemoSession,
        years,
        subdits,
        thresholds,
        unreadNotifCount,
        selectedYear,
        selectedMonth,
        setSelectedYear,
        setSelectedMonth,
        loginWithPassword,
        loginWithDemoAccount,
        logout,
        refreshMetadata,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return ctx;
}
