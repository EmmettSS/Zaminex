// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";

vi.mock("../../shared/components/ui/PropertyMapPicker", () => ({
  PropertyMapPicker: () => <div data-testid="map-picker" />,
}));
// Referrals have their own runtime tests; isolate this page's assignment tests.
vi.mock("./components/CaseReferralsModal", () => ({ CaseReferralsModal: () => null }));

const { PropertyRegisterPage } = await import("./pages/PropertyRegisterPage");

const baseCase = {
  id: 101,
  code: "PC-101",
  contact: 11,
  contact_name: "مالک آزمون",
  contact_phones: ["09121112233"],
  scope: 1,
  scope_name: "رنج شمال",
  sales_range: 1,
  sales_range_name: "رنج شمال",
  lead_status: "ACCEPTED",
  acceptance_status: "PENDING",
  status: "ACTIVE",
  stage: "assignment",
  assigned_to: null,
  assigned_to_name: null,
  property_title: "",
  description: "آپارتمان آزمون",
  version: 2,
  can_change_appraiser:true,
  can_change_owner:true,
  case_owner:4,
  case_owner_name:"مسئول آزمایشی",
  resulting_property: null,
  appraisal: null,
};

const ASSIGNABLE = [
  { id: 4, full_name: "مشاور نمونه یک", role: "AGENT", branch: "دفتر مرکزی", profile_image: null },
  // The server repeats a person only by mistake; the picker keeps one row.
  { id: 4, full_name: "مشاور نمونه یک", role: "AGENT", branch: "دفتر مرکزی", profile_image: null },
  { id: 2, full_name: "مدیر رنج شمال", role: "RANGE_MANAGER", branch: "دفتر مرکزی", profile_image: null },
];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function stubApi(assignable: unknown[]) {
  return vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
    if (url.includes("/assignable-staff/")) return json(assignable);
    if (url.includes("/crm/api/property-cases/101/")) return json(baseCase);
    if (url.includes("/basics/api/catalog/")) return json({ usages: [], propertyTypes: [], dealTypes: [] });
    if (url.includes("/basics/api/locations/")) return json([]);
    return json({ count: 0, next: null, previous: null, results: [] });
  });
}

beforeEach(() => {
  // JSDOM omits the browser scrolling API; keep the product behavior intact.
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, writable: true, value: vi.fn() });
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/app/property-register/?id=101");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("property registration assignment step", () => {
  it("lists the staff the server would accept, once each", async () => {
    vi.stubGlobal("fetch", stubApi(ASSIGNABLE));
    render(
      <PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" recordId="101" navigate={() => undefined} />,
    );

    await screen.findByRole("heading", { name: /مرحلهٔ ۲:/ });
    expect(screen.queryByRole("heading", { name: /مرحلهٔ ۳: ارجاع/ })).toBeNull();
    const trigger = await screen.findByRole("button", { name: /انتخاب مسئول پرونده/ }, { timeout: 8000 });
    fireEvent.click(trigger);

    await waitFor(() => expect(screen.getByText("مدیر رنج شمال")).toBeTruthy(), { timeout: 8000 });
    // The duplicate row the server sent is collapsed into a single entry.
    expect(screen.getAllByText("مشاور نمونه یک")).toHaveLength(1);

    // Search inside the list, like the consultant combobox in the rest of the app.
    fireEvent.change(screen.getByPlaceholderText("نام یا شعبه…"), { target: { value: "شمال" } });
    await waitFor(() => expect(screen.queryByText("مشاور نمونه یک")).toBeNull());
    // Search keeps the matching manager account available for selection.
    const filteredRow = screen.getByRole("button", { name: /مدیر رنج شمال/ }) as HTMLButtonElement;
    expect(filteredRow.textContent).toContain("مدیر رنج شمال");

    fireEvent.click(filteredRow);
    await waitFor(() => expect((trigger as HTMLButtonElement).textContent).toContain("مدیر رنج شمال"));
  }, 20000);

  it("uses the project's Jalali calendar for the appraisal deadline", async () => {
    vi.stubGlobal("fetch", stubApi(ASSIGNABLE));
    render(
      <PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" recordId="101" navigate={() => undefined} />,
    );

    // No native browser date control survives on this step.
    await screen.findByRole("button", { name: /انتخاب مسئول پرونده/ }, { timeout: 8000 });
    expect(document.querySelector('input[type="datetime-local"]')).toBeNull();

    const dateButton = screen.getByText("انتخاب تاریخ").closest("button") as HTMLButtonElement;
    fireEvent.click(dateButton);
    expect(await screen.findByRole("dialog", { name: "تقویم شمسی" })).toBeTruthy();
    expect(screen.getByText("امروز")).toBeTruthy();
  }, 20000);

  it("explains an empty candidate list instead of rendering an empty select", async () => {
    vi.stubGlobal("fetch", stubApi([]));
    render(
      <PropertyRegisterPage csrfToken="token" role="admin" currentUserId="1" recordId="101" navigate={() => undefined} />,
    );

    fireEvent.click(await screen.findByRole("button", { name: /انتخاب مسئول پرونده/ }, { timeout: 8000 }));
    await waitFor(() => expect(screen.getByText("مسئول پرونده یافت نشد.")).toBeTruthy());
  }, 20000);
});

