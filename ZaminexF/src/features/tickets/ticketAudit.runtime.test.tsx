// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TicketsPage } from "./pages/TicketsPage";
vi.mock("../../shared/lib/permissions",()=>({usePermissions:()=>({can:()=>true}),userRoleLabel:()=>"کاربر"}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const props={role:"range_manager" as const,navigate:vi.fn(),csrfToken:"",currentUserId:"7"};
it("discloses the property-ticket restriction before typing even with view-all permission",async()=>{
 vi.stubGlobal("fetch",vi.fn(async()=>new Response("[]")));
 render(<TicketsPage {...props} page="create-ticket"/>);
 expect(screen.getByText(/ثبت تیکت مرتبط با ملک فقط برای مدیر کل مجاز است/)).toBeTruthy();
 Element.prototype.scrollIntoView=vi.fn();
 fireEvent.keyDown(screen.getByRole("combobox",{name:/موضوع تیکت/}),{key:"Enter"});
 expect(await screen.findByRole("option",{name:"وظایف موجود"})).toBeTruthy();
 expect(screen.queryByRole("option",{name:"املاک موجود"})).toBeNull();
});
it("updates the visible inbox when the badge refreshes, without a page reload",async()=>{
 let replies=0;
 vi.stubGlobal("fetch",vi.fn(async(input)=>{
  if(String(input).includes("/tickets/api/tickets/?"))return new Response(JSON.stringify({results:++replies===1?[]:[{id:1,ticketNumber:"TKT-1",title:"تیکت تازه",ticketType:"REQUEST",status:"OPEN",statusLabel:"باز",priority:"NORMAL",priorityLabel:"عادی",replyCount:0,isUnread:true,subject:{label:"آزمایشی"}}],count:replies===1?0:1}));
  return new Response("[]");
 }));
 render(<TicketsPage {...props} page="tickets-received"/>);
 await screen.findByText("تیکتی یافت نشد");
 act(()=>window.dispatchEvent(new Event("zaminex:tickets-updated")));
 expect(await screen.findByText("تیکت تازه")).toBeTruthy();
 await waitFor(()=>expect(replies).toBe(2));
});
