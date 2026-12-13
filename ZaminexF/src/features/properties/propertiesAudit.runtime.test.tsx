// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MyPropertiesPage } from "./pages/MyPropertiesPage";
vi.mock("../../shared/lib/useAttributeSchema",()=>({useBasicsCatalog:()=>({catalog:{propertyTypes:[{id:1,displayName:"آپارتمان"}]}})}));
vi.mock("../../shared/components/ui/LocationSelect",()=>({useLocationTree:()=>({tree:[]})}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function mount(){return render(<MyPropertiesPage navigate={vi.fn()} openPropertyDetail={vi.fn()} openPropertyEdit={vi.fn()} consultantId="7" onArchive={vi.fn()} />);}
it("requests own records and distinguishes search with no results from first use",async()=>{
 const calls:string[]=[];
 vi.stubGlobal("fetch",vi.fn(async(input)=>{calls.push(String(input));return new Response(JSON.stringify({results:[],count:0}));}));
 mount();
 await screen.findByText("ملکی وجود ندارد");
 expect(calls.some(url=>url.includes("responsibility=mine"))).toBe(true);
 const search=screen.getByPlaceholderText(/جستجو/);
 fireEvent.change(search,{target:{value:"ناموجود"}});
 await screen.findByText("ملکی با این جستجو و فیلترها پیدا نشد");
 expect(screen.queryByText("اولین ملک را اضافه کنید")).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"پاک‌کردن جستجو و فیلترها"}));
 await screen.findByText("ملکی وجود ندارد");
 expect((search as HTMLInputElement).value).toBe("");
});
it("shows an error and retry instead of presenting a server failure as no properties",async()=>{
 const fetch=vi.fn().mockResolvedValueOnce(new Response("{}",{status:503})).mockResolvedValue(new Response('{"results":[],"count":0}'));
 vi.stubGlobal("fetch",fetch); mount();
 await screen.findByText("املاک دریافت نشد");
 expect(screen.queryByText("ملکی وجود ندارد")).toBeNull();
 fireEvent.click(screen.getByRole("button",{name:"تلاش مجدد"}));
 await screen.findByText("ملکی وجود ندارد");expect(fetch).toHaveBeenCalledTimes(2);
});
it("does not let a late search response replace a newer query",async()=>{
 let resolveOld!:(response:Response)=>void;
 vi.stubGlobal("fetch",vi.fn(async(input)=>{
   const q=new URL(String(input),"http://localhost").searchParams.get("q");
   if(q==="old")return new Promise<Response>(resolve=>{resolveOld=resolve;});
   return new Response(JSON.stringify({results:[],count:0}));
 }));mount();await screen.findByText("ملکی وجود ندارد");
 fireEvent.change(screen.getByPlaceholderText(/جستجو/),{target:{value:"old"}});
 await waitFor(()=>expect(resolveOld).toBeTypeOf("function"));
 fireEvent.change(screen.getByPlaceholderText(/جستجو/),{target:{value:"new"}});
 await screen.findByText("ملکی با این جستجو و فیلترها پیدا نشد");
 resolveOld(new Response(JSON.stringify({results:[{id:99,title:"پاسخ قدیمی"}],count:1})));
 await waitFor(()=>expect(screen.queryByText("پاسخ قدیمی")).toBeNull());
});

it('clears a property-list selector without removing the other active filter',async()=>{const calls:string[]=[];vi.stubGlobal('fetch',vi.fn(async(input)=>{calls.push(String(input));return new Response(JSON.stringify({results:[],count:0}));}));mount();await screen.findByText('ملکی وجود ندارد');fireEvent.click(screen.getByRole('button',{name:/فیلترها/}));fireEvent.change(screen.getByLabelText('نوع ملک',{selector:'select'}),{target:{value:'1'}});fireEvent.change(screen.getByLabelText('وضعیت ملک',{selector:'select'}),{target:{value:'Available'}});await waitFor(()=>expect(calls.some(url=>url.includes('propertyStatus=Available')&&url.includes('propertyTypeRef=1'))).toBe(true));fireEvent.click(screen.getByRole('button',{name:'پاک‌کردن نوع ملک'}));await waitFor(()=>{const last=new URL(calls.at(-1)!,'http://localhost');expect(last.searchParams.get('propertyTypeRef')).toBeNull();expect(last.searchParams.get('propertyStatus')).toBe('Available');});});
