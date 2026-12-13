// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup,  screen, fireEvent, waitFor, within } from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import { INQUIRY_STEPS, writeInquiryDraft } from './lib/commercialDomain';
import { InquiryRegisterPage } from './pages/InquiryRegisterPage';
import {requestAppNavigation} from '../../shared/lib/appNavigationGuard';
vi.mock("../../shared/components/ui/JalaliDateTimeInput", () => ({JalaliDateTimeInput: ({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}) => <label>{label}<input aria-label={label} value={value} onChange={event=>onChange(event.target.value)}/></label>}));

async function selectSaleNeed(label='فروش'){
 Element.prototype.scrollIntoView = vi.fn();
 await waitFor(()=>expect(screen.queryByRole('combobox',{name:'نوع معامله'}) || screen.queryAllByText(label,{exact:true})[0]).toBeTruthy());
 const combo=screen.queryByRole('combobox',{name:'نوع معامله'});
 if(!combo)return;
 fireEvent.keyDown(combo,{key:'Enter'});
 fireEvent.click(await screen.findByRole('option',{name:label}));
}
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.localStorage.clear();});
const json=(value:unknown)=>new Response(JSON.stringify(value));
it('has a separate neighborhood routing stage without standalone agent acceptance',()=>{
  expect(INQUIRY_STEPS.map(x=>x.key)).toEqual(['lead','reception','routing','matching','introductions','viewings','negotiation']);
});
it('shows combined request and needs with no editable assignment for consultants',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>json(String(input).includes('registration-options')?{restricted:false,ranges:[]}:{count:0,results:[],next:null})));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" navigate={()=>undefined}/>);
 expect(await screen.findByRole('heading',{name:'مرحلهٔ ۱: اطلاعات اولیهٔ متقاضی'})).toBeTruthy();
 expect(screen.queryByRole('heading',{name:'ارجاع به کارشناس'})).toBeNull();
 expect(screen.getByRole('heading',{name:/نیاز و بودجه/})).toBeTruthy();
 expect(screen.getByText('توضیحات بیشتر (اختیاری)').closest('details')?.open).toBe(false);
 expect(screen.queryByLabelText('مهلت پیگیری')).toBeNull();
 const steps=screen.getByRole('navigation',{name:'مراحل درخواست متقاضی'});
 expect(steps.querySelector('[aria-current="step"]')?.getAttribute('aria-label')).toBe('مشاهده مرحله ثبت درخواست');
});

it('opens the exact pending inquiry without requesting contracts or premature matches',async()=>{
 const requested:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
   const url=String(input);if(url.includes("/intake-options/"))return json({routes:[]});if (url.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});requested.push(url);
   if(url.includes('/crm/api/inquiries/42/')) return json({id:42,code:'I-42',contact_name:'متقاضی همین درخواست',created_by:7,lead_status:'PENDING',stage:'reception',status:'ACTIVE',version:1,preferences:[],can_assign:false,can_edit_needs:true});
   return json({count:0,results:[],next:null});
 }));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="42" navigate={()=>undefined}/>);
 expect((await screen.findAllByText('متقاضی: متقاضی همین درخواست')).length).toBeGreaterThan(0);
 expect(screen.queryByRole('button',{name:'ثبت درخواست و ادامه'})).toBeNull();
 expect(requested.some(url=>url.includes('/contracts/')||url.includes('/matches/'))).toBe(false);
});

it('uses Persian reference labels instead of technical names in needs',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
   const url=String(input);if(url.includes("/intake-options/"))return json({routes:[]});if (url.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[{id:1,deal_type_ids:[1],district_ids:[1]}]});
   if(url.includes('/crm/api/deal-types/')) return json([{id:1,name:'technical_sale',display_name:'فروش',inquiry_display_name:'خرید',family:'SALE'}]);
   if(url.includes('/basics/api/property-types/')) return json([{id:1,name:'APARTMENT',displayName:'آپارتمان'}]);
   if(url.includes('/basics/api/districts/')) return json([{id:1,name:'technical_district',displayName:'ونک'}]);
   if(url.includes('/basics/api/locations/')) return json([{id:1,displayName:'تهران',cities:[{id:1,displayName:'تهران',districts:[{id:1,displayName:'ونک'}]}]}]);
   return json({count:0,results:[],next:null});
 }));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" navigate={()=>undefined}/>);
 Element.prototype.scrollIntoView = vi.fn();
 expect(await screen.findByText('خرید',{exact:true})).toBeTruthy();
 expect(screen.queryByRole('combobox',{name:'نوع معامله'})).toBeNull();
 expect(screen.getByText('آپارتمان')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 expect(await screen.findByLabelText('ونک')).toBeTruthy();
 expect(screen.queryByText('APARTMENT')).toBeNull();
});

