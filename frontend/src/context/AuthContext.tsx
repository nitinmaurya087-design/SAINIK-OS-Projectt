import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  authApi,
  clearStoredSession,
  getStoredToken,
  getStoredUser,
  setStoredSession,
} from "../api/client";
import type { User } from "../types";
import { flushOutbox } from "../sync/syncEngine";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (username: string, password: string, totpCode?: string) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [loading, setLoading] = useState<boolean>(() => {
    const hasToken = Boolean(getStoredToken());
    const hasUser = Boolean(getStoredUser());
    // If we already have a cached user + token, render immediately (even offline)
    // and verify /auth/me in the background when online.
    return hasToken && !hasUser;
  });

  const logout = useCallback(() => {
    clearStoredSession();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleUnauth = () => logout();
    window.addEventListener("sainik:unauthorized", handleUnauth);
    return () => window.removeEventListener("sainik:unauthorized", handleUnauth);
  }, [logout]);

  useEffect(() => {
    let active = true;
    const storedToken = getStoredToken();
    if (!storedToken) {
      setLoading(false);
      return;
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setLoading(false);
      return;
    }
    authApi
      .me()
      .then((freshUser) => {
        if (!active) return;
        setUser(freshUser);
        setStoredSession(storedToken, freshUser);
      })
      .catch((err) => {
        if (!active) return;
        const status = err?.response?.status;
        if (status === 401 || status === 403) {
          logout();
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [logout]);

  const login = useCallback(async (username: string, password: string, totpCode?: string) => {
    const res = await authApi.login(username, password, totpCode);
    setStoredSession(res.access_token, res.user);
    setToken(res.access_token);
    setUser(res.user);
    void flushOutbox();
    return res.user;
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
