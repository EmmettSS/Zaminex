import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {useState} from "react";
import {afterEach,expect,it,vi} from "vitest";
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {ContractSettingsManager} from "./components/ContractSettingsManager";
vi.mock('../../shared/components/content/RichTextEditor',()=>({RichTextEditor:({label,text,onChange}:{label:string;text:string;onChange:(doc:unknown,text:string)=>void})=><textarea aria-label={label} value={text} onChange={event=>onChange({type:'doc',content:[{type:'paragraph',content:[{type:'text',text:event.target.value}]}]},event.target.value)}/>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it("edits any selected version without JSON and saves only its configuration",async()=>{
 const layout={financial_title:"شرایط مالی",sections:[{key:"delivery",title:"تحویل",fields:[{key:"number",label:"شماره دفترخانه",type:"text"}],template:"دفترخانه {{number}}"}]};
 const versions=[{id:11,number:2,status:"منتشرشده",revision:0,layout,general_terms:{title:"عمومی دو",body:"متن دو"}},{id:7,number:1,status:"منتشرشده",revision:0,layout,general_terms:{title:"عمومی یک",body:"متن یک"}}];
 const fetcher=vi.fn(async(url:RequestInfo|URL,init?:RequestInit)=>{
  if(init?.method==="POST"){const body=JSON.parse(String(init.body));const version=versions.find(row=>row.id===body.version_id)!;Object.assign(version,body,{revision:1});return new Response(JSON.stringify(version));}
  return new Response(JSON.stringify([{deal_type:1,deal_type_name:"فروش",versions}]));
 });vi.stubGlobal("fetch",fetcher);
 render(<ContractSettingsManager csrfToken=""/>);
 await screen.findByLabelText("نسخه تنظیمات قرارداد",{selector:'select'});await waitFor(()=>expect((screen.getByLabelText("نسخه تنظیمات قرارداد",{selector:'select'}) as HTMLSelectElement).value).toBe("11"));
 fireEvent.change(screen.getByLabelText("نسخه تنظیمات قرارداد",{selector:'select'}),{target:{value:"7"}});
 fireEvent.change(await screen.findByLabelText("نام بخش 1"),{target:{value:"تنظیم سند نسخه یک"}});
 expect((screen.getByLabelText("نسخه تنظیمات قرارداد",{selector:'select'}) as HTMLSelectElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole("button",{name:"افزودن بخش قرارداد"}));
 expect(screen.getByLabelText("نام بخش 2")).toBeTruthy();
 fireEvent.click(screen.getByRole("button",{name:"ذخیره تنظیمات این نسخه"}));
 await screen.findByText("تنظیمات همین نسخه ذخیره شد؛ قراردادهای ثبت‌شده تغییر نکردند.");
 const body=JSON.parse(String(fetcher.mock.calls.find(([,init])=>init?.method==="POST")?.[1]?.body));
 expect(body.version_id).toBe(7);expect(body.layout.sections[0].title).toBe("تنظیم سند نسخه یک");expect(body.layout.sections).toHaveLength(2);
 expect(versions[0].general_terms.body).toBe("متن دو");
 fireEvent.click(screen.getByRole("tab",{name:/بندهای عمومی/}));
 expect(await screen.findByLabelText("متن بندهای عمومی نسخه")).toBeTruthy();
});

it("removes a field only after confirmation and removes its placeholder",async()=>{
 const {ContractStructureEditor}=await import("./components/ContractStructureEditor");
 const initial={financial_title:"مالی",sections:[{key:"delivery",title:"تحویل",fields:[{key:"number",label:"شماره دفترخانه",type:"text"}],template:"دفترخانه {{number}}"}]};
 function Form(){const [layout,setLayout]=useState(initial);return <ContractStructureEditor layout={layout} onChange={setLayout}/>;}
 render(<Form/>);
 fireEvent.click(screen.getByRole("button",{name:"حذف فیلد 1-1"}));
 expect(screen.getByLabelText("عنوان فیلد 1-1")).toBeTruthy();
 fireEvent.click(screen.getByRole("button",{name:"تأیید حذف"}));
 expect(screen.queryByLabelText("عنوان فیلد 1-1")).toBeNull();
 expect((screen.getByLabelText("متن بخش 1") as HTMLTextAreaElement).value).toBe("دفترخانه ");
});

it('saves result-only mode for the selected version and keeps its full form',async()=>{
 const layout={financial_title:'مالی',sections:[]};
 const version={id:11,number:1,status:'منتشرشده',revision:0,result_only:false,layout,general_terms:{title:'محفوظ',body:'متن محفوظ'}};
 const fetcher=vi.fn(async(_url:RequestInfo|URL,init?:RequestInit)=>{
  if(init?.method==='POST'){Object.assign(version,JSON.parse(String(init.body)),{revision:1});return new Response(JSON.stringify(version));}
  return new Response(JSON.stringify([{deal_type:1,deal_type_name:'فروش',versions:[version]}]));
 });vi.stubGlobal('fetch',fetcher);
 render(<ContractSettingsManager csrfToken=""/>);
 const toggle=await screen.findByRole('checkbox',{name:'فقط ثبت نتیجه'});
 expect((toggle as HTMLInputElement).checked).toBe(false);
 fireEvent.click(toggle);
 expect(screen.queryByRole('button',{name:'پیش‌نمایش فرم'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تنظیمات این نسخه'}));
 await screen.findByText('تنظیمات همین نسخه ذخیره شد؛ قراردادهای ثبت‌شده تغییر نکردند.');
 expect(version.result_only).toBe(true);expect(version.general_terms.body).toBe('متن محفوظ');
 fireEvent.click(screen.getByRole('checkbox',{name:'فقط ثبت نتیجه'}));
 expect(screen.getByRole('button',{name:'پیش‌نمایش فرم'})).toBeTruthy();
});
