import type { ReactElement } from "react";
import { PermissionProvider } from "../../shared/lib/permissions";
// @vitest-environment jsdom
import { ToastContainer } from "../../shared/components/ui/ToastContainer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render as rtlRender, screen, waitFor, within } from "@testing-library/react";

vi.mock("../../shared/components/ui/PropertyMapPicker", () => ({
  PropertyMapPicker: () => <div data-testid="map-picker" />,
}));

const { PropertyRegisterPage } = await import("./pages/PropertyRegisterPage");

function render(ui: ReactElement, permissions = ["case.create", "case.assign", "case.accept_lead", "case.appraise"]) {
  return rtlRender(<PermissionProvider permissions={permissions}>{ui}</PermissionProvider>);
}

const CONTACTS = [
  {
    id: 5,
    full_name: "مالک آزمون",
    national_code: "0012345678",
    phones: [{ id: 1, phone: "09121112233", is_primary: true }],
  },
  {
    // Indistinguishable copy of the same person: must not be listed twice.
    id: 6,
    full_name: "مالک آزمون",
    national_code: "0012345678",
    phones: [{ id: 2, phone: "09121112233", is_primary: true }],
  },
  {
    id: 7,
    full_name: "متقاضی آزمون",
    phones: [{ id: 3, phone: "09354445566", is_primary: true }],
  },
];

const DEAL_TYPES = [
  {
    id: 1,
    name: "sale",
    display_name: "فروش",
    family: "SALE",
    is_active: true,
    published_version: { id: 11, version_number: 1, family: "SALE", terms_schema: { fields: [] }, status: "PUBLISHED" },
  },
  {
    id: 2,
    name: "mortgage_rent",
    display_name: "رهن و اجاره",
    family: "RENT",
    is_active: true,
    published_version: { id: 12, version_number: 2, family: "RENT", terms_schema: { fields: [] }, status: "PUBLISHED" },
  },
  {
    // Nothing released yet: must stay out of the owner's choice.
    id: 3,
    name: "draft_only",
    display_name: "نوع بدون نسخه منتشرشده",
    family: "SALE",
    is_active: true,
    published_version: null,
  },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const SOURCE_CODES = ["OWNER_REFERRAL", "ADVISOR_NETWORK", "PORTAL", "DIVAR", "SHEYPOOR", "REFERRAL", "WALK_IN", "OTHER", "CH_TEST"];
const SOURCE_LABELS = ["مراجعه یا تماس مالک", "شبکه ارتباطی مشاور", "پرتال و آگهی", "دیوار", "شیپور", "معرفی", "حضوری", "سایر", "ورودی سفارشی آزمایشی"];
function stubApi(dealTypes: unknown[] = DEAL_TYPES, scopes: unknown[] = []) {
  return vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/assignable-staff/")) return jsonResponse([{id:1,full_name:"مدیر آزمایشی",role:"ADMIN"}]);
    if (url.includes("/crm/api/scopes/registration-options/")) return jsonResponse({restricted:false,ranges:[]});
    if (url.includes("/basics/api/marketing-channels/")) return jsonResponse(SOURCE_CODES.map((code, index) => ({id:index+1,code,label:SOURCE_LABELS[index],kind:"incoming",is_active:true,retired:false})));
    if (url.includes("/crm/api/scopes/")) {
      return jsonResponse({ count: scopes.length, next: null, previous: null, results: scopes });
    }
    if (url.includes("/crm/api/deal-types/")) {
      return jsonResponse({ count: dealTypes.length, next: null, previous: null, results: dealTypes });
    }
    if (url.includes("/crm/api/contacts/phone_matches/")) return jsonResponse([]);
    if (url.includes("/crm/api/contacts/")) {
      return jsonResponse({ count: CONTACTS.length, next: null, previous: null, results: CONTACTS });
    }
    if (url.includes("/basics/api/catalog/")) return jsonResponse({ usages: [], propertyTypes: [], dealTypes: [] });
    if (url.includes("/basics/api/locations/")) return jsonResponse([]);
    return jsonResponse({ count: 0, next: null, previous: null, results: [] });
  });
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/app/property-register/");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});


