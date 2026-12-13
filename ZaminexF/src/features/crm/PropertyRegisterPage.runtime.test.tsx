import React from "react";
import { JSDOM } from "jsdom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSupplyDraft, writeSupplyDraft } from "./lib/supplyDomain";

vi.mock("../../shared/components/ui/PropertyMapPicker", () => ({
  PropertyMapPicker: ({
    value,
    onChange,
  }: {
    value: [number, number] | null;
    onChange: (point: [number, number]) => void;
  }) => (
    <div>
      <output data-testid="map-value">{value ? value.join(",") : "empty"}</output>
      <button type="button" onClick={() => onChange([35.7219, 51.3347])}>انتخاب موقعیت نقشه</button>
    </div>
  ),
}));

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "https://crm.example.test/app/property-register/",
});
Object.defineProperty(globalThis, "navigator", {
  value: dom.window.navigator,
  configurable: true,
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  Node: dom.window.Node,
  NodeFilter: dom.window.NodeFilter,
  DocumentFragment: dom.window.DocumentFragment,
  CustomEvent: dom.window.CustomEvent,
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLButtonElement: dom.window.HTMLButtonElement,
  HTMLOptGroupElement: dom.window.HTMLOptGroupElement,
  HTMLOptionElement: dom.window.HTMLOptionElement,
  HTMLSelectElement: dom.window.HTMLSelectElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  Element: dom.window.Element,
  Event: dom.window.Event,
  InputEvent: dom.window.InputEvent,
  MouseEvent: dom.window.MouseEvent,
  KeyboardEvent: dom.window.KeyboardEvent,
  MutationObserver: dom.window.MutationObserver,
  File: dom.window.File,
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  localStorage: dom.window.localStorage,
  sessionStorage: dom.window.sessionStorage,
});

const { cleanup, fireEvent, render: rtlRender, waitFor } = await import("@testing-library/react");
const { PermissionProvider } = await import("../../shared/lib/permissions");
const render = (ui: React.ReactElement, extra: string[] = []) => rtlRender(<PermissionProvider permissions={["case.create","case.appraise","basics.manage",...extra]}>{ui}</PermissionProvider>);
const { PropertyRegisterPage } = await import("./pages/PropertyRegisterPage");

let previewSequence = 0;

const baseCase = {
  id: 101,
  code: "PC-101",
  contact: 11,
  contact_name: "مالک آزمون",
  contact_phone: "09121112233",
  scope: 1,
  scope_name: "رنج شمال",
  sales_range: 1,
  sales_range_name: "رنج شمال",
  lead_status: "ACCEPTED",
  acceptance_status: "ACCEPTED",
  status: "ACTIVE",
  stage: "appraisal",
  assigned_to: 9,
  assigned_to_name: "مشاور آزمون",
  property_title: "",
  description: "آپارتمان آزمون",
  version: 4,
  resulting_property: 88,
  appraisal: { report_text: "", visit_notes: "", findings: {}, is_complete: false },
};

