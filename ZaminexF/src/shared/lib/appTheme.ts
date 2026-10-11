function applySavedThemePreference() {
  let savedTheme: string | null = null;
  try {
    savedTheme = window.localStorage.getItem("zaminex-theme");
  } catch {
    savedTheme = null;
  }

  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = savedTheme === "dark" || (savedTheme !== "light" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.style.colorScheme = isDark ? "dark" : "light";
}

export { applySavedThemePreference };
