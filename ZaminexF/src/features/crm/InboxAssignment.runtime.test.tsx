import React from "react";
import { JSDOM } from "jsdom";
import { afterEach, expect, it, vi } from "vitest";


vi.mock("../../shared/components/ui/JalaliDateTimeInput", () => ({
  JalaliDateTimeInput: ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) =>
    <label>{label}<input aria-label={label} value={value} onChange={event => onChange(event.target.value)} /></label>,
}));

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
  HTMLInputElement: dom.window.HTMLInputElement,
  HTMLTextAreaElement: dom.window.HTMLTextAreaElement,
  HTMLSelectElement: dom.window.HTMLSelectElement,
  HTMLOptGroupElement: dom.window.HTMLOptGroupElement,
  HTMLButtonElement: dom.window.HTMLButtonElement,
  Element: dom.window.Element,
  Node: dom.window.Node,
  Event: dom.window.Event,
  CustomEvent: dom.window.CustomEvent,
  NodeFilter: dom.window.NodeFilter,
  InputEvent: dom.window.InputEvent,
  MouseEvent: dom.window.MouseEvent,
  KeyboardEvent: dom.window.KeyboardEvent,
  MutationObserver: dom.window.MutationObserver,
  File: dom.window.File,
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  localStorage: dom.window.localStorage,
  sessionStorage: dom.window.sessionStorage,
});

const { cleanup, fireEvent, waitFor } = await import("@testing-library/react");
const { renderWithToast: render } = await import("../../shared/testing/renderWithToast");
const { Inbox } = await import("./pages/InboxPage");


afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("opens assignment before accepting a property lead and cancels without accepting", async () => {
  const requests: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input, init) => {
    const url = String(input);
    if (init?.method === "POST") requests.push(url);
    const body = url.includes("property-cases/inbox") ? [{ id: 101, code: "PC-101", inbox_kind: "LEAD_ACCEPTANCE", created_by: 9, version: 4 }]
      : url.includes("assignable-staff") ? [{ id: 9, full_name: "کارشناس آزمایشی", role: "AGENT" }] : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
  const view = render(<Inbox csrfToken="test" navigate={vi.fn()} />);
  fireEvent.click(await view.findByRole("button", { name: "پذیرش سرنخ" }));
  const dialog = await view.findByRole("dialog", { name: "پذیرش و ارجاع ملک" });
  expect(dialog.textContent).toContain("مهلت کارشناسی");
  expect(requests).toEqual([]);
  fireEvent.click(view.getByRole("button", { name: "انصراف" }));
  await waitFor(() => expect(view.queryByRole("dialog")).toBeNull());
  expect(requests).toEqual([]);
});


it("accepts and assigns together, retaining the dialog after a server error", async () => {
  const payloads: Array<Record<string, unknown>> = [];
  let fail = true;
  vi.stubGlobal("fetch", vi.fn(async (input, init) => {
    const url = String(input);
    if (init?.method === "POST") {
      payloads.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify(fail ? { detail: "خطای آزمایشی" } : {}), { status: fail ? 400 : 200, headers: { "Content-Type": "application/json" } });
    }
    const body = url.includes("property-cases/inbox") ? [{ id: 101, code: "PC-101", inbox_kind: "LEAD_ACCEPTANCE", created_by: 9, version: 4 }]
      : url.includes("assignable-staff") ? [{ id: 9, full_name: "کارشناس آزمایشی", role: "AGENT" }] : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  }));
  const view = render(<Inbox csrfToken="test" navigate={vi.fn()} />);
  fireEvent.click(await view.findByRole("button", { name: "پذیرش سرنخ" }));
  const dialog = await view.findByRole("dialog");
  await view.findByText("کارشناس آزمایشی");
  fireEvent.submit(dialog.querySelector("form")!);
  expect(await view.findByRole("alert")).toBeTruthy();
  expect(payloads).toHaveLength(0);
  const deadline = new Date(Date.now() + 86400000).toISOString();
  fireEvent.change(view.getByLabelText("مهلت کارشناسی (الزامی)"), { target: { value: deadline } });
  fireEvent.submit(dialog.querySelector("form")!);
  await view.findByText("خطای آزمایشی");
  expect(view.getByRole("dialog")).toBeTruthy();
  expect(payloads[0]).toEqual({ assigned_to: 9, due_at: deadline, version: 4 });
  fail = false;
  fireEvent.submit(dialog.querySelector("form")!);
  await waitFor(() => expect(view.queryByRole("dialog")).toBeNull());
  expect(payloads).toHaveLength(2);
  await view.findByText("سرنخ پذیرفته و به کارشناس ارجاع شد.");
});

it('accepts and assigns an inquiry from the inbox in the same request', async () => {
  const payloads: Array<Record<string,unknown>>=[];
  vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
    const url=String(input);
    if(init?.method==='POST') {
      expect(url).toContain('/crm/api/inquiries/55/accept_lead/');
      payloads.push(JSON.parse(String(init.body)));
      return new Response('{}',{status:200});
    }
    const body=url.includes('inquiries/inbox') ? [{id:55,code:'I-55',inbox_kind:'LEAD_ACCEPTANCE',created_by:9,version:2}]
      : url.includes('assignable-staff') ? [{id:9,full_name:'کارشناس آزمایشی',role:'AGENT'}] : [];
    return new Response(JSON.stringify(body),{status:200});
  }));
  const view=render(<Inbox csrfToken="test" navigate={vi.fn()}/>);
  fireEvent.click(await view.findByRole('button',{name:'پذیرش سرنخ'}));
  const dialog=await view.findByRole('dialog',{name:'پذیرش و ارجاع درخواست متقاضی'});
  await view.findByText('کارشناس آزمایشی');
  fireEvent.change(view.getByLabelText('مهلت پیگیری (الزامی)'),{target:{value:new Date(Date.now()+86400000).toISOString()}});
  fireEvent.submit(dialog.querySelector('form')!);
  await waitFor(()=>expect(payloads).toHaveLength(1));
  expect(payloads[0]).toMatchObject({assigned_to:9,version:2});
});
