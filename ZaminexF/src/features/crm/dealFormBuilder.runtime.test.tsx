// @vitest-environment jsdom
import { cleanup, fireEvent,  screen, waitFor, within } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
beforeEach(() => { vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }); });
import { DealVersionBuilder } from "./components/DealVersionBuilder";
import { CentralTermFieldForm } from "./components/CentralTermFieldForm";
import { DealTypes } from "./pages/DealTypesPage";
import {emptyBehavior} from "./lib/dealBehavior";
import type { BuilderVersion, CentralField } from "./lib/dealFormBuilder";
const catalog: CentralField[] = [
  { id: 1, key: "sale_price", label: "ثمن معامله", type: "integer", unit: "تومان", usage: "both", is_active: true },
  { id: 2, key: "delivery", label: "تاریخ تحویل", type: "date", usage: "final", is_active: true },
];
const version: BuilderVersion = { id: 10, deal_type: 1, deal_type_name: "فروش آزمایشی", behavior_revision: 1, behavior_snapshot: {...emptyBehavior(),roles:[{code:"r_a",label:"واگذارکننده",minimum:1,signature:true},{code:"r_b",label:"پذیرنده",minimum:1,signature:true}]}, status: "DRAFT", updated_at: "t1", version_number: 1, terms_schema: { fields: [{ ...catalog[0], definition_id: 1, required: true }, { ...catalog[1], definition_id: 2, required: false }] }, required_roles: ["SELLER", "BUYER"], role_options: [{ code: "SELLER", label: "فروشنده", required: true }, { code: "BUYER", label: "خریدار", required: true }, { code: "REPRESENTATIVE", label: "نماینده", required: false }] };
const usage = {id:10,updated_at:"t1",has_been_used:false,can_edit_in_place:true,usage_counts:{property_files:0,history:0,inquiry_preferences:0,deals:0,contracts:0}};
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("Persian deal form builder", () => {
  it("reorders fields, keeps primary parties and saves the complete form once", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<DealVersionBuilder version={version} usage={usage} catalog={catalog} canManage busy={false} onSave={onSave} onDirty={() => {}} />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "قواعد و طرفین" }), { button: 0, ctrlKey: false });
    expect(screen.getByText(/واگذارکننده · حداقل/)).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "پیش‌نمایش فرم" }), { button: 0, ctrlKey: false });
    expect(within(screen.getByRole("region", { name: "پیش‌نمایش شرایط پیشنهادی فایل عرضه" })).queryByText(/تاریخ تحویل/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "شرایط نهایی" }));
    expect(within(screen.getByRole("region", { name: "پیش‌نمایش شرایط نهایی معامله" })).getByText("تاریخ تحویل")).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "فرم معامله" }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole("button", { name: "ویرایش فرم" }));
    fireEvent.click(screen.getByRole("button", { name: "تنظیم تاریخ تحویل" }));
    fireEvent.click(screen.getByRole("button", { name: "بالابردن تاریخ تحویل" }));
    expect(screen.queryByRole("button", { name: "اعتبارسنجی و انتشار" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "ذخیره تغییرات" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ fields: [
      { definition_id: 2, label: "تاریخ تحویل", required: false, help_text: "", unit: "", usage: "final" },
      { definition_id: 1, label: "ثمن معامله", required: true, help_text: "", unit: "تومان", usage: "both" },
    ], expected_updated_at: "t1", create_new_version: false }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it("retains edits and presents server validation failure", async () => {
    render(<DealVersionBuilder version={version} usage={usage} catalog={catalog} canManage busy={false} onSave={vi.fn().mockRejectedValue(new Error("واحد فیلد تغییر کرده است"))} onDirty={() => {}} />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "فرم معامله" }), { button: 0, ctrlKey: false });
    fireEvent.click(screen.getByRole("button", { name: "ویرایش فرم" }));
    fireEvent.change(screen.getByRole("textbox", { name: "راهنمای ثمن معامله" }), { target: { value: "راهنمای آزمایشی" } });
    fireEvent.click(screen.getByRole("button", { name: "ذخیره تغییرات" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("واحد فیلد تغییر کرده است"));
    expect((screen.getByRole("textbox", { name: "راهنمای ثمن معامله" }) as HTMLInputElement).value).toBe("راهنمای آزمایشی");
  });
  it.each([
    ["SALE", "فروشنده", "خریدار", "SELLER", "BUYER"],
    ["RENT", "موجر", "مستأجر", "LANDLORD", "TENANT"],
    ["PRE_SALE", "پیش‌فروشنده", "پیش‌خریدار", "SELLER", "BUYER"],
    ["PARTNERSHIP", "مالک", "سازنده", "SELLER", "BUYER"],
  ])("presents the family roles in Persian for %s", (family, first, second, firstCode, secondCode) => {
    const roles = [{ code: firstCode, label: first, required: true }, { code: secondCode, label: second, required: true }];
    render(<DealVersionBuilder version={{ ...version, behavior_snapshot: {...emptyBehavior(),roles:roles.map(role=>({code:role.code,label:role.label,minimum:1,signature:true}))} }} catalog={catalog} canManage busy={false} onSave={vi.fn()} onDirty={() => {}} />);
    fireEvent.mouseDown(screen.getByRole("tab", { name: "قواعد و طرفین" }), { button: 0, ctrlKey: false });
    expect(screen.getByText(new RegExp(`${first} · حداقل`))).toBeTruthy();
    expect(screen.getByText(new RegExp(`${second} · حداقل`))).toBeTruthy();
    expect(screen.queryByText(firstCode)).toBeNull();
  });
  it("does not expose editing on a published snapshot", () => {
    render(<DealVersionBuilder version={{ ...version, status: "PUBLISHED" }} catalog={catalog} canManage busy={false} onSave={vi.fn()} onDirty={() => {}} />);
    expect(screen.queryByRole("button", { name: "ذخیره تغییرات" })).toBeNull(); expect(screen.queryByRole("button", { name: "افزودن فیلد" })).toBeNull();
  });
  it("creates options with Persian labels and no technical keys", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<CentralTermFieldForm busy={false} onSave={onSave} onCancel={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: "عنوان فارسی فیلد" }), { target: { value: "شیوه تحویل" } });
    fireEvent.change(screen.getByText("نوع داده").closest("label")!.querySelector("select.sr-only")!, { target: { value: "select" } });
    fireEvent.click(screen.getByRole("button", { name: "افزودن گزینه" }));
    fireEvent.change(screen.getByRole("textbox", { name: "عنوان گزینه ۱" }), { target: { value: "آماده" } });
    fireEvent.click(screen.getByRole("button", { name: "ذخیره تعریف مرکزی" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ key: expect.stringMatching(/^field_[a-f0-9]+$/), label: "شیوه تحویل", type: "select", unit: "", help_text: "", usage: "both", is_active: true, options: [{ label: "آماده" }] }));
  });
  it("opens the type editor and sends displayName without rewriting the family", async () => {
    const requests: { url: string; method?: string; body?: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input); requests.push({ url, method: init?.method, body: String(init?.body || "") });
      const body = url.includes("/usage/") ? [usage] : init?.method === "PATCH" ? { id: 1 } : url.includes("term-fields") ? catalog : url.includes("deal-type-versions") ? [version] : [{ id: 1, displayName: "فروش آزمایشی", isActive: true }];
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    render(<DealTypes csrfToken="" />);
    fireEvent.click(await screen.findByRole("button", { name: "مدیریت فروش آزمایشی" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "ویرایش نام و وضعیت" })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "ویرایش نام و وضعیت" }));
    const dialog = screen.getByRole("dialog", { name: "ویرایش نوع معامله" });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "نام فارسی" }), { target: { value: "فروش ویژه" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "ذخیره نوع معامله" }));
    await waitFor(() => expect(requests.some(request => request.method === "PATCH" && request.url === "/basics/api/deal-types/1/" && request.body === JSON.stringify({ displayName: "فروش ویژه", isActive: true }))).toBe(true));
  });
});

it('generates an editable English field key and sends the custom value',async()=>{
 const onSave=vi.fn().mockResolvedValue(undefined);
 render(<CentralTermFieldForm busy={false} onSave={onSave} onCancel={()=>{}}/>);
 const key=screen.getByRole('textbox',{name:'نام انگلیسی فیلد'}) as HTMLInputElement;
 expect(key.value).toMatch(/^field_[a-z0-9_]+$/);
 fireEvent.change(key,{target:{value:'agreed_total'}});
 fireEvent.change(screen.getByRole('textbox',{name:'عنوان فارسی فیلد'}),{target:{value:'آزمایشی ثمن'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تعریف مرکزی'}));
 await waitFor(()=>expect(onSave).toHaveBeenCalledWith(expect.objectContaining({key:'agreed_total',label:'آزمایشی ثمن'})));
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
