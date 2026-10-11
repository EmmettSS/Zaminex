import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getTaskStatusPresentation, TaskStatusIcon } from "./StatusBadge";

const renderIcon = (status: string) =>
  renderToStaticMarkup(createElement(TaskStatusIcon, { status }));

describe("task status presentation", () => {
  it("uses a hollow-circle marker for pending tasks", () => {
    expect(getTaskStatusPresentation("PENDING")).toMatchObject({
      status: "PENDING",
      variant: "muted",
      icon: "pending",
    });
    expect(renderIcon("PENDING")).toContain("text-slate-500");
    expect(renderIcon("PENDING")).toContain("<circle");
  });

  it("uses a yellow icon for in-progress tasks", () => {
    expect(getTaskStatusPresentation("In Progress")).toMatchObject({
      status: "IN_PROGRESS",
      variant: "warning",
      icon: "inProgress",
    });
    expect(renderIcon("IN_PROGRESS")).toContain("text-amber-500");
  });

  it("uses a red treatment for cancelled tasks", () => {
    expect(getTaskStatusPresentation("cancelled")).toMatchObject({
      status: "CANCELLED",
      variant: "danger",
      icon: "cancelled",
    });
    expect(renderIcon("CANCELLED")).toContain("text-red-600");
  });
});
