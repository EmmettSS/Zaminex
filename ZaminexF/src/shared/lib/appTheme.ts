type ThemeMode = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "zaminex-theme";
const THEME_MODES: ThemeMode[] = ["light", "dark", "system"];
const THEME_MODE_LABELS: Record<ThemeMode, string> = {
  light: "روشن",
  dark: "تیره",
  system: "سیستم",
};
const THEME_MODE_DESCRIPTIONS: Record<ThemeMode, string> = {
  light: "پوسته روشن",
  dark: "پوسته تیره",
  system: "هماهنگ با تنظیمات سیستم‌عامل",
};

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

function readStoredThemeMode(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeMode(saved) ? saved : "system";
  } catch {
    return "system";
  }
}

function systemPrefersDark(): boolean {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

function resolveIsDark(mode: ThemeMode, systemIsDark: boolean = systemPrefersDark()): boolean {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  return systemIsDark;
}

function applyThemeMode(mode: ThemeMode) {
  const root = document.documentElement;
  const isDark = resolveIsDark(mode);
  root.classList.toggle("dark", isDark);
  root.style.colorScheme = isDark ? "dark" : "light";
}

function applySavedThemePreference() {
  applyThemeMode(readStoredThemeMode());
}

function nextThemeMode(mode: ThemeMode): ThemeMode {
  const index = THEME_MODES.indexOf(mode);
  return THEME_MODES[(index + 1) % THEME_MODES.length];
}

export {
  THEME_MODE_DESCRIPTIONS,
  THEME_MODE_LABELS,
  THEME_MODES,
  THEME_STORAGE_KEY,
  applySavedThemePreference,
  applyThemeMode,
  isThemeMode,
  nextThemeMode,
  readStoredThemeMode,
  resolveIsDark,
  systemPrefersDark,
};
export type { ThemeMode };