async function openSelect(label: string) {
  Element.prototype.scrollIntoView = vi.fn();
  fireEvent.keyDown(await screen.findByRole("combobox", { name: label }), { key: "Enter" });
  return screen.findByRole("listbox");
}
async function chooseOption(label: string, optionName: string) {
  await openSelect(label);
  const option = await screen.findByRole("option", { name: optionName, exact: true });
  fireEvent.pointerUp(option, { pointerType: "touch" });
  fireEvent.click(option);
}

describe("property registration lead step", () => {
  it("keeps transaction types in supply rather than property registration", async () => {
    const fetch = stubApi();
    vi.stubGlobal("fetch", fetch);
    render(<PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} />);
    await screen.findByRole("combobox", { name: "منبع سرنخ" });
    expect(screen.queryByText("انواع معاملهٔ مد نظر مالک")).toBeNull();
    expect(screen.queryByText("فروش")).toBeNull();
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/crm/api/deal-types/"))).toBe(false);
  });

  it("submits a lead source the server accepts for every option in the dropdown", async () => {
    const posted: Array<Record<string, unknown>> = [];
    const baseFetch = stubApi();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        if (String(input).includes("/crm/api/property-cases/") && String(init?.method || "GET").toUpperCase() === "POST") {
          posted.push(JSON.parse(String(init?.body || "{}")));
          return jsonResponse({ id: 77, code: "PR-77", stage: "reception", version: 1 }, 201);
        }
        return baseFetch(input);
      }),
    );
    render(<PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} />, ["case.create","case.assign","case.accept_lead","case.appraise","listing.create","property_file.assign"]);

    // Choices come from the reference API, including custom codes unknown to the old enum.
    const EXPECTED = SOURCE_CODES;
    const labels = SOURCE_LABELS;
    await openSelect("منبع سرنخ");
    expect(screen.getAllByRole("option").map(option => option.textContent)).toEqual(["منبع ورودی را انتخاب کنید", ...labels]);

    for (const [index, value] of EXPECTED.entries()) {
      cleanup();
      window.localStorage.clear();
      window.history.replaceState({}, "", "/app/property-register/");
      render(<PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} />, ["case.create","case.assign","case.accept_lead","case.appraise","listing.create","property_file.assign"]);

      fireEvent.click(await screen.findByRole("button", { name: "ثبت شخص جدید" }, { timeout: 8000 }));
      await chooseOption("منبع سرنخ", labels[index]);
      fireEvent.change(screen.getByLabelText("نام کامل مالک / معرف (الزامی)"), { target: { value: "مالک آزمون" } });
      fireEvent.change(screen.getByLabelText("شماره تماس (الزامی)"), { target: { value: "09121112233" } });
      fireEvent.change(screen.getByLabelText("خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)"), {
        target: { value: `سرنخ با منبع ${value}` },
      });
      fireEvent.click(await screen.findByRole("checkbox",{name:"فروش"}));
      fireEvent.click(screen.getByRole("button", { name: "ثبت سرنخ و ایجاد پرونده" }));
      await waitFor(() => expect(posted).toHaveLength(index + 1), { timeout: 8000 });
      expect(posted[index].lead_source).toBe(value);
    }
  }, 40000);

  it("repairs a stale draft that stored a lead source the server rejects", async () => {
    // Drafts written by an older build contain codes such as DIRECT_CALL, which the API refuses.
    window.localStorage.setItem(
      "zaminex:supply-draft:v1:1:new",
      JSON.stringify({ schemaVersion: 1, savedAt: "", baseVersion: null, fields: { leadSource: "DIRECT_CALL" } }),
    );
    const posted: Array<Record<string, unknown>> = [];
    const baseFetch = stubApi();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        if (String(input).includes("/crm/api/property-cases/") && String(init?.method || "GET").toUpperCase() === "POST") {
          posted.push(JSON.parse(String(init?.body || "{}")));
          return jsonResponse({ id: 78, code: "PR-78", stage: "reception", version: 1 }, 201);
        }
        return baseFetch(input);
      }),
    );
    render(<PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} />, ["case.create","case.assign","case.accept_lead","case.appraise","listing.create","property_file.assign"]);

    const select = await screen.findByRole("combobox", { name: "منبع سرنخ" });
    await waitFor(() => expect(select.textContent).toContain("مراجعه یا تماس مالک"));
    fireEvent.click(screen.getByRole("button", { name: "ثبت شخص جدید" }));
    fireEvent.change(screen.getByLabelText("نام کامل مالک / معرف (الزامی)"), { target: { value: "مالک آزمون" } });
    fireEvent.change(screen.getByLabelText("شماره تماس (الزامی)"), { target: { value: "09121112233" } });
    fireEvent.change(screen.getByLabelText("خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)"), { target: { value: "سرنخ قدیمی" } });
    fireEvent.click(await screen.findByRole("checkbox",{name:"فروش"}));
      fireEvent.click(screen.getByRole("button", { name: "ثبت سرنخ و ایجاد پرونده" }));
    await waitFor(() => expect(posted).toHaveLength(1), { timeout: 8000 });
    expect(posted[0].lead_source).toBe("OWNER_REFERRAL");
  }, 30000);

  it("selects existing people through the shared searchable modal without merging identities", async () => {
    const api = stubApi();
    vi.stubGlobal("fetch", (input: unknown) => {
      const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return jsonResponse({restricted:false,ranges:[]});
    if (url.includes("/basics/api/marketing-channels/")) return jsonResponse(SOURCE_CODES.map((code, index) => ({id:index+1,code,label:SOURCE_LABELS[index],kind:"incoming",is_active:true,retired:false})));
      if (url.includes("/crm/api/contacts/?")) {
        const search = new URL(url, "http://localhost").searchParams.get("search") || "";
        const rows = CONTACTS.filter(person => person.full_name.includes(search));
        return Promise.resolve(jsonResponse({ results: rows, next: null }));
      }
      return api(input);
    });
    render(<PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} />, ["case.create", "case.assign", "case.accept_lead", "case.appraise", "contact.view"]);
    fireEvent.click(await screen.findByRole("button", { name: /انتخاب از اشخاص موجود/ }));
    const modal = await screen.findByRole("dialog", { name: "انتخاب از اشخاص" });
    await waitFor(() => expect(within(modal).getAllByRole("button", { name: /مالک آزمون/ })).toHaveLength(2));
    expect(within(modal).getAllByRole("button", { name: /متقاضی آزمون/ })).toHaveLength(1);
    fireEvent.change(within(modal).getByLabelText("جست‌وجوی اشخاص"), { target: { value: "متقاضی" } });
    const person = await within(modal).findByRole("button", { name: /متقاضی آزمون/ });
    expect(within(modal).queryAllByRole("button", { name: /مالک آزمون/ })).toHaveLength(0);
    fireEvent.click(person);
    expect(screen.queryByRole("dialog", { name: "انتخاب از اشخاص" })).toBeNull();
    expect(screen.getByText("متقاضی آزمون")).toBeTruthy();
    expect(screen.getByRole("button", { name: "انتخاب از اشخاص موجود" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "انتخاب مخاطب از فهرست اشخاص" })).toBeNull();
  }, 20000);
  it("sends the consultant's own range so the lead lands where the manager waits for it", async () => {
    const posted: Array<Record<string, unknown>> = [];
    const baseFetch = stubApi(DEAL_TYPES, [{ id: 5, name: "رنج شمال", is_active: true }]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        if (String(input).includes("/crm/api/property-cases/") && String(init?.method || "GET").toUpperCase() === "POST") {
          posted.push(JSON.parse(String(init?.body || "{}")));
          return jsonResponse({ id: 90, code: "PR-90", stage: "reception", version: 1 }, 201);
        }
        return baseFetch(input);
      }),
    );
    render(<PropertyRegisterPage csrfToken="token" role="consultant" currentUserId="9" navigate={() => undefined} />, ["case.create"]);

    // A create-only user uses its one valid range; no management permission is implied.
    expect(await screen.findByText("رنج شمال")).toBeTruthy();
    expect(screen.queryByRole("combobox", {name:"رنج پرونده (اختیاری)"})).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "ثبت شخص جدید" }));
    fireEvent.change(screen.getByLabelText("نام کامل مالک / معرف (الزامی)"), { target: { value: "مالک آزمون" } });
    fireEvent.change(screen.getByLabelText("شماره تماس (الزامی)"), { target: { value: "09121112233" } });
    fireEvent.change(screen.getByLabelText("خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)"), {
      target: { value: "آپارتمان آزمون" },
    });
    fireEvent.click(screen.getByRole("button", { name: "ثبت سرنخ و ایجاد پرونده" }));

    await waitFor(() => expect(posted).toHaveLength(1), { timeout: 8000 });
    expect(posted[0].sales_range).toBe(5);
    expect(posted[0]).not.toHaveProperty("desired_deal_type_ids");
  }, 30000);

  it.each(["consultant", "range_manager"] as const)("allows appraisal-only creation for %s with effective intake grants and no active range", async role => {
    const fetchMock = stubApi(DEAL_TYPES, []);
    vi.stubGlobal("fetch", fetchMock);
    render(<PropertyRegisterPage csrfToken="token" role={role} currentUserId="9" navigate={() => undefined} />);

    expect(await screen.findByRole("button", {name:"ثبت سرنخ و ایجاد پرونده"})).toBeTruthy();
    expect(screen.queryByText("حساب شما به هیچ رنج فعالی متصل نیست.")).toBeNull();
    const posts = fetchMock.mock.calls.filter(
      ([, init]) => String((init as RequestInit | undefined)?.method || "GET").toUpperCase() === "POST",
    );
    expect(posts).toHaveLength(0);
  }, 30000);

  it.each(["general_manager", "internal_manager"] as const)("allows %s without a range with intake grants but never without create permission", async role => {
    vi.stubGlobal("fetch", stubApi(DEAL_TYPES, []));
    render(<PropertyRegisterPage csrfToken="token" role={role} currentUserId="9" navigate={() => undefined} />);
    expect(await screen.findByRole("button", { name: "ثبت شخص جدید" })).toBeTruthy();
    expect(screen.queryByText("حساب شما به هیچ رنج فعالی متصل نیست.")).toBeNull();
    cleanup();
    render(<PropertyRegisterPage csrfToken="token" role={role} currentUserId="9" navigate={() => undefined} />, []);
    expect(await screen.findByText("شما مجوز ثبت سرنخ و ایجاد پرونده را ندارید.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "ثبت شخص جدید" })).toBeNull();
  });

  it("keeps the range out of the payload for a general manager", async () => {
    // Effective intake grants allow a no-range case; the role label alone does not.
    const posted: Array<Record<string, unknown>> = [];
    const baseFetch = stubApi(DEAL_TYPES, [{ id: 5, name: "رنج شمال", is_active: true }]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        if (String(input).includes("/crm/api/property-cases/") && String(init?.method || "GET").toUpperCase() === "POST") {
          posted.push(JSON.parse(String(init?.body || "{}")));
          return jsonResponse({ id: 92, code: "PR-92", stage: "reception", version: 1 }, 201);
        }
        return baseFetch(input);
      }),
    );
    render(<PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} />, ["case.create","case.assign","case.accept_lead","case.appraise","listing.create","property_file.assign"]);

    fireEvent.click(await screen.findByRole("button", { name: "ثبت شخص جدید" }, { timeout: 8000 }));
    fireEvent.change(screen.getByLabelText("نام کامل مالک / معرف (الزامی)"), { target: { value: "مالک آزمون" } });
    fireEvent.change(screen.getByLabelText("شماره تماس (الزامی)"), { target: { value: "09121112233" } });
    fireEvent.change(screen.getByLabelText("خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)"), {
      target: { value: "آپارتمان آزمون" },
    });
    fireEvent.click(await screen.findByRole("checkbox",{name:"فروش"}));
      fireEvent.click(screen.getByRole("button", { name: "ثبت سرنخ و ایجاد پرونده" }));

    await waitFor(() => expect(posted).toHaveLength(1), { timeout: 8000 });
    expect(posted[0].sales_range).toBeNull();
    expect(posted[0]).not.toHaveProperty("desired_deal_type_ids");
  }, 30000);

  it("treats a deactivated range as no range and lets the consultant choose between several", async () => {
    // A deactivated range must not be offered: the server refuses cases in it.
    vi.stubGlobal("fetch", stubApi(DEAL_TYPES, [{ id: 5, name: "رنج قدیمی", is_active: false }]));
    render(<PropertyRegisterPage csrfToken="token" role="consultant" currentUserId="9" navigate={() => undefined} />, ["case.create"]);
    expect(await screen.findByRole("button", {name:"ثبت سرنخ و ایجاد پرونده"})).toBeTruthy();
    expect(await screen.findByText("حساب شما به هیچ رنج فعالی متصل نیست.")).toBeTruthy();
    expect(screen.queryByRole("combobox", {name:"رنج پرونده (اختیاری)"})).toBeNull();
    cleanup();

    const posted: Array<Record<string, unknown>> = [];
    const baseFetch = stubApi(DEAL_TYPES, [
      { id: 5, name: "رنج شمال", is_active: true },
      { id: 6, name: "رنج جنوب", is_active: true },
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: unknown, init?: RequestInit) => {
        if (String(input).includes("/crm/api/property-cases/") && String(init?.method || "GET").toUpperCase() === "POST") {
          posted.push(JSON.parse(String(init?.body || "{}")));
          return jsonResponse({ id: 91, code: "PR-91", stage: "reception", version: 1 }, 201);
        }
        return baseFetch(input);
      }),
    );
    render(<PropertyRegisterPage csrfToken="token" role="consultant" currentUserId="9" navigate={() => undefined} />, ["case.create"]);

    await openSelect("رنج پرونده (الزامی)");
    expect(screen.getAllByRole("option").map(option => option.textContent)).toEqual(["انتخاب رنج پرونده", "رنج شمال", "رنج جنوب"]);
    const south = screen.getByRole("option", { name: "رنج جنوب" });
    fireEvent.pointerUp(south, { pointerType: "touch" });
    fireEvent.click(south);
    fireEvent.click(screen.getByRole("button", { name: "ثبت شخص جدید" }));
    fireEvent.change(screen.getByLabelText("نام کامل مالک / معرف (الزامی)"), { target: { value: "مالک آزمون" } });
    fireEvent.change(screen.getByLabelText("شماره تماس (الزامی)"), { target: { value: "09121112233" } });
    fireEvent.change(screen.getByLabelText("خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)"), {
      target: { value: "آپارتمان آزمون" },
    });
    fireEvent.click(screen.getByRole("button", { name: "ثبت سرنخ و ایجاد پرونده" }));

    await waitFor(() => expect(posted).toHaveLength(1), { timeout: 8000 });
    expect(posted[0].sales_range).toBe(6);
  }, 30000);
});

