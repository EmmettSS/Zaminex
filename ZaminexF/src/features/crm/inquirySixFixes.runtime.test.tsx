// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
import {ALL_PERMISSION_CODES, PermissionProvider} from '../../shared/lib/permissions';
import {deriveInquiryStep,INQUIRY_STEPS} from './lib/commercialDomain';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
const inquiry={routing_ready:true,id:61,code:'I-61',contact:5,contact_name:'متقاضی آزمایشی',assigned_to:7,lead_status:'ACCEPTED',acceptance_status:'ACCEPTED',stage:'negotiation',status:'ACTIVE',needs_confirmed_at:'2026-11-03',version:1,preferences:[],can_edit_needs:true,can_create_introduction:true,can_schedule_viewing:true,can_create_deal:true};
const intro={id:81,inquiry:61,property_file:91,property_file_title:'ملک آزمایشی',status:'OPEN',customer_interest:'INTERESTED',version:1};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.localStorage.clear();});
function setup({failedContracts=false,stage='negotiation',conflictOnSuccess=false,failedIntroductions=false,canCreateDeal=true,resultOnly=false}={}){
 let dealVersion=1;
 const posts:Array<{url:string;body:any}>=[];
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const url=String(input);if (url.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});const path=url.split('?')[0];
  if(init?.method==='POST'){posts.push({url,body:JSON.parse(String(init.body))});if(conflictOnSuccess&&path.endsWith('/succeed/')){dealVersion=2;return json({detail:'اطلاعات تغییر کرده است'},409);}return json({id:301});}
  if(path==='/crm/api/inquiries/61/')return json({...inquiry,stage,can_create_deal:canCreateDeal});
  if(path==='/crm/api/introductions/')return failedIntroductions?json({detail:'معرفی دریافت نشد'},500):json([intro]);
  if(path==='/crm/api/viewings/'&&failedIntroductions)return json([{id:91,introduction:81,inquiry_id:61,scheduled_at:'2026-12-01T09:00:00+03:30',property_file_title:'بازدید سالم',result:'PENDING',version:1}]);
  if(path==='/crm/api/deals/')return json([{id:201,inquiry:61,property_file_title:'مذاکره اول',result_only:resultOnly,stage:'NEGOTIATION',version:dealVersion},{id:202,inquiry:61,property_file_title:'مذاکره دوم',stage:'NEGOTIATION',version:3}]);
  if(path==='/crm/api/contracts/'&&failedContracts)return json({detail:'خطا'},500);
  if(path.endsWith('/matches/'))return json([{property_file_id:92,title:'پیشنهاد تازه',matched:true,match_percent:100,reasons:[],blockers:[],already_introduced:false}]);
  return json([]);
 });vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider permissions={ALL_PERMISSION_CODES}><InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" recordId="61"/></PermissionProvider>);
 return {posts,fetcher};
}
it('includes neighborhood routing and never maps closed status to contract',()=>{
 expect(INQUIRY_STEPS.map(s=>s.key)).toEqual(['lead','reception','routing','matching','introductions','viewings','negotiation']);
 expect(deriveInquiryStep({...inquiry,stage:'closed',status:'CLOSED'} as any)).not.toBe('contract');
});
it('allows parallel introduction and direct negotiation without any viewing',async()=>{
 const {posts}=setup();
 fireEvent.click(await screen.findByRole('button',{name:'مشاهده مرحله فایل‌های پیشنهادی'}));
 const introduce=await screen.findByRole('button',{name:'معرفی',exact:true});expect((introduce as HTMLButtonElement).disabled).toBe(false);
 expect(introduce.closest('fieldset')?.disabled).not.toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'مشاهده مرحله مذاکره'}));
 const basis=await screen.findByRole('combobox',{name:'مبنای مذاکره'});
 fireEvent.change(basis.parentElement!.querySelector('select')!,{target:{value:'introduction:81'}});
 fireEvent.click(screen.getByRole('button',{name:'شروع مذاکره',exact:true}));
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2030-02-01T09:00:00+03:30'}});
 fireEvent.click(within(screen.getByRole('dialog',{name:'شروع مذاکره'})).getByRole('button',{name:'تأیید شروع مذاکره'}));
 await waitFor(()=>expect(posts.some(p=>p.url==='/crm/api/deals/'&&p.body.introduction===81&&!p.body.viewing)).toBe(true));
});
it('requires a separate nonempty reason for the selected deal',async()=>{
 const {posts}=setup();
 await screen.findByText(/مذاکره اول/);
 fireEvent.click(screen.getAllByRole('button',{name:'ثبت عدم توافق',exact:true})[1]);
 const dialog=screen.getByRole('dialog',{name:'ثبت عدم توافق'});
 expect(within(dialog).getByText(/مذاکره دوم/)).toBeTruthy();
 fireEvent.click(within(dialog).getByRole('button',{name:'ثبت نتیجه'}));
 expect(posts).toHaveLength(0);
 expect(within(dialog).getByRole('textbox',{name:'دلیل عدم توافق'}).getAttribute('aria-invalid')).toBe('true');
 fireEvent.change(within(dialog).getByRole('textbox',{name:'دلیل عدم توافق'}),{target:{value:'قیمت مناسب نیست'}});
 fireEvent.change(within(dialog).getByLabelText('موعد ادامه جست‌وجو'),{target:{value:'2030-12-01T09:00:00+03:30'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'ثبت نتیجه'}));
 await waitFor(()=>expect(posts.some(p=>p.url.includes('/202/close/')&&p.body.closure_reason==='قیمت مناسب نیست'&&p.body.next_action==='CONTINUE_SEARCH')).toBe(true));
});
it('shows introductions despite contract failure and permits future step inspection',async()=>{
 setup({failedContracts:true,stage:'matching'});
 const step=await screen.findByRole('button',{name:'مشاهده مرحله معرفی‌شده‌ها'});
 expect((step as HTMLButtonElement).disabled).toBe(false);fireEvent.click(step);
 expect(await screen.findByText('ملک آزمایشی')).toBeTruthy();
 expect(screen.queryByText('هنوز فایلی معرفی نشده است؛ فایل‌های پیشنهادی را بررسی کنید.')).toBeNull();
});

