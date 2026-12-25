import { createContext, useContext } from "react";
import { DICTIONARY, type Locale } from "@/lib/i18n";

export interface AuthUser {
  id: string;
  email: string;
  name: string | null;
}

export interface AuthContextValue {
  user: AuthUser | null;
  status: "loading" | "authenticated" | "unauthenticated";
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  status: "loading",
  refreshSession: async () => {},
  logout: async () => {},
});

export interface LanguageContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  t: (key: string) => string;
}

export const LanguageContext = createContext<LanguageContextValue>({
  locale: "en",
  setLocale: () => {},
  toggleLocale: () => {},
  t: (k) => DICTIONARY.en[k] || k,
});

export function useAuth() {
  return useContext(AuthContext);
}

export function useLanguage() {
  return useContext(LanguageContext);
}
