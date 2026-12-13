import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { PermissionProvider } from "../../shared/lib/permissions";
import { PropertyRegisterPage } from "./pages/PropertyRegisterPage";

vi.mock("../../shared/components/ui/PropertyMapPicker", () => ({ PropertyMapPicker: () => null }));
vi.mock("./components/CaseReferralsModal", () => ({ CaseReferralsModal: () => null }));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function setup(editable: boolean, role = "internal_manager", status = "COMPLETED", canFinalize = false, resultingProperty: number | null = 22, canEditTitle = false, mission = false, failFirstSave: boolean | "network" = false) {
  const record = {
    id: 101, code: "آزمایشی", contact: 11, contact_name: "مالک آزمایشی",
    sales_range: 1, scope: 1, lead_status: "ACCEPTED", acceptance_status: "ACCEPTED",
    status, stage: status === "ACTIVE" ? "appraisal" : "completed", assigned_to: 9,
    due_at: "2020-01-01T00:00:00Z", version: 3, resulting_property: resultingProperty,
    can_finalize: canFinalize, can_edit_appraisal: editable, can_view_property: true, can_edit_title: canEditTitle, property_title: "عنوان آزمایشی",
    unranged_appraisal: mission ? {owner_id:1,owner_name:"مدیر آزمایشی",submitted_at:null,requirements:[{deal_type_id:1,deal_type_name:"فروش آزمایشی",deal_type_version_id:7,terms_schema:{fields:[]},ranges:[{id:2,name:"رنج عرضه آزمایشی"}]}]} : null,
    appraisal: { report_text: "گزارش آزمایشی قبلی", is_complete: true },
  };
  let saveAttempts=0;
  const fetcher = vi.fn(async (input: unknown, init?: RequestInit) => {
    if(String(input).includes("/save_workspace/") && failFirstSave && saveAttempts++ === 0) { if(failFirstSave === "network") throw new TypeError("Failed to fetch"); return new Response(JSON.stringify({detail:"خطای آزمایشی؛ دوباره تلاش کنید"}),{status:500,headers:{"Content-Type":"application/json"}}); }
    const url = String(input);
    let body: unknown = { results: [] };
    if (url.includes("/marketing-channels/")) body = [{ id: 1, code: "OWNER_REFERRAL", label: "معرفی مالک", kind: "incoming", is_active: true, retired: false }];
    else if (url.includes("/save_workspace/")) body = { ...record, version: 4 };
    else if (url.includes("/finalize-appraisal/")) body = { ...record, status: "COMPLETED", version: 5 };
    else if (url.includes("/property-cases/101/")) body = record;
    else if (url.includes("/properties/api/properties/22/")) body = { id: 22, area: 100, address: "نشانی آزمایشی", districtId: 1, type: "APARTMENT", ownershipVersion: 0 };
    else if (url.includes("/basics/api/catalog/")) body = { usages: [], propertyTypes: [], dealTypes: [] };
    else if (url.includes("/basics/api/locations/")) body = [{ id: 1, name: "استان آزمایشی", displayName: "استان آزمایشی", cities: [{ id: 1, name: "شهر آزمایشی", displayName: "شهر آزمایشی", districts: [{ id: 1, name: "محله آزمایشی", displayName: "محله آزمایشی" }] }] }];
    else if (url.includes("/registration-options/")) body = { restricted: false, ranges: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetcher);
  render(<PermissionProvider permissions={["case.view", "case.appraise", "property.view", "property.edit"]}>
    <PropertyRegisterPage csrfToken="test" role={role} currentUserId={mission ? "9" : "1"} recordId="101" navigate={() => undefined} />
  </PermissionProvider>);
  return fetcher;
}

it.each(["admin", "general_manager", "internal_manager"])("lets %s save a correction to a completed appraisal without finalizing", async role => {
  const fetcher = setup(true, role);
  fireEvent.click(await screen.findByRole("button", { name: "مشاهده مرحله کارشناسی ملک" }));
  const save = await screen.findByRole("button", { name: "ذخیره اصلاحات کارشناسی" });
  await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
  expect(screen.queryByRole("button", { name: "تکمیل کارشناسی و بستن پرونده" })).toBeNull();
  fireEvent.click(save);
  await waitFor(() => expect(fetcher.mock.calls.some(([url]) => String(url).includes("/save_workspace/"))).toBe(true));
  expect(fetcher.mock.calls.some(([url]) => String(url).includes("/submit_review/"))).toBe(false);
});

it("keeps the appraisal read only when the server denies editing, even for a manager", async () => {
  setup(false);
  fireEvent.click(await screen.findByRole("button", { name: "مشاهده مرحله کارشناسی ملک" }));
  expect(await screen.findByText("گزارش آزمایشی قبلی")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "ذخیره اصلاحات کارشناسی" })).toBeNull();
});

