// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {render, cleanup,
  act,
  fireEvent,
  screen,
  waitFor} from '@testing-library/react';
import { PropertyFilesPage } from "./pages/PropertyFilesPage";
import { CreatePropertyFileWizard } from "./components/CreatePropertyFileWizard";
import {
  propertyFileNavigation,
  readPropertyFileListState,
} from "./lib/propertyFileListState";
import { PermissionProvider } from "../../shared/lib/permissions";
import type { Page, PropertyFile } from "../../shared/lib/types";
vi.mock("../../shared/lib/useAttributeSchema", () => ({
  useBasicsCatalog: () => ({ catalog: { dealTypes: [], propertyTypes: [] } }),
  useAttributeSchema: () => ({ schema: [], loading: false }),
}));
const fetcher = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", fetcher);
  // Each request needs an unconsumed response body.
  fetcher.mockImplementation(
    async () =>
      new Response(JSON.stringify({ results: [], count: 0 }), {
        headers: { "Content-Type": "application/json" },
      }),
  );
  window.history.replaceState({}, "", "/app/my-property-files/");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetcher.mockReset();
});
function go(page: Page, id?: string | number) {
  const next = propertyFileNavigation(
    page,
    id,
    window.location,
    window.history.state,
  );
  window.history.pushState(next.state, "", next.destination);
}
function listing(role: "consultant" | "admin" = "consultant") {
  return render(
    <PermissionProvider permissions={["listing.view", ...(role === "admin" ? ["property_file.assign"] : [])]}><PropertyFilesPage
      navigate={go}
      role={role}
      consultants={[]}
      properties={[]}
      propertyFiles={[]}
      onAction={() => {}}
      loading={false}
    /></PermissionProvider>,
  );
}
it("restores search, active filter and table view after detail, edit and explicit cancel", async () => {
  const first = listing();
  fireEvent.change(screen.getByRole("textbox", { name: "جست‌وجوی فایل‌ها" }), {
    target: { value: "آزمایشی" },
  });
  await waitFor(() =>
    expect(
      (
        screen.getByRole("button", {
          name: "جست‌وجو",
          exact: true,
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false),
  );
  fireEvent.click(screen.getByRole("button", { name: "جست‌وجو", exact: true }));
  fireEvent.click(screen.getByTitle("نمای جدولی"));
  fireEvent.click(
    screen.getByRole("button", { name: "منتشرشده (فعال)", exact: true }),
  );
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(
        ([url]) =>
          String(url).includes("q=") && String(url).includes("status=ACTIVE"),
      ),
    ).toBe(true),
  );
  const original = window.location.pathname + window.location.search;
  first.unmount();
  go("property-file-detail", 7);
  expect(window.history.state.propertyFileListReturn).toBe(original);
  go("edit-property-file", 7);
  const wizard = render(
    <CreatePropertyFileWizard
      navigate={go}
      role="consultant"
      consultants={[]}
      properties={[]}
      editingPropertyFile={
        { id: 7, title: "آزمایشی" } as unknown as PropertyFile
      }
      onSubmit={async () => ({ ok: true })}
      isSubmitting={false}
      submitError={null}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "بازگشت به فایل‌ها" }));
  expect(window.location.pathname + window.location.search).toBe(original);
  wizard.unmount();
  listing();
  expect(
    (
      screen.getByRole("textbox", {
        name: "جست‌وجوی فایل‌ها",
      }) as HTMLInputElement
    ).value,
  ).toBe("آزمایشی");
  expect(screen.getByTitle("نمای جدولی").className).toContain("bg-primary");
  expect(
    screen.getByRole("button", { name: "منتشرشده (فعال)", exact: true })
      .className,
  ).toContain("bg-primary");
  expect(new URLSearchParams(window.location.search).has("selected")).toBe(
    false,
  );
});
it("honors active KPI queries and clamps consultant scope without sharing selected records", async () => {
  window.history.replaceState(
    {},
    "",
    "/app/property-files/?status=ACTIVE&responsibility=all&view=table&page=3&page_size=50",
  );
  listing("admin");
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(
        ([url]) =>
          String(url).includes("status=ACTIVE") &&
          String(url).includes("responsibility=all") &&
          String(url).includes("page=3") &&
          String(url).includes("page_size=50"),
      ),
    ).toBe(true),
  );
  cleanup();
  fetcher.mockClear();
  listing("consultant");
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(([url]) =>
        String(url).includes("responsibility=mine"),
      ),
    ).toBe(true),
  );
  expect(
    fetcher.mock.calls.every(
      ([url]) => !String(url).includes("responsibility=all"),
    ),
  ).toBe(true);
  const state = readPropertyFileListState(
    new URLSearchParams(
      "responsibility=all&consultant=99&page=-1&page_size=999&sort=__proto__",
    ),
    "consultant",
  );
  expect(state).toMatchObject({
    responsibilityScope: "mine",
    currentPage: 1,
    pageSize: 20,
    sortCol: null,
    filters: { consultant: "" },
  });
});
it("accepts only known local listing return paths and restores only the original destination", () => {
  for (const unsafe of [
    "https://example.com/app/property-files/?q=x",
    "//example.com/app/property-files/",
    "/app/property-files/7/edit/",
    "/app/settings/",
    "/app/property-files/#x",
  ]) {
    expect(
      propertyFileNavigation(
        "property-files",
        undefined,
        { pathname: "/app/property-files/7/edit/", search: "" },
        { propertyFileListReturn: unsafe },
      ).destination,
    ).toBe("/app/property-files/");
  }
  const prior = {
    propertyFileListReturn: "/app/my-property-files/?q=test&view=table",
  };
  expect(
    propertyFileNavigation("property-files", undefined, window.location, prior)
      .destination,
  ).toBe("/app/property-files/");
  expect(
    propertyFileNavigation(
      "my-property-files",
      undefined,
      window.location,
      prior,
    ).destination,
  ).toBe(prior.propertyFileListReturn);
});