it('moves from a new lead to its server stage immediately after saving without a page refresh', async () => {
  const created = {id:77,code:'PR-77',stage:'reception',version:1,contact_name:'مالک آزمایشی',lead_status:'PENDING',status:'ACTIVE'};
  const fallback = stubApi(DEAL_TYPES, [{id:1,name:'رنج آزمایشی',is_active:true}]);
  vi.stubGlobal('fetch', vi.fn(async (input,init) => {
    const url=String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return jsonResponse({restricted:false,ranges:[]});
    if(url.includes('/crm/api/property-cases/') && init?.method==='POST') return jsonResponse(created,201);
    if(url.includes('/crm/api/property-cases/77/')) return jsonResponse(created);
    return fallback(input);
  }));
  render(<PropertyRegisterPage csrfToken="token" role="consultant" currentUserId="2" navigate={()=>undefined}/>, ["case.create"]);
  fireEvent.click(await screen.findByRole('button',{name:'ثبت شخص جدید'}));
  fireEvent.change(screen.getByLabelText('نام کامل مالک / معرف (الزامی)'),{target:{value:'مالک آزمایشی'}});
  fireEvent.change(screen.getByLabelText('شماره تماس (الزامی)'),{target:{value:'09121112233'}});
  fireEvent.change(screen.getByLabelText('خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)'),{target:{value:'شرح آزمایشی'}});
  fireEvent.click(screen.getByRole('button',{name:'ثبت سرنخ و ایجاد پرونده'}));
  expect(await screen.findByRole('heading',{name:/مرحلهٔ ۲: تأیید سرنخ/})).toBeTruthy();
  expect(window.location.search).toContain('id=77');
});