describe('assignment in the first registration step', () => {
  it.each(['admin', 'range_manager'] as const)('loads range staff before creating a case for %s', async (role) => {
    window.history.replaceState({}, '', '/app/property-register/');
    const requested: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
      const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
      requested.push(url);
      if (url.includes('/assignable-staff/')) return json([...ASSIGNABLE, { id: 99, full_name: 'مدیرکل آزمایشی', role: 'ADMIN' }]);
      if (url.includes('/crm/api/scopes/')) return json({ count: 1, results: [{ id: 5, name: 'رنج شمال', is_active: true }], next: null });
      if (url.includes('/basics/api/catalog/')) return json({ usages: [], propertyTypes: [], dealTypes: [] });
      if (url.includes('/basics/api/locations/')) return json([]);
      return json({ count: 0, results: [], next: null });
    }));
    render(<PropertyRegisterPage csrfToken="token" role={role} currentUserId="1" navigate={() => undefined} />);
    const trigger = await screen.findByRole('button', { name: /مسئول پرونده.*انتخاب مسئول پرونده/ });
    await waitFor(() => expect(requested.some(url => url.includes('/crm/api/scopes/assignable-staff/'))).toBe(true));
    fireEvent.click(trigger);
    await screen.findByText('مدیر رنج شمال');
    expect(screen.getAllByText('مشاور نمونه یک').length).toBeGreaterThan(0);
    expect(screen.getByText('مدیرکل آزمایشی')).toBeTruthy();
    expect(screen.getByRole('heading', { name: /مرحلهٔ ۱/ })).toBeTruthy();
  });
});

it('defaults reception assignee to the lead creator when eligible', async () => {
  const reception = { ...baseCase, stage: 'reception', created_by: 4, lead_status: 'PENDING' };
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
    if (url.includes('/assignable-staff/')) return json(ASSIGNABLE);
    if (url.includes('/crm/api/property-cases/101/')) return json(reception);
    if (url.includes('/basics/api/catalog/')) return json({ usages: [], propertyTypes: [], dealTypes: [] });
    if (url.includes('/basics/api/locations/')) return json([]);
    return json({ count: 0, results: [], next: null });
  }));
  render(<PropertyRegisterPage csrfToken="token" role="range_manager" currentUserId="2" recordId="101" navigate={() => undefined} />);
  await screen.findByRole('button', { name: /مشاور نمونه یک/ });
  expect(screen.getByRole('button', { name: 'تأیید سرنخ و تعیین مسئول پرونده' })).toBeTruthy();
  expect(screen.queryByText('پذیرش مشاور')).toBeNull();
});

