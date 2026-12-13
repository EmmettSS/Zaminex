// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent,  screen, within } from "@testing-library/react";
import { DealVersionBuilder } from "./components/DealVersionBuilder";
import { DealTypes } from "./pages/DealTypesPage";
import { emptyBehavior } from "./lib/dealBehavior";
import type { BuilderVersion, CentralField } from "./lib/dealFormBuilder";

const catalog: CentralField[] = [
  { id: 1, key: "amount", label: "مبلغ آزمایشی", type: "integer", usage: "both", is_active: true },
  { id: 2, key: "delivery", label: "تحویل آزمایشی", type: "date", usage: "final", is_active: true },
];
const version: BuilderVersion = { id: 10, deal_type: 1, deal_type_name: "فروش آزمایشی", version_number: 1, status: "DRAFT", updated_at:"t1", behavior_revision: 7, behavior_snapshot: emptyBehavior(), required_roles: [], terms_schema: { fields: [{ ...catalog[0], definition_id: 1, required: true }, { ...catalog[1], definition_id: 2, required: false }] } };
const usage={id:10,updated_at:"t1",has_been_used:false,can_edit_in_place:true,usage_counts:{property_files:0,history:0,inquiry_preferences:0,deals:0,contracts:0}};
function tab(name: string) { fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0, ctrlKey: false }); }
function builder(onSave = vi.fn().mockResolvedValue(undefined)) {
  render(<DealVersionBuilder version={version} usage={usage} catalog={catalog} canManage busy={false} onSave={onSave} onDirty={() => {}} />);
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("opens a compact field list and keeps independent preview samples across tabs", () => {
  builder();
  expect(screen.getByRole("tab", { name: "فرم معامله" }).getAttribute("aria-selected")).toBe("true");
  tab("پیش‌نمایش فرم");
  expect(screen.queryByRole("table")).toBeNull();
  const listing = screen.getByRole("region", { name: "پیش‌نمایش شرایط پیشنهادی فایل عرضه" });
  fireEvent.change(within(listing).getByRole("spinbutton", { name: /مبلغ آزمایشی/ }), { target: { value: "100" } });
  fireEvent.click(screen.getByRole("button", { name: "شرایط نهایی" }));
  expect(screen.queryByRole("region", { name: "پیش‌نمایش شرایط پیشنهادی فایل عرضه" })).toBeNull();
  const final = screen.getByRole("region", { name: "پیش‌نمایش شرایط نهایی معامله" });
  expect((within(final).getByRole("spinbutton", { name: /مبلغ آزمایشی/ }) as HTMLInputElement).value).toBe("");
  fireEvent.change(within(final).getByRole("spinbutton", { name: /مبلغ آزمایشی/ }), { target: { value: "200" } });
  tab("فرم معامله");
  expect(screen.getByRole("button", { name: "تنظیم مبلغ آزمایشی" })).toBeTruthy();
  tab("پیش‌نمایش فرم");
  expect((screen.getByRole("spinbutton", { name: /مبلغ آزمایشی/ }) as HTMLInputElement).value).toBe("200");
  fireEvent.click(screen.getByRole("button", { name: "شرایط عرضه" }));
  expect((screen.getByRole("spinbutton", { name: /مبلغ آزمایشی/ }) as HTMLInputElement).value).toBe("100");
});

it("retains field edits and failed saves while changing workspace sections", async () => {
  builder(vi.fn().mockRejectedValue(new Error("خطای آزمایشی ذخیره")));
  tab("فرم معامله");
  fireEvent.click(screen.getByRole("button", { name: "ویرایش فرم" }));
  fireEvent.change(screen.getByRole("textbox", { name: "راهنمای مبلغ آزمایشی" }), { target: { value: "حفظ شود" } });
  tab("قواعد و طرفین");
  fireEvent.click(screen.getByRole("button", { name: "ذخیره تغییرات" }));
  expect((await screen.findByRole("alert")).textContent).toContain("خطای آزمایشی ذخیره");
  tab("فرم معامله");
  expect((screen.getByRole("textbox", { name: "راهنمای مبلغ آزمایشی" }) as HTMLInputElement).value).toBe("حفظ شود");
  expect(screen.getByRole("button", { name: "تعریف فیلد جدید" })).toBeTruthy();
});

it("starts a used published version locally before adding fields without changing its snapshot", async () => {
  const calls: { url: string; method: string }[] = [];
  const published = { ...version, status: "PUBLISHED" };
  let versions = [published];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") { calls.push({ url, method: init.method }); versions = [published, { ...version, id: 11 }]; }
    const body = url.includes("/usage/") ? [{...usage,has_been_used:true,can_edit_in_place:false}] : /deal-type-versions\/10\//.test(url) && init?.method !== "POST" ? published : init?.method === "POST" ? { ...version, id: 11 } : url.includes("deal-type-versions") ? versions
      : url.includes("deal-behavior-revisions") ? [{ id: 7, behavior: 3, version_number: 1, status: "PUBLISHED", policy: emptyBehavior() }]
      : url.includes("deal-behaviors") ? [{ id: 3, display_name: "پایه آزمایشی", is_active: true }]
      : url.includes("term-fields") ? catalog : [{ id: 1, displayName: "فروش آزمایشی", isActive: true }];
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
  render(<DealTypes csrfToken="" />);
  fireEvent.click(await screen.findByRole("button", { name: "مدیریت فروش آزمایشی" }));
  expect(screen.getByRole("tab", { name: "فرم معامله" }).getAttribute("aria-selected")).toBe("true");
  fireEvent.click(await screen.findByRole("button", { name: "ساخت نسخهٔ جدید" }));
  expect(await screen.findByRole("button", { name: "تعریف فیلد جدید" })).toBeTruthy();
  expect(screen.getByRole("tab", { name: "فرم معامله" }).getAttribute("aria-selected")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "تعریف فیلد جدید" }));
  expect(screen.getByRole("heading", { name: "تعریف فیلد جدید برای این فرم" })).toBeTruthy();
  expect(calls).toEqual([]);
});

