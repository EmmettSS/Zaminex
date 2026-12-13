import { useEffect, useState } from "react";
import type { SearchValues } from "./searchFilters";
const read = (key: string, initial: SearchValues) => {
  try {
    const value = JSON.parse(
      new URLSearchParams(window.location.search).get(key) || "null",
    );
    return value && typeof value === "object" && !Array.isArray(value)
      ? ({
          ...initial,
          ...Object.fromEntries(
            Object.entries(value).filter(
              ([k, v]) =>
                typeof v === "string" &&
                k.length < 100 &&
                (v as string).length < 2000,
            ),
          ),
        } as SearchValues)
      : initial;
  } catch {
    return initial;
  }
};
export function useSearchPanel(
  key: string,
  initial: SearchValues,
  embedded = false,
) {
  const [applied, setApplied] = useState<SearchValues>(() =>
    embedded ? initial : read(key, initial),
  );
  useEffect(() => {
    if (embedded) return;
    const restore = () => setApplied(read(key, initial));
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [key, embedded]);
  const apply = (next: SearchValues) => {
    setApplied(next);
    if (!embedded) {
      const url = new URL(window.location.href);
      const clean = Object.fromEntries(
        Object.entries(next).filter(([, v]) => v !== ""),
      );
      if (Object.keys(clean).length)
        url.searchParams.set(key, JSON.stringify(clean));
      else url.searchParams.delete(key);
      window.history.replaceState(window.history.state, "", url);
    }
  };
  return { applied, apply };
}