it('labels the signed-in manager as myself in the property case assignment list', async () => {
  const { PropertyCasesPage } = await import('./pages/PropertyCasesPage');
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
    if (url.includes('/assignable-staff/')) return json(ASSIGNABLE);
    if (/\/crm\/api\/property-cases\/101\/\?/.test(url)) return json(baseCase);
    return json({ count: 0, results: [], next: null });
  }));
  render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role="range_manager" currentUserId="2" recordId="101" navigate={() => undefined} />);
  fireEvent.click(await screen.findByRole('button', { name: 'تعیین مسئول پرونده', exact:true }));
  fireEvent.click(screen.getByRole('button', { name: /مسئول پرونده.*مشاور نمونه یک/ }));
  await screen.findByText('خودم (مدیر رنج شمال)');
  expect(screen.getAllByText('مشاور نمونه یک').length).toBeGreaterThan(0);
});

it('preselects the responsible person and allows replacing them with myself', async () => {
  const { PropertyCasesPage } = await import('./pages/PropertyCasesPage');
  const assignedCase = { ...baseCase, stage: 'appraisal', assigned_to: 4, assigned_to_name: 'مشاور نمونه یک', acceptance_status: 'ACCEPTED',can_change_owner:true };
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
    if (url.includes('/owner-options/')) return json([{id:1,name:'رنج آزمایشی',staff:ASSIGNABLE}]);
    if (url.includes('/assignable-staff/')) return json(ASSIGNABLE);
    if (/\/crm\/api\/property-cases\/101\/\?/.test(url)) return json(assignedCase);
    return json({ count: 0, results: [], next: null });
  }));
  render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role="range_manager" currentUserId="2" recordId="101" navigate={() => undefined} />);
  fireEvent.click((await screen.findAllByRole('button', { name: 'ارجاع به مسئول دیگر',exact:true }))[0]);
  // Let the modal finish its deferred initial focus before opening a nested popover.
  const ownerDialog = screen.getByRole('dialog', {name:'ارجاع به مسئول دیگر'});
  await waitFor(() => expect(document.activeElement).toBe(within(ownerDialog).getByRole('button', {name:'بستن پنجره'})));
  const current = await screen.findByRole('button', { name: /مشاور مسئول پرونده.*مشاور نمونه یک/ });
  expect(screen.queryByRole('button', { name: /انتخاب مسئول پرونده/ })).toBeNull();
  fireEvent.click(current);
  const search = await screen.findByPlaceholderText('جستجوی نام، نقش، شعبه…');
  fireEvent.change(search,{target:{value:'مدیر رنج شمال'}});
  fireEvent.keyDown(search,{key:'Enter'});

  await waitFor(() => expect(screen.getByRole('button', { name: /مشاور مسئول پرونده.*مدیر رنج شمال/ })).toBeTruthy());
});

it.each(['admin', 'range_manager', 'consultant'] as const)('limits appraisal actions and removes withdrawal for %s', async (role) => {
  const { PropertyCasesPage } = await import('./pages/PropertyCasesPage');
  const fetchMock = vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
    if (url.includes('/assignable-staff/')) return json(ASSIGNABLE);
    if (/\/crm\/api\/property-cases\/101\/\?/.test(url)) return json({ ...baseCase, stage: 'appraisal', assigned_to: 4, assigned_to_name: 'مشاور نمونه یک', acceptance_status: 'ACCEPTED' });
    return json({ count: 0, results: [], next: null });
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role={role} currentUserId={role === 'consultant' ? '4' : '2'} recordId="101" navigate={() => undefined} />);
  await screen.findByRole('heading',{name:/^پرونده PC-101/});
  expect(screen.queryByText('درخواست انصراف از پرونده')).toBeNull();
  expect(screen.queryByRole('button', { name: 'ذخیره عنوان ملک' })).toBeNull();
  if (role === 'consultant') expect(screen.queryByRole('button',{name:'ثبت تغییر مهلت'})).toBeNull();
  else expect(screen.getByText('تغییر مهلت پرونده')).toBeTruthy();
  expect(screen.queryByRole('button', {name:'تغییر کارشناس'})).toBeNull();
  expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/withdrawals/'))).toBe(false);
});