it("shows readable field details in view mode and reveals controls only after edit", async () => {
  builder();
  expect(screen.getByRole("region", { name: "جزئیات مبلغ آزمایشی" })).toBeTruthy();
  expect(screen.queryByRole("textbox", { name: "عنوان مبلغ آزمایشی" })).toBeNull();
  expect(screen.queryByRole("button", { name: "افزودن فیلد" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "ویرایش فرم" }));
  expect(await screen.findByRole("textbox", { name: "عنوان مبلغ آزمایشی" })).toBeTruthy();
  expect(screen.getByRole("checkbox", { name: "تکمیل مبلغ آزمایشی الزامی باشد" }).tagName).toBe("BUTTON");
});

it("defines a field in a separate modal and adds it locally before the final save", async () => {
  const save = vi.fn();
  builder(save);
  fireEvent.click(screen.getByRole("button", { name: "ویرایش فرم" }));
  fireEvent.click(await screen.findByRole("button", { name: "تعریف فیلد جدید" }));
  const dialog = screen.getByRole("dialog", { name: "تعریف فیلد جدید برای این فرم" });
  fireEvent.change(within(dialog).getByRole("textbox", { name: "عنوان فارسی فیلد" }), { target: { value: "یادداشت آزمایشی" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "افزودن به فرم" }));
  expect(await screen.findByRole("button", { name: "تنظیم یادداشت آزمایشی" })).toBeTruthy();
  expect(screen.queryByRole("dialog", { name: "تعریف فیلد جدید برای این فرم" })).toBeNull();
  expect(save).not.toHaveBeenCalled();
});


it("keeps base rules help available in read mode without staging or saving changes", async () => {
  const save = vi.fn();
  builder(save);
  tab("قواعد و طرفین");
  const base = screen.getByRole("region", { name: "انتخاب نوع پایه" });
  expect(within(base).queryByRole("combobox")).toBeNull();
  expect(screen.getByRole("region", { name: "اثرهای معامله" })).toBeTruthy();
  fireEvent.click(within(base).getByRole("button", { name: "راهنمای نوع پایه و نسخهٔ قواعد" }));
  const help = await screen.findByRole("dialog", { name: "راهنمای نوع پایه و نسخهٔ قواعد" });
  expect(help.textContent).toContain("نسخهٔ قواعدِ نوع پایه با نسخهٔ فرمِ نوع معامله فرق دارد");
  expect(help.textContent).toContain("ذخیرهٔ نهایی");
  fireEvent.click(within(help).getByRole("button", { name: "متوجه شدم" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(save).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "ذخیره تغییرات" })).toBeNull();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
