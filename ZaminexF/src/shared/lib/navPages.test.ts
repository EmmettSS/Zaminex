import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Sidebar } from "../../features/auth/Sidebar";
import { getRoleNavPages } from "./navPages";
import { buildAppPath } from "./appRouting";
import { pageIsAllowed, PermissionProvider } from "./permissions";

describe("task view navigation", () => {
  it("offers consultants both the task list and the kanban board", () => {
    const pages = getRoleNavPages("consultant").map((item) => item.page);
    expect(pages).toContain("my-tasks");
    expect(pages).toContain("tasks-kanban");
  });

  it("lists the consultant task list before the kanban board", () => {
    const pages = getRoleNavPages("consultant")
      .filter((item) => item.section === "وظایف")
      .map((item) => item.page);
    expect(pages).toEqual(["my-tasks", "tasks-kanban"]);
  });

  it("keeps the all-task kanban available to admins", () => {
    expect(getRoleNavPages("admin").map((item) => item.page)).toContain("tasks-kanban");
  });
});

describe("propertyFile group navigation", () => {
  it.each([
    ["admin", ["property-files", "property-files-explore", "create-property-file"], ["همه فایل‌ها", "اکسپلور فایل‌ها", "ساخت فایل"]],
    ["consultant", ["my-property-files", "property-files-explore", "create-property-file"], ["فایل‌های من", "اکسپلور فایل‌ها", "افزودن"]],
  ] as const)("offers %s exactly three propertyFile children in order", (role, pages, labels) => {
    const items = getRoleNavPages(role).filter((item) => item.section === "فایل‌ها");
    expect(items.map((item) => item.page)).toEqual(pages);
    expect(items.map((item) => item.label)).toEqual(labels);
    const html = renderToStaticMarkup(createElement(Sidebar, {
      role,
      page: "property-files-explore",
      navigate: () => {},
      collapsed: false,
      setCollapsed: () => {},
      userName: "کاربر تست",
      onLogout: () => {},
    }));
    expect(html).toContain(">فایل‌ها</span>");
    for (const label of labels) expect(html).toContain(`>${label}</button>`);
    expect(html).toMatch(/text-white bg-white\/10[^>]*>اکسپلور فایل‌ها<\/button>/);
  });

  it("does not duplicate propertyFile pages in either role's command navigation", () => {
    for (const role of ["admin", "consultant"] as const) {
      const pages = getRoleNavPages(role).map((item) => item.page);
      expect(new Set(pages).size).toBe(pages.length);
    }
  });
});


const renderRoleSidebar = (
  role: "admin" | "range_manager" | "consultant" | "finance",
  permissions: string[] | null,
) => renderToStaticMarkup(
  createElement(PermissionProvider, {
    permissions,
    children: createElement(Sidebar, {
      role,
      page: "crm-settings",
      navigate: () => {},
      collapsed: false,
      setCollapsed: () => {},
      userName: "کاربر تست",
      onLogout: () => {},
    }),
  }),
);

describe("CRM sidebar navigation", () => {
  it("shows the CRM entry and the role-appropriate destinations", () => {
    const adminMarkup = renderRoleSidebar("admin", []);
    expect(adminMarkup).toContain("ماژول CRM");
    expect(adminMarkup).toContain("نمای کلی عملیات");
    expect(adminMarkup).toContain("تنظیمات CRM");
    for (const item of getRoleNavPages("admin", []).filter((entry) => entry.page.startsWith("crm-"))) {
      expect(adminMarkup).toContain(item.label);
    }

    const consultantPermissions = [
      "contact.view", "case.view", "inquiry.view", "pipeline.view", "deal.manage",
      "introduction.manage", "viewing.manage",
    ];
    const consultantMarkup = renderRoleSidebar("consultant", consultantPermissions);
    expect(consultantMarkup).toContain("ماژول CRM");
    expect(consultantMarkup).toContain("کارتابل پذیرش");
    expect(consultantMarkup).not.toContain("تنظیمات CRM");
    for (const item of getRoleNavPages("consultant", consultantPermissions).filter((entry) => entry.page.startsWith("crm-"))) {
      expect(consultantMarkup).toContain(item.label);
    }
  });

  it("filters restricted CRM destinations using granted permissions", () => {
    const markup = renderRoleSidebar("range_manager", ["scope.manage", "case.view"]);
    expect(markup).not.toContain("تنظیمات CRM");
    expect(markup).toContain("پرونده‌های ثبت ملک");
    expect(markup).not.toContain("کمیسیون و وجوه");
  });

  it("exposes every operational CRM section to an agent with the seeded role permissions", () => {
    const agentPermissions = [
      "contact.view", "contact.manage", "case.view", "case.create", "case.appraise",
      "inquiry.view", "inquiry.manage", "introduction.manage", "viewing.manage",
      "deal.manage", "pipeline.view",
    ];
    const expectedPages = [
      "crm-inbox", "crm-property-register", "crm-property-cases", "crm-inquiries",
      "crm-contacts", "crm-pipelines", "crm-explore", "crm-deals",
    ];
    const pages = getRoleNavPages("consultant", agentPermissions).map((item) => item.page);
    for (const page of expectedPages) {
      expect(pages, `${page} must be visible in the agent CRM menu`).toContain(page);
    }

    const markup = renderRoleSidebar("consultant", agentPermissions);
    for (const page of expectedPages) {
      const item = getRoleNavPages("consultant", agentPermissions).find((entry) => entry.page === page);
      expect(markup).toContain(item?.label);
    }
    expect(markup).not.toContain("تنظیمات CRM");
  });

  it("keeps administrator CRM routes reachable and maps them to canonical app URLs", () => {
    const pages = getRoleNavPages("admin", []).map((item) => item.page);
    const expected = [
      "crm-dashboard", "crm-inbox", "crm-property-register", "crm-property-cases",
      "crm-inquiries", "crm-contacts", "crm-pipelines", "crm-explore", "crm-deals",
      "crm-contracts", "crm-finance", "crm-scopes", "crm-deal-types", "crm-reports",
      "crm-settings",
    ];
    for (const page of expected) expect(pages).toContain(page);
    expect(buildAppPath("crm-property-cases")).toBe("/app/crm/property-cases/");
    expect(buildAppPath("crm-contacts")).toBe("/app/crm/contacts/");
    expect(buildAppPath("crm-settings")).toBe("/app/crm/settings/");
  });

  it("guards direct CRM dashboard, inbox, explore, deals, and report routes by permission", () => {
    expect(pageIsAllowed("crm-dashboard", "range_manager", [])).toBe(false);
    expect(pageIsAllowed("crm-dashboard", "range_manager", ["analytics.view"])).toBe(true);
    expect(pageIsAllowed("crm-inbox", "consultant", [])).toBe(false);
    expect(pageIsAllowed("crm-inbox", "consultant", ["inquiry.view"])).toBe(true);
    expect(pageIsAllowed("crm-explore", "consultant", [])).toBe(false);
    expect(pageIsAllowed("crm-explore", "consultant", ["pipeline.view"])).toBe(true);
    expect(pageIsAllowed("crm-deals", "consultant", ["pipeline.view"])).toBe(true);
    expect(pageIsAllowed("crm-reports", "finance", [])).toBe(false);
    expect(pageIsAllowed("crm-reports", "finance", ["finance.view"])).toBe(true);
  });
});
