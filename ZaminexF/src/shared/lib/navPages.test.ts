import { describe, expect, it } from "vitest";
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
