// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { TaskCreator } from "./TaskCreator";
afterEach(cleanup);
it("shows the server-provided creator and Persian manager role", () => {
  render(<TaskCreator task={{ creator: "سجاد", createdByRole: "ADMIN" }} />);
  expect(screen.getByText("ایجادکننده: سجاد — مدیر سیستم")).toBeTruthy();
});
it("does not guess who created a legacy task", () => {
  render(<TaskCreator task={{ createdByRole: "ADMIN" }} />);
  expect(screen.getByText("ایجادکننده: ثبت نشده")).toBeTruthy();
  expect(screen.queryByText(/مدیر کل/)).toBeNull();
});
it("does not expose an unknown English role", () => {
  render(<TaskCreator task={{ creator: "علی", createdByRole: "UNKNOWN" }} />);
  expect(screen.getByText("ایجادکننده: علی")).toBeTruthy();
});
