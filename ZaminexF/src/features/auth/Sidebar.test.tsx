import React from "react";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent,  waitFor } from "@testing-library/react";
import { Sidebar } from "./Sidebar";
import { navigationStorageKey } from "../../shared/lib/navigation";

let dom: JSDOM;

beforeEach(() => {
  dom = new JSDOM("<html><body></body></html>", { url: "https://crm.example.test" });
  vi.stubGlobal("window", dom.window);
  vi.stubGlobal("document", dom.window.document);
  vi.stubGlobal("navigator", dom.window.navigator);
  dom.window.localStorage.setItem(navigationStorageKey("12"), "[]");
});

afterEach(() => {
  cleanup();
  dom.window.close();
  vi.unstubAllGlobals();
});

const props = {
  role: "admin" as const,
  page: "crm-inbox" as const,
  navigate: vi.fn(),
  collapsed: false,
  setCollapsed: vi.fn(),
  userName: "کاربر آزمون",
  userId: "12",
  onLogout: vi.fn(),
};

describe("sidebar group interactions", () => {
  it("preserves an explicitly closed layout until expansion", () => {
    const view = render(<Sidebar {...props} />);
    const toggle = view.getByRole("button", { name: "کارهای روزانه" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(view.queryByRole("link", { name: "کارتابل پذیرش" })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(view.getByRole("link", { name: "کارتابل پذیرش" }).getAttribute("aria-current")).toBe("page");
    expect(window.localStorage.getItem(navigationStorageKey("12"))).toBe('["workspace"]');
    fireEvent.click(toggle);
    expect(window.localStorage.getItem(navigationStorageKey("12"))).toBe("[]");
  });

  it("restores saved groups without opening another user's groups", () => {
    window.localStorage.setItem(navigationStorageKey("12"), '["workspace"]');
    const view = render(<Sidebar {...props} />);
    expect(view.getByRole("button", { name: "کارهای روزانه" }).getAttribute("aria-expanded")).toBe("true");
    window.localStorage.setItem(navigationStorageKey("21"), "[]");
    view.rerender(<Sidebar {...props} userId="21" />);
    expect(view.getByRole("button", { name: "کارهای روزانه" }).getAttribute("aria-expanded")).toBe("false");
    expect(window.localStorage.getItem(navigationStorageKey("12"))).toBe('["workspace"]');
    fireEvent.click(view.getByRole("button", { name: "معاملات و مالی" }));
    expect(window.localStorage.getItem(navigationStorageKey("21"))).toBe('["finance"]');
    view.rerender(<Sidebar {...props} />);
    expect(view.getByRole("button", { name: "کارهای روزانه" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("navigates to the registry destination and retains the active state", () => {
    const navigate = vi.fn();
    const view = render(<Sidebar {...props} navigate={navigate} />);
    fireEvent.click(view.getByRole("button", { name: "کارهای روزانه" }));
    fireEvent.click(view.getByRole("link", { name: "کارتابل پذیرش" }));
    expect(navigate).toHaveBeenCalledWith("crm-inbox");
  });

  it("keeps the settings section reachable from the footer button", () => {
    const navigate = vi.fn();
    const view = render(<Sidebar {...props} navigate={navigate} />);
    fireEvent.click(view.getByRole("link", { name: "تنظیمات" }));
    expect(navigate).toHaveBeenCalledWith("settings-workspace");
    view.rerender(<Sidebar {...props} page="settings-ranges" navigate={navigate} />);
    expect(view.getByRole("link", { name: "تنظیمات" }).className).toContain("bg-sidebar-primary/15");
  });

  it("expands the sidebar when a collapsed group is selected", () => {
    const setCollapsed = vi.fn();
    const view = render(<Sidebar {...props} collapsed setCollapsed={setCollapsed} />);
    fireEvent.click(view.getByRole("button", { name: "کارهای روزانه" }));
    expect(setCollapsed).toHaveBeenCalledWith(false);
    view.rerender(<Sidebar {...props} collapsed={false} setCollapsed={setCollapsed} />);
    expect(view.getByRole("button", { name: "کارهای روزانه" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("falls back to daily work for malformed stored preferences", () => {
    window.localStorage.setItem(navigationStorageKey("12"), "invalid");
    const view = render(<Sidebar {...props} />);
    expect(view.getByRole("button", { name: "کارهای روزانه" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("marks the registration destination active inside the cases group", () => {
    const navigate = vi.fn();
    const view = render(<Sidebar {...props} page="crm-property-register" navigate={navigate} />);
    const casesToggle = view.getByRole("button", { name: "مشتریان و پرونده‌ها" });
    fireEvent.click(casesToggle);
    expect(view.queryByRole("link", { name: "افزودن ملک" })).toBeNull();
    expect(view.queryByRole("link", { name: "ثبت ملک" })).toBeNull();
    expect(view.queryByRole("link", { name: "ثبت پرونده" })).toBeNull();
    const registerItem = view.getByRole("link", { name: "پرونده‌های ثبت ملک" });
    expect(registerItem.getAttribute("aria-current")).toBe("page");
    fireEvent.click(registerItem);
    expect(navigate).toHaveBeenCalledWith("crm-property-cases");
  });

  it("keeps every entry of a group in one aligned column", () => {
    const view = render(<Sidebar {...props} />);
    fireEvent.click(view.getByRole("button", { name: "مشتریان و پرونده‌ها" }));
    const panel = view.container.querySelector("#navigation-cases") as HTMLElement;
    const entries = Array.from(panel.querySelectorAll("a"));
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      const indent = entry.className.split(/\s+/).filter((token) => /^(p|px|pl|pr)-/.test(token));
      expect(indent.sort()).toEqual(["px-3"]);
    }
    // The creation shortcuts used to be indented ("عقب/جلو"), so they now share the same padding.
    expect(view.queryByRole("link", { name: "ساخت فایل" })).toBeNull();
    expect(view.getByRole("link", { name: "پرونده‌های ثبت ملک" }).className).not.toContain("pr-6");
    // The whole panel is inset one level, while the group heading stays in place.
    expect(panel.className).toContain("pr-2");
    expect(panel.className).toContain("border-r");
    expect(view.getByRole("button", { name: "مشتریان و پرونده‌ها" }).className).toContain("px-2.5");
  });

  it("keeps customers together with supply in its own group", () => {
    const view = render(<Sidebar {...props} />);
    fireEvent.click(view.getByRole("button", { name: "مشتریان و پرونده‌ها" }));
    const panel = view.container.querySelector("#navigation-cases") as HTMLElement;
    const sequence = Array.from(panel.children).map((child) =>
      child.getAttribute("role") === "separator"
        ? "—"
        : (child.querySelector("span")?.textContent || "").trim(),
    );
    expect(sequence).toEqual(["درخواست‌های متقاضیان", "پرونده‌های ثبت ملک", "دفتر مخاطبان"]);
    expect(panel.querySelector('[role="separator"]')).toBeNull();
    expect(view.getByRole("button", { name: "املاک و عرضه" })).toBeTruthy();
    // A divider never opens a group and never appears twice in a row.
    expect(sequence[0]).not.toBe("—");
    expect(sequence.some((entry, index) => entry === "—" && sequence[index + 1] === "—")).toBe(false);
    for (const separator of Array.from(panel.querySelectorAll('[role="separator"]'))) {
      expect(separator.className).toContain("border-t");
      expect(separator.className).toContain("border-sidebar-border");
    }
  });

  it("never opens a consultant group with a divider", () => {
    const view = render(<Sidebar {...props} role="consultant" page="my-followups" />);
    for (const heading of ["فضای کار", "مشتریان و پرونده‌ها", "پیگیری معاملات"]) {
      fireEvent.click(view.getByRole("button", { name: heading }));
    }
    for (const id of ["navigation-workspace", "navigation-cases", "navigation-operations"]) {
      const panel = view.container.querySelector(`#${id}`) as HTMLElement;
      expect(panel.firstElementChild?.tagName).toBe("A");
      expect(panel.querySelector('[role="separator"]')).toBeNull();
    }
  });
});

it("provides real URLs for menu destinations, settings and profile", () => {
  const view = render(<Sidebar {...props} />);
  fireEvent.click(view.getByRole("button", { name: "کارهای روزانه" }));
  expect(view.getByRole("link", { name: "کارتابل پذیرش" }).getAttribute("href")).toBe("/app/crm/inbox/");
  expect(view.getByRole("link", { name: "تنظیمات" }).getAttribute("href")).toBe("/app/settings/workspace/");
  expect(view.getByRole("link", { name: /کاربر آزمون/ }).getAttribute("href")).toBeTruthy();
  expect(view.getByRole("button", { name: "خروج" })).toBeTruthy();
});

it.each([
  { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 },
])("leaves browser link behavior intact for %j", modifiers => {
  const navigate = vi.fn();
  const view = render(<Sidebar {...props} navigate={navigate} />);
  fireEvent.click(view.getByRole("button", { name: "کارهای روزانه" }));
  const link = view.getByRole("link", { name: "کارتابل پذیرش" });
  let preventedByApp: boolean | undefined;
  // Observe after React's delegated handler, then stop JSDOM attempting navigation.
  window.addEventListener("click", event => {
    preventedByApp = event.defaultPrevented;
    event.preventDefault();
  }, { once: true });
  fireEvent.click(link, modifiers);
  expect(navigate).not.toHaveBeenCalled();
  expect(preventedByApp).toBe(false);
});

it("intercepts only a normal primary click for in-app navigation", () => {
  const navigate = vi.fn();
  const view = render(<Sidebar {...props} navigate={navigate} />);
  fireEvent.click(view.getByRole("button", { name: "کارهای روزانه" }));
  const link = view.getByRole("link", { name: "کارتابل پذیرش" });
  expect(fireEvent.click(link)).toBe(false);
  expect(navigate).toHaveBeenCalledExactlyOnceWith("crm-inbox");
});

it.each([
  ["admin", "کارهای روزانه"], ["range_manager", "فضای کار"], ["consultant", "فضای کار"],
] as const)("opens daily work for a first-time %s user and preserves closing it", (role, heading) => {
  window.localStorage.removeItem(navigationStorageKey("12"));
  const view = render(<Sidebar {...props} role={role} />);
  const toggle = view.getByRole("button", { name: heading });
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  fireEvent.click(toggle);
  expect(window.localStorage.getItem(navigationStorageKey("12"))).toBe("[]");
  view.unmount();
  const restored = render(<Sidebar {...props} role={role} />);
  expect(restored.getByRole("button", { name: heading }).getAttribute("aria-expanded")).toBe("false");
});

it("shows destination titles without sidebar descriptions", () => {
  const view = render(<Sidebar {...props} />);
  fireEvent.click(view.getByRole("button", { name: "مشتریان و پرونده‌ها" }));
  expect(view.getByRole("link", { name: "دفتر مخاطبان" })).toBeTruthy();
  expect(view.queryByText("ثبت و کارشناسی ملک")).toBeNull();
  fireEvent.click(view.getByRole("button", { name: "املاک و عرضه" }));
  expect(view.queryByText("مشخصات و اطلاعات ملک")).toBeNull();
  expect(view.queryByText("فایل‌های عرضه خودتان")).toBeNull();
  expect(view.getByRole("link", { name: "فایل‌های عرضه من" })).toBeTruthy();
  expect(view.getByRole("link", { name: "همه فایل‌های عرضه" })).toBeTruthy();
  expect(view.queryByText("فایل‌های همه کارشناسان")).toBeNull();
  fireEvent.click(view.getByRole("button", { name: "مدیریت و نظارت" }));
  expect(view.getByRole("link", { name: "نمای مراحل کار" })).toBeTruthy();
});

it("marks settings as the current destination only when it owns the page", () => {
  const view = render(<Sidebar {...props} page="settings-workspace" />);
  expect(view.getByRole("link", { name: "تنظیمات" }).getAttribute("aria-current")).toBe("page");
  view.rerender(<Sidebar {...props} page="crm-deal-types" />);
  const settings = view.getByRole("link", { name: "تنظیمات" });
  expect(settings.getAttribute("aria-current")).toBeNull();
  fireEvent.click(view.getByRole("button", { name: "اطلاعات پایه" }));
  expect(view.getByRole("link", { name: "تنظیمات معاملات" }).getAttribute("aria-current")).toBe("page");
});

for (const property of [false, true]) for (const inquiry of [false, true]) {
  it(`shows reception menu according to independent policies ${property}/${inquiry}`, async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({auto_accept_property_leads:property,auto_accept_inquiries:inquiry}), {status:200,headers:{"Content-Type":"application/json"}})));
    const view = render(<Sidebar {...props} />);
    fireEvent.click(view.getByRole("button", {name:"کارهای روزانه"}));
    await waitFor(() => expect(!!view.queryByRole("link", {name:"کارتابل پذیرش"})).toBe(!(property && inquiry)));
  });
}


it.each(["tickets-received", "tickets-sent", "tickets-all", "create-ticket"] as const)(
  "keeps the tickets sidebar destination and its group active on %s", page => {
    const view = render(<Sidebar {...props} page={page} />);
    const heading = view.getByRole("button", { name: "ارتباطات" });
    fireEvent.click(heading);
    expect(view.getByRole("link", { name: "تیکت‌ها" }).getAttribute("aria-current")).toBe("page");
    expect(heading.closest("section")?.className).toContain("border-sidebar-primary/40");
    view.rerender(<Sidebar {...props} page="my-tasks" />);
    expect(view.getByRole("link", { name: "تیکت‌ها" }).getAttribute("aria-current")).toBeNull();
    expect(heading.closest("section")?.className).not.toContain("border-sidebar-primary/40");
  },
);

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
