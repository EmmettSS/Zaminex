// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import {render, cleanup, fireEvent, screen} from '@testing-library/react';
import { RuleConflictGroups } from "./components/RuleConflictGroups";

afterEach(cleanup);

it("keeps existing technical group identifiers behind Persian labels", () => {
  const change = vi.fn();
  render(<RuleConflictGroups value={["property_transfer", "legacy_group"]} initialValue={["property_transfer", "legacy_group"]} bases={[]} revisions={[]} currentBaseId={1} disabled={false} onChange={change} />);
  expect(screen.queryByText(/property_transfer|legacy_group/)).toBeNull();
  expect(screen.getByRole("checkbox", { name: "انتقال مالکیت" }).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(screen.getByRole("checkbox", { name: "انتقال مالکیت" }));
  expect(change).toHaveBeenCalledWith(["legacy_group"]);
});

it("adds a Persian category locally and rejects comma-separated code entry", () => {
  const change = vi.fn();
  function Harness() {
    const [groups, setGroups] = useState<string[]>([]);
    return <RuleConflictGroups value={groups} initialValue={[]} bases={[]} revisions={[]} currentBaseId={1} disabled={false} onChange={value => { change(value); setGroups(value); }} />;
  }
  render(<Harness />);
  fireEvent.click(screen.getByText("تنظیمات پیشرفته: ساخت دستهٔ جدید"));
  fireEvent.change(screen.getByRole("textbox", { name: "نام فارسی دستهٔ جدید" }), { target: { value: "sale,lease" } });
  fireEvent.click(screen.getByRole("button", { name: "افزودن دسته به فرم" }));
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(change).not.toHaveBeenCalled();
  fireEvent.change(screen.getByRole("textbox", { name: "نام فارسی دستهٔ جدید" }), { target: { value: "فروش و پیش‌فروش" } });
  fireEvent.click(screen.getByRole("button", { name: "افزودن دسته به فرم" }));
  expect(change).toHaveBeenLastCalledWith(["فروش و پیش‌فروش"]);
  expect(screen.getByRole("checkbox", { name: "فروش و پیش‌فروش" }).getAttribute("aria-checked")).toBe("true");
});

it("retains readable locked categories without creation actions in view mode", () => {
  const change = vi.fn();
  render(<RuleConflictGroups value={["property_transfer"]} initialValue={["property_transfer"]} bases={[]} revisions={[]} currentBaseId={1} disabled onChange={change} />);
  expect((screen.getByRole("checkbox", { name: "انتقال مالکیت" }) as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: "انتقال مالکیت" }));
  expect(change).not.toHaveBeenCalled();
});
