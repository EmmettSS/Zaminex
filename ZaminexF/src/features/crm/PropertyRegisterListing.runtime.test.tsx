// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent,  screen, waitFor, within } from "@testing-library/react";

vi.mock("../../shared/components/ui/PropertyMapPicker", () => ({
  PropertyMapPicker: () => <div data-testid="map-picker" />,
}));

vi.mock("../properties/components/PropertyDetailModal", () => ({
  PropertyDetailModal: ({ propertyId, onClose }: { propertyId: number; onClose: () => void }) => <div role="dialog" aria-label="جزئیات ملک"><span>{propertyId}</span><button onClick={onClose}>بستن پیش‌نمایش</button></div>,
}));

const { PropertyRegisterPage } = await import("./pages/PropertyRegisterPage");
const { PropertyListingForm } = await import("../propertyFiles/components/PropertyListingForm");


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

// A case that has already been approved and is sitting on the last step, so the page renders the
// listing form instead of the appraisal one.
const CASE = {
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
  acceptance_status: "ACCEPTED",
  status: "COMPLETED",
  stage: "completed",
  assigned_to: 9,
  assigned_to_name: "مشاور آزمون",
  property_title: "آپارتمان آزمون",
  description: "آپارتمان آزمون",
  version: 5,
  resulting_property: 88,
  can_view_property: true,
  appraisal: { report_text: "گزارش کارشناسی ثبت‌شده", visit_notes: "کلید نزد مالک", findings: { document_status: "تک‌برگ" }, is_complete: true },
};

const DEAL_TYPES = [
  {
    id: 3,
    name: "sale",
    display_name: "فروش",
    family: "SALE",
    is_active: true,
    published_version: {
      id: 7,
      version_number: 1,
      family: "SALE",
      terms_schema: {
        fields: [
          { key: "sale_price", label: "ثمن معامله", type: "integer", unit: "تومان", required: true },
          { key: "owner_share", label: "سهم مالک", type: "decimal", unit: "درصد", required: false },
        ],
      },
    },
  },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function stubApi(onListingPost?: (body: Record<string, unknown>) => void, dealTypes = DEAL_TYPES) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = String(init?.method || "GET").toUpperCase();

    if (url.includes("/crm/api/properties/88/listings/")) {
      if (method === "POST") {
        onListingPost?.(JSON.parse(String(init?.body || "{}")));
        return jsonResponse({ id: 501, status: "ACTIVE" }, 201);
      }
      return jsonResponse([]);
    }
    if (url.includes("/crm/api/property-cases/101/")) return jsonResponse(CASE);
    if (url.includes("/crm/api/property-cases/")) {
      return jsonResponse({ count: 1, next: null, previous: null, results: [CASE] });
    }
    if (url.includes("/crm/api/scopes/registration-options/")) return jsonResponse({restricted:false,ranges:[]});
    if (url.includes("/crm/api/deal-types/")) {
      return jsonResponse({ count: dealTypes.length, next: null, previous: null, results: dealTypes });
    }
    if (url.includes("/properties/api/properties/88/")) {
      return jsonResponse({
        id: 88,
        title: "آپارتمان آزمون",
        type: "APARTMENT",
        propertyTypeRef: 6,
        propertyUsage: 5,
        area: 120,
        address: "خیابان آزمایشی، پلاک ۱۲",
        propertyTypeDisplay: "آپارتمان",
        propertyUsageName: "مسکونی",
        neighborhood: "مهدی آباد",
        latitude: 35.72, longitude: 51.33,
        attributes: { parking: true },
        attributeDetails: [{ name: "parking", displayName: "پارکینگ", displayValue: "بله", isFacility: true }],
        images: [],
        parties: [{ fullName: "مالک ثبت‌شده", phone: "09121111111", role: "OWNER", sharePercent: "100", isPrimary: true }],
      });
    }
    if (url.includes("/basics/api/catalog/")) return jsonResponse({ usages: [], propertyTypes: [], dealTypes: [] });
    if (url.includes("/basics/api/locations/")) return jsonResponse({ count: 0, next: null, previous: null, results: [] });
    if (url.includes("/basics/api/schema/property-form/")) return jsonResponse({ fields: [], facilities: [] });
    return jsonResponse({ count: 0, next: null, previous: null, results: [] });
  });
}

