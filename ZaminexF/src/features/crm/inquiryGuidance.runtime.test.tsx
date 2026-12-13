import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {cleanup, fireEvent, screen, waitFor, within} from '@testing-library/react';
import { Inquiries } from './pages/InquiriesPage';
import { ALL_PERMISSION_CODES, PermissionProvider } from '../../shared/lib/permissions';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
const record={id:42,code:'I-42',contact_name:'متقاضی آزمایشی',status:'ACTIVE',stage:'matching',version:1,lead_status:'ACCEPTED',assigned_to:7,can_edit_needs:true,needs_confirmed_at:'2026-11-02',routing_ready:true,preferences:[]};
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function setup(handler?:(url:string)=>Promise<Response | undefined>|Response|undefined){
 vi.stubGlobal('fetch',vi.fn(async(input)=>{const url=String(input);if(handler){const response=await handler(url);if(response)return response;}if(url.includes('deal-types'))return json([{id:1,display_name:'فروش',inquiry_display_name:'خرید',is_active:true}]);if(url.includes('registration-options'))return json({restricted:false,ranges:[]});if(url.includes('/crm/api/inquiries/42/?'))return json(record);if(url.includes('/crm/api/inquiries/?'))return json([record]);return json([]);}));
 const navigate=vi.fn();render(<PermissionProvider permissions={ALL_PERMISSION_CODES}><Inquiries csrfToken="" navigate={navigate} role="admin" currentUserId="7" initialRecordId="42"/></PermissionProvider>);return navigate;
}
it('shows current step guidance and collapsed optional needs',async()=>{
 const navigate=setup();
 expect(await screen.findByRole('heading',{name:/الان چه کاری انجام بدهم/})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ورود به مرحله جاری درخواست'}));expect(navigate).toHaveBeenCalledWith('crm-inquiry-register',42);
 fireEvent.click(screen.getByRole('tab',{name:'نیاز و بودجه'}));
 expect((await screen.findByText('جزئیات بیشتر (اختیاری)')).closest('details')?.open).toBe(false);
});
it('distinguishes loading and failure from empty matches, retries, and opens needs',async()=>{
 let resolve:((response:Response)=>void)|undefined;let calls=0;
 setup(url=>{if(url.includes('/matches/')){calls++;return calls===1?new Promise<Response>(done=>{resolve=done;}):json([]);}return undefined;});
 await screen.findByRole('heading',{name:/الان چه کاری انجام بدهم/});fireEvent.click(screen.getByRole('tab',{name:'فایل‌های پیشنهادی'}));
 await screen.findByText('در حال دریافت اطلاعات این بخش…');expect(screen.queryByText('فایل قابل پیشنهادی پیدا نشد')).toBeNull();
 await waitFor(()=>expect(resolve).toBeTruthy());resolve!(json({detail:'Technical failure'},500));
 await screen.findByText(/این خطا به معنی خالی‌بودن پرونده نیست/);expect(screen.queryByText('فایل قابل پیشنهادی پیدا نشد')).toBeNull();expect(screen.queryByText('Technical failure')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره دریافت این بخش'}));
 await screen.findByText('فایل قابل پیشنهادی پیدا نشد');fireEvent.click(screen.getByRole('button',{name:'بازبینی نیاز و بودجه'}));expect(await screen.findByRole('button',{name:'ذخیرهٔ نیاز و بودجه'})).toBeTruthy();
});
it.each([false, undefined])('blocks matches until server confirms neighborhood routing (%s)', async (routingReady) => {
 const matches = vi.fn();
 setup(url => {
  if (url.includes('/crm/api/inquiries/42/?')) return json({...record, routing_ready: routingReady});
  if (url.includes('/matches/')) {matches(); return json([]);}
  return undefined;
 });
 await screen.findByRole('heading', {name:/الان چه کاری انجام بدهم/});
 fireEvent.click(screen.getByRole('tab', {name:'فایل‌های پیشنهادی'}));
 expect(await screen.findByText('نمایش پیشنهادها پس از تکمیل نیاز، ارجاع نیازها و تأیید درخواست فعال می‌شود.')).toBeTruthy();
 expect(matches).not.toHaveBeenCalled();
 expect(screen.queryByText('فایل قابل پیشنهادی پیدا نشد')).toBeNull();
});
it.each([['معرفی‌شده','هنوز فایلی به متقاضی معرفی نشده است؛ پیشنهادها را بررسی کنید.'],['بازدیدها','بازدیدی ثبت نشده است؛ پس از معرفی فایل، زمان بازدید را در مسیر مرحله‌ای ثبت کنید.'],['پیگیری‌ها','پیگیری ثبت نشده است؛ برای هماهنگی با متقاضی، فرم زیر را پر کنید.'],['مذاکرات','مذاکره‌ای ثبت نشده است؛ پس از ثبت نتیجه بازدید، مسیر درخواست را ادامه دهید.'],['قراردادها','قراردادی ثبت نشده است؛ پس از توافق مذاکره، مسئول مجاز قرارداد را تنظیم می‌کند.']])('gives a next action for empty %s',async (tab,message)=>{
 setup();await screen.findByRole('heading',{name:/الان چه کاری انجام بدهم/});fireEvent.click(screen.getByRole('tab',{name:tab}));
 expect(await screen.findByText(message)).toBeTruthy();
 expect(screen.getByRole('button',{name:'ورود به مرحله جاری درخواست'})).toBeTruthy();
});

it('does not show an empty list or technical detail when the main request fails',async()=>{
 setup(url=>url.includes('/crm/api/inquiries/') ? json({detail:'Technical error'},500) : undefined);
 await screen.findByText('دریافت اطلاعات درخواست‌ها انجام نشد؛ دوباره تلاش کنید.');
 expect(screen.queryByText('درخواستی یافت نشد')).toBeNull();
 expect(screen.queryByText('Technical error')).toBeNull();
});
it('keeps history errors distinct from empty history',async()=>{
 setup(url=>url.includes('/timeline/') ? json({detail:'Technical timeline error'},500) : undefined);
 await screen.findByRole('heading',{name:/الان چه کاری انجام بدهم/});
 fireEvent.click(screen.getByRole('tab',{name:'تاریخچه'}));
 await screen.findByText(/دریافت رویدادهای پرونده ناموفق بود/);
 expect(screen.queryByText('هنوز کار یا پیگیری ثبت نشده است.')).toBeNull();
 expect(screen.getByRole('button',{name:'تلاش دوباره دریافت سوابق'})).toBeTruthy();
});

it('opens the current stage full width and returns to the separate list',async()=>{
 const navigate=setup(url=>url.includes('/crm/api/inquiries/42/?') ? json({...record,stage:'viewings'}) : undefined);
 await screen.findByRole('heading',{name:/الان چه کاری انجام بدهم/});
 await waitFor(()=>expect(screen.getByRole('tab',{name:'بازدیدها'}).getAttribute('aria-selected')).toBe('true'));
 expect(screen.queryByPlaceholderText('جست‌وجو بر اساس کد درخواست، متقاضی، تلفن یا مسئول…')).toBeNull();
 fireEvent.click(screen.getByRole('tab',{name:'خلاصه'}));
 expect(screen.getByRole('tab',{name:'خلاصه'}).getAttribute('aria-selected')).toBe('true');
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به فهرست درخواست‌ها'}));
 expect(navigate).toHaveBeenCalledWith('crm-inquiries');
 expect(await screen.findByPlaceholderText('جست‌وجو بر اساس کد درخواست، متقاضی، تلفن یا مسئول…')).toBeTruthy();
});

it('groups applicant cards by the current operational stages including neighborhood routing with stable counts and closed requests separate',async()=>{
 const records=[record,{...record,id:43,code:'I-43',contact_name:'منتظر مدیر',stage:'reception',lead_status:'PENDING',assigned_to:null},{...record,id:44,code:'I-44',contact_name:'درخواست بسته',stage:'closed',status:'CANCELLED'},{...record,id:45,code:'I-45',contact_name:'ارجاع ناقص',stage:'routing'}];
 vi.stubGlobal('fetch',vi.fn(async(input)=>json(String(input).includes('/crm/api/inquiries/?')?records:[])));
 render(<PermissionProvider permissions={ALL_PERMISSION_CODES}><Inquiries csrfToken="" navigate={()=>undefined} role="admin" currentUserId="7"/></PermissionProvider>);
 const group=await screen.findByRole('group',{name:'دسته‌بندی درخواست‌ها بر اساس مرحله'});
 await waitFor(()=>expect(within(group).getByRole('button',{name:'همه (۴)'})).toBeTruthy());
 expect(within(group).getAllByRole('button')).toHaveLength(9);
 fireEvent.click(within(group).getByRole('button',{name:'تأیید و ارجاع مدیر رنج (۱)'}));
 expect(screen.getByText('منتظر مدیر')).toBeTruthy();expect(screen.queryByText('متقاضی آزمایشی')).toBeNull();
 expect(within(group).getByRole('button',{name:'همه (۴)'})).toBeTruthy();
 fireEvent.click(within(group).getByRole('button',{name:'تکمیل ارجاع نیازها (۱)'}));
 expect(screen.getByText('ارجاع ناقص')).toBeTruthy();expect(screen.queryByText('منتظر مدیر')).toBeNull();
 fireEvent.click(within(group).getByRole('button',{name:'بسته‌شده (۱)'}));expect(screen.getByText('درخواست بسته')).toBeTruthy();
 fireEvent.click(within(group).getByRole('button',{name:'بازدید (۰)'}));expect(screen.getByText('درخواستی در این مرحله یافت نشد')).toBeTruthy();
});

it('uses the property case layout with a page toolbar and a compact responsibility summary', async () => {
 const navigate = setup();
 await screen.findByRole('heading', {name: 'درخواست I-42'});
 expect(screen.queryByText(/نیاز و بودجه برای هر نوع معامله جداست/)).toBeNull();
 expect(screen.queryByText('گزینه‌های بیشتر')).toBeNull();
 expect(screen.getByText('متقاضی')).toBeTruthy();
 const responsibility=screen.getByRole('region',{name:'مسئولیت پرونده'});
 expect(within(responsibility).getByText('نیازمند تعیین مسئول')).toBeTruthy();
 expect(within(responsibility).getByText('مهلت پیگیری تعیین نشده')).toBeTruthy();
 fireEvent.click(screen.getByRole('button', {name: 'مشاهده مراحل درخواست'}));
 expect(navigate).toHaveBeenCalledWith('crm-inquiry-register', 42);
 fireEvent.click(screen.getByRole('button', {name: 'ثبت جدید'}));
 expect(navigate).toHaveBeenCalledWith('crm-inquiry-register');
 fireEvent.click(screen.getByRole('button', {name: 'سوابق'}));
 expect(screen.getByRole('tab', {name: 'تاریخچه'}).getAttribute('aria-selected')).toBe('true');
 fireEvent.click(screen.getByRole('button', {name: 'درج نام نمایشی'}));
 expect(await screen.findByRole('dialog', {name: 'نام نمایشی شخصی پرونده'})).toBeTruthy();
});

it('shows authoritative next step and opens its exact deal instead of the generic inquiry stage',async()=>{
 const navigate=setup(url=>url.includes('/crm/api/inquiries/42/?')?json({...record,next_step:{key:'deal_result',headline:'نتیجه مذاکره همین فایل را ثبت کنید',body:'فایل انتخابی',canAct:true,state:'action',owner:'مسئول آزمایشی',dueAt:null,target:{page:'crm-deals',id:12}}}):undefined);
 expect(await screen.findByRole('heading',{name:'نتیجه مذاکره همین فایل را ثبت کنید'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ورود به مرحله جاری درخواست'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ادامه این کار'}));
 expect(navigate).toHaveBeenCalledExactlyOnceWith('crm-deals',12);
});

it('keeps waiting guidance non-actionable even for a manager role',async()=>{
 setup(url=>url.includes('/crm/api/inquiries/42/?')?json({...record,next_step:{key:'await_owner',headline:'منتظر اقدام مسئول مجاز مذاکره',body:'',canAct:false,state:'waiting',owner:'مسئول آزمایشی',dueAt:null,target:null}}):undefined);
 expect(await screen.findByRole('heading',{name:'منتظر اقدام مسئول مجاز مذاکره'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ادامه این کار'})).toBeNull();
});

it('summarizes district responsibility without false unassigned cards and opens referrals on demand',async()=>{
 const routeCalls=vi.fn();
 setup(url=>{
  if(url.includes('/crm/api/inquiries/42/?'))return json({...record,has_range_routes:true});
  if(url.endsWith('/routing-setup/')){routeCalls();return json({routes:[{route_id:1,group:1,preference:31,deal_type:1,district:10,deal_type_name:'فروش',district_name:'محله ارجاع آزمایشی',ranges:[]}]});}
 });
 const summary=await screen.findByRole('region',{name:'مسئولیت پرونده'});
 expect(within(summary).getByText('مسئولیت‌ها بر اساس نیاز')).toBeTruthy();
 expect(within(summary).queryByText('نامشخص')).toBeNull();
 expect(within(summary).queryByText('تعیین‌نشده')).toBeNull();
 expect(routeCalls).not.toHaveBeenCalled();
 fireEvent.click(within(summary).getByRole('button',{name:'مشاهده ارجاع‌ها'}));
 await screen.findByText(/محله ارجاع آزمایشی/);
 expect(screen.getByRole('dialog',{name:'مدیریت مسئولیت نیازها'})).toBeTruthy();
});

it('uses registration coverage in overview needs and preserves the server edit grant for routed pending requests',async()=>{
 setup(url=>{
  if(url.includes('/crm/api/inquiries/42/?'))return json({...record,lead_status:'PENDING',has_range_routes:true,can_edit_needs:true,preferences:[{deal_type:1,max_amount:'1500000'}]});
  if(url.includes('registration-options'))return json({restricted:true,ranges:[{id:1,deal_type_ids:[1],district_ids:[10]}]});
  if(url.includes('deal-types'))return json([{id:1,display_name:'فروش',inquiry_display_name:'خرید'},{id:2,display_name:'اجاره'}]);
 });
 await screen.findByRole('heading',{name:/الان چه کاری انجام بدهم/});
 fireEvent.click(screen.getByRole('tab',{name:'نیاز و بودجه'}));
 await screen.findByText('خرید',{exact:true});
 expect(screen.queryByRole('combobox',{name:'نوع معامله'})).toBeNull();
 expect((screen.getByRole('button',{name:'ذخیرهٔ نیاز و بودجه'}) as HTMLButtonElement).disabled).toBe(false);
});

it.each([false,true])('blocks overview editing when the server denies it or coverage fails: %s',async coverageFails=>{
 const scopeCalls=vi.fn();
 setup(url=>{
  if(url.includes('/crm/api/inquiries/42/?'))return json({...record,can_edit_needs:coverageFails});
  if(url.includes('registration-options')){scopeCalls();return json({detail:'دریافت ناموفق'},500);}
 });
 await screen.findByRole('heading',{name:/الان چه کاری انجام بدهم/});
 fireEvent.click(screen.getByRole('tab',{name:'نیاز و بودجه'}));
 if(coverageFails)await screen.findByText('محدودهٔ ثبت دریافت نشد؛ دوباره تلاش کنید.');
 else expect(scopeCalls).not.toHaveBeenCalled();
 expect(screen.queryByRole('button',{name:'ذخیرهٔ نیاز و بودجه'})).toBeNull();
 expect(screen.queryByRole('combobox',{name:'نوع معامله'})).toBeNull();
});
