// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SettingsPage } from "./pages/SettingsPage";
import { PermissionProvider } from "../../shared/lib/permissions";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("opens a permission explanation without changing grants and restores focus on Escape", async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({
    permissions: [{ code: "listing.edit", label: "ویرایش فایل عرضه", description: "توضیح قابل ویرایش ادمین درباره قیمت پیشنهادی عرضه", group: "فایل‌ها", groupOrder: 20, order: 70 }],
    roles: [{ code: "AGENT", name: "کارشناس", isLocked: false, permissions: [] }],
  })));
  vi.stubGlobal("fetch", fetchMock);
  render(<PermissionProvider role="admin" permissions={["role.manage"]}>
    <SettingsPage page="settings-permissions" role="admin" navigate={() => undefined} csrfToken="" />
  </PermissionProvider>);
  const trigger = await screen.findByRole("button", { name: "راهنمای ویرایش فایل عرضه" });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "راهنمای ویرایش فایل عرضه" });
  expect(within(dialog).getByText(/قیمت پیشنهادی/)).toBeTruthy();
  fireEvent.keyDown(dialog, { key: "Escape" });
  await waitFor(() => expect(document.activeElement).toBe(trigger));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect((screen.getByRole("checkbox", { name: "ویرایش فایل عرضه برای کارشناس" }) as HTMLInputElement).checked).toBe(false);
  expect(fetchMock.mock.calls).toHaveLength(1);
});

it("shows API-provided help for a new permission on a locked role, with a fallback for missing copy", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    permissions: [
      { code: "new.permission", label: "مجوز آزمایشی تازه", description: "متن تازه ادمین <b>بدون اجرای HTML</b>", group: "آزمایشی" },
      { code: "empty.permission", label: "مجوز بدون توضیح", description: "  ", group: "آزمایشی" },
    ],
    roles: [{ code: "ADMIN", name: "مدیر سیستم", isLocked: true, permissions: ["new.permission"] }],
  }))));
  render(<PermissionProvider role="admin" permissions={["role.manage"]}>
    <SettingsPage page="settings-permissions" role="admin" navigate={() => undefined} csrfToken="" />
  </PermissionProvider>);
  fireEvent.click(await screen.findByRole("button", { name: "راهنمای مجوز آزمایشی تازه" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("متن تازه ادمین <b>بدون اجرای HTML</b>")).toBeTruthy();
  expect(dialog.querySelector("b")).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "متوجه شدم" }));
  fireEvent.click(screen.getByRole("button", { name: "راهنمای مجوز بدون توضیح" }));
  expect(within(screen.getByRole("dialog")).getByText(/توضیح این مجوز هنوز ثبت نشده/)).toBeTruthy();
  expect(screen.queryByRole("checkbox")).toBeNull();
});
