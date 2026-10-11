import type { ReactNode } from "react";
import { ThemeProvider } from "next-themes";

function AppThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="zaminex-theme"
      disableTransitionOnChange
    >
      {children}
    </ThemeProvider>
  );
}

export { AppThemeProvider };
