import { afterEach, describe, expect, it, vi } from "vitest";
import { applySavedThemePreference } from "./appTheme";

describe("applySavedThemePreference", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the system preference when no theme has been saved", () => {
    const toggle = vi.fn();
    const root = { classList: { toggle }, style: { colorScheme: "" } };
    vi.stubGlobal("window", {
      localStorage: { getItem: vi.fn(() => null) },
      matchMedia: vi.fn(() => ({ matches: true })),
    });
    vi.stubGlobal("document", { documentElement: root });

    applySavedThemePreference();

    expect(toggle).toHaveBeenCalledWith("dark", true);
    expect(root.style.colorScheme).toBe("dark");
  });

  it("keeps a saved light preference when the system is dark", () => {
    const toggle = vi.fn();
    const root = { classList: { toggle }, style: { colorScheme: "" } };
    vi.stubGlobal("window", {
      localStorage: { getItem: vi.fn(() => "light") },
      matchMedia: vi.fn(() => ({ matches: true })),
    });
    vi.stubGlobal("document", { documentElement: root });

    applySavedThemePreference();

    expect(toggle).toHaveBeenCalledWith("dark", false);
    expect(root.style.colorScheme).toBe("light");
  });

  it("keeps a saved dark preference when the system is light", () => {
    const toggle = vi.fn();
    const root = { classList: { toggle }, style: { colorScheme: "" } };
    vi.stubGlobal("window", {
      localStorage: { getItem: vi.fn(() => "dark") },
      matchMedia: vi.fn(() => ({ matches: false })),
    });
    vi.stubGlobal("document", { documentElement: root });

    applySavedThemePreference();

    expect(toggle).toHaveBeenCalledWith("dark", true);
    expect(root.style.colorScheme).toBe("dark");
  });

  it("falls back to the system preference when local storage is unavailable", () => {
    const toggle = vi.fn();
    const root = { classList: { toggle }, style: { colorScheme: "" } };
    vi.stubGlobal("window", {
      localStorage: {
        getItem: vi.fn(() => {
          throw new Error("Storage access denied");
        }),
      },
      matchMedia: vi.fn(() => ({ matches: false })),
    });
    vi.stubGlobal("document", { documentElement: root });

    applySavedThemePreference();

    expect(toggle).toHaveBeenCalledWith("dark", false);
    expect(root.style.colorScheme).toBe("light");
  });
});
