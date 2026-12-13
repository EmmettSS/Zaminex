// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
import {Inquiries} from './pages/InquiriesPage';
import {IntroductionsComparison} from './components/IntroductionsComparison';
import {ALL_PERMISSION_CODES, PermissionProvider} from '../../shared/lib/permissions';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
const inquiry={has_range_routes:true,routing_ready:true,id:61,code:'I-61',contact:5,contact_name:'متقاضی آزمایشی',assigned_to:7,lead_status:'ACCEPTED',acceptance_status:'ACCEPTED',stage:'matching',status:'ACTIVE',needs_confirmed_at:'2026-11-03',version:4,preferences:[{deal_type:1}],can_edit_needs:true,can_create_introduction:true,can_schedule_viewing:true,can_create_deal:true};
const interested={id:81,inquiry:61,property_file:91,property_file_title:'ملک آزمایشی',status:'OPEN',customer_interest:'INTERESTED',version:2};
const pending={...interested,id:82,property_file:92,property_file_title:'فایل بی‌پاسخ',customer_interest:'UNKNOWN'};
const match={property_file_id:91,title:'ملک آزمایشی',matched:true,match_percent:100,reasons:[{label:'محدوده',passed:true,detail:'ناحیه مطلوب'}],blockers:[],already_introduced:true};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status});
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.localStorage.clear();});
function setup({stage='matching',canDeal=true,canView=true,viewings=[] as any[],deals=[] as any[],contracts=[] as any[],introductionState='',contractError=false,dealsError=false,introductionsError=false,viewingsError=false,newRecord=false,list=false}={}){
 const posts:Array<{url:string;body:any}>=[];const navigate=vi.fn();
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const url=String(input);if (url.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});const path=url.split('?')[0];
  if(init?.method==='POST'){posts.push({url,body:JSON.parse(String(init.body))});return json(path.endsWith('/save_needs/')?{...inquiry,version:inquiry.version+1}:{id:301});}
  if(path==='/crm/api/inquiries/61/')return json({...inquiry,stage,can_create_deal:canDeal,can_schedule_viewing:canView});
  if(path==='/crm/api/inquiries/')return json([inquiry]);
  if(path==='/crm/api/deal-types/')return json([{id:1,display_name:'خرید',published_version:{behavior_snapshot:{financial_mapping:{sale_price:'price'}}}},...(newRecord?[{id:2,display_name:'اجاره'}]:[])]);
  if(path==='/crm/api/scopes/')return json([{id:1,name:'رنج آزمایشی',is_active:true}]);
  if(path==='/crm/api/introductions/')return introductionsError?json({detail:'خطا'},500):json([{...interested,introduction_state:introductionState},pending]);
  if(path==='/crm/api/viewings/')return viewingsError?json({detail:'خطا'},500):json(viewings);
  if(path==='/crm/api/deals/')return dealsError?json({detail:'خطا'},500):json(deals);
  if(path==='/crm/api/contracts/')return contractError?json({detail:'خطا'},500):json(contracts);
  if(path.endsWith('/matches/'))return json([match]);
  return json([]);
 });vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider permissions={ALL_PERMISSION_CODES}>{list?<Inquiries csrfToken="" navigate={navigate} role="consultant" currentUserId="7" initialRecordId="61"/>:<InquiryRegisterPage csrfToken="" navigate={navigate} role="consultant" currentUserId="7" recordId={newRecord?undefined:'61'}/>}</PermissionProvider>);
 return {posts,navigate,fetcher};
}
it('opens needs on this page and continues an existing introduction without another record',async()=>{
 const {posts,navigate}=setup();
 fireEvent.click(await screen.findByRole('button',{name:'ویرایش نیاز و بودجه'}));
 expect(await screen.findByRole('button',{name:'ثبت نیاز و بودجه'})).toBeTruthy();expect(navigate).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'مشاهده مرحله فایل‌های پیشنهادی'}));
 fireEvent.click(screen.getByRole('button',{name:'مشاهده مرحله معرفی‌شده‌ها'}));
 fireEvent.click(await screen.findByRole('button',{name:/در انتظار/}));
 expect(screen.queryByText('ملک آزمایشی')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مشاهده مرحله فایل‌های پیشنهادی'}));
 fireEvent.click(await screen.findByRole('button',{name:'ادامه معرفی'}));
 expect(await screen.findByText('فایل بی‌پاسخ')).toBeTruthy();expect(posts).toEqual([]);
 expect(screen.queryByText('اقدام جاری')).toBeNull();expect(screen.queryByText('مبلغ فایل‌های منطبق')).toBeNull();
});
it('keeps pending records visible and selects direct negotiation without a viewing',async()=>{
 const {posts}=setup({stage:'introductions'});expect(await screen.findByText('فایل بی‌پاسخ')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'رفتن به مذاکره برای ملک آزمایشی'}));
 const basis=await screen.findByRole('combobox',{name:'مبنای مذاکره'});
 expect((basis.parentElement!.querySelector('select') as HTMLSelectElement).value).toBe('introduction:81');
 fireEvent.click(screen.getByRole('button',{name:'شروع مذاکره',exact:true}));
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2030-02-01T09:00:00+03:30'}});
 fireEvent.click(within(screen.getByRole('dialog',{name:'شروع مذاکره'})).getByRole('button',{name:'تأیید شروع مذاکره'}));
 await waitFor(()=>expect(posts).toContainEqual({url:'/crm/api/deals/',body:expect.objectContaining({introduction:81,meeting_at:'2030-02-01T09:00:00+03:30'})}));
});
it('names independent negotiation bases by file and viewing context while preserving keys',async()=>{
 setup({stage:'negotiation',viewings:[{id:401,introduction:81,property_file_title:'ملک آزمایشی',completed_at:'2026-11-13T09:00:00Z',scheduled_at:'2026-11-13T08:00:00Z',result:'INTERESTED'}]});
 const basis=await screen.findByRole('combobox',{name:'مبنای مذاکره'});const select=basis.parentElement!.querySelector('select')!;
 const direct=select.querySelector('option[value="introduction:81"]')!;const visit=select.querySelector('option[value="viewing:401"]')!;
 expect(direct.textContent).toBe('ملک آزمایشی · معرفی مستقیم (بدون الزام بازدید)');
 expect(visit.textContent).toContain('بازدید انجام‌شده');expect(visit.textContent).not.toContain('401');expect(direct.textContent).not.toContain('81');
});
it('explains unavailable viewing and negotiation permissions while preserving history',async()=>{
 setup({stage:'viewings',canView:false,viewings:[{id:401,introduction:81,property_file_title:'بازدید موجود',scheduled_at:'2026-11-13T08:00:00Z',result:'PENDING'}]});
 expect(await screen.findByText('بازدید موجود')).toBeTruthy();expect(screen.getByText('ثبت بازدید برای حساب شما در این پرونده مجاز نیست.')).toBeTruthy();
 cleanup();setup({stage:'negotiation',canDeal:false});
 expect(await screen.findByText('شروع مذاکره تازه برای حساب شما در این پرونده مجاز نیست.')).toBeTruthy();
 expect((screen.getByRole('button',{name:'شروع مذاکره',exact:true}) as HTMLButtonElement).disabled).toBe(true);
});
it('provides optional viewing notes and explains duplicate viewing for the selected file',async()=>{
 setup({stage:'viewings',viewings:[{id:401,introduction:81,property_file_title:'بازدید موجود',scheduled_at:'2026-11-13T08:00:00Z',result:'PENDING'}]});
 expect(await screen.findByRole('textbox',{name:'یادداشت بازدید (اختیاری)'})).toBeTruthy();
 expect(screen.getByText('برای این فایل بازدید فعال ثبت شده است؛ از کارت بازدید موجود ادامه دهید.')).toBeTruthy();
 expect((screen.getByRole('button',{name:'ثبت زمان بازدید'}) as HTMLButtonElement).disabled).toBe(true);
});
it('discloses related contracts with a count and opens for an agreement while allowing closure',async()=>{
 setup({stage:'negotiation',deals:[{id:201,stage:'AGREED',property_file_title:'ملک آزمایشی',version:1}],contracts:[{id:301,contract_number:'C-301',status_display:'پیش‌نویس'}]});
 const summary=await screen.findByText('قراردادهای مرتبط (۱)');const details=summary.closest('details')!;expect(details).not.toBeNull();
 await waitFor(()=>expect(details.open).toBe(true));details.open=false;fireEvent(details,new Event('toggle'));expect(details.open).toBe(false);
});
it('focuses and announces initial partial-needs errors before creation while preserving values',async()=>{
 const {posts}=setup({newRecord:true});
 fireEvent.change(await screen.findByLabelText('نام کامل متقاضی'),{target:{value:'متقاضی آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس متقاضی'),{target:{value:'09121112233'}});
 fireEvent.change(screen.getByRole('textbox',{name:'حداقل متراژ'}),{target:{value:'۸۰'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت درخواست و ادامه'}));
 const alert=await screen.findByRole('alert');expect(alert.textContent).toContain('نوع معامله');expect(document.activeElement).toBe(alert);expect(posts).toEqual([]);
 expect((screen.getByRole('textbox',{name:'حداقل متراژ'}) as HTMLInputElement).value).toBe('۸۰');
});
it.each([false,true])('rejects invalid edit needs before POST in register/list list=%s',async(list)=>{
 const {posts}=setup({list});
 if(list)fireEvent.click(await screen.findByRole('tab',{name:'نیاز و بودجه'}));else fireEvent.click(await screen.findByRole('button',{name:'مشاهده مرحله ثبت درخواست'}));
 fireEvent.change(await screen.findByRole('textbox',{name:'حداقل متراژ'}),{target:{value:'۱۰۰'}});
 fireEvent.change(screen.getByRole('textbox',{name:'حداکثر متراژ'}),{target:{value:'۸۰'}});
 fireEvent.click(screen.getByRole('button',{name:list?'ذخیرهٔ نیاز و بودجه':'ثبت نیاز و بودجه'}));
 const alert=await screen.findByRole('alert');expect(alert.textContent).toContain('متراژ');expect(document.activeElement).toBe(alert);expect(posts).toEqual([]);
});

it('keeps match reasons secondary and omits monetary fields that were not supplied',async()=>{
 setup();const details=(await screen.findByText('جزئیات تطبیق (۱ معیار)')).closest('details')!;
 expect(details.open).toBe(false);expect(screen.queryByText(/ودیعه:/)).toBeNull();expect(screen.queryByText(/اجاره:/)).toBeNull();
});
it('disables comparison with a reason until two eligible files exist',async()=>{
 render(<IntroductionsComparison introductions={[interested]} csrfToken="" navigate={vi.fn()}/>);
 const compare=screen.getByRole('button',{name:'مقایسه فایل‌ها'});
 expect((compare as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getByText(/برای مقایسه حداقل دو معرفی باز لازم است/)).toBeTruthy();
});

it('keeps feedback actionable when deal loading fails and offers an independent retry',async()=>{
 const {posts}=setup({stage:'introductions',dealsError:true});
 const button=await screen.findByRole('button',{name:'رفتن به مذاکره برای ملک آزمایشی'});
 expect((button as HTMLButtonElement).disabled).toBe(true);
 expect(await screen.findByRole('button',{name:'تلاش دوباره دریافت مذاکره‌ها'})).toBeTruthy();
 const feedback=screen.getAllByRole('button',{name:'بدون علاقه'})[0];
 expect((feedback as HTMLButtonElement).disabled).toBe(false);expect(feedback.closest('fieldset')?.disabled).not.toBe(true);
 expect(posts).toEqual([]);
});
it('preserves healthy direct negotiation bases when the viewing source fails',async()=>{
 const {posts}=setup({stage:'negotiation',viewingsError:true});
 expect(await screen.findByText('دریافت بازدیدها انجام نشد؛ اطلاعات سالم این بخش محفوظ است.')).toBeTruthy();
 const basis=await screen.findByRole('combobox',{name:'مبنای مذاکره'});
 fireEvent.change(basis.parentElement!.querySelector('select')!,{target:{value:'introduction:81'}});
 expect((screen.getByRole('button',{name:'شروع مذاکره',exact:true}) as HTMLButtonElement).disabled).toBe(false);
 expect(posts).toEqual([]);
});
it('sends selected viewing, schedule and optional notes through the existing confirmation path',async()=>{
 const {posts}=setup({stage:'viewings'});
 fireEvent.change(await screen.findByLabelText('زمان بازدید'),{target:{value:'2026-12-01T10:00:00+03:30'}});
 fireEvent.change(screen.getByRole('textbox',{name:'یادداشت بازدید (اختیاری)'}),{target:{value:'هماهنگی با مالک'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت زمان بازدید'}));
 expect(posts).toEqual([]);
 fireEvent.click(within(screen.getByRole('dialog',{name:'ثبت بازدید'})).getByRole('button',{name:'تأیید و ثبت'}));
 await waitFor(()=>expect(posts).toContainEqual({url:'/crm/api/viewings/',body:{introduction:81,scheduled_at:'2026-12-01T10:00:00+03:30',notes:'هماهنگی با مالک'}}));
});

it('keeps continuation available for an interested file whose activity card has entered negotiation',async()=>{
 const {posts}=setup({stage:'introductions',introductionState:'NEGOTIATION',deals:[{id:201,introduction:81,stage:'NEGOTIATION',property_file_title:'مذاکره همین فایل',version:3}]});
 fireEvent.click(await screen.findByRole('button',{name:'ادامه مذاکره برای ملک آزمایشی'}));
 expect(await screen.findByText(/مذاکره همین فایل/)).toBeTruthy();expect(posts).toEqual([]);
});

it('keeps superseded introductions locked after adding contextual continuation',async()=>{
 setup({stage:'introductions',introductionState:'SUPERSEDED'});
 expect(await screen.findByText('این ملک دوباره معرفی شده است')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'رفتن به مذاکره برای ملک آزمایشی'})).toBeNull();
});

it.each(['reception','assignment'])('shows existing person and needs before assignment controls for %s',async(stage)=>{
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  expect(init?.method).not.toBe('POST');
  const path=String(input).split('?')[0];if (path.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(path==='/crm/api/inquiries/61/')return json({...inquiry,has_range_routes:false,routing_ready:false,can_edit_needs:false,stage,lead_status:'PENDING',assigned_to:null,can_assign:true,preferences:[{deal_type:1,max_amount:'4500000000'}]});
  if(path==='/crm/api/deal-types/')return json([{id:1,display_name:'خرید',published_version:{behavior_snapshot:{financial_mapping:{sale_price:'price'}}}}]);
  if(path.endsWith('/assignable-staff/'))return json([{id:7,full_name:'کارشناس آزمایشی',role:'AGENT'}]);
  return json([]);
 });
 vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider permissions={ALL_PERMISSION_CODES}><InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="range_manager" currentUserId="7" recordId="61"/></PermissionProvider>);
 const summary=(await screen.findAllByText(/^بودجه:/))[0];
 const assignment=screen.getByRole('group',{name:/مسئول پرونده و مهلت/});
 const person=screen.getAllByText('متقاضی: متقاضی آزمایشی')[0];
 expect(person.compareDocumentPosition(assignment) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(summary.compareDocumentPosition(assignment) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(summary.textContent).toContain('۴٬۵۰۰٬۰۰۰٬۰۰۰');
 expect(screen.getByLabelText('مهلت پیگیری')).toBeTruthy();
 expect(screen.getByRole('button',{name:'تأیید و ارجاع درخواست'})).toBeTruthy();
});
it('does not lock negotiation after a completed positive viewing when scheduling another viewing is blocked',async()=>{
 const {posts}=setup({stage:'viewings',canView:false,canDeal:true,viewings:[{id:401,introduction:81,property_file_title:'ملک آزمایشی',scheduled_at:'2026-12-01T08:00:00Z',completed_at:'2026-12-01T09:00:00Z',result:'INTERESTED'}]});
 const button=await screen.findByRole('button',{name:'شروع مذاکره',exact:true});
 expect(button.closest('fieldset')?.disabled).toBe(false);
 fireEvent.click(button);
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2030-02-01T09:00:00+03:30'}});
 fireEvent.click(within(screen.getByRole('dialog',{name:'شروع مذاکره'})).getByRole('button',{name:'تأیید شروع مذاکره'}));
 await waitFor(()=>expect(posts.some(p=>p.url==='/crm/api/deals/'&&p.body.viewing===401)).toBe(true));
});

 it.each([false,true])('returns to fresh matching after saving needs list=%s',async(list)=>{
 const {posts,fetcher}=setup({list});
 if(list)fireEvent.click(await screen.findByRole('tab',{name:'نیاز و بودجه'}));else fireEvent.click(await screen.findByRole('button',{name:'ویرایش نیاز و بودجه'}));
 await screen.findByRole('textbox',{name:'حداقل متراژ'});
 const before=fetcher.mock.calls.filter(([url])=>String(url).includes('/matches/')).length;
 fireEvent.click(screen.getByRole('button',{name:list?'ذخیرهٔ نیاز و بودجه':'ثبت نیاز و بودجه'}));
 await waitFor(()=>expect(posts.some(p=>p.url.endsWith('/save_needs/'))).toBe(true));
 await waitFor(()=>expect(screen.getByRole(list?'tab':'button',{name:list?'فایل‌های پیشنهادی':'مشاهده مرحله فایل‌های پیشنهادی'}).getAttribute(list?'aria-selected':'aria-pressed')).toBe('true'));
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).includes('/matches/')).length).toBeGreaterThan(before));
 });

it.each([false,true])('keeps needs open on failed save list=%s',async(list)=>{
 const {fetcher}=setup({list});
 if(list)fireEvent.click(await screen.findByRole('tab',{name:'نیاز و بودجه'}));else fireEvent.click(await screen.findByRole('button',{name:'ویرایش نیاز و بودجه'}));
 const button=await screen.findByRole('button',{name:list?'ذخیرهٔ نیاز و بودجه':'ثبت نیاز و بودجه'});
 fetcher.mockImplementationOnce(async()=>json({detail:'ذخیره انجام نشد'},400));
 fireEvent.click(button);
 await screen.findAllByText('ذخیره انجام نشد');
 expect(screen.getByRole('button',{name:list?'ذخیرهٔ نیاز و بودجه':'ثبت نیاز و بودجه'})).toBeTruthy();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