beforeEach(() => {
  // JSDOM omits the browser scrolling API; keep the product behavior intact.
  Object.defineProperty(dom.window.HTMLElement.prototype, "scrollIntoView", { configurable: true, writable: true, value: vi.fn() });
  dom.window.localStorage.clear();
  dom.window.sessionStorage.clear();
  dom.window.history.replaceState({}, "", "/app/property-register/?id=101");
  previewSequence = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:property-preview-${++previewSequence}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("property registration form upload and review ordering", () => {
  it.each(["none", "close", "save"])("persists hierarchical location, uses map coordinates, and does not submit review until image retry succeeds (%s)", async (supplyAction) => {
    const withSupply = supplyAction !== "none";
    let caseVersion = 4;
    let uploadFails = true;
    let finishFinalization: (()=>void)|undefined;
    const timeline: string[] = [];
    const workspacePayloads: Array<Record<string, unknown>> = [];
    const uploadKeys: string[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return new Response(JSON.stringify({restricted:false,ranges:[]}));
      const method = String(init?.method || "GET").toUpperCase();
      if (url.includes('/supply-referrals/')) return new Response(JSON.stringify({property:{id:88,title:'ملک مربوط به عرضه آزمایشی',image_url:'/media/example.png',can_view_property:true},completion_range_id:1,routes:[{id:71,listing:81,sales_range:1,has_supply_data:false,listing_title:'عرضه آزمایشی همین ملک',deal_type_name:'رهن و اجاره',sales_range_name:'رهن و اجاره',can_edit_supply:true,ranges:[],agents:[]}],available:[],message:''}));
      if (url.includes('/crm/api/listings/81/')) return new Response(JSON.stringify({id:81,version:1,status:'DRAFT',terms:{},termsSchema:{fields:[]},can_edit_supply:true}));

      if (method === "POST" && url.includes("/save_workspace/")) {
        timeline.push("save_workspace");
        workspacePayloads.push(JSON.parse(String(init?.body || "{}")));
        caseVersion += 1;
        return new Response(JSON.stringify({ ...baseCase, version: caseVersion, property_id: 88, resulting_property: 88 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (method === "POST" && url.includes("/properties/api/properties/88/images/")) {
        timeline.push("upload_image");
        uploadKeys.push((init?.headers as Record<string, string>)?.["Idempotency-Key"] || "");
        if (uploadFails) {
          return new Response(JSON.stringify({ detail: "mock image upload failure" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify([{ id: 900, url: "/media/test.png", sort_order: 0 }]), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (method === "POST" && url.includes("/properties/api/properties/88/videos/")) {
        timeline.push("upload_video");
        expect((init?.body as FormData).get("videos")).toBeTruthy();
        return new Response(JSON.stringify([{id: 901, url: "/properties/api/properties/88/videos/901/content/"}]), {status: 201});
      }
      if (method === "POST" && url.includes("/finalize-appraisal/")) {
        timeline.push("submit_review");
        await new Promise<void>(resolve=>{finishFinalization=resolve;});
        return new Response(JSON.stringify({ id: 501, version: 1, completion: {status:"COMPLETED",property_id:88,supply_flow:withSupply,supplies:withSupply?[{listing:81,deal_type_name:"رهن و اجاره",can_edit_supply:true}]:[]} }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.includes("/basics/api/districts/resolve/")) {
        expect(JSON.parse(String(init?.body))).toEqual({city: 2, province: 1, display_name: "محله آزمایشی"});
        return new Response(JSON.stringify({id: 8, name: "test-district", displayName: "محله آزمایشی", city: 2, province: 1, created: true}));
      }
      if (url.includes("/basics/api/locations/")) {
        return new Response(JSON.stringify([
          { id: 1, name: "tehran", displayName: "تهران", cities: [
            { id: 2, name: "tehran-city", displayName: "تهران", districts: [
              { id: 3, name: "jordan", displayName: "جردن" },
            ] },
          ] },
        ]), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.includes("/basics/api/catalog/")) {
        return new Response(JSON.stringify({
          usages: [{ id: 5, name: "residential", displayName: "مسکونی" }],
          propertyTypes: [
            { id: 6, name: "apartment", displayName: "آپارتمان", propertyUsage: 5, propertyUsageName: "مسکونی" },
            { id: 7, name: "land", displayName: "زمین", propertyUsage: 5, propertyUsageName: "مسکونی" },
          ],
          dealTypes: [],
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.includes("/basics/api/schema/property-form/")) {
        const landSchema = url.includes("propertyType=7");
        return new Response(JSON.stringify({
          fields: landSchema ? [
            {
              id: 3,
              name: "land_area",
              displayName: "متراژ زمین",
              dataType: "integer",
              inputType: "default",
              unit: "متر مربع",
              isFacility: false,
              isCore: false,
              coreField: "",
              isRequired: true,
              sortOrder: 0,
              options: [],
            },
            {
              id: 4,
              name: "frontage",
              displayName: "بر زمین",
              dataType: "decimal",
              inputType: "default",
              unit: "متر",
              isFacility: false,
              isCore: false,
              coreField: "",
              isRequired: false,
              sortOrder: 1,
              options: [],
            },
          ] : [
            {
              id: 1,
              name: "area",
              displayName: "متراژ اصلی",
              dataType: "integer",
              inputType: "default",
              unit: "متر مربع",
              isFacility: false,
              isCore: true,
              coreField: "area",
              isRequired: true,
              sortOrder: 0,
              options: [],
            },
            {
              id: 2,
              name: "parking_count",
              displayName: "تعداد پارکینگ",
              dataType: "integer",
              inputType: "default",
              unit: "",
              isFacility: false,
              isCore: false,
              coreField: "",
              isRequired: true,
              sortOrder: 1,
              options: [],
            },
          ],
          facilities: [],
        }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/properties/api/properties/88/")) {
        return new Response(JSON.stringify({
          id: 88,
          title: "آپارتمان آزمون",
          type: "APARTMENT",
          propertyTypeRef: 6,
          propertyUsage: 5,
          districtId: null,
          address: "",
          area: 0,
          beds: 0,
          floor: null,
          constructionYear: null,
          latitude: null,
          longitude: null,
          attributes: {},
          images: [],
          parties: [],
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.includes("/crm/api/property-cases/101/")) {
        return new Response(JSON.stringify({ ...baseCase, version: caseVersion }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/crm/api/property-cases/") || url.includes("/crm/api/contacts/") ||
          url.includes("/crm/api/scope-memberships/") || url.includes("/crm/api/deal-types/") ||
          url.includes("/crm/api/scopes/") || url.includes("/crm/api/properties/88/listings/")) {
        return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(JSON.stringify({ detail: `Unexpected request: ${method} ${url}` }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const view = render(
      <PropertyRegisterPage
        csrfToken="test-csrf"
        role="consultant"
        currentUserId={9}
        recordId="101"
        navigate={vi.fn()}
      />,
      withSupply ? ["case.view","property.view","listing.view","listing.edit"] : [],
    );

    await view.findByRole("heading", { name: /مرحلهٔ ۳: تکمیل مشخصات ملک/ });
    await waitFor(() => expect(view.getByRole("button", { name: "انتخاب استان" })).toBeTruthy());
    await view.findByText("تعداد پارکینگ");
    const toastSpy = vi.spyOn(await import("../../shared/lib/utils"), "toast");
    fireEvent.click(view.getByRole("button", { name: "تکمیل کارشناسی و بستن پرونده" }));
    for (const message of ["نشانی دقیق ملک الزامی است.", "انتخاب استان الزامی است.", "انتخاب شهر الزامی است.", "انتخاب محله الزامی است.", "متراژ ملک باید عددی بزرگ‌تر از صفر باشد.", "متن گزارش کارشناسی الزامی است.", "تکمیل «تعداد پارکینگ» الزامی است."]) {
      await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({type: "error", message: expect.stringContaining(message)})));
    }
    expect(timeline).toEqual([]);

    // Step 5 renders four visually separated blocks — attributes → address/location → photos →
    // owners/report/notes — so three rules must sit between them, in that order.
    expect(view.container.querySelectorAll('[role="separator"][aria-hidden="true"]')).toHaveLength(3);
    const stepText = view.container.textContent || "";
    const blockMarkers = [
      "ویژگی‌های ملک",
      "موقعیت سلسله‌مراتبی ملک",
      "عکس و ویدئو",
      "مالکان و نمایندگان قانونی ملک",
    ];
    const positions = blockMarkers.map((marker) => stepText.indexOf(marker));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);

    const propertyTypeSelect = view.getByLabelText("نوع مرجع ملک").parentElement!.querySelector("select.sr-only")!;
    fireEvent.change(propertyTypeSelect, { target: { value: "7" } });
    await view.findByText(/متراژ زمین/);
    expect(view.queryByText("تعداد اتاق")).toBeNull();
    expect(view.queryByText("طبقه")).toBeNull();
    expect(view.queryByText("سال ساخت")).toBeNull();
    fireEvent.change(propertyTypeSelect, { target: { value: "6" } });
    await view.findByText("تعداد پارکینگ");

    fireEvent.click(view.getByRole("button", { name: "انتخاب استان" }));
    fireEvent.click(await view.findByRole("button", { name: "تهران" }));
    fireEvent.click(view.getByRole("button", { name: "انتخاب شهر" }));
    const tehranButtons = await view.findAllByRole("button", { name: "تهران" });
    fireEvent.click(tehranButtons[tehranButtons.length - 1]);
    fireEvent.change(view.getByPlaceholderText("خیابان، کوچه، پلاک و واحد"), {target: {value: "نشانی آزمایشی حفظ شود"}});
    fireEvent.click(view.getByRole("button", { name: "انتخاب محله" }));
    fireEvent.change(view.getByPlaceholderText("جستجوی محله…"), {target: {value: "محله آزمایشی"}});
    fireEvent.click(view.getByRole("button", {name: "افزودن «محله آزمایشی»"}));
    await waitFor(() => expect(readSupplyDraft("consultant:9", 101)?.fields).toMatchObject({provinceId: "1", cityId: "2", districtId: "8", neighborhood: "محله آزمایشی", address: "نشانی آزمایشی حفظ شود"}));
    fireEvent.click(await view.findByRole("button", {name: "محله آزمایشی"}));
    fireEvent.click(await view.findByRole("button", { name: "جردن" }));

    await waitFor(() => {
      expect(readSupplyDraft("consultant:9", 101)?.fields).toMatchObject({
        provinceId: "1",
        cityId: "2",
        districtId: "3",
        neighborhood: "جردن",
      });
    });

    fireEvent.click(view.getByRole("button", { name: "انتخاب موقعیت نقشه" }));
    expect(view.getByTestId("map-value").textContent).toBe("35.7219,51.3347");
    fireEvent.change(view.getByPlaceholderText("مثال: 35.7219"), { target: { value: "not-a-coordinate" } });
    expect(view.getByTestId("map-value").textContent).toBe("empty");
    fireEvent.click(view.getByRole("button", { name: "انتخاب موقعیت نقشه" }));
    fireEvent.change(view.getByPlaceholderText("خیابان، کوچه، پلاک و واحد"), {
      target: { value: "تهران، جردن، خیابان آزمون" },
    });
    const areaLabel = view.getByText("متراژ به متر مربع (الزامی)");
    fireEvent.change(areaLabel.parentElement!.querySelector("input")!, { target: { value: "120" } });
    fireEvent.change(view.getByPlaceholderText(/کیفیت ساخت، نورگیری/), {
      target: { value: "گزارش کامل کارشناسی" },
    });
    const imageInput = view.container.querySelector('input[type="file"]') as HTMLInputElement;
    const imageFile = new File(["image-bytes"], "property.png", { type: "image/png" });
    fireEvent.change(imageInput, { target: { files: [imageFile] } });
    fireEvent.change(view.getByLabelText("انتخاب ویدئو"), {target: {files: [new File(["video-bytes"], "property.mp4", {type: "video/mp4"})]}});
    expect(await view.findByAltText("پیش‌نمایش ۱")).toBeTruthy();

    // The queue is a horizontal strip of draggable cards: delete on the right, handle on the left.
    const secondFile = new File(["image-bytes-2"], "second.png", { type: "image/png" });
    fireEvent.change(imageInput, { target: { files: [secondFile] } });
    const queue = await view.findByTestId("gallery-queue");
    expect(queue.className).toContain("flex-nowrap");
    expect(queue.className).toContain("overflow-x-auto");
    await waitFor(() => expect(queue.children).toHaveLength(2));
    const cards = Array.from(queue.children) as HTMLElement[];
    expect(cards.every((card) => card.getAttribute("draggable") === "true")).toBe(true);
    const firstCard = cards[0];
    expect(firstCard.querySelector('button[aria-label="حذف property.png"]')).toBeTruthy();
    expect(firstCard.querySelector('[title="جابه‌جایی با کشیدن"]')).toBeTruthy();

    const srcOf = (card: HTMLElement) => card.querySelector("img")?.getAttribute("src");
    const firstSrcBefore = srcOf(cards[0]);
    const secondSrcBefore = srcOf(cards[1]);
    expect(firstSrcBefore).not.toBe(secondSrcBefore);

    // Dropping the second photo on the first slot moves it in front of the other.
    fireEvent.dragStart(cards[1], { dataTransfer: { effectAllowed: "move", setData: () => undefined } });
    fireEvent.dragOver(cards[0], { dataTransfer: { dropEffect: "move" } });
    fireEvent.drop(cards[0], { dataTransfer: { getData: () => "1" } });
    await waitFor(() => {
      const reordered = Array.from(view.getByTestId("gallery-queue").children) as HTMLElement[];
      expect(srcOf(reordered[0])).toBe(secondSrcBefore);
      expect(srcOf(reordered[1])).toBe(firstSrcBefore);
    });
    // The order is what gets submitted: the queue array itself moved.
    expect(view.getByLabelText("حذف second.png")).toBeTruthy();
    fireEvent.click(view.getByLabelText("حذف second.png"));
    await waitFor(() => expect(view.queryByLabelText("حذف second.png")).toBeNull());
    expect(view.getByAltText("پیش‌نمایش ۱")).toBeTruthy();

    const submitButton = view.getByRole("button", { name: "تکمیل کارشناسی و بستن پرونده" });
    const address = view.getByPlaceholderText("خیابان، کوچه، پلاک و واحد");
    fireEvent.change(address, { target: { value: "   " } });
    fireEvent.click(submitButton);
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      type: "error", message: expect.stringContaining("نشانی دقیق ملک الزامی است."),
    })));
    expect(address.getAttribute("aria-invalid")).toBe("true");
    expect(timeline).toEqual([]);
    toastSpy.mockClear();
    fireEvent.click(submitButton);
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
      type: "error", message: expect.stringContaining("نشانی دقیق ملک الزامی است."),
    })));
    fireEvent.change(address, { target: { value: "تهران، جردن، خیابان آزمون" } });
    expect(address.getAttribute("aria-invalid")).toBe("false");
    fireEvent.click(submitButton);
    expect(await view.findByText("تکمیل «تعداد پارکینگ» الزامی است.")).toBeTruthy();
    expect(timeline).toEqual([]);
    const parkingCount = view.getByText("تعداد پارکینگ").parentElement!.querySelector("input")!;
    fireEvent.change(parkingCount, { target: { value: "1" } });
    fireEvent.click(submitButton);
    await waitFor(() => expect(view.getByText("mock image upload failure")).toBeTruthy());
    expect(timeline).toEqual(["save_workspace", "upload_image"]);
    expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({type: "error", message: "mock image upload failure"}));
    expect(timeline).not.toContain("submit_review");
    expect(workspacePayloads[0]).toMatchObject({
      district: 3,
      neighborhood: "جردن",
      property_type_ref: 6,
      property_usage: 5,
      latitude: 35.7219,
      longitude: 51.3347,
      area: 120,
      attributes: { parking_count: "1" },
    });
    expect(workspacePayloads[0]).not.toHaveProperty("rooms");
    expect(workspacePayloads[0]).not.toHaveProperty("floor");
    expect(workspacePayloads[0]).not.toHaveProperty("built_year");

    uploadFails = false;
    fireEvent.click(view.getByRole("button", { name: "تکمیل کارشناسی و بستن پرونده" }));
    await waitFor(() => expect(timeline).toContain("submit_review"));
    expect(view.getByRole("dialog",{name:"در حال تکمیل ثبت ملک"})).toBeTruthy();
    expect(view.queryByRole("dialog",{name:"کارشناسی تکمیل و پرونده بسته شد"})).toBeNull();
    finishFinalization!();
    await waitFor(()=>expect(view.queryByRole("dialog",{name:"در حال تکمیل ثبت ملک"})).toBeNull());
    if (withSupply) {
      const editor = await view.findByRole('dialog',{name:'ثبت رهن و اجاره'});
      const summary = await view.findByRole('dialog',{name:'مدیریت فایل‌های عرضه'});
      expect(summary.className).toContain('max-w-3xl');
      expect(summary.textContent).toContain('PC-101');
      expect(summary.textContent).toContain('مالک آزمون');
      expect(summary.textContent).toContain('وضعیت پرونده: تکمیل‌شده');
      expect(summary.textContent).toContain('ملک مربوط به عرضه آزمایشی');
      expect(summary.textContent).toContain('عرضه آزمایشی همین ملک');
      expect(editor.className).toContain('max-w-2xl');
      expect(view.getAllByRole('dialog')).toHaveLength(2);
      if (supplyAction === 'close') fireEvent.click(editor.querySelector('button[aria-label="بستن پنجره"]')!);
      else fireEvent.click(await view.findByRole('button',{name:'ثبت اطلاعات عرضه'}));
      await waitFor(()=>expect(view.queryByRole('dialog',{name:'ثبت رهن و اجاره'})).toBeNull());
      expect(view.getByRole('dialog',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
      expect(await view.findByText('عرضه آزمایشی همین ملک')).toBeTruthy();
      expect(fetchMock.mock.calls.filter(([url,init])=>String(url).includes('/supply-referrals/')&&init?.method==='POST')).toHaveLength(0);
    }
    expect(timeline.slice(-4)).toEqual(["save_workspace", "upload_image", "upload_video", "submit_review"]);
    expect(uploadKeys).toHaveLength(2);
    expect(uploadKeys[0]).toBeTruthy();
    expect(uploadKeys[1]).toBe(uploadKeys[0]);
  // This scenario covers location, workspace, two media uploads, retry and review.
  // Keep the per-action assertions; allow shared test workers time for the full flow.
  }, 10000);
});


describe("appraisal assignee access", () => {
  it.each(["range_manager", "admin"])("shows saved details only to an unassigned %s", async (role) => {
    vi.stubGlobal("fetch", vi.fn(async (input) => {
      const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return new Response(JSON.stringify({restricted:false,ranges:[]}));
      let body: unknown = [];
      if (url.includes("/property-cases/101/")) body = baseCase;
      else if (url.includes("/properties/api/properties/88/")) body = { id: 88, title: "ملک آزمایشی", images: [], parties: [] };
      else if (url.includes("/catalog/")) body = { usages: [], propertyTypes: [], dealTypes: [] };
      else if (url.includes("/property-form/")) body = { fields: [], facilities: [] };
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    }));
    const view = render(<PropertyRegisterPage csrfToken="test" role={role as "range_manager" | "admin"} currentUserId={77} recordId="101" navigate={vi.fn()} />);
    await view.findByRole("heading", { name: /مرحلهٔ ۳/ });
    expect(view.queryByRole("button", { name: "ذخیره پیش‌نویس کارشناسی" })).toBeNull();
    expect(view.queryByRole("button", { name: "تکمیل کارشناسی و بستن پرونده" })).toBeNull();
    expect(view.container.querySelector("textarea")).toBeNull();
    await view.findByRole("region", { name: "جزئیات کامل کارشناسی" });
  });
});


it.each([null, "", "09129998877"])("prefills the lead owner's phone without replacing a saved phone (%s)", async (savedPhone) => {
  if (savedPhone !== null) writeSupplyDraft("consultant:9", 101, {
    parties: [
      { contactId: 11, fullName: "مالک آزمون", phone: savedPhone, role: "OWNER", isPrimary: true },
      { contactId: 22, fullName: "مالک دیگر", phone: "", role: "OWNER" },
    ],
  }, 4);
  vi.stubGlobal("fetch", vi.fn(async (input) => {
    const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return new Response(JSON.stringify({restricted:false,ranges:[]}));
    let body: unknown = [];
    if (url.includes("/property-cases/101/")) body = baseCase;
    else if (url.includes("/properties/api/properties/88/")) body = { id: 88, images: [], parties: [] };
    else if (url.includes("/catalog/")) body = { usages: [], propertyTypes: [], dealTypes: [] };
    else if (url.includes("/property-form/")) body = { fields: [], facilities: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
  const view = render(<PropertyRegisterPage csrfToken="test" role="consultant" currentUserId={9} recordId="101" navigate={vi.fn()} />);
  await view.findByRole("heading", { name: /مرحلهٔ ۳/ });
  await waitFor(() => expect((view.getAllByPlaceholderText("شماره تماس")[0] as HTMLInputElement).value).toBe(savedPhone || "09121112233"));
  if (savedPhone !== null) expect((view.getAllByPlaceholderText("شماره تماس")[1] as HTMLInputElement).value).toBe("");
});


describe("automatic reception step visibility", () => {
  it.each([[true, 0], [false, 0], [true, 1], [false, 1], [true, 2], [false, 2]] as const)("uses effective range and policy for the next new case (auto=%s, ranges=%s)", async (automatic, rangeCount) => {
    vi.stubGlobal("fetch", vi.fn(async (input) => {
      const url = String(input);
    if (url.includes("/crm/api/scopes/registration-options/")) return new Response(JSON.stringify({restricted:false,ranges:[]}));
      let body: unknown = [];
      if (url.includes("/scopes/form-options/")) body = Array.from({length: rangeCount}, (_, index) => ({id: index + 1, name: `رنج آزمایشی ${index + 1}`, is_active: true}));
      else if (url.includes("/workflow-settings/policy/")) body = { auto_accept_property_leads: automatic, auto_accept_inquiries: false };
      else if (url.includes("/property-cases/101/")) body = { ...baseCase, lead_auto_accepted: true };
      else if (url.includes("/properties/api/properties/88/")) body = { id: 88, images: [], parties: [] };
      else if (url.includes("/catalog/")) body = { usages: [], propertyTypes: [], dealTypes: [] };
      else if (url.includes("/property-form/")) body = { fields: [], facilities: [] };
      return new Response(JSON.stringify(body), { status: 200 });
    }));
    const view = render(<PropertyRegisterPage csrfToken="test" role="consultant" currentUserId={9} navigate={vi.fn()} />);
    await view.findByRole("heading", { name: /مرحلهٔ ۲/ });
    expect(view.queryByRole("button", { name: "مشاهده مرحله تأیید و تعیین مسئول" })).toBeNull();
    fireEvent.click(view.getByRole("button", { name: "شروع پروندهٔ جدید" }));
    await view.findByText("ثبت اطلاعات اولیه و مالک");
    const reception = () => view.queryByRole("button", {name: "مشاهده مرحله تأیید و تعیین مسئول"});
    await waitFor(() => expect(Boolean(reception())).toBe(rangeCount === 1 && !automatic));
    if (rangeCount === 1) {
      expect(view.getByLabelText('رنج پرونده').textContent).toContain('رنج آزمایشی 1');
      expect(view.queryByRole('combobox', {name:'رنج پرونده (الزامی)'})).toBeNull();
    } else if (rangeCount === 2) {
      fireEvent.keyDown(view.getByRole('combobox', {name:'رنج پرونده (الزامی)'}), {key:'Enter'});
      fireEvent.click(await view.findByRole('option', {name:'رنج آزمایشی 2'}));
      await waitFor(() => expect(Boolean(reception())).toBe(!automatic));
    }
  });
});

vi.mock("../../shared/lib/marketingChannels", async importOriginal => ({
  ...await importOriginal<typeof import("../../shared/lib/marketingChannels")>(),
  useMarketingChannels: () => ({ rows: [
    {id:1,code:"WEBSITE",label:"وب‌سایت",kind:"publish",is_active:true,retired:false},
    {id:2,code:"OWNER_REFERRAL",label:"معرفی مالک",kind:"incoming",is_active:true,retired:false},
  ], loading:false, error:"" }),
}));