it("connects lead validation to the exact editable field from the toast", async () => {
  const api = stubApi(undefined, [{ id: 1, name: "رنج آزمایشی", is_active: true }]);
  vi.stubGlobal("fetch", (input: unknown) => String(input).includes("assignable-staff")
    ? Promise.resolve(jsonResponse([{ id: 2, full_name: "کارشناس آزمایشی", role: "AGENT", is_active: true }])) : api(input));
  render(<><PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} /><ToastContainer /></>);
  await screen.findByRole("combobox", { name: "منبع سرنخ" });
  fireEvent.click(screen.getByRole("button", { name: "ثبت سرنخ و ایجاد پرونده" }));
  const action = await screen.findByRole("button", { name: "رفتن به اولین خطا" });
  fireEvent.click(action);
  const input = screen.getByPlaceholderText("مانند رضا کریمی") as HTMLInputElement;
  expect(document.activeElement).toBe(input);
  expect(input.getAttribute("aria-invalid")).toBe("true");
  expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toContain("الزامی");
  fireEvent.change(input, { target: { value: "مالک آزمایشی" } });
  expect(input.value).toBe("مالک آزمایشی");
  expect(input.getAttribute("aria-invalid")).toBe("false");
});

it("names the page plainly and hides the empty case continuation", async () => {
  vi.stubGlobal("fetch", stubApi());
  render(<PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} />);
  await screen.findByRole("combobox", { name: "منبع سرنخ" });
  expect(screen.getByRole("heading", { name: "ثبت ملک", exact: true })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /ادامهٔ پروندهٔ قبلی/ })).toBeNull();
});

