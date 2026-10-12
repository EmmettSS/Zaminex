import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Sidebar } from "../../features/auth/Sidebar";
import { getRoleNavPages } from "./navPages";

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

describe("listing group navigation", () => {
  it.each([
    ["admin", ["listings", "listings-explore", "create-listing"], ["همه آگهی‌ها", "اکسپلور آگهی‌ها", "ساخت آگهی"]],
    ["consultant", ["my-listings", "listings-explore", "create-listing"], ["آگهی‌های من", "اکسپلور آگهی‌ها", "افزودن"]],
  ] as const)("offers %s exactly three listing children in order", (role, pages, labels) => {
    const items = getRoleNavPages(role).filter((item) => item.section === "آگهی‌ها");
    expect(items.map((item) => item.page)).toEqual(pages);
    expect(items.map((item) => item.label)).toEqual(labels);
    const html = renderToStaticMarkup(createElement(Sidebar, {
      role,
      page: "listings-explore",
      navigate: () => {},
      collapsed: false,
      setCollapsed: () => {},
      userName: "کاربر تست",
      onLogout: () => {},
    }));
    expect(html).toContain(">آگهی‌ها</span>");
    for (const label of labels) expect(html).toContain(`>${label}</button>`);
    expect(html).toMatch(/text-white bg-white\/10[^>]*>اکسپلور آگهی‌ها<\/button>/);
  });

  it("does not duplicate listing pages in either role's command navigation", () => {
    for (const role of ["admin", "consultant"] as const) {
      const pages = getRoleNavPages(role).map((item) => item.page);
      expect(new Set(pages).size).toBe(pages.length);
    }
  });
});
