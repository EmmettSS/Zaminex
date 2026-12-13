// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {renderWithPermissions as render} from '../../shared/testing/renderWithPermissions';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
import {ALL_PERMISSION_CODES,PermissionProvider} from '../../shared/lib/permissions';
import {Inquiries} from './pages/InquiriesPage';

const inquiry={id:61,code:'I-LATENCY-61',contact:5,contact_name:'متقاضی آزمایشی مستقل',assigned_to:7,created_by:7,has_range_routes:true,routing_ready:true,lead_status:'ACCEPTED',acceptance_status:'ACCEPTED',stage:'matching',status:'ACTIVE',needs_confirmed_at:'2026-11-03',version:4,preferences:[{id:12,deal_type:1}],can_assign:false,can_edit_needs:true,can_create_introduction:true};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.localStorage.clear();});
function api({holdCatalog=false,holdStaff=false,failCatalog=false,record=inquiry}={}){
 const fetcher=vi.fn(async(input:unknown)=>{
  const url=String(input);const path=url.split('?')[0];
  if((holdCatalog&&path==='/basics/api/districts/')||(holdStaff&&path.endsWith('/assignable-staff/')))return new Promise<Response>(()=>{});
  if(path==='/basics/api/districts/'&&failCatalog)return json({detail:'گزینه آزمایشی ناموفق'},503);
  if(path==='/crm/api/inquiries/61/')return json(record);
  if(path==='/crm/api/inquiries/')return json([inquiry]);
  if(path==='/crm/api/scopes/registration-options/')return json({restricted:false,ranges:[]});
  if(path==='/crm/api/deal-types/')return json([{id:1,display_name:'خرید',published_version:{behavior_snapshot:{financial_mapping:{sale_price:'price'}}}}]);
  if(path.endsWith('/matches/'))return json([]);
  return json([]);
 });vi.stubGlobal('fetch',fetcher);return fetcher;
}
it('shows existing wizard and starts its related reads before slow catalogs and assignment options finish',async()=>{
 const fetcher=api({holdCatalog:true,holdStaff:true});
 render(<InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="admin" currentUserId="7" recordId="61"/>);
 expect(await screen.findByRole('region',{name:'خلاصه پرونده متقاضی'})).toBeTruthy();
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('/assignable-staff/'))).toBe(false);
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).includes('/61/matches/'))).toBe(true));
 fireEvent.click(screen.getByRole('button',{name:'مشاهده مرحله ثبت درخواست'}));
 expect(screen.queryByRole('button',{name:'ثبت نیاز و بودجه'})).toBeNull();
 expect(screen.getByText('در حال دریافت گزینه‌های نیاز و بودجه…')).toBeTruthy();
});
it('shows inquiry list before catalog response and opens detail without fetching the list or catalogs again',async()=>{
 const fetcher=api({holdCatalog:true});
 render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7"/>);
 fireEvent.click(await screen.findByRole('button',{name:'باز کردن درخواست'}));
 await screen.findByRole('tab',{name:'خلاصه'});
 expect(fetcher.mock.calls.filter(([url])=>String(url).split('?')[0]==='/crm/api/inquiries/')).toHaveLength(1);
 expect(fetcher.mock.calls.filter(([url])=>String(url).split('?')[0]==='/basics/api/districts/')).toHaveLength(1);
 await act(async()=>{fireEvent.click(screen.getByRole('tab',{name:'نیاز و بودجه'}));});
 expect(screen.queryByText('رنج فعالی با نوع معامله و محلهٔ قابل ثبت برای شما تعریف نشده است.')).toBeNull();
});
it('opens direct detail without fetching the entire inquiry list and preserves it when catalog fails',async()=>{
 const fetcher=api({failCatalog:true});
 render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 await screen.findByRole('tab',{name:'خلاصه'});
 expect(fetcher.mock.calls.some(([url])=>String(url).split('?')[0]==='/crm/api/inquiries/')).toBe(false);
 expect(await screen.findByText('گزینه‌های نیاز و بودجه دریافت نشد؛ دوباره تلاش کنید.')).toBeTruthy();
 fireEvent.click(screen.getByRole('tab',{name:'نیاز و بودجه'}));
 expect(screen.queryByRole('button',{name:'ذخیرهٔ نیاز و بودجه'})).toBeNull();
});

it('keeps permitted legacy assignment loading separate and rejects role-only access to staff',async()=>{
 const legacy={...inquiry,has_range_routes:false,can_assign:true,stage:'reception',lead_status:'PENDING',acceptance_status:'PENDING'};
 const fetcher=api({holdStaff:true,record:legacy});
 const view=render(<InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="admin" currentUserId="7" recordId="61"/>);
 await screen.findByRole('region',{name:'خلاصه پرونده متقاضی'});
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).includes('/assignable-staff/'))).toBe(true));
 expect((screen.getByRole('button',{name:'تأیید و ارجاع درخواست'}) as HTMLButtonElement).disabled).toBe(true);
 view.unmount();
 const denied=api({record:legacy});
 render(<PermissionProvider permissions={ALL_PERMISSION_CODES.filter(code=>code!=='case.assign')}><InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="admin" currentUserId="7" recordId="61"/></PermissionProvider>);
 await screen.findByRole('region',{name:'خلاصه پرونده متقاضی'});
 expect(denied.mock.calls.some(([url])=>String(url).includes('/assignable-staff/'))).toBe(false);
 expect((screen.getByRole('button',{name:'تأیید و ارجاع درخواست'}) as HTMLButtonElement).disabled).toBe(true);
});