it("restores query state on browser Back and reads changes to the same list route", async () => {
  window.history.replaceState(
    {},
    "",
    "/app/my-property-files/?q=original&view=table&status=PAUSED&sort=title&direction=desc&show_sold=1&rentMin=100",
  );
  const list = listing();
  const original = window.location.pathname + window.location.search;
  list.unmount();
  go("property-file-detail", 7);
  await new Promise<void>((resolve) => {
    window.addEventListener("popstate", () => resolve(), { once: true });
    window.history.back();
  });
  expect(window.location.pathname + window.location.search).toBe(original);
  listing();
  expect(
    (
      screen.getByRole("textbox", {
        name: "جست‌وجوی فایل‌ها",
      }) as HTMLInputElement
    ).value,
  ).toBe("original");
  expect(screen.getByTitle("نمای جدولی").className).toContain("bg-primary");
  expect(
    (
      screen.getByRole("checkbox", {
        name: "نمایش فایل‌های موفق‌شده",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
  expect(
    readPropertyFileListState(
      new URLSearchParams(window.location.search),
      "consultant",
    ),
  ).toMatchObject({
    sortCol: "title",
    sortDir: "desc",
    filters: { rentMin: "100", status: "PAUSED" },
  });
  window.history.replaceState(
    {},
    "",
    "/app/my-property-files/?q=changed&view=card",
  );
  fireEvent(window, new PopStateEvent("popstate"));
  expect(
    (
      screen.getByRole("textbox", {
        name: "جست‌وجوی فایل‌ها",
      }) as HTMLInputElement
    ).value,
  ).toBe("changed");
  expect(screen.getByTitle("نمای کارتی").className).toContain("bg-primary");
});

it("restores property search conditions and simultaneous deal types from the management URL", () => {
  const state = readPropertyFileListState(
    new URLSearchParams(
      "propertyTypeRef=4&city=7&district=9&areaMin=80.5&areaMax=150&dealType=1%2C2&attr_parking=false&attr_rooms_min=2&fileattr_delivery=ready&unrelated=keep",
    ),
    "admin",
  );
  expect(state.filters).toMatchObject({
    propertyTypeRef: "4",
    city: "7",
    district: "9",
    areaMin: "80.5",
    areaMax: "150",
    dealType: "1,2",
    attr_parking: "false",
    attr_rooms_min: "2",
    fileattr_delivery: "ready",
  });
  expect(state.filters).not.toHaveProperty("unrelated");
});

it("sends restored property conditions to the management API and removes stale URL keys on clear", async () => {
  window.history.replaceState(
    {},
    "",
    "/app/property-files/?propertyTypeRef=4&city=7&district=9&areaMin=80.5&dealType=1%2C2&attr_parking=false&fileattr_delivery=ready&view=table&responsibility=all&page=3&unrelated=keep",
  );
  listing("admin");
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(([url]) => {
        const parsed = new URL(String(url), window.location.origin);
        return (
          parsed.pathname === "/property-files/api/property-files/" &&
          parsed.searchParams.get("attr_parking") === "false" &&
          parsed.searchParams.get("fileattr_delivery") === "ready" &&
          parsed.searchParams.get("dealType") === "1,2" &&
          parsed.searchParams.get("areaMin") === "80.5"
        );
      }),
    ).toBe(true),
  );
  fireEvent.click(screen.getByRole("button", { name: /فیلترها/ }));
  fireEvent.click(
    screen.getByRole("button", { name: "پاک‌کردن فیلترها", exact: true }),
  );
  await waitFor(() => {
    const query = new URLSearchParams(window.location.search);
    expect(query.has("attr_parking")).toBe(false);
    expect(query.has("fileattr_delivery")).toBe(false);
    expect(query.has("propertyTypeRef")).toBe(false);
    expect(query.has("dealType")).toBe(false);
    expect(query.get("page")).toBe("1");
    expect(query.get("view")).toBe("table");
    expect(query.get("responsibility")).toBe("all");
    expect(query.get("unrelated")).toBe("keep");
  });
});

it("shows management search failure with retry instead of a successful empty result", async () => {
  fetcher.mockImplementation(
    async (url) =>
      new Response(
        JSON.stringify(
          String(url).startsWith("/property-files/api/property-files/")
            ? { detail: "invalid" }
            : [],
        ),
        {
          status: String(url).startsWith("/property-files/api/property-files/")
            ? 400
            : 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
  );
  listing();
  expect(await screen.findByRole("alert")).toHaveProperty(
    "textContent",
    expect.stringContaining("دریافت فایل‌ها انجام نشد"),
  );
  expect(screen.queryByText("فایل‌ای یافت نشد")).toBeNull();
  fetcher.mockImplementation(
    async () =>
      new Response(JSON.stringify({ results: [], count: 0 }), {
        headers: { "Content-Type": "application/json" },
      }),
  );
  fireEvent.click(screen.getByRole("button", { name: "تلاش دوباره" }));
  expect(await screen.findByText("فایل‌ای یافت نشد")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

for (const staleStatus of [200, 400]) {
  it(`ignores a stale management response (${staleStatus}) after a newer status search completes`, async () => {
    let finishOld!: (response: Response) => void;
    const oldResponse = new Promise<Response>((resolve) => {
      finishOld = resolve;
    });
    fetcher.mockImplementation(async (url) => {
      const parsed = new URL(String(url), window.location.origin);
      if (parsed.pathname !== "/property-files/api/property-files/")
        return new Response("[]");
      if (!parsed.searchParams.has("status")) return oldResponse;
      return new Response(JSON.stringify({ results: [], count: 7 }));
    });
    listing();
    fireEvent.click(
      screen.getByRole("button", { name: "متوقف‌شده", exact: true }),
    );
    await screen.findByText("۰ فعال · ۷ یافت شده");
    await act(async () => {
      finishOld(
        new Response(JSON.stringify({ results: [], count: 99 }), {
          status: staleStatus,
        }),
      );
    });
    expect(screen.getByText("۰ فعال · ۷ یافت شده")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
}

it("ignores a stale active-count response after changing the management status", async () => {
  let finishActive!: (response: Response) => void;
  const oldActive = new Promise<Response>((resolve) => {
    finishActive = resolve;
  });
  fetcher.mockImplementation(async (url) => {
    const parsed = new URL(String(url), window.location.origin);
    if (parsed.pathname !== "/property-files/api/property-files/")
      return new Response("[]");
    if (parsed.searchParams.get("status") === "ACTIVE") return oldActive;
    return new Response(
      JSON.stringify({
        results: [],
        count: parsed.searchParams.get("status") === "PAUSED" ? 7 : 3,
      }),
    );
  });
  listing();
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(([url]) => String(url).includes("status=ACTIVE")),
    ).toBe(true),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "متوقف‌شده", exact: true }),
  );
  await screen.findByText("۰ فعال · ۷ یافت شده");
  await act(async () => {
    finishActive(new Response(JSON.stringify({ results: [], count: 99 })));
  });
  expect(screen.getByText("۰ فعال · ۷ یافت شده")).toBeTruthy();
});

it("keeps the latest search loading when an older request finishes first", async () => {
  let finishOld!: (response: Response) => void;
  let finishLatest!: (response: Response) => void;
  const oldResponse = new Promise<Response>((resolve) => {
    finishOld = resolve;
  });
  const latestResponse = new Promise<Response>((resolve) => {
    finishLatest = resolve;
  });
  fetcher.mockImplementation(async (url) => {
    const parsed = new URL(String(url), window.location.origin);
    if (parsed.pathname !== "/property-files/api/property-files/")
      return new Response("[]");
    return parsed.searchParams.get("status") === "PAUSED"
      ? latestResponse
      : oldResponse;
  });
  listing();
  fireEvent.click(
    screen.getByRole("button", { name: "متوقف‌شده", exact: true }),
  );
  await act(async () => {
    finishOld(new Response(JSON.stringify({ results: [], count: 99 })));
  });
  expect(screen.getByText("در حال بارگذاری فایل‌ها…")).toBeTruthy();
  expect(screen.queryByText("فایل‌ای یافت نشد")).toBeNull();
  await act(async () => {
    finishLatest(new Response(JSON.stringify({ results: [], count: 7 })));
  });
  expect(await screen.findByText("۰ فعال · ۷ یافت شده")).toBeTruthy();
  expect(screen.queryByText("در حال بارگذاری فایل‌ها…")).toBeNull();
});

it("refreshes the current search when a mutation started under older filters finishes", async () => {
  window.history.replaceState(
    {},
    "",
    "/app/my-property-files/?status=ARCHIVED&q=old",
  );
  let finishAction!: () => void;
  const pendingAction = new Promise<void>((resolve) => {
    finishAction = resolve;
  });
  const onAction = vi.fn(() => pendingAction);
  const file = {
    id: 91,
    title: "عرضه آزمایشی",
    description: "",
    status: "ARCHIVED",
    publishChannel: "WEBSITE",
    start_date: null,
    end_date: null,
    assigned_to: 7,
    can_edit_supply: true,can_change_supply_status:true,can_delete_supply:true,
    created_by: 7,
    priority: 1,
    is_featured: false,
    created_at: "2026-11-20",
    updated_at: "2026-11-20",
    property: 9,
    channels: [],
    score: 0,
    views: 0,
    supply_period_ended: false,
  } as PropertyFile;
  fetcher.mockImplementation(async (input) => {
    const parsed = new URL(String(input), window.location.origin);
    return new Response(
      JSON.stringify(
        parsed.pathname === "/property-files/api/property-files/"
          ? {
              results: parsed.searchParams.get("q") === "old" ? [file] : [],
              count: 1,
            }
          : [],
      ),
    );
  });
  render(
    <PermissionProvider permissions={["listing.status"]}>
      <PropertyFilesPage
        navigate={go}
        role="consultant"
        consultants={[]}
        properties={[]}
        propertyFiles={[]}
        onAction={onAction}
        loading={false}
      />
    </PermissionProvider>,
  );
  await screen.findByText(file.title);
  fireEvent.click(
    Array.from(document.querySelectorAll("button")).find((button) =>
      button.querySelector(".lucide-ellipsis-vertical"),
    )!,
  );
  fireEvent.click(screen.getByRole("button", { name: "فعال کردن" }));
  expect(onAction).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByRole("textbox", { name: "جست‌وجوی فایل‌ها" }), {
    target: { value: "current" },
  });
  fireEvent.click(screen.getByRole("button", { name: "جست‌وجو", exact: true }));
  await waitFor(() =>
    expect(new URLSearchParams(window.location.search).get("q")).toBe(
      "current",
    ),
  );
  await waitFor(() =>
    expect(screen.queryByText("در حال بارگذاری فایل‌ها…")).toBeNull(),
  );
  const beforeFinish = fetcher.mock.calls.length;
  await act(async () => {
    finishAction();
  });
  await waitFor(() =>
    expect(fetcher.mock.calls.length).toBeGreaterThan(beforeFinish),
  );
  const listRequests = fetcher.mock.calls
    .map(([input]) => new URL(String(input), window.location.origin))
    .filter((url) => url.pathname === "/property-files/api/property-files/");
  expect(listRequests.at(-1)?.searchParams.get("q")).toBe("current");
  expect(listRequests.at(-1)?.searchParams.get("status")).toBe("ARCHIVED");
});