it('opens the linked property in a modal without navigating away from the case', async () => {
  const { PropertyCasesPage } = await import('./pages/PropertyCasesPage');
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
    if (url.includes('/assignable-staff/')) return json(ASSIGNABLE);
    if (/\/crm\/api\/property-cases\/101\/\?/.test(url)) return json({ ...baseCase, resulting_property: 25 });
    if (url.includes('/properties/api/properties/25/')) return json({}, 403);
    return json({ count: 0, results: [], next: null });
  }));
  const navigate = vi.fn();
  render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role="range_manager" recordId="101" navigate={navigate} />);
  fireEvent.click(await screen.findByRole('button', { name: /جزئیات ملک/ }));
  expect(await screen.findByRole('dialog', { name: 'جزئیات ملک' })).toBeTruthy();
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link', { name: /مشاهده کامل/ }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(navigate).not.toHaveBeenCalled();
});

it.each(['appraisal', 'review', 'listing', 'closed'])('keeps extension and reopening separate in %s', async (stage) => {
  const { PropertyCasesPage } = await import('./pages/PropertyCasesPage');
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
    if (url.includes('/assignable-staff/')) return json(ASSIGNABLE);
    if (/\/crm\/api\/property-cases\/101\/\?/.test(url)) return json({ ...baseCase, stage, assigned_to: 4, acceptance_status: 'ACCEPTED',can_reopen:stage==='listing',status:stage==='listing'?'COMPLETED':'ACTIVE' });
    return json({ count: 0, results: [], next: null });
  }));
  render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role="range_manager" recordId="101" navigate={() => undefined} />);
  await screen.findByRole('heading',{name:/^پرونده PC-101/});
  expect(Boolean(screen.queryByText('تغییر مهلت پرونده'))).toBe(stage === 'appraisal');
  expect(Boolean(screen.queryByRole('button', { name: 'بازگشایی پرونده', exact: true }))).toBe(stage === 'listing');
});

it.each([['consultant', '4', true], ['range_manager', '4', true], ['range_manager', '2', false]] as const)(
  'offers direct appraisal entry for %s with user %s only when assigned', async (role, userId, allowed) => {
    const { PropertyCasesPage } = await import('./pages/PropertyCasesPage');
    vi.stubGlobal('fetch', vi.fn(async (input) => {
      const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
      if (url.includes('/assignable-staff/')) return json(ASSIGNABLE);
      if (/\/crm\/api\/property-cases\/101\/\?/.test(url)) return json({ ...baseCase, stage: 'appraisal', assigned_to: 4, acceptance_status: 'ACCEPTED' });
      return json([]);
    }));
    const navigate = vi.fn();
    render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role={role} currentUserId={userId} recordId="101" navigate={navigate} />);
    await screen.findByRole('heading',{name:/^پرونده PC-101/});
    const button = screen.queryByRole('button', { name: 'ورود به مرحله کارشناسی ملک', exact: true });
    expect(Boolean(button)).toBe(allowed);
    if (button) {
      fireEvent.click(button);
      expect(navigate).toHaveBeenCalledWith('crm-property-register', 101);
    }
  },
);