it('loads duplicate candidates only when management requests them and submits the selected original',async()=>{
 const writes:unknown[]=[];
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const path=String(input).split('?')[0];
  if(init?.method==='POST'){writes.push(JSON.parse(String(init.body)));return json({...inquiry,status:'DUPLICATE'});}
  if(path==='/crm/api/inquiries/61/')return json({...inquiry,scope:1});
  if(path==='/crm/api/inquiries/')return json([{...inquiry,scope:1},{id:62,scope:1,code:'I-ORIGINAL-62',contact_name:'پرونده اصلی آزمایشی'},{id:63,scope:2,code:'I-OUTSIDE-63'}]);
  return json([]);
 });vi.stubGlobal('fetch',fetcher);
 render(<Inquiries csrfToken="" navigate={vi.fn()} role="admin" currentUserId="7" initialRecordId="61"/>);
 await screen.findByRole('tab',{name:'خلاصه'});
 expect(fetcher.mock.calls.some(([url])=>String(url).split('?')[0]==='/crm/api/inquiries/')).toBe(false);
 fireEvent.click(screen.getByRole('tab',{name:'خلاصه'}));
 const original=screen.getByRole('combobox',{name:'پروندهٔ اصلی در صورت تکراری بودن'}).parentElement!.querySelector('select[name="duplicate_of"]')!;
 fireEvent.focusIn(screen.getByRole('combobox',{name:'پروندهٔ اصلی در صورت تکراری بودن'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).split('?')[0]==='/crm/api/inquiries/')).toBe(true));
 await waitFor(()=>expect([...original.options].some(option=>option.value==='62')).toBe(true));
 expect([...original.options].some(option=>['61','63'].includes(option.value))).toBe(false);
 fireEvent.change(original,{target:{value:'62'}});
 const form=original.closest('form')!;
 fireEvent.change(form.querySelector('select[name="status"]')!,{target:{value:'DUPLICATE'}});
 fireEvent.change(form.querySelector('input[name="closure_reason"]')!,{target:{value:'ثبت دوباره آزمایشی'}});
 fireEvent.submit(form);
 await waitFor(()=>expect(writes).toContainEqual({status:'DUPLICATE',closure_reason:'ثبت دوباره آزمایشی',duplicate_of:62,version:4}));
});

it('prevents duplicate writes while candidates are pending or failed and retries their own boundary',async()=>{
 let finish!:(response:Response)=>void;let reads=0;const writes=vi.fn();
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const path=String(input).split('?')[0];
  if(init?.method==='POST'){writes();return json({});}
  if(path==='/crm/api/inquiries/61/')return json({...inquiry,scope:1});
  if(path==='/crm/api/inquiries/'){
   reads++;
   if(reads===1)return new Promise<Response>(resolve=>{finish=resolve;});
   return json([{id:62,scope:1,code:'I-ORIGINAL-62',contact_name:'پرونده اصلی آزمایشی'}]);
  }
  return json([]);
 });vi.stubGlobal('fetch',fetcher);
 render(<Inquiries csrfToken="" navigate={vi.fn()} role="admin" currentUserId="7" initialRecordId="61"/>);
 fireEvent.click(await screen.findByRole('tab',{name:'خلاصه'}));
 const form=screen.getByRole('button',{name:'ثبت تغییر وضعیت'}).closest('form')!;
 fireEvent.change(form.querySelector('select[name="status"]')!,{target:{value:'DUPLICATE'}});
 fireEvent.change(form.querySelector('input[name="closure_reason"]')!,{target:{value:'آزمایشی'}});
 await waitFor(()=>expect(reads).toBe(1));
 expect((screen.getByRole('button',{name:'ثبت تغییر وضعیت'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.submit(form);expect(writes).not.toHaveBeenCalled();
 finish(json({detail:'خطای آزمایشی گزینه‌ها'},503));
 await screen.findByText('فهرست پرونده‌های اصلی دریافت نشد.');
 expect((screen.getByRole('button',{name:'ثبت تغییر وضعیت'}) as HTMLButtonElement).disabled).toBe(true);
 fireEvent.submit(form);expect(writes).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره دریافت پرونده‌های اصلی'}));
 await waitFor(()=>expect([...form.querySelector('select[name="duplicate_of"]')!.querySelectorAll('option')].some(option=>option.value==='62')).toBe(true));
 expect(reads).toBe(2);
 expect(fetcher.mock.calls.filter(([url])=>String(url).split('?')[0]==='/crm/api/inquiries/61/')).toHaveLength(1);
});

it('does not request duplicate candidates for a manager without inquiry management permission',async()=>{
 const fetcher=api();
 render(<PermissionProvider permissions={['inquiry.view']}><Inquiries csrfToken="" navigate={vi.fn()} role="admin" currentUserId="7" initialRecordId="61"/></PermissionProvider>);
 fireEvent.click(await screen.findByRole('tab',{name:'خلاصه'}));
 expect(screen.queryByRole('combobox',{name:'پروندهٔ اصلی در صورت تکراری بودن'})).toBeNull();
 expect(fetcher.mock.calls.some(([url])=>String(url).split('?')[0]==='/crm/api/inquiries/')).toBe(false);
});
