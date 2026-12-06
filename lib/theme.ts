/**
 * Shared Light / Dark / System theme contracts for The King-Gallery.
 *
 * Storefront and Admin maintain independent localStorage preferences while
 * sharing the exact same semantic CSS token system and resolution rules.
 */

export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export type ResolvedTheme = "light" | "dark";

export type ThemeScope = "storefront" | "admin";

export const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";

export const THEME_STORAGE_KEYS: Record<ThemeScope, string> = {
  storefront: "kinggallery.theme.storefront.v1",
  admin: "kinggallery.theme.admin.v1"
};

export const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";

export const THEME_CHANGE_EVENT = "kinggallery:theme-change";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export function resolveThemeScopeFromPathname(pathname: string): ThemeScope {
  return pathname === "/admin" || pathname.startsWith("/admin/")
    ? "admin"
    : "storefront";
}

export function resolveThemePreference(
  preference: ThemePreference,
  systemPrefersDark: boolean
): ResolvedTheme {
  if (preference === "light" || preference === "dark") {
    return preference;
  }
  return systemPrefersDark ? "dark" : "light";
}

export function readStoredThemePreference(scope: ThemeScope): ThemePreference {
  if (typeof window === "undefined") {
    return DEFAULT_THEME_PREFERENCE;
  }
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEYS[scope]);
    return isThemePreference(raw) ? raw : DEFAULT_THEME_PREFERENCE;
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
}

export function writeStoredThemePreference(
  scope: ThemeScope,
  preference: ThemePreference
): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEYS[scope], preference);
  } catch {
    // Ignore storage quota or private-mode restrictions; runtime state still updates.
  }
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(DARK_MEDIA_QUERY).matches;
}

export function applyThemeToDocument(
  scope: ThemeScope,
  preference: ThemePreference,
  resolved: ResolvedTheme
): void {
  if (typeof document === "undefined") {
    return;
  }
  const root = document.documentElement;
  root.dataset.themeScope = scope;
  root.dataset.themePreference = preference;
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;
}

/**
 * Generates the minimal synchronous inline script executed in `<head>` before
 * first paint so the correct scope (`storefront` vs `admin`), persisted
 * preference, and resolved theme are applied without flash of wrong theme.
 */
export function buildThemeInitScript(): string {
  const storefrontKey = JSON.stringify(THEME_STORAGE_KEYS.storefront);
  const adminKey = JSON.stringify(THEME_STORAGE_KEYS.admin);
  const query = JSON.stringify(DARK_MEDIA_QUERY);

  return `(function(){try{var p=window.location.pathname||"/";var a=p==="/admin"||p.indexOf("/admin/")===0;var s=a?"admin":"storefront";var k=a?${adminKey}:${storefrontKey};var v=window.localStorage.getItem(k);var pref=v==="light"||v==="dark"||v==="system"?v:"system";var dark=window.matchMedia&&window.matchMedia(${query}).matches;var res=pref==="system"?(dark?"dark":"light"):pref;var r=document.documentElement;r.dataset.themeScope=s;r.dataset.themePreference=pref;r.dataset.theme=res;r.style.colorScheme=res;}catch(e){}})();`;
}
