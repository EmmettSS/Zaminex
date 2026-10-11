function applySavedThemePreference(allowDarkTheme = true) {
  const root = document.documentElement;
  if (!allowDarkTheme) {
    root.classList.remove("dark");
    root.style.colorScheme = "light";
    return;
  }

  let savedTheme: string | null = null;
  try {
    savedTheme = window.localStorage.getItem("zaminex-theme");
  } catch {
    savedTheme = null;
  }

  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = savedTheme === "dark" || (savedTheme !== "light" && prefersDark);
  root.classList.toggle("dark", isDark);
  root.style.colorScheme = isDark ? "dark" : "light";
}

export { applySavedThemePreference };