it('does not show a fresh create form when the requested inquiry cannot be loaded',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>String(input).includes('/crm/api/inquiries/404/') ? new Response(JSON.stringify({detail:'درخواست یافت نشد.'}),{status:404}) : json({count:0,results:[],next:null})));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="404" navigate={()=>undefined}/>);
 expect(await screen.findByText('اطلاعات درخواست دریافت نشد؛ دوباره تلاش کنید.')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ثبت درخواست و ادامه'})).toBeNull();
});

it('starts a new request with no applicant selected from an old draft',async()=>{
 writeInquiryDraft('7','new',{contact:'5',description:'شرح قبلی'},null);
 vi.stubGlobal('fetch',vi.fn(async(input)=>String(input).includes('/contacts/') ? json([{id:5,full_name:'شخص قبلی',phones:[]}]) : json({count:0,results:[],next:null})));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" navigate={()=>undefined}/>);
 const submit=await screen.findByRole('button',{name:'ثبت درخواست و ادامه'});
 expect((submit as HTMLButtonElement).disabled).toBe(true);
 expect(screen.queryByRole('button',{name:/شخص قبلی/})).toBeNull();
});

it('registers manager needs before independent neighborhood assignment without global staff or deadline',async()=>{
 const posts:Record<string,unknown>[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
  const url=String(input);if(url.includes("/intake-options/"))return json({routes:[]});if (url.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(init?.method==='POST') {posts.push(JSON.parse(String(init.body)));return json({id:80});}
  if(url.includes('/deal-types/')) return json([{id:1,display_name:'فروش',is_active:true}]);
  if(url.includes('/contacts/')) return json([{id:5,full_name:'متقاضی آزمایشی',phones:[]}]);
  if(url.includes('/scopes/')) return json([{id:1,name:'رنج آزمایشی',is_active:true}]);
  return json({count:0,results:[],next:null});
 }));
 render(<InquiryRegisterPage csrfToken="" role="range_manager" currentUserId="7" navigate={()=>undefined}/>);
 fireEvent.click(await screen.findByRole('button',{name:'انتخاب از اشخاص موجود'}));
 fireEvent.click(await within(await screen.findByRole('dialog',{name:'انتخاب از اشخاص'})).findByRole('button',{name:/متقاضی آزمایشی/}));
 await selectSaleNeed();
 expect(screen.queryByLabelText('مهلت پیگیری')).toBeNull();
 expect(screen.queryByRole('button',{name:/مسئول پرونده انتخاب مسئول پرونده/})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ثبت درخواست و ادامه'}));
 await waitFor(()=>expect(posts).toHaveLength(1));
 expect(posts[0]).toMatchObject({contact:5,preferences:[{deal_type:1}]});
 expect(posts[0]).not.toHaveProperty('sales_range');
 expect(posts[0]).not.toHaveProperty('assigned_to');
 expect(posts[0]).not.toHaveProperty('due_at');
});

it('creates a person with the inquiry instead of a separate earlier request',async()=>{
 const posts:Record<string,unknown>[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
  const url=String(input);if(url.includes("/intake-options/"))return json({routes:[]});if (url.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(init?.method==='POST') {expect(url).toContain('/crm/api/inquiries/');posts.push(JSON.parse(String(init.body)));return json({id:83});}
  if(url.includes('/deal-types/')) return json([{id:1,display_name:'فروش',is_active:true}]);
  if(url.includes('/phone_matches/')) return json([]);
  if(url.includes('/scopes/')) return json([{id:1,name:'رنج آزمایشی',is_active:true}]);
  return json({count:0,results:[],next:null});
 }));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" navigate={()=>undefined}/>);
 fireEvent.click(await screen.findByRole('button',{name:'ثبت شخص جدید'}));
 fireEvent.change(screen.getByLabelText('نام کامل متقاضی'),{target:{value:'متقاضی آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس متقاضی'),{target:{value:'09121112233'}});
 await selectSaleNeed();
 fireEvent.click(screen.getByRole('button',{name:'ثبت درخواست و ادامه'}));
 await waitFor(()=>expect(posts).toHaveLength(1));
 expect(posts[0].new_contact).toEqual({full_name:'متقاضی آزمایشی',phone:'09121112233'});
 expect(posts[0].contact).toBeUndefined();
});

