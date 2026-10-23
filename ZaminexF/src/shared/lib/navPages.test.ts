import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Sidebar } from "../../features/auth/Sidebar";
import { getRoleNavPages } from "./navPages";
import { NAVIGATION_GROUPS, getNavigationGroups, getSettingsEntries, navigationStorageKey, readExpandedGroups } from "./navigation";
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
  it("defines the restored ordered groups", () => {
    expect(NAVIGATION_GROUPS.map((group) => group.heading)).toEqual([
      "فضای کار", "وظایف", "پرونده‌ها", "تیکت‌ها", "پیگیری‌ها", "قرارداد و مالی", "کارشناسان", "اطلاعات پایه",
    ]);
  });

  it("keeps settings out of the groups and under the sidebar footer", () => {
    expect(NAVIGATION_GROUPS.some((group) => group.heading === "تنظیمات و راهنما")).toBe(false);
    expect(NAVIGATION_GROUPS.some((group) => group.heading === "مدیریت کاربران و دسترسی")).toBe(false);
    expect(NAVIGATION_GROUPS.some((group) => group.heading === "پیگیری عملیات")).toBe(false);
    for (const role of roles) {
      const markup = renderSidebar(role);
      expect(markup).toContain('aria-label="تنظیمات"');
      for (const entry of getSettingsEntries(role)) expect(getRoleNavPages(role).some((item) => item.page === entry.page)).toBe(true);
    }
  });

  it.each(roles)("uses the same destinations for the %s sidebar and command search", (role) => {
    const groups = getNavigationGroups(role);
    const commands = getRoleNavPages(role);
    const sidebarPages = groups.flatMap((group) => group.items.map((item) => item.page));
    expect(commands.slice(0, sidebarPages.length).map((item) => item.page)).toEqual(sidebarPages);
    expect(new Set(commands.map((item) => item.page)).size).toBe(commands.length);
    const markup = renderSidebar(role);
    for (const item of commands) {
      if (item.section === "تنظیمات" || item.section === "پروفایل") continue;
      expect(markup).toContain(item.label);
    }
  });

  it.each(roles)("round trips every %s navigation destination", (role) => {
    for (const item of getRoleNavPages(role)) {
      const url = new URL(buildAppPath(item.page), "https://example.test");
      expect(parseAppLocation(url.pathname, url.search, "login").page).toBe(item.page);
    }
  });

  it("keeps legacy capabilities reachable", () => {
    const pages = getRoleNavPages("admin").map((item) => item.page);
    for (const page of ["tasks-kanban", "tasks-calendar", "create-task", "add-property", "create-property-file", "tickets-all", "tickets-sent", "tickets-received", "create-ticket", "consultants", "add-consultant", "activity", "manage-districts", "manage-attributes", "settings-workspace", "settings-permissions", "settings-login-options", "settings-ranges", "crm-settings", "crm-deal-types", "guide", "my-profile-security"]) {
      expect(pages).toContain(page);
    }
  });

  it("keeps one dashboard destination and restores the task section", () => {
    const adminGroups = getNavigationGroups("admin");
    const pages = getRoleNavPages("admin").map((item) => item.page);
    expect(pages.filter((page) => page === "admin-dashboard")).toHaveLength(1);
    expect(pages).not.toContain("crm-dashboard");
    expect(adminGroups.find((group) => group.heading === "فضای کار")?.items.map((item) => item.page)).not.toContain("my-tasks");
    expect(adminGroups.find((group) => group.heading === "وظایف")?.items.map((item) => item.page)).toEqual([
      "my-tasks", "tasks-kanban", "tasks-calendar", "create-task",
    ]);
    expect(getRoleNavPages("consultant").map((item) => item.page)).toContain("consultant-dashboard");
  });

  it("merges the file explorer into a single tab named for the offering files", () => {
    const cases = getNavigationGroups("admin").find((group) => group.heading === "پرونده‌ها");
    expect(cases?.items.find((item) => item.page === "property-files")?.label).toBe("فایل‌ها");
    expect(cases?.items.find((item) => item.page === "property-files-explore")?.label).toBe("اکسپلور فایل‌های عرضه");
    expect(cases?.items.some((item) => item.page === "crm-explore")).toBe(false);
    expect(cases?.items.some((item) => item.page === "crm-property-register")).toBe(false);
    expect(cases?.items.some((item) => item.label === "ثبت ملک")).toBe(false);
    expect(cases?.items.some((item) => item.label === "افزودن ملک")).toBe(false);
    expect(cases?.items.find((item) => item.page === "add-property")?.label).toBe("ثبت پرونده");
  });

  it("uses role-specific property and file labels without parallel lists", () => {
    const items = getRoleNavPages("consultant");
    expect(items.find((item) => item.page === "my-properties")?.label).toBe("املاک من");
    expect(items.find((item) => item.page === "my-property-files")?.label).toBe("فایل‌های من");
    expect(items.some((item) => item.page === "properties")).toBe(false);
    expect(items.some((item) => item.page === "property-files")).toBe(false);
  });

  it("filters destinations by the same permissions as direct routes", () => {
    const permissions = ["scope.manage", "case.view"];
    const items = getRoleNavPages("range_manager", permissions);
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
    const groupCount = getNavigationGroups("admin").length;
    expect(markup.match(/aria-expanded="false"/g)?.length).toBe(groupCount);
    expect(markup.match(/hidden=""/g)?.length).toBe(groupCount);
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
    expect(readExpandedGroups(storage('["tasks","workspace","settings","unknown","workspace",12]'), "key")).toEqual(["workspace", "tasks"]);
  });

  it("isolates preferences by user identifier", () => {
    expect(navigationStorageKey("12")).not.toBe(navigationStorageKey("21"));
    expect(navigationStorageKey("a:b")).not.toBe(navigationStorageKey("a%3Ab"));
  });
});
