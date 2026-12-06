"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore
} from "react";
import { usePathname } from "next/navigation";
import {
  DARK_MEDIA_QUERY,
  DEFAULT_THEME_PREFERENCE,
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEYS,
  applyThemeToDocument,
  getSystemPrefersDark,
  readStoredThemePreference,
  resolveThemePreference,
  resolveThemeScopeFromPathname,
  writeStoredThemePreference,
  type ResolvedTheme,
  type ThemePreference,
  type ThemeScope
} from "@/lib/theme";

type ThemeContextValue = {
  scope: ThemeScope;
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  hydrated: boolean;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const SERVER_SNAPSHOT_KEY = `${DEFAULT_THEME_PREFERENCE}:light:0`;

function subscribeThemeStore(scope: ThemeScope, onStoreChange: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  const storageKey = THEME_STORAGE_KEYS[scope];
  const mediaQuery =
    typeof window.matchMedia === "function"
      ? window.matchMedia(DARK_MEDIA_QUERY)
      : null;

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === storageKey) {
      onStoreChange();
    }
  };

  const handleCustomChange = (event: Event) => {
    const detail = (event as CustomEvent<{ scope?: ThemeScope }>).detail;
    if (!detail?.scope || detail.scope === scope) {
      onStoreChange();
    }
  };

  const handleMediaChange = () => {
    onStoreChange();
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, handleCustomChange);
  mediaQuery?.addEventListener("change", handleMediaChange);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, handleCustomChange);
    mediaQuery?.removeEventListener("change", handleMediaChange);
  };
}

function getClientSnapshotKey(scope: ThemeScope): string {
  const preference = readStoredThemePreference(scope);
  const resolved = resolveThemePreference(preference, getSystemPrefersDark());
  return `${preference}:${resolved}:1`;
}

function parseSnapshotKey(snapshot: string): {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  hydrated: boolean;
} {
  const [pref, resolved, hydratedFlag] = snapshot.split(":");
  const preference: ThemePreference =
    pref === "light" || pref === "dark" || pref === "system"
      ? pref
      : DEFAULT_THEME_PREFERENCE;
  const resolvedTheme: ResolvedTheme = resolved === "dark" ? "dark" : "light";
  return {
    preference,
    resolvedTheme,
    hydrated: hydratedFlag === "1"
  };
}

/**
 * Subscribes to a specific independent theme scope (`storefront` or `admin`).
 * Uses `useSyncExternalStore` with a deterministic server snapshot so initial
 * SSR and client hydration always match without warnings.
 */
export function useScopedTheme(scope: ThemeScope): ThemeContextValue {
  const subscribe = useCallback(
    (onStoreChange: () => void) => subscribeThemeStore(scope, onStoreChange),
    [scope]
  );

  const getSnapshot = useCallback(() => getClientSnapshotKey(scope), [scope]);

  const rawSnapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => SERVER_SNAPSHOT_KEY
  );

  const { preference, resolvedTheme, hydrated } = useMemo(
    () => parseSnapshotKey(rawSnapshot),
    [rawSnapshot]
  );

  const setPreference = useCallback(
    (nextPreference: ThemePreference) => {
      writeStoredThemePreference(scope, nextPreference);
      const nextResolved = resolveThemePreference(
        nextPreference,
        getSystemPrefersDark()
      );

      // Update active document attributes immediately if this scope owns the page.
      if (
        typeof document !== "undefined" &&
        document.documentElement.dataset.themeScope === scope
      ) {
        applyThemeToDocument(scope, nextPreference, nextResolved);
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(THEME_CHANGE_EVENT, { detail: { scope } })
        );
      }
    },
    [scope]
  );

  return useMemo(
    () => ({
      scope,
      preference,
      resolvedTheme,
      hydrated,
      setPreference
    }),
    [scope, preference, resolvedTheme, hydrated, setPreference]
  );
}

export function ThemeProvider({
  children,
  scope: explicitScope
}: Readonly<{
  children: React.ReactNode;
  scope?: ThemeScope;
}>) {
  const pathname = usePathname();
  const activeScope =
    explicitScope ?? resolveThemeScopeFromPathname(pathname || "/");
  const theme = useScopedTheme(activeScope);

  useEffect(() => {
    if (!theme.hydrated) {
      return;
    }
    applyThemeToDocument(theme.scope, theme.preference, theme.resolvedTheme);
  }, [theme.hydrated, theme.scope, theme.preference, theme.resolvedTheme]);

  return (
    <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(explicitScope?: ThemeScope): ThemeContextValue {
  const context = useContext(ThemeContext);
  const scopedFallback = useScopedTheme(
    explicitScope ?? context?.scope ?? "storefront"
  );

  if (explicitScope) {
    return scopedFallback;
  }

  return context ?? scopedFallback;
}
