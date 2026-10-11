import type { ReactNode } from "react";
import { ThemeProvider } from "next-themes";

type AppThemeProviderProps = {
  children: ReactNode;
  forcedTheme?: "light" | "dark";
};

function AppThemeProvider({ children, forcedTheme }: AppThemeProviderProps) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="zaminex-theme"
      disableTransitionOnChange
      forcedTheme={forcedTheme}
    >
      {children}
    </ThemeProvider>
  );
}

export { AppThemeProvider };
