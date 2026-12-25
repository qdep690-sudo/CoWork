import React, { useCallback, useEffect, useState } from "react";
import { DICTIONARY, type Locale } from "@/lib/i18n";
import { apiFetch } from "@/lib/api";
import {
  AuthContext,
  LanguageContext,
  type AuthUser,
} from "@/lib/app-context";

export function Providers({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<
    "loading" | "authenticated" | "unauthenticated"
  >("loading");

  const refreshSession = useCallback(async () => {
    try {
      const res = await apiFetch("/api/auth/session");
      if (!res.ok) {
        setUser(null);
        setStatus("unauthenticated");
        return;
      }
      const data = (await res.json()) as { user?: AuthUser | null };
      if (data.user) {
        setUser(data.user);
        setStatus("authenticated");
      } else {
        setUser(null);
        setStatus("unauthenticated");
      }
    } catch {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: AuthUser | null }) => {
        if (!active) return;
        if (data.user) {
          setUser(data.user);
          setStatus("authenticated");
        } else {
          setUser(null);
          setStatus("unauthenticated");
        }
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setStatus("unauthenticated");
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  const setLocale = (loc: Locale) => {
    setLocaleState(loc);
  };

  const toggleLocale = () => {
    setLocale(locale === "en" ? "kn" : "en");
  };

  const t = (key: string) =>
    DICTIONARY[locale][key] || DICTIONARY.en[key] || key;

  return (
    <AuthContext.Provider value={{ user, status, refreshSession, logout }}>
      <LanguageContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
        {children}
      </LanguageContext.Provider>
    </AuthContext.Provider>
  );
}
