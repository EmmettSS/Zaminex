import { describe, expect, it } from "vitest";
import { getTaskStatusPresentation } from "./StatusBadge";

describe("task status presentation", () => {
  it("uses a hollow-circle marker for pending tasks", () => {
    expect(getTaskStatusPresentation("PENDING")).toMatchObject({
      status: "PENDING",
      variant: "muted",
      icon: "pending",
    });
  });

  it("uses a yellow-icon treatment for in-progress tasks", () => {
    expect(getTaskStatusPresentation("In Progress")).toMatchObject({
      status: "IN_PROGRESS",
      variant: "warning",
      icon: "inProgress",
    });
  });

  it("uses a red treatment for cancelled tasks", () => {
    expect(getTaskStatusPresentation("cancelled")).toMatchObject({
      status: "CANCELLED",
      variant: "danger",
      icon: "cancelled",
    });
  });
});