it.each([
  ['reception', 'range_manager', 'تأیید و تعیین مسئول', true],
  ['assignment', 'range_manager', 'تأیید و تعیین مسئول', true],
  ['reception', 'consultant', 'تأیید و تعیین مسئول', false],
  ['review', 'range_manager', 'تأیید ملک', false],
  ['listing', 'consultant', 'پایان تأمین', false],
  ['closed', 'range_manager', '', false],
] as const)('guides %s stage for %s to its actionable step', async (stage, role, label, allowed) => {
  const { PropertyCasesPage } = await import('./pages/PropertyCasesPage');
  vi.stubGlobal('fetch', vi.fn(async (input) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return json({restricted:false,ranges:[]});
    if (url.includes('/assignable-staff/')) return json(ASSIGNABLE);
    if (/\/crm\/api\/property-cases\/101\/\?/.test(url)) return json({ ...baseCase, stage, assigned_to: 4, acceptance_status: 'ACCEPTED',can_reopen:stage==='listing',status:stage==='listing'?'COMPLETED':'ACTIVE' });
    return json([]);
  }));
  const navigate = vi.fn();
  render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role={role} currentUserId="4" recordId="101" navigate={navigate} />);
  await screen.findByRole('heading', {name:/^پرونده PC-101/});
  const button = screen.queryByRole('button', { name: /^ورود به مرحله / });
  expect(Boolean(button)).toBe(allowed);
  if (button) {
    expect(button.textContent).toBe(`ورود به مرحله ${label}`);
    fireEvent.click(button);
    expect(navigate).toHaveBeenCalledWith('crm-property-register', 101);
  }
});

it.each([
  ['APPROVED', '', 'تأییدشده', null],
  ['CHANGES_REQUIRED', 'نشانی دقیق وارد شود', 'نیازمند اصلاح', 'نشانی دقیق وارد شود'],
  ['NOT_SUBMITTED', '', 'کارشناسی نهایی نشده', 'برای تأیید ملک، کارشناسی باید تکمیل و نهایی شود.'],
  [undefined, '', 'وضعیت نامشخص', 'وضعیت بررسی ملک دریافت نشده است؛ صفحه را تازه کنید.'],
])('explains the actual property review state %s', async (review, reason, label, explanation) => {
  const { PropertyCasesPage } = await import('./pages/PropertyCasesPage');
  const record = { ...baseCase, stage: 'listing', status: 'COMPLETED', resulting_property: 26,
    property_review_status: review, property_review_reason: reason };
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    if (String(input).includes('/crm/api/property-cases/101/?')) return json(record);
    return json({ count: 0, results: [], next: null });
  }));
  render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role="range_manager" currentUserId="2" recordId="101" navigate={() => undefined} />);
  expect(await screen.findByText(`وضعیت ملک: ${label}`)).toBeTruthy();
  if (explanation) expect(screen.getByText(explanation, { exact: false })).toBeTruthy();
  expect(screen.queryByText('وضعیت ملک: تکمیل‌نشده')).toBeNull();
});

it('locks an expired appraisal for its assigned consultant', async () => {
  const expired = {...baseCase, stage:'appraisal', acceptance_status:'ACCEPTED', assigned_to:4, due_at:'2020-01-01T00:00:00Z'};
  const fallback = stubApi(ASSIGNABLE);
  vi.stubGlobal('fetch', vi.fn(async (input, init) => String(input).includes('/crm/api/property-cases/101/') ? json(expired) : fallback(input, init)));
  render(<PropertyRegisterPage csrfToken="token" role="consultant" currentUserId="4" recordId="101" navigate={() => undefined} />);
  expect(await screen.findByText(/مهلت کارشناسی گذشته است؛ ثبت و تکمیل کارشناسی قفل است/)).toBeTruthy();
  expect(screen.queryByRole('button', {name:/ذخیره.*کارشناسی/})).toBeNull();
});