it.each([true,false])('only opens a successfully saved inquiry through the real navigation guard: saved=%s',async saved=>{
 const proceeded=vi.fn();const navigate=()=>requestAppNavigation(proceeded);
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
  const url=String(input);if(url.includes("/intake-options/"))return json({routes:[]});if (url.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(init?.method==='POST')return saved?json({id:83}):new Response(JSON.stringify({detail:'ثبت انجام نشد'}),{status:500});
  if(url.includes('/phone_matches/'))return json([]);
  if(url.includes('/deal-types/'))return json([{id:1,display_name:'خرید',is_active:true}]);
  if(url.includes('/scopes/'))return json([{id:1,name:'رنج آزمایشی',is_active:true}]);
  return json({count:0,results:[],next:null});
 }));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" navigate={navigate}/>);
 fireEvent.change(await screen.findByLabelText('نام کامل متقاضی'),{target:{value:'متقاضی آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس متقاضی'),{target:{value:'09121112233'}});
 await selectSaleNeed('خرید');
 fireEvent.change(screen.getByRole('textbox',{name:'حداقل متراژ'}),{target:{value:'۸۰'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت درخواست و ادامه'}));
 if(!saved){
  expect((await screen.findAllByText('ثبت انجام نشد')).length).toBeGreaterThan(0);expect(proceeded).not.toHaveBeenCalled();
  act(()=>{expect(requestAppNavigation(proceeded)).toBe(false);});expect(screen.getByRole('dialog',{name:'تغییرات ثبت نشده'})).toBeTruthy();return;
 }
 await waitFor(()=>expect(proceeded).toHaveBeenCalledOnce());
 expect(screen.queryByRole('dialog',{name:'تغییرات ثبت نشده'})).toBeNull();
 expect(screen.queryByText('درخواست ثبت شد.')).toBeNull();
});

it('shows submitted request at manager approval with a summary instead of editable needs',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  if(String(input).includes('/crm/api/inquiries/42/'))return json({id:42,code:'I-42',contact_name:'متقاضی ثبت‌شده',lead_status:'PENDING',stage:'reception',status:'ACTIVE',version:1,preferences:[{deal_type:1,max_amount:'2000000'}],can_assign:false,can_edit_needs:false});
  return json([]);
 }));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="42" navigate={()=>undefined}/>);
 expect(await screen.findByText(/درخواست در انتظار تأیید است؛ نیاز و بودجه فعلاً فقط قابل مشاهده است/)).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ثبت نیاز و بودجه'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ثبت درخواست و ادامه'})).toBeNull();
 expect(screen.queryByRole('textbox',{name:'حداکثر مبلغ (تومان)'})).toBeNull();
 expect(within(screen.getByRole('navigation',{name:'مراحل درخواست متقاضی'})).getByRole('button',{name:'مشاهده مرحله تأیید و ارجاع مدیر رنج'})).toBeTruthy();
});

it.each([['PENDING','reception',1],['ACTIVE','matching',2],['COMPLETED','contract',2]])('ticks persisted steps with property-case styling (%s)',async(status,stage,count)=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>new URL(String(input),'http://localhost').pathname === '/crm/api/inquiries/42/' ? json({id:42,code:'I-42',contact_name:'آزمایشی',status:status==='PENDING'?'ACTIVE':status,stage,lead_status:status==='PENDING'?'PENDING':'ACCEPTED',assigned_to:status==='PENDING'?null:7,needs_confirmed_at:status==='PENDING'?null:'2026-11-02',version:1,preferences:[],can_edit_needs:false,can_assign:false}) : json([])));
 render(<InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="42" navigate={()=>undefined}/>);
 await screen.findByText('کد: I-42');
 const steps=screen.getByRole('navigation',{name:'مراحل درخواست متقاضی'});
 expect(within(steps).getAllByRole('img',{name:'مرحله انجام‌شده'})).toHaveLength(count);
 if(status!=='COMPLETED')expect(steps.querySelector('[aria-current="step"]')?.className).toContain('bg-primary/10');
 expect(within(steps).getAllByRole('img',{name:'مرحله انجام‌شده'})[0].closest('[class*="rounded-2xl"]')?.className).toContain('bg-emerald-500/5');
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";

