import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);
const TOKEN_KEY = "careerpilot-token";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => window.localStorage.getItem(TOKEN_KEY) || "");
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(token));
  const [authError, setAuthError] = useState("");

  const clearAuth = useCallback(() => {
    window.localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setUser(null);
    setAuthError("");
    setAuthLoading(false);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!token) {
      setUser(null);
      setAuthLoading(false);
      return false;
    }

    setAuthLoading(true);
    setAuthError("");
    try {
      const response = await api.get("/auth/me");
      setUser(response.data.data.user);
      return true;
    } catch (error) {
      if (error.response?.status === 401) {
        clearAuth();
      } else {
        setAuthError(error.response?.data?.message || "The account service could not be reached.");
      }
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, [clearAuth, token]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    window.addEventListener("careerpilot:unauthorized", clearAuth);
    return () => window.removeEventListener("careerpilot:unauthorized", clearAuth);
  }, [clearAuth]);

  const value = useMemo(() => ({
    token,
    user,
    authLoading,
    authError,
    isAuthenticated: Boolean(token && user),
    refreshUser,
    updateUser: setUser,
    register: async (payload) => {
      const response = await api.post("/auth/register", payload);
      window.localStorage.setItem(TOKEN_KEY, response.data.data.token);
      setToken(response.data.data.token);
      setUser(response.data.data.user);
      setAuthError("");
      return response.data;
    },
    login: async (payload) => {
      const response = await api.post("/auth/login", payload);
      window.localStorage.setItem(TOKEN_KEY, response.data.data.token);
      setToken(response.data.data.token);
      setUser(response.data.data.user);
      setAuthError("");
      return response.data;
    },
    logout: async () => {
      try {
        await api.post("/auth/logout");
      } finally {
        clearAuth();
      }
    },
  }), [token, user, authLoading, authError, refreshUser, clearAuth]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}