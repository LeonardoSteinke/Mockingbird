import { useEffect, useState } from "react";

export type ThemeMode = "light" | "dark";

const STORAGE_KEY = "theme";

const getInitialTheme = (): ThemeMode => {
  if (typeof window === "undefined") return "light";
  const stored = localStorage.getItem(STORAGE_KEY) as ThemeMode | null;
  if (stored === "light" || stored === "dark") return stored;
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)")?.matches;
  return prefersDark ? "dark" : "light";
};

const hasStoredPreference = (): boolean => {
  if (typeof window === "undefined") return false;
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === "light" || stored === "dark";
};

export const useTheme = () => {
  const [theme, setThemeState] = useState<ThemeMode>(getInitialTheme);
  const [isUserPreference, setIsUserPreference] = useState<boolean>(hasStoredPreference);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    if (isUserPreference) {
      localStorage.setItem(STORAGE_KEY, theme);
    }
  }, [theme, isUserPreference]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isUserPreference) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = (event: MediaQueryListEvent) => {
      setThemeState(event.matches ? "dark" : "light");
    };
    media.addEventListener?.("change", handleChange);
    return () => media.removeEventListener?.("change", handleChange);
  }, [isUserPreference]);

  const setTheme = (value: ThemeMode) => {
    setIsUserPreference(true);
    setThemeState(value);
  };
  const toggleTheme = () => {
    setIsUserPreference(true);
    setThemeState((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return { theme, setTheme, toggleTheme };
};
