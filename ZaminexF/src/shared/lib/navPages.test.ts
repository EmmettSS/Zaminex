import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Sidebar } from "../../features/auth/Sidebar";
import { getRoleNavPages } from "./navPages";
import { NAVIGATION_GROUPS, getNavigationGroups, navigationStorageKey, readExpandedGroups } from "./navigation";
import { buildAppPath, parseAppLocation } from "./appRouting";
import { pageIsAllowed, PermissionProvider } from "./permissions";
import type { Role } from "./types";

const roles: Role[] = ["admin", "range_manager", "consultant", "finance"];

function renderSidebar(role: Role, permissions: string[] | null = null, collapsed = false) {
  return renderToStaticMarkup(createElement(PermissionProvider, {
    permissions,
    children: createElement(Sidebar, {
      role, page: "crm-inbox", navigate: () => {}, collapsed, setCollapsed: () => {},
      userName: "کاربر آزمون", onLogout: () => {},
    }),
  }));
}

describe("shared navigation registry", () => {
  it("defines six ordered groups", () => {
    expect(NAVIGATION_GROUPS.map((group) => group.heading)).toEqual([
      "فضای کار", "سرنخ و پرونده‌ها", "پیگیری عملیات", "قرارداد و مالی", "مدیریت کاربران و دسترسی", "تنظیمات و راهنما",
    ]);
  });

  it.each(roles)("uses the same destinations for the %s sidebar and command search", (role) => {
    const groups = getNavigationGroups(role);
    const commands = getRoleNavPages(role);
    expect(commands.map((item) => item.page)).toEqual(groups.flatMap((group) => group.items.map((item) => item.page)));
    expect(new Set(commands.map((item) => item.page)).size).toBe(commands.length);
    const markup = renderSidebar(role);
    for (const item of commands) expect(markup).toContain(item.label);
  });

  it.each(roles)("round trips every %s navigation destination", (role) => {
    for (const item of getRoleNavPages(role)) {
      const url = new URL(buildAppPath(item.page), "https://example.test");
      expect(parseAppLocation(url.pathname, url.search, "login").page).toBe(item.page);
    }
  });

  it("keeps legacy capabilities reachable", () => {
    const pages = getRoleNavPages("admin").map((item) => item.page);
    for (const page of ["tasks-kanban", "tasks-calendar", "create-task", "add-property", "create-property-file", "tickets-all", "tickets-sent", "tickets-received", "create-ticket", "consultants", "add-consultant", "activity", "manage-districts", "manage-attributes", "settings-login-options", "settings-ranges", "my-profile-security"]) {
      expect(pages).toContain(page);
    }
  });

  it("uses role-specific property and file labels without parallel lists", () => {
    const items = getRoleNavPages("consultant");
    expect(items.find((item) => item.page === "my-properties")?.label).toBe("املاک من");
    expect(items.find((item) => item.page === "my-property-files")?.label).toBe("فایل‌های عرضه من");
    expect(items.some((item) => item.page === "properties")).toBe(false);
    expect(items.some((item) => item.page === "property-files")).toBe(false);
  });

  it("filters destinations by the same permissions as direct routes", () => {
    const permissions = ["scope.manage", "case.view"];
    const items = getRoleNavPages("range_manager", permissions);
    expect(items.some((item) => item.page === "crm-scopes")).toBe(true);
    expect(items.some((item) => item.page === "crm-finance")).toBe(false);
    expect(items.some((item) => item.page === "crm-settings")).toBe(false);
    for (const item of items) expect(pageIsAllowed(item.page, "range_manager", permissions)).toBe(true);
  });

  it("does not offer operational or contract pages to finance", () => {
    const pages = getRoleNavPages("finance", ["finance.view", "profile.edit"]).map((item) => item.page);
    expect(pages).toContain("crm-finance");
    expect(pages).toContain("crm-reports");
    for (const page of ["crm-contracts", "crm-contacts", "crm-deals", "crm-inbox", "consultants", "properties"]) expect(pages).not.toContain(page);
  });

  it("starts every group closed and keeps its content hidden", () => {
    const markup = renderSidebar("admin");
    expect(markup.match(/aria-expanded="false"/g)?.length).toBe(6);
    expect(markup.match(/hidden=""/g)?.length).toBe(6);
    expect(markup).toContain('aria-current="page"');
  });

  it("keeps collapsed group controls labelled", () => {
    const markup = renderSidebar("admin", null, true);
    for (const group of NAVIGATION_GROUPS) expect(markup).toContain(`aria-label="${group.heading}"`);
    expect(markup).toContain('aria-label="خروج"');
  });
});

describe("navigation preferences", () => {
  const storage = (value: string | null) => ({ getItem: () => value });

  it("defaults to closed for absent, invalid, or inaccessible preferences", () => {
    for (const value of [null, "broken", "null", "{}", "42"]) expect(readExpandedGroups(storage(value), "key")).toEqual([]);
    expect(readExpandedGroups({ getItem: () => { throw new Error("unavailable"); } }, "key")).toEqual([]);
  });

  it("retains only known groups in registry order", () => {
    expect(readExpandedGroups(storage('["settings","workspace","unknown","workspace",12]'), "key")).toEqual(["workspace", "settings"]);
  });

  it("isolates preferences by user identifier", () => {
    expect(navigationStorageKey("12")).not.toBe(navigationStorageKey("21"));
    expect(navigationStorageKey("a:b")).not.toBe(navigationStorageKey("a%3Ab"));
  });
});