it('recovers a deal conflict even when the parent inquiry version does not change',async()=>{
 const {posts}=setup({conflictOnSuccess:true});
 fireEvent.click((await screen.findAllByRole('button',{name:'ثبت توافق'}))[0]);
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'تأیید و ثبت'}));
 const refresh=await screen.findByRole('button',{name:'دریافت وضعیت تازه'});
 fireEvent.click(refresh);
 await waitFor(()=>expect((screen.getByRole('checkbox',{name:'وضعیت تازه و اثر اقدام را بازبینی کردم'}) as HTMLInputElement).disabled).toBe(false));
 expect(posts).toHaveLength(1);
});

it('keeps healthy viewings visible when introductions fail',async()=>{
 setup({stage:'viewings',failedIntroductions:true});
 expect(await screen.findByText('بازدید سالم')).toBeTruthy();
 expect(await screen.findByText('دریافت معرفی‌ها انجام نشد؛ اطلاعات سالم این بخش محفوظ است.')).toBeTruthy();
 expect(screen.queryByText('برای این درخواست بازدیدی ثبت نشده است.')).toBeNull();
});

it('keeps result and scheduling actions for existing deals when creating another deal is blocked',async()=>{
 const {posts}=setup({canCreateDeal:false});
 const success=(await screen.findAllByRole('button',{name:'ثبت توافق'}))[0];
 expect((success as HTMLButtonElement).disabled).toBe(false);
 expect((screen.getAllByRole('button',{name:'تعیین زمان جلسه مذاکره'})[0].closest('fieldset') as HTMLFieldSetElement).disabled).toBe(false);
 fireEvent.click(success);
 fireEvent.click(within(screen.getByRole('dialog',{name:'ثبت توافق'})).getByRole('button',{name:'تأیید و ثبت'}));
 await waitFor(()=>expect(posts.some(p=>p.url==='/crm/api/deals/201/succeed/')).toBe(true));
});

it('opens simple result from the applicant workflow and keeps other deals in full mode',async()=>{
 setup({resultOnly:true});
 fireEvent.click(await screen.findByRole('button',{name:'ثبت نتیجه',exact:true}));
 const dialog=screen.getByRole('dialog',{name:'ثبت نتیجه قرار'});
 expect(within(dialog).getByText(/مذاکره اول/)).toBeTruthy();
 expect(within(dialog).getByRole('radio',{name:'ناموفق',exact:true})).toBeTruthy();
 expect(screen.getAllByRole('button',{name:'ثبت توافق'})).toHaveLength(1);
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