/** Opens the last step and picks the only released deal type, which reveals the amount fields. */
async function openListingForm(onListingPost?: (body: Record<string, unknown>) => void) {
  vi.stubGlobal("fetch", stubApi(onListingPost));
  render(<PropertyListingForm csrfToken="token" propertyId={88}/>);

  await screen.findByRole("combobox",{name:"نوع معامله (نسخهٔ منتشرشده)"});
  await chooseOption("نوع معامله (نسخهٔ منتشرشده)", DEAL_TYPES[0].display_name);
  await screen.findByPlaceholderText("مبلغ به تومان");
}

const submitListing = () => {
  const form = screen.getByRole("button", { name: /ذخیره پیش‌نویس|بررسی و انتشار|ذخیره فایل عرضه/ }).closest("form") as HTMLFormElement;
  fireEvent.submit(form);
};

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, "", "/app/property-register/?id=101");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("property registration listing step price fields", () => {
  it("renders server schemas when switching through six transaction types", async () => {
    const types = [
      ["sale", "SALE", "ثمن معامله (تومان)"],
      ["mortgage_rent", "SALE", "اجاره ماهانه (تومان)"],
      ["full_mortgage", "FULL_MORTGAGE", "ودیعه (تومان)"],
      ["partnership", "PARTNERSHIP", "سهم مالک (درصد) *"],
      ["presale", "PRE_SALE", "پیش‌پرداخت (تومان)"],
      ["exchange", "EXCHANGE", "مابه‌التفاوت (تومان)"],
    ];
    const schemas = [
      [{ key: "sale_price", label: "ثمن معامله", type: "integer", unit: "تومان", required: true }],
      [{ key: "deposit", label: "ودیعه", type: "integer", unit: "تومان", required: true }, { key: "monthly_rent", label: "اجاره ماهانه", type: "integer", unit: "تومان", required: true }],
      [{ key: "deposit", label: "ودیعه", type: "integer", unit: "تومان", required: true }],
      [{ key: "owner_share", label: "سهم مالک", type: "decimal", unit: "درصد", required: true }, { key: "contribution", label: "آورده", type: "text", required: true }],
      [{ key: "down_payment", label: "پیش‌پرداخت", type: "integer", unit: "تومان", required: true }, { key: "installments", label: "شرح اقساط", type: "text", required: true }],
      [{ key: "cash_difference", label: "مابه‌التفاوت", type: "integer", unit: "تومان", required: true }, { key: "exchange_asset", label: "عوض معامله", type: "text", required: true }],
    ];
    const legacy = types.map(([name, family], i) => ({
      ...DEAL_TYPES[0], id: i + 1, name, family, display_name: name,
      published_version: { ...DEAL_TYPES[0].published_version, family, terms_schema: { fields: schemas[i] }, financial_fields: [] },
    }));
    vi.stubGlobal("fetch", stubApi(undefined, legacy as typeof DEAL_TYPES));
    render(<PropertyListingForm csrfToken="token" propertyId={88}/>);
    await openSelect("نوع معامله (نسخهٔ منتشرشده)");
    expect(screen.getAllByRole("option")).toHaveLength(7);
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    for (const [index, [, , label]] of types.entries()) {
      await chooseOption("نوع معامله (نسخهٔ منتشرشده)", types[index][0]);
      expect(await screen.findByLabelText(label)).toBeTruthy();
      if (index > 0) expect(screen.queryByLabelText("ثمن معامله (تومان)")).toBeNull();
    }
  });

  it("does not guess fields from a transaction name when the server schema is absent", async () => {
    const posts: Array<Record<string, unknown>> = [];
    const invalid = [{ ...DEAL_TYPES[0], published_version: { ...DEAL_TYPES[0].published_version, terms_schema: {}, financial_fields: ["sale_price"] } }];
    vi.stubGlobal("fetch", stubApi(body => posts.push(body), invalid as typeof DEAL_TYPES));
    render(<PropertyListingForm csrfToken="token" propertyId={88}/>);
    await openSelect("نوع معامله (نسخهٔ منتشرشده)");
    expect(screen.getAllByRole("option").length).toBe(2);
    const option = screen.getByRole("option", { name: DEAL_TYPES[0].display_name, exact: true });
    fireEvent.pointerUp(option, { pointerType: "touch" });
    fireEvent.click(option);
    expect(screen.queryByLabelText("ثمن معامله (تومان)")).toBeNull();
    submitListing();
    expect(posts).toHaveLength(0);
    expect(screen.getAllByText("شرایط مالی این نوع معامله تعریف نشده است؛ با مدیر سامانه تماس بگیرید.").length).toBeGreaterThan(0);
  });

  it("opens the resulting property from the completed case", async () => {
    const navigate=vi.fn();vi.stubGlobal("fetch",stubApi());
    render(<PropertyRegisterPage csrfToken="token" role="admin" recordId="101" navigate={navigate}/>);
    fireEvent.click(await screen.findByRole("button",{name:"مشاهده ملک"}));
    expect(navigate).toHaveBeenCalledWith("property-detail","88");
    expect(screen.queryByRole("button",{name:"ذخیره پیش‌نویس"})).toBeNull();
  });

  it.each([false, undefined])("does not offer a property link without the server capability (%s)", async (capability) => {
    const fallback=stubApi();
    const fetcher=vi.fn(async (input, init) => String(input).includes("/crm/api/property-cases/101/")
      ? jsonResponse({...CASE,status:"COMPLETED",can_view_property:capability}) : fallback(input,init));
    vi.stubGlobal("fetch",fetcher);
    render(<PropertyRegisterPage csrfToken="token" role="consultant" recordId="101" navigate={vi.fn()}/>);
    await screen.findByText("پایان پرونده تأمین");
    expect(screen.queryByRole("button",{name:"مشاهده ملک"})).toBeNull();
    expect(fetcher.mock.calls.some(([input])=>String(input).includes("/properties/api/properties/88/"))).toBe(false);
  });

  it.each([
    ["FULL_MORTGAGE", ["deposit"], ["ودیعه (تومان)"]],
    ["RENT", ["deposit", "monthly_rent"], ["ودیعه (تومان)", "اجاره ماهانه (تومان)"]],
    ["SALE", ["sale_price"], ["ثمن معامله (تومان)"]],
  ])("shows and submits required server amounts for %s", async (family, keys, labels) => {
    const posts: Array<Record<string, unknown>> = [];
    const legacy = [{ ...DEAL_TYPES[0], name: family === "RENT" ? "mortgage_rent" : family === "FULL_MORTGAGE" ? "full_mortgage" : "sale", family, published_version: { ...DEAL_TYPES[0].published_version, family, terms_schema: { fields: keys.map((key, i) => ({ key, label: labels[i].replace(" (تومان)", ""), type: "integer", unit: "تومان", required: true })) }, financial_fields: keys } }];
    vi.stubGlobal("fetch", stubApi(body => posts.push(body), legacy as typeof DEAL_TYPES));
    render(<PropertyListingForm csrfToken="token" propertyId={88}/>);
    await openSelect("نوع معامله (نسخهٔ منتشرشده)");
    expect(screen.getAllByRole("option").length).toBeGreaterThan(1);
    const option = screen.getByRole("option", { name: DEAL_TYPES[0].display_name, exact: true });
    fireEvent.pointerUp(option, { pointerType: "touch" });
    fireEvent.click(option);
    for (const label of labels) expect(await screen.findByLabelText(label)).toBeTruthy();
    submitListing();
    expect((await screen.findAllByText(/وارد کردن .* الزامی است/)).length).toBeGreaterThan(0);
    expect(posts).toHaveLength(0);
    for (const label of labels) fireEvent.change(screen.getByLabelText(label), { target: { value: "2500000" } });
    submitListing();
    await waitFor(() => expect(posts).toHaveLength(1));
    for (const key of keys) {
      expect((posts[0].terms as Record<string, unknown>)[key]).toBe(2500000);
      expect(posts[0][key]).toBe(2500000);
    }
  });

  it.each(["admin","consultant"])("keeps completion read-only without review or listing inputs for %s",async role=>{
    vi.stubGlobal("fetch",stubApi());
    render(<PropertyRegisterPage csrfToken="token" role={role} currentUserId="9" recordId="101" navigate={vi.fn()}/>);
    await screen.findByText("کارشناسی تکمیل و پرونده بسته شد");
    expect(screen.queryByRole("button",{name:"ذخیره عنوان ملک"})).toBeNull();
    expect(screen.queryByRole("combobox",{name:"نوع معامله (نسخهٔ منتشرشده)"})).toBeNull();
    expect(screen.getByRole("button",{name:"مشاهده ملک"})).toBeTruthy();
  });

  it.each(["range_manager", "agent"])("shows every saved appraisal section as details for %s", async (role) => {
    vi.stubGlobal("fetch", stubApi());
    render(<PropertyRegisterPage csrfToken="token" role={role} currentUserId="9" recordId="101" navigate={() => undefined} />);
    await screen.findByText("کارشناسی تکمیل و پرونده بسته شد");
    fireEvent.click(screen.getByRole("button", { name: /کارشناسی ملک/ }));
    const details = await screen.findByRole("region", { name: "جزئیات کامل کارشناسی" });
    await within(details).findByText("خیابان آزمایشی، پلاک ۱۲");
    for (const text of ["پارکینگ", "بله", "مالک ثبت‌شده", "گزارش کارشناسی ثبت‌شده", "کلید نزد مالک", "مهدی آباد"]) {
      expect(within(details).getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(details.querySelector("input, select, textarea")).toBeNull();
    expect(screen.queryByRole("button", { name: "تکمیل کارشناسی و بستن پرونده" })).toBeNull();
  });

  it("groups the amount in threes while typing and writes it in Persian words under the field", async () => {
    await openListingForm();
    const amount = screen.getByPlaceholderText("مبلغ به تومان") as HTMLInputElement;

    expect(amount.type).toBe("text");
    expect(amount.getAttribute("inputMode")).toBe("numeric");
    // The custom label wrapper keeps the field reachable by its name, like the neighbouring ones.
    expect(screen.getByLabelText("ثمن معامله (تومان)")).toBe(amount);

    fireEvent.change(amount, { target: { value: "1500000000" } });
    expect(amount.value).toBe("1,500,000,000");
    expect(await screen.findByText("یک میلیارد و پانصد میلیون تومان")).toBeTruthy();

    // Persian digits typed by an operator are normalized to the same grouped amount.
    fireEvent.change(amount, { target: { value: "۲۵۰۰۰۰۰" } });
    expect(amount.value).toBe("2,500,000");
    expect(await screen.findByText("دو میلیون و پانصد هزار تومان")).toBeTruthy();

    // Non-money terms keep the plain number input and never grow a words line.
    const percentField = screen.getByText("سهم مالک (درصد)").parentElement!.querySelector("input") as HTMLInputElement;
    expect(percentField.type).toBe("number");
    expect(percentField.closest("label")!.querySelector("p")).toBeNull();
  }, 30000);

  it("submits the grouped amount as an integer term", async () => {
    const posts: Array<Record<string, unknown>> = [];
    await openListingForm((body) => posts.push(body));

    fireEvent.change(screen.getByPlaceholderText("مبلغ به تومان"), { target: { value: "1500000000" } });
    fireEvent.change(
      screen.getByText("سهم مالک (درصد)").parentElement!.querySelector("input")!,
      { target: { value: "40" } },
    );
    submitListing();

    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      deal_type: 3,
      terms: { sale_price: 1500000000, owner_share: "40" },
      sale_price: 1500000000,
      deposit: null,
      monthly_rent: null,
      status: "DRAFT",
    });
    expect(await screen.findByText("پیش‌نویس فایل عرضه ذخیره شد؛ هنوز در اکسپلور نمایش داده نمی‌شود.")).toBeTruthy();
  }, 30000);

  it("blocks the submit with a Persian message when a required amount is missing", async () => {
    const posts: Array<Record<string, unknown>> = [];
    await openListingForm((body) => posts.push(body));

    submitListing();

    expect((await screen.findAllByText("وارد کردن ثمن معامله الزامی است.")).length).toBeGreaterThan(0);
    expect(posts).toHaveLength(0);
  }, 30000);
});

