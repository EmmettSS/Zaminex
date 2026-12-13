import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import { InquiryRegisterPage } from "./pages/InquiryRegisterPage";
import { ALL_PERMISSION_CODES, PermissionProvider } from "../../shared/lib/permissions";

async function selectSaleNeed(){
 Element.prototype.scrollIntoView = vi.fn();
 await waitFor(()=>expect(screen.queryByRole('combobox',{name:'نوع معامله'}) || screen.queryAllByText('فروش',{exact:true})[0]).toBeTruthy());
 const combo=screen.queryByRole('combobox',{name:'نوع معامله'});
 if(!combo)return;
 fireEvent.keyDown(combo,{key:'Enter'});
 fireEvent.click(await screen.findByRole('option',{name:'فروش'}));
}


function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const CONTACTS = [
  { id: 5, full_name: "متقاضی آزمون", national_code: "0012345678", phones: [{ id: 1, phone: "09121112233", is_primary: true }] },
  // The same person stored twice: it must be listed once.
  { id: 6, full_name: "متقاضی آزمون", national_code: "0012345678", phones: [{ id: 2, phone: "09121112233", is_primary: true }] },
  { id: 7, full_name: "متقاضی دیگر", national_code: "0087654321", phones: [{ id: 3, phone: "09354445566", is_primary: true }] },
];

