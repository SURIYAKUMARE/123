"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import type { Profile, SystemSettings } from "@/types/database";
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  DEFAULT_STORAGE_QUOTA_BYTES,
} from "@/lib/constants";

export interface AuthSessionUser {
  id: string;
  email: string;
  profile: Profile | null;
  isOpenAccess?: boolean;
  isAdmin: boolean;
  canUpload: boolean;
  canViewPrivate: boolean;
  canDownload: boolean;
}

interface AuthContextValue {
  user: AuthSessionUser | null;
  settings: SystemSettings;
  storageUsedBytes: number;
  loading: boolean;
  refreshAuth: () => Promise<void>;
}

const defaultSettings: SystemSettings = {
  id: 1,
  max_file_size_bytes: DEFAULT_MAX_FILE_SIZE_BYTES,
  storage_quota_bytes: DEFAULT_STORAGE_QUOTA_BYTES,
  allow_viewer_uploads: true,
  updated_at: new Date(0).toISOString(),
  updated_by: null,
};

const defaultOpenUser: AuthSessionUser = {
  id: "open-workspace",
  email: "workspace@materialhub.local",
  profile: null,
  isOpenAccess: true,
  isAdmin: true,
  canUpload: true,
  canViewPrivate: true,
  canDownload: true,
};

const AuthContext = createContext<AuthContextValue>({
  user: defaultOpenUser,
  settings: defaultSettings,
  storageUsedBytes: 0,
  loading: true,
  refreshAuth: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthSessionUser | null>(defaultOpenUser);
  const [settings, setSettings] = useState<SystemSettings>(defaultSettings);
  const [storageUsedBytes, setStorageUsedBytes] = useState(0);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user ?? defaultOpenUser);
      if (data.settings) setSettings(data.settings);
      if (typeof data.storageUsedBytes === "number") {
        setStorageUsedBytes(data.storageUsedBytes);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setUser(data.user ?? defaultOpenUser);
        if (data.settings) setSettings(data.settings);
        if (typeof data.storageUsedBytes === "number") {
          setStorageUsedBytes(data.storageUsedBytes);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        storageUsedBytes,
        loading,
        refreshAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore service worker registration errors in restricted contexts
      });
    }
  }, []);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <AuthProvider>
        {children}
        <Toaster richColors position="top-right" closeButton />
      </AuthProvider>
    </ThemeProvider>
  );
}
