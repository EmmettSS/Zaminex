// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import AppRouter from "./App";
vi.mock("../features/dashboard/AdminDashboard",()=>({AdminDashboard:({kpis}:any)=><p>آمار نهایی {kpis.totalProperties}</p>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const initialData={isAuthenticated:true,loginUrl:"/accounts/login/",logoutUrl:"/accounts/logout/",csrfToken:"",role:"admin" as const,permissions:["analytics.view"],userName:"آزمایشی",currentConsultantId:"1",initialPage:"admin-dashboard",next:""};
it("holds the dashboard behind loading and never renders initial zero statistics",async()=>{
 let resolve!:(response:Response)=>void;
 vi.stubGlobal("fetch",vi.fn(async(input)=>String(input).includes("/analytics/dashboard/")?new Promise<Response>(done=>{resolve=done;}):new Response('{"results":[]}')));
 window.history.replaceState({},"","/app/admin/dashboard/");
 render(<AppRouter initialData={initialData}/>);
 expect(await screen.findByText("در حال دریافت آمار داشبورد…")).toBeTruthy();
 expect(screen.queryByText("آمار نهایی 0")).toBeNull();
 await act(async()=>{resolve(new Response(JSON.stringify({kpis:{totalProperties:11}})));});
 expect(await screen.findByText("آمار نهایی 11")).toBeTruthy();
});
it("shows failed statistics as an error and retries rather than replacing them with zero",async()=>{
 let attempts=0;
 vi.stubGlobal("fetch",vi.fn(async(input)=>{
  if(String(input).includes("/analytics/dashboard/"))return ++attempts===1?new Response("{}",{status:503}):new Response(JSON.stringify({kpis:{totalProperties:12}}));
  return new Response('{"results":[]}');
 }));
 window.history.replaceState({},"","/app/admin/dashboard/");render(<AppRouter initialData={initialData}/>);
 expect(await screen.findByText("دریافت آمار داشبورد ناموفق بود؛ دوباره تلاش کنید.")).toBeTruthy();
 expect(screen.queryByText("آمار نهایی 0")).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"تلاش مجدد"}));
 expect(await screen.findByText("آمار نهایی 12")).toBeTruthy();
});