describe("inquiry registration applicant picker", () => {
  const originalFetch = globalThis.fetch;
  let posted: Array<Record<string, unknown>>;

  beforeEach(() => {
    posted = [];
    window.localStorage.clear();
    window.history.replaceState({}, "", "/app/crm/inquiry-register/");
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);if(url.includes("/intake-options/"))return jsonResponse({routes:[]});if (url.includes("/scopes/registration-options/")) return jsonResponse({restricted:false,ranges:[]});
      if (String(init?.method || "GET").toUpperCase() === "POST" && url.includes("/crm/api/inquiries/")) {
        posted.push(JSON.parse(String(init?.body || "{}")) as Record<string, unknown>);
        return jsonResponse({ id: 91, code: "INQ-91", contact_name: "متقاضی آزمون", stage: "lead", version: 1 }, 201);
      }
      if (url.includes("/deal-types/")) return jsonResponse([{id:1,display_name:"فروش",is_active:true}]);
      if (url.includes("/crm/api/scopes/")) return jsonResponse({ results: [{ id: 1, name: "رنج آزمایشی", is_active: true }] });
      if (url.includes("/crm/api/contacts/")) {
        const search = new URL(url, "http://localhost").searchParams.get("search") || "";
        const rows = CONTACTS.filter(person => !search || person.full_name.includes(search) || person.phones.some(phone => phone.phone.includes(search)));
        return jsonResponse({ count: rows.length, next: null, previous: null, results: rows });
      }
      return jsonResponse({ count: 0, next: null, previous: null, results: [] });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function renderPage(role: "admin" | "consultant" = "admin") {
    return render(
      <PermissionProvider permissions={ALL_PERMISSION_CODES}>
        <InquiryRegisterPage csrfToken="token" navigate={() => undefined} role={role} currentUserId="1" />
      </PermissionProvider>,
    );
  }

  it("offers the applicant as a searchable picker with each person listed once", async () => {
    renderPage();

    // The create step no longer uses a plain select: it is the same combobox as the rest of the panel.
    const trigger = await screen.findByRole("button", { name: /انتخاب از اشخاص موجود/ }, { timeout: 8000 });
    fireEvent.click(trigger);

    const search = await screen.findByLabelText("جست‌وجوی اشخاص");
    const options = () => screen.getAllByRole("button", { name: /متقاضی.*کد ملی/ });
    await waitFor(() => expect(options()).toHaveLength(3), { timeout: 8000 });
    // Independent CRM identities remain selectable even with matching names and phones.
    expect(screen.getAllByText("متقاضی آزمون")).toHaveLength(2);

    fireEvent.change(search, { target: { value: "0935" } });
    await waitFor(() => expect(options()).toHaveLength(1));
    expect(options()[0].textContent).toContain("متقاضی دیگر");
  });

  it("submits the chosen applicant id to the inquiries endpoint", async () => {
    renderPage("consultant");

    fireEvent.click(await screen.findByRole("button", { name: /انتخاب از اشخاص موجود/ }, { timeout: 8000 }));
    const option = await screen.findByRole("button", { name: /متقاضی دیگر.*کد ملی/ }, { timeout: 8000 });
    fireEvent.click(option);

    // The picked person is echoed in the trigger itself.
    expect(screen.getByText("متقاضی دیگر")).toBeTruthy();

    const submit = screen.getByRole("button", { name: "ثبت درخواست و ادامه" });
    expect((submit as HTMLButtonElement).disabled).toBe(false);
    await selectSaleNeed();
    fireEvent.click(submit);

    await waitFor(() => expect(posted).toHaveLength(1), { timeout: 8000 });
    expect(posted[0].contact).toBe(7);
    expect(posted[0].preferences).toEqual([expect.objectContaining({deal_type:1})]);
  });
  it("saves the needs before opening mandatory range and neighborhood assignment",async()=>{
    const original=globalThis.fetch;let complete=false;const decisions:unknown[]=[];
    const record={id:91,code:'INQ-91',contact_name:'متقاضی آزمون',status:'ACTIVE',stage:'reception',version:1,has_range_routes:true,needs_confirmed_at:'2026-11-24',routing_ready:false,preferences:[{id:501,deal_type:1,districts:[10]}]};
    globalThis.fetch=vi.fn(async(input,init)=>{
      const url=String(input);
      if(url.includes('/routing-setup/')){const body=JSON.parse(String(init?.body));if(body.route_choices){decisions.push(body);complete=true;return jsonResponse({routes:[],inquiry:{...record,version:2,routing_ready:true}});}return jsonResponse({routes:[{preference:501,deal_type:1,district:10,ranges:[{id:2,name:'رنج آزمایشی',mode:'manager',agents:[{id:9,name:'کارشناس مقصد'}]},{id:3,name:'رنج دوم',mode:'manager',agents:[]}]}],inquiry:record});}
      if(url.includes('/crm/api/inquiries/91/')&&init?.method!=='POST')return jsonResponse({...record,routing_ready:complete,version:complete?2:1});
      return original(input,init);
    }) as typeof fetch;
    const view=renderPage();
    fireEvent.click(await screen.findByRole('button',{name:/انتخاب از اشخاص موجود/}));
    fireEvent.click(await screen.findByRole('button',{name:/متقاضی دیگر.*کد ملی/}));await selectSaleNeed();
    fireEvent.click(screen.getByRole('button',{name:'ثبت درخواست و ادامه'}));
    await waitFor(()=>expect(posted).toHaveLength(1));
    view.rerender(<PermissionProvider permissions={ALL_PERMISSION_CODES}><InquiryRegisterPage csrfToken="token" navigate={()=>undefined} role="admin" currentUserId="1" recordId="91" /></PermissionProvider>);
    await screen.findByRole('dialog',{name:'انتخاب رنج محلات هم‌پوشان'});
    expect(posted).toHaveLength(1);expect(posted[0]).toMatchObject({contact:7});expect(posted[0]).not.toHaveProperty('route_choices');
    const range = await screen.findByRole('combobox', {name:/^رنج /});
    fireEvent.keyDown(range, {key:'Enter'});
    fireEvent.click(await screen.findByRole('option', {name:'رنج آزمایشی', exact:true}));
    fireEvent.click(screen.getByRole('button',{name:'ادامه به ارجاع نیازها'}));
    expect(screen.getByText('کارشناس: کارشناس مقصد')).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع‌ها'}));
    await waitFor(()=>expect(decisions).toHaveLength(1));
    expect(decisions[0]).toMatchObject({route_choices:[{preference:501,districts:[10],sales_range:2,assigned_to:9}]});
  });

});