it.each([true,false])('keeps routing beside the personal name with effective view permission: %s',async allowed=>{
 const urls:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async input=>{
  const url=String(input);urls.push(url);
  if(url.endsWith('/routing-setup/'))return json({routes:[{route_id:1,group:1,preference:31,deal_type:1,district:10,deal_type_name:'فروش',district_name:'محله آزمایشی ارجاع',ranges:[]}]});
  if(url.includes('/crm/api/inquiries/42/'))return json({id:42,code:'I-42',contact_name:'متقاضی آزمایشی',lead_status:'ACCEPTED',stage:'matching',status:'ACTIVE',version:1,preferences:[],has_range_routes:true});
  return json([]);
 }));
 render(<PermissionProvider permissions={allowed?['inquiry.view']:[]}><InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="42" navigate={()=>undefined}/></PermissionProvider>);
 const summary=await screen.findByRole('region',{name:'خلاصه پرونده متقاضی'});
 expect(within(summary).getByRole('button',{name:'درج نام نمایشی'})).toBeTruthy();
 expect(screen.queryByText('محله آزمایشی ارجاع')).toBeNull();
 expect(urls.some(url=>url.includes('/range-routes/'))).toBe(false);
 const button=within(summary).queryByRole('button',{name:'مدیریت ارجاع‌ها'});
 if(!allowed){expect(button).toBeNull();return;}
 expect(button?.parentElement).toBe(within(summary).getByRole('button',{name:'درج نام نمایشی'}).parentElement);
 fireEvent.click(button!);
 await screen.findByText(/محله آزمایشی ارجاع/);
 expect(screen.getByRole('dialog',{name:'مدیریت مسئولیت نیازها'})).toBeTruthy();
});

it.each([true,false])('uses one applicant summary and honors server needs editing permission: %s',async editable=>{
 vi.stubGlobal('fetch',vi.fn(async input=>{
  const url=String(input);
  if(url.includes('/crm/api/inquiries/42/'))return json({id:42,code:'I-42',contact_name:'متقاضی آزمایشی',lead_status:'PENDING',stage:'reception',status:'ACTIVE',version:1,preferences:[],has_range_routes:true,can_edit_needs:editable,description:'شرح واقعی متقاضی'});
  if(url.includes('registration-options'))return json({restricted:false,ranges:[]});
  if(url.includes('deal-types'))return json([{id:1,name:'فروش',is_active:true}]);
  return json([]);
 }));
 render(<PermissionProvider permissions={['inquiry.view','inquiry.manage']}><InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="42" navigate={()=>undefined}/></PermissionProvider>);
 const summary=await screen.findByRole('region',{name:'خلاصه پرونده متقاضی'});
 expect(within(summary).getByText('شرح واقعی متقاضی')).toBeTruthy();
 expect(screen.queryByRole('group',{name:'اطلاعات متقاضی'})).toBeNull();
 expect(screen.queryByText('رنج: تعیین نشده')).toBeNull();
 expect(screen.queryByText('شرحی ثبت نشده است.')).toBeNull();
 await waitFor(()=>expect(screen.queryByText('در حال بررسی محدودهٔ ثبت…')).toBeNull());
 expect(Boolean(screen.queryByRole('button',{name:'ثبت نیاز و بودجه'}))).toBe(editable);
});

it('opens mandatory routing on direct entry and locks suggested files until routing is complete',async()=>{
 const requests:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  const url=String(input);requests.push(url);
  if(url.endsWith('/routing-setup/'))return json({routes:[{deal_type:1,district:10,ranges:[{id:2,name:'رنج اول',mode:'self',agents:[]},{id:3,name:'رنج دوم',mode:'self',agents:[]}]}]});
  if(url.includes('/inquiries/42/?'))return json({id:42,code:'I-42',status:'ACTIVE',stage:'matching',lead_status:'ACCEPTED',version:2,needs_confirmed_at:'2026-11-25',has_range_routes:true,routing_ready:false});
  return json([]);
 }));
 render(<PermissionProvider role="consultant" permissions={["inquiry.view","inquiry.manage"]}><InquiryRegisterPage csrfToken="" role="consultant" currentUserId="7" recordId="42" navigate={()=>undefined}/></PermissionProvider>);
 expect(await screen.findByRole('dialog',{name:'انتخاب رنج محلات هم‌پوشان'})).toBeTruthy();
 expect(document.querySelector<HTMLButtonElement>('button[aria-label="مشاهده مرحله فایل‌های پیشنهادی"]')?.disabled).toBe(true);
 expect(requests.some(url=>url.endsWith('/matches/'))).toBe(false);
});
