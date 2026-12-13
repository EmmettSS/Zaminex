import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Sidebar } from "../../features/auth/Sidebar";
import { getRoleNavPages } from "./navPages";
import { NAVIGATION_GROUPS, getNavigationGroups, getSettingsEntries, navigationStorageKey, readExpandedGroups } from "./navigation";
import { buildAppPath, parseAppLocation } from "./appRouting";
import { ALL_PERMISSION_CODES, pageIsAllowed, PermissionProvider } from "./permissions";
import type { Role } from "./types";

const roles: Role[] = ["admin", "range_manager", "consultant", "finance"];

function renderSidebar(role: Role, permissions: string[] | null = ALL_PERMISSION_CODES, collapsed = false) {
  return renderToStaticMarkup(createElement(PermissionProvider, {
    permissions,
    children: createElement(Sidebar, {
      role, page: "crm-inbox", navigate: () => {}, collapsed, setCollapsed: () => {},
      userName: "کاربر آزمون", onLogout: () => {},
    }),
  }));
}

describe("shared navigation registry", () => {
  it("defines stable unique IDs for all role layouts", () => {
    const ids = NAVIGATION_GROUPS.map(group => group.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const role of roles) for (const group of getNavigationGroups(role, ALL_PERMISSION_CODES)) expect(ids).toContain(group.id);
  });

  it("keeps every settings destination inside the navigation groups", () => {
    for (const role of roles) {
      const markup = renderSidebar(role);
      expect(markup).toContain('aria-label="تنظیمات"');
      for (const entry of getSettingsEntries(role, ALL_PERMISSION_CODES)) expect(getRoleNavPages(role, ALL_PERMISSION_CODES).some((item) => item.page === entry.page)).toBe(true);
    }
    const settingsGroup = NAVIGATION_GROUPS.find((group) => group.id === "settings");
    const pages = settingsGroup?.items.map((item) => item.page) || [];
    for (const page of ["crm-deal-types", "manage-districts", "settings-workspace", "guide"] as const) expect(pages).toContain(page);
  });

  it.each(roles)("uses the same destinations for the %s sidebar and command search", (role) => {
    const groups = getNavigationGroups(role, ALL_PERMISSION_CODES);
    const commands = getRoleNavPages(role, ALL_PERMISSION_CODES);
    const sidebarPages = groups.flatMap((group) => group.items.map((item) => item.page));
    expect(commands.slice(0, sidebarPages.length).map((item) => item.page)).toEqual(sidebarPages);
    expect(new Set(commands.map((item) => item.page)).size).toBe(commands.length);
    const markup = renderSidebar(role);
    for (const item of commands) {
      if (item.section === "تنظیمات" || item.section === "پروفایل" || item.section === "صفحات بیشتر") continue;
      expect(markup).toContain(item.label);
    }
  });

  it.each(roles)("round trips every %s navigation destination", (role) => {
    for (const item of getRoleNavPages(role, ALL_PERMISSION_CODES)) {
      const url = new URL(buildAppPath(item.page), "https://example.test");
      expect(parseAppLocation(url.pathname, url.search, "login").page).toBe(item.page);
    }
  });

  it("keeps legacy capabilities reachable", () => {
    const pages = getRoleNavPages("admin", ALL_PERMISSION_CODES).map((item) => item.page);
    expect(pages).not.toContain("create-property-file");
    for (const page of ["tasks-kanban", "tasks-calendar", "create-task", "add-property", "tickets-received", "create-ticket", "consultants", "add-consultant", "activity", "manage-districts", "manage-attributes", "settings-workspace", "settings-permissions", "settings-login-options", "settings-ranges", "crm-settings", "crm-deal-types", "guide", "my-profile-security"]) {
      expect(pages).toContain(page);
    }
  });

  it("keeps one dashboard and the daily tasks in each role workspace", () => {
    for (const role of roles) {
      const groups = getNavigationGroups(role, ALL_PERMISSION_CODES);
      const pages = groups.flatMap(group => group.items.map(item => item.page));
      expect(pages.filter(page => page === (role === "consultant" ? "consultant-dashboard" : "admin-dashboard"))).toHaveLength(role === "finance" ? 0 : 1);
      expect(pages).not.toContain("crm-dashboard");
      expect(groups.find(group => group.id === "workspace")?.items.map(item => item.page)).toContain("my-tasks");
    }
  });

  it("separates customers from supply and retains registration shortcuts", () => {
    const groups = getNavigationGroups("admin", ALL_PERMISSION_CODES);
    expect(groups.find(group => group.id === "cases")?.items.map(item => item.page)).toEqual(["crm-inquiries", "crm-property-cases", "crm-contacts"]);
    expect(groups.find(group => group.id === "supply")?.items.map(item => item.page)).toEqual(["properties", "property-files", "property-files-explore"]);
    const commands = getRoleNavPages("admin", ALL_PERMISSION_CODES);
    expect(commands.find(item => item.page === "add-property")?.section).toBe("صفحات بیشتر");
    expect(commands.find(item => item.page === "crm-inquiry-register")?.section).toBe("صفحات بیشتر");
  });

  it("hides consultant intake and managerial review entries without changing route permissions", () => {
    for (const role of ["admin", "range_manager", "consultant"] as Role[]) {
      const pages = getRoleNavPages(role, ALL_PERMISSION_CODES).map((item) => item.page);
      expect(pages).not.toContain("crm-reviews");
      expect(renderSidebar(role, ALL_PERMISSION_CODES)).not.toContain("صف بررسی");
      if (role === "consultant") {
        expect(pages).toContain("crm-inbox"); // Explicit grant is reachable through search.
        expect(renderSidebar(role, ALL_PERMISSION_CODES)).not.toContain("کارتابل پذیرش");
      } else {
        expect(pages).toContain("crm-inbox");
        expect(pageIsAllowed("crm-reviews", role, ALL_PERMISSION_CODES)).toBe(true);
      }
    }
  });

  it("uses role-specific property and file labels without parallel lists", () => {
    const items = getRoleNavPages("consultant", ALL_PERMISSION_CODES);
    expect(items.find((item) => item.page === "my-properties")?.label).toBe("املاک من");
    expect(items.find((item) => item.page === "my-property-files")?.label).toBe("فایل‌های عرضه من");
    expect(items.some((item) => item.page === "properties")).toBe(false);
    expect(items.some((item) => item.page === "property-files")).toBe(false);
  });

  it("offers the operations pipeline to general and range managers only", () => {
    const operationsPages = (role: Role) =>
      getNavigationGroups(role, ALL_PERMISSION_CODES).flatMap(group => group.items.map(item => item.page));
    // Both management roles use the authorized managerial overview.
    for (const role of ["admin", "range_manager"] as Role[]) {
      expect(getRoleNavPages(role, ALL_PERMISSION_CODES).map((item) => item.page)).toContain("crm-pipelines");
      expect(operationsPages(role)).toContain("crm-pipelines");
      expect(renderSidebar(role, ["pipeline.view"])).toContain("نمای مراحل کار");
    }
    // Consultant and finance use their own operational pages.
    for (const role of ["consultant", "finance"] as Role[]) {
      expect(getRoleNavPages(role, []).map((item) => item.page)).not.toContain("crm-pipelines");
      expect(operationsPages(role)).not.toContain("crm-pipelines");
      expect(renderSidebar(role, ["pipeline.view"])).not.toContain("نمای مراحل کار");
    }
    for (const page of ["crm-introductions", "crm-viewings", "my-followups", "tickets-received"]) {
      expect(operationsPages("consultant")).toContain(page);
    }
    expect(renderSidebar("admin")).toContain("نمای مراحل کار");
  });

  it("opens the operations pipeline address according to its explicit grant", () => {
    const page = parseAppLocation("/app/crm/pipelines/", "", "login").page;
    expect(page).toBe("crm-pipelines");
    expect(buildAppPath("crm-pipelines")).toBe("/app/crm/pipelines/");
    for (const role of ["admin", "range_manager"] as Role[]) {
      expect(pageIsAllowed(page, role)).toBe(false);
      expect(pageIsAllowed(page, role, [])).toBe(false);
      expect(pageIsAllowed(page, role, ALL_PERMISSION_CODES)).toBe(true);
    }
    // Permissions do not widen this managerial surface to other roles.
    for (const role of ["consultant", "finance"] as Role[]) {
      expect(pageIsAllowed(page, role)).toBe(false);
      expect(pageIsAllowed(page, role, ["pipeline.view"])).toBe(true);
      expect(pageIsAllowed(page, role, ALL_PERMISSION_CODES)).toBe(true);
    }
  });

  it("keeps registration out of the sidebar and once in search", () => {
    for (const role of ["admin", "range_manager", "consultant"] as Role[]) {
      const pages = getNavigationGroups(role, ALL_PERMISSION_CODES).flatMap(group => group.items.map(item => item.page));
      expect(pages).not.toContain("add-property");
      expect(getRoleNavPages(role, ALL_PERMISSION_CODES).filter(item => item.page === "add-property")).toHaveLength(1);
      expect(getRoleNavPages(role, ALL_PERMISSION_CODES).map(item => item.page)).not.toContain("crm-property-register");
    }
  });

  it("keeps only staff entries in the admin access group", () => {
    const people = getNavigationGroups("admin", ALL_PERMISSION_CODES).find((group) => group.id === "people");
    expect(people?.items.map((item) => item.page)).toEqual(["consultants"]);
    expect(people?.items.map((item) => item.label)).toEqual(["کارکنان"]);
    // The same records stay reachable for the admin as tabs of the settings surface.
    const settingsTabs = getSettingsEntries("admin", ALL_PERMISSION_CODES).map((entry) => entry.page);
    expect(settingsTabs).toContain("settings-permissions");
    expect(settingsTabs).toContain("settings-ranges");
    // Range managers keep their own access entry.
    expect(getRoleNavPages("range_manager", ALL_PERMISSION_CODES).map((item) => item.page)).toContain("settings-ranges");
  });

  it("titles the admin base-data group for what it holds", () => {
    const adminSettings = getNavigationGroups("admin", ALL_PERMISSION_CODES).find((group) => group.id === "settings");
    expect(adminSettings?.heading).toBe("اطلاعات پایه");
    expect(adminSettings?.items.map((item) => item.label)).toEqual(["مدیریت مناطق", "کانال‌های انتشار و ورودی", "مدیریت کاربری و نوع ملک", "ویژگی‌ها", "تنظیمات معاملات", "تنظیمات قراردادها"]);
    expect(adminSettings?.items.map((item) => item.page)).toEqual(["manage-districts", "manage-channels", "manage-property-types", "manage-attributes", "crm-deal-types", "settings-contract-templates"]);
    const markup = renderSidebar("admin");
    expect(markup).toContain(">اطلاعات پایه<");
    expect(markup).toContain("مدیریت مناطق");
    expect(markup).not.toContain("اطلاعات پایه و ویژگی‌ها");
    for (const label of ["تنظیمات فضای کاری", "راهنمای ساختار", "گزینه‌های ورود", "تنظیمات جریان"]) {
      expect(markup).not.toContain(`>${label}<`);
    }
    // Range managers use the footer and page search for settings.
    const rangeSettings = getNavigationGroups("range_manager", ALL_PERMISSION_CODES).find((group) => group.id === "settings");
    expect(rangeSettings).toBeUndefined();
    expect(getSettingsEntries("range_manager", ALL_PERMISSION_CODES).map(item => item.page)).toContain("settings-workspace");
    expect(renderSidebar("range_manager")).toContain('aria-label="تنظیمات"');
  });

  it("leaves the settings group out of the consultant panel", () => {
    expect(getNavigationGroups("consultant", ALL_PERMISSION_CODES).some((group) => group.id === "settings")).toBe(false);
    const markup = renderSidebar("consultant");
    expect(markup).not.toContain("تنظیمات و راهنما");
    expect(markup).not.toContain("aria-label=\"تنظیمات و راهنما\"");
    for (const label of ["تنظیمات فضای کاری", "راهنمای ساختار", "مدیریت مناطق", "ویژگی‌ها"]) {
      expect(markup).not.toContain(`>${label}<`);
    }
    // The footer settings button stays as the consultant's single settings entry point.
    expect(markup).toContain('aria-label="تنظیمات"');
  });

  it("keeps management intake together and support independent", () => {
    expect(getNavigationGroups("range_manager", ALL_PERMISSION_CODES).find(group => group.id === "oversight")?.items.map(item => item.page)).toEqual(["crm-inbox", "crm-pipelines"]);
    expect(getNavigationGroups("admin", ALL_PERMISSION_CODES).find(group => group.id === "workspace")?.items.map(item => item.page)).toEqual(["crm-inbox", "my-tasks", "activity"]);
    for (const role of ["admin", "range_manager", "consultant"] as Role[]) {
      expect(getNavigationGroups(role, ALL_PERMISSION_CODES).find(group => group.id === "support")?.items.map(item => item.page)).toEqual(["tickets-received"]);
      expect(getNavigationGroups(role, ALL_PERMISSION_CODES).flatMap(group => group.items).some(item => item.auxiliary)).toBe(role === "admin"); // Base-data attributes remain a destination.
    }
  });

  it("filters destinations by the same permissions as direct routes", () => {
    const permissions = ["scope.view", "case.view"];
    const items = getRoleNavPages("range_manager", permissions);
    expect(items.some((item) => item.page === "crm-finance")).toBe(false);
    expect(items.some((item) => item.page === "crm-settings")).toBe(false);
    for (const item of items) expect(pageIsAllowed(item.page, "range_manager", permissions)).toBe(true);
  });

  it("offers finance only the contract and finance surfaces", () => {
    const pages = getRoleNavPages("finance", ["finance.view", "contract.view", "profile.edit"]).map((item) => item.page);
    expect(pages).toContain("crm-finance");
    expect(pages).toContain("crm-reports");
    expect(pages).toContain("crm-contracts");
    expect(pages).not.toContain("my-tasks");
    for (const page of ["crm-contacts", "crm-deals", "crm-inbox", "consultants", "properties", "crm-property-cases"]) expect(pages).not.toContain(page);
  });

  it("starts daily work open and other groups closed", () => {
    const markup = renderSidebar("admin");
    const groupCount = getNavigationGroups("admin", ALL_PERMISSION_CODES).length;
    expect(markup.match(/aria-expanded="false"/g)?.length).toBe(groupCount - 1);
    expect(markup.match(/hidden=""/g)?.length).toBe(groupCount - 1);
    expect(markup).toContain('aria-current="page"');
  });

  it("keeps collapsed group controls labelled", () => {
    const markup = renderSidebar("admin", ALL_PERMISSION_CODES, true);
    for (const group of getNavigationGroups("admin", ALL_PERMISSION_CODES)) expect(markup).toContain(`aria-label="${group.heading}"`);
    expect(markup).toContain('aria-label="خروج"');
  });
});

