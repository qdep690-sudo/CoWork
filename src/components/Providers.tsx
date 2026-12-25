"use client";

import React, { createContext, useContext, useState } from "react";
import { SessionProvider } from "next-auth/react";
import { DICTIONARY, type Locale } from "@/lib/i18n";

interface LanguageContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  locale: "en",
  setLocale: () => {},
  toggleLocale: () => {},
  t: (k) => DICTIONARY.en[k] || k,
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  const setLocale = (loc: Locale) => {
    setLocaleState(loc);
  };

  const toggleLocale = () => {
    setLocale(locale === "en" ? "kn" : "en");
  };

  const t = (key: string) => DICTIONARY[locale][key] || DICTIONARY.en[key] || key;

  return (
    <SessionProvider>
      <LanguageContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
        {children}
      </LanguageContext.Provider>
    </SessionProvider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
