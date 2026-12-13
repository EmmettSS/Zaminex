// @vitest-environment jsdom
import React from "react";
import { it, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { PropertiesPage } from "./PropertiesPage";
vi.mock("../../shared/lib/permissions", () => ({
  usePermissions: () => ({ can: () => false }),
}));
vi.mock("../../shared/lib/useAttributeSchema", () => ({
  useBasicsCatalog: () => ({ catalog: { propertyTypes: [], dealTypes: [] } }),
}));
vi.mock("../../shared/components/ui/LocationSelect", () => ({
  useLocationTree: () => ({ tree: [] }),
}));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});
it("waits for explicit search before fetching a text draft", async () => {
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      requests.push(String(url));
      return new Response(JSON.stringify({ results: [], count: 0 }));
    }),
  );
  render(
    <PropertiesPage
      {...{
        role: "consultant",
        properties: [],
        consultants: [],
        loading: false,
        navigate: vi.fn(),
        openPropertyDetail: vi.fn(),
        openPropertyEdit: vi.fn(),
        onArchive: vi.fn(),
        onDelete: vi.fn(),
      }}
    />,
  );
  await waitFor(() => expect(requests.length).toBe(1));
  fireEvent.change(screen.getByRole("textbox", { name: "جست‌وجوی املاک" }), {
    target: { value: "آزمایشی" },
  });
  expect(requests).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "جست‌وجو" }));
  await waitFor(() =>
    expect(
      new URL(requests.at(-1)!, window.location.href).searchParams.get("q"),
    ).toBe("آزمایشی"),
  );
});
