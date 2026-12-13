import React from "react";
import { JSDOM } from "jsdom";
import { afterEach, expect, it, vi } from "vitest";
import { manualReception, showReception } from "./lib/workflowPolicy";

const dom = new JSDOM("<!doctype html><html><body></body></html>", {url:"https://crm.example.test/app/inbox/"});
Object.defineProperty(globalThis, "navigator", {value: dom.window.navigator, configurable:true});
Object.assign(globalThis, {window:dom.window, document:dom.window.document, HTMLElement:dom.window.HTMLElement, HTMLOptGroupElement:dom.window.HTMLOptGroupElement, Node:dom.window.Node, Event:dom.window.Event, MutationObserver:dom.window.MutationObserver});
const {render, cleanup, waitFor} = await import("@testing-library/react");
const {Inbox} = await import("./pages/InboxPage");
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});

for (const property of [false,true]) for (const inquiry of [false,true]) {
 it(`shows only manual reception sections: property=${property}, inquiry=${inquiry}`, async()=>{
  const policy = {auto_accept_property_leads:property,auto_accept_inquiries:inquiry};
  expect(manualReception(policy,"property")).toBe(!property);
  expect(manualReception(policy,"inquiry")).toBe(!inquiry);
  expect(showReception(policy)).toBe(!(property && inquiry));
  vi.stubGlobal("fetch",vi.fn(async(input)=>new Response(JSON.stringify(String(input).includes("workflow-settings/policy") ? policy : []),{status:200,headers:{"Content-Type":"application/json"}})));
  const view=render(<Inbox csrfToken="test" navigate={vi.fn()}/>);
  await waitFor(()=>{
   expect(!!view.queryByText("پرونده‌های ملک")).toBe(!property);
   expect(!!view.queryByText("درخواست‌های متقاضی")).toBe(!inquiry);
   expect(!!view.queryByText(/پذیرش هر دو نوع پرونده خودکار است/)).toBe(property && inquiry);
  });
 });
}

it('updates the direct inbox when policy changes in this session',async()=>{
 let automatic=false;
 vi.stubGlobal("fetch",vi.fn(async(input)=>new Response(JSON.stringify(String(input).includes("workflow-settings/policy") ? {auto_accept_property_leads:automatic,auto_accept_inquiries:automatic} : []),{status:200,headers:{"Content-Type":"application/json"}})));
 const view=render(<Inbox csrfToken="test" navigate={vi.fn()}/>);
 await waitFor(()=>expect(view.queryByText("پرونده‌های ملک")).toBeTruthy());
 automatic=true;
 window.dispatchEvent(new window.Event("zaminex:workflow-policy-changed"));
 await waitFor(()=>{
  expect(view.queryByText("پرونده‌های ملک")).toBeNull();
  expect(view.queryByText(/پذیرش هر دو نوع پرونده خودکار است/)).toBeTruthy();
 });
});

it('hides historical inquiry reception using the case marker even when global policy is off',async()=>{
 const {InquiryRegisterPage}=await import("./pages/InquiryRegisterPage");
 vi.stubGlobal("fetch",vi.fn(async(input)=>{
  const path=String(input).split('?')[0];if (path.includes("/scopes/registration-options/")) return new Response(JSON.stringify({restricted:false,ranges:[]}));
  const body=path==="/crm/api/inquiries/61/" ? {id:61,code:"I-61",contact:5,contact_name:"آزمایشی",lead_status:"ACCEPTED",lead_auto_accepted:true,assigned_to:7,acceptance_status:"ACCEPTED",stage:"matching",status:"ACTIVE",version:1,preferences:[]}
   :path.includes("workflow-settings/policy") ? {auto_accept_property_leads:false,auto_accept_inquiries:false} : {results:[],next:null};
  return new Response(JSON.stringify(body),{status:200,headers:{"Content-Type":"application/json"}});
 }));
 const view=render(<PermissionProvider permissions={["inquiry.view","inquiry.manage"]}><InquiryRegisterPage csrfToken="test" role="consultant" currentUserId="7" recordId="61" navigate={vi.fn()}/></PermissionProvider>);
 await waitFor(()=>expect(view.getByRole("button",{name:"مشاهده مرحله فایل‌های پیشنهادی"}).getAttribute("aria-current")).toBe("step"));
 expect(view.queryByRole("button",{name:"مشاهده مرحله تأیید و ارجاع مدیر رنج"})).toBeNull();
});

import { PermissionProvider } from "../../shared/lib/permissions";
