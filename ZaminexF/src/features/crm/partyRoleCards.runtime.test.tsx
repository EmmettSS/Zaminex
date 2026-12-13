// @vitest-environment jsdom
import { beforeEach, afterEach, expect, it, vi } from "vitest";
beforeEach(() => { vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });
import {render, cleanup, fireEvent, screen, waitFor, within} from '@testing-library/react';
import { PartyRoleCards } from "./components/PartyRoleCards";
import { CentralTermFieldForm } from "./components/CentralTermFieldForm";
afterEach(cleanup);
const role = { id: 1, code: "seller", display_name: "فروشنده", is_active: true, revision: 7, identifier_editable: false };
it("edits a card in a modal and preserves a protected identifier", async () => {
  const save = vi.fn().mockResolvedValue(true);
  render(<PartyRoleCards roles={[role]} canManage busy={false} error="" onSave={save} onDirty={vi.fn()} />);
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "ویرایش نام نقش فروشنده" }));
  fireEvent.change(screen.getByRole("textbox", { name: "نام فارسی نقش" }), { target: { value: "مالک آزمایشی" } });
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("شناسهٔ فنی نقش"));
  expect((screen.getByRole("textbox", { name: "نام انگلیسی نقش" }) as HTMLInputElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "ذخیره تغییرات نقش" }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(role, { display_name: "مالک آزمایشی" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it("retains failed edits and confirms abandoning local changes", async () => {
  const save = vi.fn().mockResolvedValue(false);
  render(<PartyRoleCards roles={[role]} canManage busy={false} error="خطای آزمایشی" onSave={save} onDirty={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "ویرایش نام نقش فروشنده" }));
  fireEvent.change(screen.getByRole("textbox", { name: "نام فارسی نقش" }), { target: { value: "حفظ شود" } });
  fireEvent.click(screen.getByRole("button", { name: "ذخیره تغییرات نقش" }));
  await waitFor(() => expect(save).toHaveBeenCalled());
  expect((screen.getByRole("textbox", { name: "نام فارسی نقش" }) as HTMLInputElement).value).toBe("حفظ شود");
  fireEvent.click(screen.getByRole("button", { name: "انصراف" }));
  expect(screen.getByRole("dialog", { name: "تغییرهای ذخیره‌نشدهٔ نقش" })).toBeTruthy();
});
it("changes status only after confirmation and hides management actions from viewers", async () => {
  const save = vi.fn().mockResolvedValue(true);
  const { rerender } = render(<PartyRoleCards roles={[role]} canManage busy={false} error="" onSave={save} onDirty={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "غیرفعال‌کردن نقش فروشنده" }));
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "غیرفعال‌کردن نقش", exact: true }));
  await waitFor(() => expect(save).toHaveBeenCalledWith(role, { is_active: false }));
  rerender(<PartyRoleCards roles={[role]} canManage={false} busy={false} error="" onSave={save} onDirty={vi.fn()} />);
  expect(screen.queryByRole("button", { name: /ویرایش نام نقش/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "غیرفعال‌کردن نقش فروشنده" })).toBeNull();
});
it("uses the custom checkbox and preserves field input after save failure in embedded form", async () => {
  const save = vi.fn().mockRejectedValue(new Error("ذخیره نشد"));
  render(<CentralTermFieldForm embedded busy={false} onSave={save} onCancel={vi.fn()} />);
  expect(screen.queryByRole("heading", { name: "تعریف فیلد مرکزی تازه" })).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "عنوان فارسی فیلد" }), { target: { value: "فیلد آزمایشی" } });
  const active = screen.getByRole("checkbox", { name: "قابل انتخاب برای نسخه‌های تازه باشد" });
  expect(active.tagName).toBe("BUTTON");
  fireEvent.click(active);
  fireEvent.click(screen.getByRole("button", { name: "ذخیره تعریف مرکزی" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("ذخیره نشد"));
  expect(save.mock.calls[0][0].is_active).toBe(false);
  expect((screen.getByRole("textbox", { name: "عنوان فارسی فیلد" }) as HTMLInputElement).value).toBe("فیلد آزمایشی");
});
