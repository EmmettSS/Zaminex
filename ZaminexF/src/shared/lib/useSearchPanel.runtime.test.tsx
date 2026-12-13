// @vitest-environment jsdom
import { renderHook, act, cleanup } from "@testing-library/react";
import { afterEach, it, expect } from "vitest";
import { useSearchPanel } from "./useSearchPanel";
afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});
it("restores committed filters and pagination without losing unrelated URL state", () => {
  window.history.replaceState(
    { kept: true },
    "",
    "/?tab=all&zx-test=" +
      encodeURIComponent(JSON.stringify({ q: "آزمایشی", _page: "2" })),
  );
  const { result } = renderHook(() => useSearchPanel("zx-test", {}));
  expect(result.current.applied._page).toBe("2");
  act(() => result.current.apply({ q: "تازه", _page: "1" }));
  expect(new URLSearchParams(window.location.search).get("tab")).toBe("all");
  expect(window.history.state.kept).toBe(true);
});
it("never changes parent URL for an embedded search", () => {
  window.history.replaceState({}, "", "/?tab=inquiry");
  const before = window.location.href;
  const { result } = renderHook(() => useSearchPanel("zx-test", {}, true));
  act(() => result.current.apply({ q: "داخلی" }));
  expect(window.location.href).toBe(before);
  expect(result.current.applied.q).toBe("داخلی");
});