it('links the completed case to property listings instead of mounting an inline editor',async()=>{
 const {PropertyCasesPage}=await import('./pages/PropertyCasesPage');
 vi.stubGlobal('fetch',vi.fn(async(input)=>String(input).includes('/crm/api/property-cases/101/')?json({...baseCase,status:'COMPLETED',stage:'completed',assigned_to:4,resulting_property:88,can_view_property:true,can_change_owner:false,can_change_appraiser:false}):json([])));
 const navigate=vi.fn();render(<PropertyCasesPage csrfToken="token" page="crm-property-cases" role="consultant" currentUserId="4" recordId="101" navigate={navigate}/>);
 await screen.findByRole('heading',{name:/^پرونده PC-101/});
 expect(screen.queryByRole('tab',{name:'فایل‌های عرضه'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مشاهده ملک'}));
 expect(navigate).toHaveBeenCalledWith('property-detail','88');
 expect(screen.queryByRole('button',{name:'ذخیره پیش‌نویس'})).toBeNull();
});

it("omits manager reception and keeps contiguous numbers for an automatically accepted case", async () => {
  const fallback = stubApi([]);
  vi.stubGlobal("fetch", vi.fn(async (input) => {
    const path = String(input).split("?")[0];
    if (path === "/crm/api/property-cases/101/") return json({...baseCase, stage:"appraisal", assigned_to:7, acceptance_status:"ACCEPTED", lead_auto_accepted:true});
    if (path.includes("workflow-settings/policy")) return json({auto_accept_property_leads:false,auto_accept_inquiries:false});
    return fallback(input);
  }));
  const view = render(<PropertyRegisterPage csrfToken="token" role="consultant" currentUserId="7" recordId="101" navigate={vi.fn()} />);
  await view.findByText(/مرحلهٔ ۲: تکمیل مشخصات ملک/);
  const navigation = view.getByRole("navigation", {name:"مراحل تأمین ملک"});
  expect(within(navigation).queryByText("تأیید و تعیین مسئول")).toBeNull();
  expect(within(navigation).getAllByText(/^مرحله /).map(el=>el.textContent)).toEqual(["مرحله ۱","مرحله ۲","مرحله ۳"]);
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";

it('numbers the range first and reloads only the selected range staff', async () => {
  window.history.replaceState({}, '', '/app/property-register/');
  const requested: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    const url = String(input); requested.push(url);
    if (url.includes('/registration-options/')) return json({restricted:false,ranges:[]});
    if (url.includes('/assignable-staff/')) return json([{id:url.includes('/6/') ? 66 : 55,full_name:url.includes('/6/') ? 'مسئول جنوب آزمایشی' : 'مسئول شمال آزمایشی',role:'AGENT'}]);
    if (url.includes('/scopes/')) return json([{id:5,name:'رنج شمال'},{id:6,name:'رنج جنوب'}]);
    if (url.includes('/catalog/')) return json({usages:[],propertyTypes:[],dealTypes:[]});
    return json([]);
  }));
  render(<PropertyRegisterPage csrfToken="token" role="internal_manager" currentUserId="1" navigate={() => undefined}/>);
  const rangeBox = await screen.findByRole('group', {name:/۱\s*رنج پرونده/});
  expect(within(rangeBox).getByText('۱')).toBeTruthy();
  expect(screen.getByRole('group',{name:/۲\s*مسئول پرونده و مهلت/})).toBeTruthy();
  fireEvent.click(await screen.findByRole('button',{name:/مسئول پرونده.*انتخاب مسئول پرونده/}));
  fireEvent.click(await screen.findByRole('button',{name:/مسئول شمال آزمایشی/}));
  fireEvent.keyDown(within(rangeBox).getByRole('combobox'), {key:'Enter'});
  fireEvent.click(await screen.findByRole('option',{name:'رنج جنوب'}));
  await waitFor(()=>expect(requested.some(url=>url.includes('/scopes/6/assignable-staff/'))).toBe(true));
  fireEvent.click(screen.getByRole('button',{name:/مسئول پرونده.*انتخاب مسئول پرونده/}));
  await screen.findByText('مسئول جنوب آزمایشی');
  expect(screen.queryByText('مسئول شمال آزمایشی')).toBeNull();
  expect(requested.some(url=>url.includes('/scopes/assignable-staff/'))).toBe(true);
});