it("allows correction of an expired active appraisal by a manager who is not its assignee", async () => {
  setup(true, "internal_manager", "ACTIVE");
  const save = await screen.findByRole("button", { name: "ذخیره اصلاحات کارشناسی" });
  await waitFor(() => expect((save as HTMLButtonElement).disabled).toBe(false));
  expect(screen.queryByRole("button", { name: "تکمیل کارشناسی و بستن پرونده" })).toBeNull();
});

it.each(["admin", "general_manager", "internal_manager"])("lets %s save and then finalize another appraiser's expired active case", async role => {
  const fetcher = setup(true, role, "ACTIVE", true);
  const complete = await screen.findByRole("button", { name: "تکمیل کارشناسی و بستن پرونده" });
  await screen.findByDisplayValue("گزارش آزمایشی قبلی");
  fireEvent.click(complete);
  await waitFor(() => expect(fetcher.mock.calls.some(([url]) => String(url).includes("/finalize-appraisal/"))).toBe(true));
  const saves = fetcher.mock.calls.filter(([url]) => String(url).includes("/save_workspace/"));
  expect(saves).toHaveLength(1);
  const finalizes = fetcher.mock.calls.filter(([url]) => String(url).includes("/finalize-appraisal/"));
  expect(finalizes).toHaveLength(1);
  expect(JSON.parse(String(finalizes[0][1]?.body))).toEqual({ version: 4 });
});

it("opens the first appraisal without requesting a property that has not been created", async () => {
  const fetcher = setup(true, "internal_manager", "ACTIVE", false, null);
  const save = await screen.findByRole("button", { name: "ذخیره اصلاحات کارشناسی" });
  expect((save as HTMLButtonElement).disabled).toBe(false);
  expect(fetcher.mock.calls.some(([url]) => String(url).startsWith("/properties/api/properties/"))).toBe(false);
  fireEvent.click(save);
  await waitFor(() => expect(fetcher.mock.calls.some(([url]) => String(url).includes("/save_workspace/"))).toBe(true));
});


it.each(["COMPLETED"])("saves a manager title from the accessible page in %s without the review step", async status => {
  const fetcher = setup(true, "internal_manager", status, false, 22, true);
  const input = await screen.findByLabelText("عنوان ملک");
  fireEvent.change(input, { target: { value: "عنوان اصلاح‌شده آزمایشی" } });
  fireEvent.click(screen.getByRole("button", { name: "ذخیره عنوان ملک" }));
  await waitFor(() => expect(fetcher.mock.calls.some(([url, init]) =>
    String(url).includes("/set_property_title/") && String(init?.body).includes("عنوان اصلاح‌شده آزمایشی")
  )).toBe(true));
  expect(fetcher.mock.calls.some(([url]) => String(url).includes("/finalize-appraisal/"))).toBe(false);
});

it("does not offer title changes when the server denies the capability", async () => {
  setup(true, "internal_manager");
  await screen.findByRole("button", { name: "مشاهده مرحله کارشناسی ملک" });
  expect(screen.queryByRole("button", { name: "ذخیره عنوان ملک" })).toBeNull();
});