describe("navigation preferences", () => {
  const storage = (value: string | null) => ({ getItem: () => value });

  it("defaults to daily work for absent, invalid, or inaccessible preferences", () => {
    for (const value of [null, "broken", "null", "{}", "42"]) expect(readExpandedGroups(storage(value), "key")).toEqual(["workspace"]);
    expect(readExpandedGroups({ getItem: () => { throw new Error("unavailable"); } }, "key")).toEqual(["workspace"]);
  });

  it("retains only known groups in registry order", () => {
    expect(readExpandedGroups(storage('["operations","workspace","settings","unknown","workspace",12]'), "key")).toEqual(["workspace", "operations", "settings"]);
  });

  it("isolates preferences by user identifier", () => {
    expect(navigationStorageKey("12")).not.toBe(navigationStorageKey("21"));
    expect(navigationStorageKey("a:b")).not.toBe(navigationStorageKey("a%3Ab"));
  });
});

it("keeps contract templates unavailable without an explicit delegated permission",()=>{
  expect(getSettingsEntries("admin", ALL_PERMISSION_CODES).some(entry=>entry.page==="settings-contract-templates")).toBe(false);
  for(const role of ["range_manager","consultant","finance"] as Role[]){
    expect(getSettingsEntries(role, []).some(entry=>entry.page==="settings-contract-templates")).toBe(false);
    expect(pageIsAllowed("settings-contract-templates",role,ALL_PERMISSION_CODES)).toBe(true);
    expect(getSettingsEntries(role,ALL_PERMISSION_CODES).some(entry=>entry.page==="settings-contract-templates")).toBe(true);
  }
});
