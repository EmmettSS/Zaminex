import { describe, expect, it } from "vitest";
import { getNavigationGroups } from "./navigation";
import { getRoleNavPages } from "./navPages";
import { ALL_PERMISSION_CODES, pageIsAllowed } from "./permissions";
import type { Role } from "./types";

const headings = {
  consultant: ["فضای کار", "مشتریان و پرونده‌ها", "املاک و عرضه", "پیگیری معاملات", "قرارداد و مالی", "ارتباطات"],
  range_manager: ["فضای کار", "نظارت رنج", "مشتریان و پرونده‌ها", "املاک و عرضه", "پیگیری معاملات", "قرارداد و عملکرد", "تیم رنج", "ارتباطات"],
  admin: ["مدیریت و نظارت", "کارهای روزانه", "مشتریان و پرونده‌ها", "املاک و عرضه", "معاملات و مالی", "کارکنان", "اطلاعات پایه", "ارتباطات"],
};

describe("approved role navigation", () => {
  it.each(["consultant", "range_manager", "admin"] as const)("uses the approved %s layout", role => {
    const groups = getNavigationGroups(role, ALL_PERMISSION_CODES);
    expect(groups.map(group => group.heading)).toEqual(headings[role]);
    const pages = groups.flatMap(group => group.items.map(item => item.page));
    expect(new Set(pages).size).toBe(pages.length);
    expect(pages).not.toContain("crm-reviews");
    for (const shortcut of ["add-property", "crm-inquiry-register", "create-task", "tasks-kanban", "tasks-calendar", "create-ticket", "add-consultant", "create-followup"]) expect(pages).not.toContain(shortcut);
    expect(groups.flatMap(group => group.items).find(item => item.page === "property-files-explore")?.label).toBe("همه فایل‌های عرضه");
    expect(pages.includes("crm-inbox")).toBe(role !== "consultant");
  });

  it.each(["consultant", "range_manager", "admin", "general_manager", "internal_manager"] as const)("keeps shared customer and supply destinations in consistent groups for %s", role => {
    const groups = getNavigationGroups(role, ALL_PERMISSION_CODES);
    expect(groups.find(group => group.id === "cases")?.items.map(item => item.page)).toEqual(["crm-inquiries", "crm-property-cases", "crm-contacts"]);
    expect(groups.find(group => group.id === "supply")?.items.map(item => item.page)).toEqual(role === "consultant"
      ? ["my-properties", "my-property-files", "property-files-explore"]
      : ["properties", "property-files", "property-files-explore"]);
  });

  it("keeps the exact managerial overview and consultant daily flow", () => {
    expect(getNavigationGroups("admin", ALL_PERMISSION_CODES)[0].items.map(item => item.page)).toEqual(["admin-dashboard", "document-search", "crm-reports", "crm-pipelines"]);
    expect(getNavigationGroups("consultant", ALL_PERMISSION_CODES).find(group => group.id === "operations")?.items.map(item => item.page)).toEqual(["crm-introductions", "crm-viewings", "my-followups", "crm-deals"]);
  });

  it.each(["consultant", "range_manager", "admin", "finance"] as Role[])("preserves authorized shortcuts and settings in %s search", role => {
    const commands = getRoleNavPages(role, ALL_PERMISSION_CODES);
    expect(new Set(commands.map(item => item.page)).size).toBe(commands.length);
    for (const item of commands) expect(pageIsAllowed(item.page, role, ALL_PERMISSION_CODES)).toBe(true);
    if (role !== "finance") {
      for (const page of ["add-property", "crm-inquiry-register", "create-ticket", "create-task", "tasks-kanban", "tasks-calendar", "create-followup"]) expect(commands.map(item => item.page)).toContain(page);
    }
  });
});