it.each([["ACTIVE", null], ["ACTIVE", 22], ["COMPLETED", null]])("hides title changes before a finalized property exists (%s, %s)", async (status, propertyId) => {
  setup(true, "internal_manager", String(status), false, propertyId as number | null, true);
  await screen.findByRole("button", { name: "مشاهده مرحله کارشناسی ملک" });
  expect(screen.queryByRole("button", { name: "ذخیره عنوان ملک" })).toBeNull();
  expect(screen.queryByText("تغییر عنوان ملک")).toBeNull();
});

it("submits mandated supplies with appraisal in one multipart request and locks after success", async()=>{
 const fetcher=setup(true,"internal_manager","ACTIVE",true,22,false,true);
 const button=await screen.findByRole("button",{name:"ثبت یکپارچه و قفل کارشناسی"});
 await screen.findByDisplayValue("گزارش آزمایشی قبلی");
 expect(screen.queryByRole("button",{name:"ذخیره پیش‌نویس کارشناسی"})).toBeNull();
 expect(await screen.findByText("رنج عرضه: رنج عرضه آزمایشی")).toBeTruthy();
 fireEvent.click(button); fireEvent.click(button);
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).includes("/save_workspace/"))).toHaveLength(1));
 const request=fetcher.mock.calls.find(([url])=>String(url).includes("/save_workspace/"));
 expect(request?.[1]?.body).toBeInstanceOf(FormData);
 const workspace=JSON.parse(String((request?.[1]?.body as FormData).get("workspace")));
 expect(workspace.is_complete).toBe(true);
 expect(workspace.appraisal_supplies).toEqual([{deal_type_id:1,sales_range_id:2,terms:{},description:""}]);
 await waitFor(()=>expect(screen.queryByRole("button",{name:"ثبت یکپارچه و قفل کارشناسی"})).toBeNull());
 expect(fetcher.mock.calls.some(([url])=>String(url).includes("/finalize-appraisal/"))).toBe(false);
});

it.each([true,"network"] as const)("keeps unified appraisal editable after a failed save and retries with the same key (%s)",async failure=>{
 const fetcher=setup(true,"internal_manager","ACTIVE",true,22,false,true,failure);
 const button=await screen.findByRole("button",{name:"ثبت یکپارچه و قفل کارشناسی"});
 await screen.findByDisplayValue("گزارش آزمایشی قبلی");
 fireEvent.click(button);
 await waitFor(()=>expect((button as HTMLButtonElement).disabled).toBe(false));
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).includes("/save_workspace/"))).toHaveLength(1));
 expect(screen.getByRole("button",{name:"ثبت یکپارچه و قفل کارشناسی"})).toBeTruthy();
 fireEvent.click(button);
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).includes("/save_workspace/"))).toHaveLength(2));
 const attempts=fetcher.mock.calls.filter(([url])=>String(url).includes("/save_workspace/"));
 const keys=attempts.map(([,init])=>(init?.headers as Record<string,string>)["Idempotency-Key"]);
 expect(keys[0]).toBeTruthy(); expect(keys[1]).toBe(keys[0]);
 await waitFor(()=>expect(screen.queryByRole("button",{name:"ثبت یکپارچه و قفل کارشناسی"})).toBeNull());
});

it('uses a fresh submission key when the workspace changes after a failed request',async()=>{
 const fetcher=setup(true,'internal_manager','ACTIVE',true,22,false,true,'network');
 const button=await screen.findByRole('button',{name:'ثبت یکپارچه و قفل کارشناسی'});
 const report=await screen.findByDisplayValue('گزارش آزمایشی قبلی');
 fireEvent.click(button);
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).includes('/save_workspace/'))).toHaveLength(1));
 await waitFor(()=>expect((button as HTMLButtonElement).disabled).toBe(false));
 fireEvent.change(report,{target:{value:'گزارش اصلاح‌شده آزمایشی'}});
 fireEvent.click(button);
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).includes('/save_workspace/'))).toHaveLength(2));
 const attempts=fetcher.mock.calls.filter(([url])=>String(url).includes('/save_workspace/'));
 const keys=attempts.map(([,init])=>(init?.headers as Record<string,string>)['Idempotency-Key']);
 expect(keys[0]).toBeTruthy();expect(keys[1]).toBeTruthy();expect(keys[1]).not.toBe(keys[0]);
});
