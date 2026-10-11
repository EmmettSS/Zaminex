import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import {
  THEME_MODE_DESCRIPTIONS,
  THEME_MODE_LABELS,
  THEME_MODES,
  isThemeMode,
  readStoredThemeMode,
  resolveIsDark,
  systemPrefersDark,
  type ThemeMode,
} from "../lib/appTheme";
import { cx } from "../lib/utils";

const MODE_ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

function ThemeModeSwitch({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { theme, setTheme } = useTheme();
  const [mode, setMode] = useState<ThemeMode>(() => readStoredThemeMode());

  useEffect(() => {
    if (isThemeMode(theme)) setMode(theme);
  }, [theme]);

  const select = (next: ThemeMode) => {
    setMode(next);
    setTheme(next);
  };

  const isDark = resolveIsDark(mode, systemPrefersDark());

  return (
    <div
      role="radiogroup"
      aria-label="حالت رنگ"
      title={`حالت رنگ: ${THEME_MODE_LABELS[mode]} (${isDark ? "تیره" : "روشن"})`}
      className={cx("theme-mode-switch", compact && "theme-mode-switch--compact", className)}
    >
      {THEME_MODES.map((option) => {
        const Icon = MODE_ICONS[option];
        const checked = option === mode;
        return (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={THEME_MODE_DESCRIPTIONS[option]}
            title={THEME_MODE_DESCRIPTIONS[option]}
            onClick={() => select(option)}
            className="theme-mode-switch__option"
          >
            <Icon size={15} aria-hidden="true" />
            <span className="theme-mode-switch__label">{THEME_MODE_LABELS[option]}</span>
          </button>
        );
      })}
    </div>
  );
}

export { ThemeModeSwitch };