it("keeps the lead action in the shell footer and submits its own form", async () => {
  vi.stubGlobal("fetch", stubApi());
  render(<><div id="page-actions" /><PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={() => undefined} /></>);
  await screen.findByRole("combobox", { name: "منبع سرنخ" });
  const button = screen.getByRole("button", { name: "ثبت سرنخ و ایجاد پرونده" });
  expect(button.closest("#page-actions")).toBeTruthy();
  expect(button.getAttribute("form")).toBe("property-register-lead-form");
  fireEvent.click(button);
  await waitFor(() => expect(screen.getByPlaceholderText("مانند رضا کریمی").getAttribute("aria-invalid")).toBe("true"));
});
it('does not announce a failed operation before the user submits when staff is empty',async()=>{
 vi.stubGlobal('fetch',stubApi());
 render(<><PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" navigate={()=>undefined}/><ToastContainer/></>);
 await screen.findByRole("combobox", { name: "منبع سرنخ" });
 await waitFor(()=>expect(screen.queryByText('بررسی انتخاب کارشناس')).toBeNull());
 expect(screen.queryByText('عملیات انجام نشد')).toBeNull();
});

it("uses only the case list even when previous cases exist",async()=>{
 const fallback=stubApi();const navigate=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>String(input).split('?')[0]==='/crm/api/property-cases/'?jsonResponse([{id:24,code:'PC-24',contact_name:'پرونده آزمایشی قبلی'}]):fallback(input,init)));
 render(<PropertyRegisterPage csrfToken="" role="admin" currentUserId="1" navigate={navigate}/>);
 await screen.findByRole("combobox", { name: "منبع سرنخ" });
 expect(screen.queryByRole('button',{name:/ادامهٔ پروندهٔ قبلی/})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'فهرست پرونده‌ها'}));
 expect(navigate).toHaveBeenCalledWith('crm-property-cases');
});