it("requires confirmation before publishing a new listing", async () => {
  const posts: Record<string, unknown>[] = [];
  await openListingForm(body => posts.push(body));
  expect(screen.getByRole("combobox", { name: "وضعیت فایل عرضه" }).textContent).toBe("پیش‌نویس");
  fireEvent.change(screen.getByPlaceholderText("مبلغ به تومان"), {target:{value:"1000000"}});
  await chooseOption("وضعیت فایل عرضه", "فعال (نمایش در اکسپلور)");
  submitListing();
  const dialog = await screen.findByRole("dialog", {name:"انتشار فایل عرضه"});
  expect(posts).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole("button", {name:"انتشار در اکسپلور"}));
  await waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0].status).toBe("ACTIVE");
});

it('finishes supply even when the property has no listings',async()=>{
 vi.stubGlobal('fetch',stubApi());
 render(<PropertyRegisterPage csrfToken="token" role="admin" recordId="101" navigate={vi.fn()}/>);
 await screen.findByText('کارشناسی تکمیل و پرونده بسته شد');
 expect(screen.queryByText('فایل عرضه',{exact:true})).toBeNull();
 expect(screen.getByRole('button',{name:'مشاهده ملک'})).toBeTruthy();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";

vi.mock("../../shared/lib/marketingChannels", async importOriginal => ({
  ...await importOriginal<typeof import("../../shared/lib/marketingChannels")>(),
  useMarketingChannels: () => ({ rows: [
    {id:1,code:"WEBSITE",label:"وب‌سایت",kind:"publish",is_active:true,retired:false},
    {id:2,code:"OWNER_REFERRAL",label:"معرفی مالک",kind:"incoming",is_active:true,retired:false},
  ], loading:false, error:"" }),
}));


import { PermissionProvider } from "../../shared/lib/permissions";
import * as toastFeedback from "../../shared/lib/utils";
describe("supply entry in appraisal completion dialog", () => {
 const grants=["case.view","case.appraise","property.view","listing.view","listing.edit"];
 async function openCompletion(permissions:string[]|null,canEdit=true,fail=false,offer=false,createFails=false){
  window.history.replaceState({},"","/app/property-register/?id=101&reviewRequest=101");
  const fallback=stubApi();const writes:Record<string,unknown>[]=[];const creates:Record<string,unknown>[]=[];let created=!offer;
  const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const url=String(input);
   if(url.includes("/supply-referrals/") && init?.method==='POST'){creates.push(JSON.parse(String(init.body)));if(createFails)return jsonResponse({detail:'ساخت عرضه مجاز نیست'},403);created=true;return jsonResponse({id:7,listing:501,can_edit_supply:canEdit},201);}
   if(url.includes("/supply-referrals/"))return jsonResponse(fail?{detail:"دریافت عرضه ناموفق بود"}:{routes:created?[{id:7,listing:501,deal_type_name:"فروش",assigned_to:9,assigned_to_name:"کارشناس آزمایشی",listing_status:"DRAFT",can_edit_supply:canEdit,can_assign_agent:false,can_choose_range:false,ranges:[],agents:[]}]:[],available:created?[]:[{id:3,name:"فروش",self_service:true,ranges:[{id:1,name:"رنج آزمایشی",agents:[]}]}],message:""},fail?503:200);
   if(url.includes("/crm/api/listings/501/")){
    if(init?.method==="PATCH")writes.push(JSON.parse(String(init.body)));
    return jsonResponse({id:501,version:2,status:"DRAFT",can_edit_supply:canEdit,terms:{},termsSchema:DEAL_TYPES[0].published_version.terms_schema});
   }
   return fallback(input,init);
  });
  vi.stubGlobal("fetch",fetcher);
  const ui=(perms:string[]|null)=><PermissionProvider permissions={perms}><PropertyRegisterPage csrfToken="token" role="consultant" currentUserId="9" recordId="101" navigate={vi.fn()}/></PermissionProvider>;
  const page=render(ui(permissions));
  const dialog=await screen.findByRole("dialog",{name:permissions?.includes("case.view") && permissions.includes("listing.view") ? "مدیریت فایل‌های عرضه" : "کارشناسی تکمیل و پرونده بسته شد"});
  return {fetcher,writes,creates,dialog,page,ui};
 }
 it("creates nothing until the appraiser explicitly chooses the permitted transaction",async()=>{
  const feedback=vi.spyOn(toastFeedback,'toast');
  const {dialog,creates}=await openCompletion([...grants,'listing.create'],true,false,true);
  const add=await within(dialog).findByRole('button',{name:'افزودن نوع معامله عرضه'});
  expect(creates).toEqual([]);
  fireEvent.click(add);
  const picker=await screen.findByRole('dialog',{name:'افزودن نوع معامله عرضه'});
  fireEvent.click(await within(picker).findByRole('button',{name:'ایجاد عرضه فروش'}));
  await waitFor(()=>expect(creates).toEqual([{deal_type:3,sales_range:1,create_for_self:true}]));
  const editor=await screen.findByRole('dialog',{name:'ثبت فروش'});
  expect(await within(editor).findByLabelText('ثمن معامله (تومان)')).toBeTruthy();
  expect(screen.getByRole('dialog',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
  expect(feedback).toHaveBeenCalledWith({type:'success',message:'پیش‌نویس فروش ساخته شد؛ قیمت و شرایط را ثبت کنید.'});
  expect(feedback).toHaveBeenCalledTimes(1);
  expect(window.location.pathname).toBe('/app/property-register/');
  fireEvent.keyDown(document,{key:'Escape'});
  expect(screen.queryByRole('dialog',{name:'ثبت فروش'})).toBeNull();
  expect(screen.getByRole('dialog',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
 });
 it("keeps creation open and emits no success toast when creating fails",async()=>{
  const feedback=vi.spyOn(toastFeedback,'toast');
  const {dialog}=await openCompletion([...grants,'listing.create'],true,false,true,true);
  fireEvent.click(await within(dialog).findByRole('button',{name:'افزودن نوع معامله عرضه'}));
  const picker=await screen.findByRole('dialog',{name:'افزودن نوع معامله عرضه'});
  fireEvent.click(await within(picker).findByRole('button',{name:'ایجاد عرضه فروش'}));
  await within(picker).findByText('ساخت عرضه مجاز نیست');
  expect(screen.queryByRole('dialog',{name:'ثبت فروش'})).toBeNull();
  expect(feedback.mock.calls.filter(([item])=>item.type==='success')).toHaveLength(0);
 });
 it("does not open the editor if the server denies editing the newly created supply",async()=>{
  const {dialog,creates}=await openCompletion([...grants,'listing.create'],false,false,true);
  fireEvent.click(await within(dialog).findByRole('button',{name:'افزودن نوع معامله عرضه'}));
  const picker=await screen.findByRole('dialog',{name:'افزودن نوع معامله عرضه'});
  fireEvent.click(await within(picker).findByRole('button',{name:'ایجاد عرضه فروش'}));
  await waitFor(()=>expect(creates).toHaveLength(1));
  await screen.findByText('پیش‌نویس فروش ساخته شد؛ قیمت و شرایط را ثبت کنید.');
  expect(screen.queryByRole('dialog',{name:'ثبت فروش'})).toBeNull();
 });
 it("allows price entry in the completion dialog without manual assignment permission",async()=>{
  const {dialog,writes}=await openCompletion(grants);
  fireEvent.click(await within(dialog).findByRole("button",{name:"ثبت فروش"}));
  const editor=await screen.findByRole("dialog",{name:"ثبت فروش"});
  fireEvent.change(await within(editor).findByLabelText("ثمن معامله (تومان)"),{target:{value:"1500000000"}});
  fireEvent.click(within(editor).getByRole("button",{name:"ثبت اطلاعات عرضه"}));
  await waitFor(()=>expect(writes).toEqual([{version:2,terms:{sale_price:1500000000},description:"",status:"DRAFT"}]));
  await screen.findByText("اطلاعات عرضه ثبت شد.");
 });
 it.each([null,grants.filter(code=>code!=="listing.view")])("does not request supplies without known listing permission %s",async permissions=>{
  const {fetcher,dialog}=await openCompletion(permissions);
  expect(within(dialog).queryByRole("button",{name:"ثبت فروش"})).toBeNull();
  expect(fetcher.mock.calls.some(([url])=>String(url).includes("/supply-referrals/"))).toBe(false);
 });
 it("removes editing when permission is revoked",async()=>{
  const {dialog,page,ui}=await openCompletion(grants);
  await within(dialog).findByRole("button",{name:"ثبت فروش"});
  page.rerender(ui(grants.filter(code=>code!=="listing.edit")));
  expect(within(dialog).queryByRole("button",{name:"ثبت فروش"})).toBeNull();
 });
 it("respects server denial",async()=>{
  const {dialog}=await openCompletion(grants,false);
  await within(dialog).findByText("فروش",{exact:true});
  expect(within(dialog).queryByRole("button",{name:"ثبت فروش"})).toBeNull();
 });
 it("keeps completion open with retry when loading fails",async()=>{
  const {dialog}=await openCompletion(grants,true,true);
  expect(await within(dialog).findByRole("button",{name:"تلاش دوباره"})).toBeTruthy();
 });
});

it("restores ranged delegated supply management on completion URL reload",async()=>{
 Element.prototype.scrollIntoView=vi.fn();
 window.history.replaceState({},"","/app/property-register/?id=101&reviewRequest=101");
 const fallback=stubApi();
 const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=String(input);
  if(url.includes("/supply-referrals/"))return jsonResponse({routes:[],available:[],message:"عرضه آزمایشی ارجاع مدیر رنج"});
  if(url.split('?')[0]==="/crm/api/property-cases/101/")return jsonResponse({...CASE,status:"COMPLETED",created_by:33,assigned_to:9,can_view_property:false});
  return fallback(input,init);
 });
 vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider permissions={["case.view","case.appraise","property.view","listing.view","listing.create","listing.edit"]}><PropertyRegisterPage csrfToken="token" role="consultant" currentUserId="9" recordId="101" navigate={vi.fn()}/></PermissionProvider>);
 expect(await screen.findByText("عرضه آزمایشی ارجاع مدیر رنج")).toBeTruthy();
 expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(false);
});