it('requires manager-selected published supply types only for authorized no-range intake',async()=>{
 const posted:Array<Record<string,unknown>>=[];
 const fallback=stubApi();
 vi.stubGlobal('fetch',vi.fn(async(input:unknown,init?:RequestInit)=>{
  if(String(input).includes('/crm/api/property-cases/') && init?.method==='POST'){
   posted.push(JSON.parse(String(init.body)));return jsonResponse({id:93,code:'آزمایشی',stage:'reception',version:1},201);
  }
  return fallback(input);
 }));
 render(<PropertyRegisterPage csrfToken="token" role="internal_manager" currentUserId="1" navigate={()=>undefined}/>,['case.create','case.assign','case.accept_lead','case.appraise','listing.create','property_file.assign']);
 const sale=await screen.findByRole('checkbox',{name:'فروش'});
 expect(screen.queryByRole('checkbox',{name:'نوع بدون نسخه منتشرشده'})).toBeNull();
 fireEvent.change(screen.getByLabelText('نام کامل مالک / معرف (الزامی)'),{target:{value:'مالک آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس (الزامی)'),{target:{value:'09121112233'}});
 fireEvent.change(screen.getByLabelText('خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)'),{target:{value:'ملک آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت سرنخ و ایجاد پرونده'}));
 await screen.findByText('نوع‌های عرضهٔ موردنیاز کارشناسی را انتخاب کنید.');
 expect(posted).toHaveLength(0);
 fireEvent.click(sale);
 fireEvent.click(screen.getByRole('button',{name:'ثبت سرنخ و ایجاد پرونده'}));
 await waitFor(()=>expect(posted).toHaveLength(1));
 expect(posted[0].appraisal_deal_type_ids).toEqual([1]);
 expect(posted[0].sales_range).toBeNull();
});

it('blocks new no-range manager intake when supply grants are missing',async()=>{
 const fallback=stubApi(); const fetcher=vi.fn(fallback);vi.stubGlobal('fetch',fetcher);
 render(<PropertyRegisterPage csrfToken="token" role="internal_manager" currentUserId="1" navigate={()=>undefined}/>);
 await screen.findByRole('button',{name:'ثبت شخص جدید'});
 fireEvent.change(screen.getByLabelText('نام کامل مالک / معرف (الزامی)'),{target:{value:'مالک آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس (الزامی)'),{target:{value:'09121112233'}});
 fireEvent.change(screen.getByLabelText('خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)'),{target:{value:'ملک آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت سرنخ و ایجاد پرونده'}));
 expect(await screen.findByText(/برای ثبت کارشناسی بدون رنج، مجوز ایجاد عرضه/)).toBeTruthy();
 expect(fetcher.mock.calls.some(([,init])=>(init as RequestInit|undefined)?.method==='POST')).toBe(false);
});
