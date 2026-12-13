import {PermissionProvider} from "../../shared/lib/permissions";
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {Inquiries} from './pages/InquiriesPage';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
const inquiry={id:61,code:'I-61',contact:5,contact_name:'متقاضی آزمایشی',assigned_to:7,assigned_to_name:'کارشناس',lead_status:'ACCEPTED',acceptance_status:'ACCEPTED',stage:'matching',status:'ACTIVE',needs_confirmed_at:'2026-11-03',version:1,preferences:[],has_range_routes:true,routing_ready:true,can_edit_needs:true,can_create_introduction:true,can_schedule_viewing:true,can_create_deal:true};
const listing={property_file_id:91,title:'فایل آزمایشی',matched:true,match_percent:100,reasons:[],blockers:[],already_introduced:false};
const json=(data:unknown)=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.localStorage.clear();});
function mockApi(existing=true, cancelledHistory=false, interested=true, overrides:Record<string,unknown>={}, newFile=false){
 let intros:any[]=existing?[{id:81,inquiry:61,property_file:91,property_file_title:'فایل آزمایشی',contact_name:'متقاضی آزمایشی',status:'OPEN',customer_interest:interested?'INTERESTED':'UNKNOWN',version:1}]:[];
 if(cancelledHistory)intros.push({id:80,inquiry:61,property_file:91,status:'CLOSED',customer_interest:'NOT_INTERESTED'});
 const posted:Array<{path:string;body:any}>=[];let viewings:any[]=cancelledHistory?[{id:100,introduction:80,result:"CANCELLED"}]:[];let followups:any[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>{
  const path=String(input).split('?')[0];if (path.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(init?.method==='POST'){
   const body=JSON.parse(String(init.body));posted.push({path,body});
   if(path.endsWith('/introduce/')){const intro={id:newFile?82:81,inquiry:61,property_file:newFile?92:91,property_file_title:newFile?'فایل آزمایشی تازه':'فایل آزمایشی',contact_name:'متقاضی آزمایشی',status:'OPEN',customer_interest:'UNKNOWN',version:1};intros=newFile?[...intros,intro]:[intro];return json(intro);}
   if(path.endsWith('/feedback/')){intros=intros.map(i=>({...i,...body,status:body.customer_interest==='NOT_INTERESTED'?'CLOSED':'OPEN',version:i.version+1}));return json(intros[0]);}
   if(path==='/crm/api/viewings/')viewings.push({id:101,...body});
   if(path==='/followups/api/followups/')followups.push({id:102,...body});
   return json({id:101,...body});
  }
  if(path==='/crm/api/inquiries/61/timeline/')return json(intros.length ? [{id:'introduction-81',title:'معرفی آزمایشی تازه در خط زمانی',detail:'ثبت معرفی فایل'}] : []);
  if(path==='/crm/api/contacts/5/')return json({id:5,full_name:'مخاطب آزمایشی مودال',phones:[{phone:'09123456789',is_primary:true}],can_access_internal:false,notes:'یادداشت غیرمجاز'});
  if(path==='/crm/api/viewings/')return json({results:viewings,next:null});
  if(path==='/followups/api/followups/')return json({results:followups,next:null});
  if(path==='/crm/api/inquiries/61/matches/')return json([{...listing,property_file_id:newFile?92:91,title:newFile?'فایل آزمایشی تازه':listing.title,already_introduced:intros.some(i=>i.status==='OPEN'&&i.property_file===(newFile?92:91)),previously_introduced:newFile?false:intros.length>0}]);
  if(path==='/crm/api/inquiries/61/')return json({...inquiry,...overrides,stage:viewings.some(v=>v.result!=='CANCELLED')?'viewings':intros.some(i=>i.status==='OPEN')?'introductions':'matching'});
  if(path==='/crm/api/inquiries/')return json({results:[inquiry],next:null});
  if(path==='/crm/api/introductions/')return json({results:intros,next:null});
  return json({results:[],next:null});
 }));return posted;
}
it('defaults to introductions and refreshes interest and rejection while inquiry version stays unchanged',async()=>{
 const posted=mockApi(true,false,false);render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 await waitFor(()=>expect(screen.getByRole('tab',{name:'معرفی‌شده'}).getAttribute('aria-selected')).toBe('true'),{timeout:8000});
 fireEvent.click(await screen.findByRole('button',{name:'علاقه‌مند'}));
 await waitFor(()=>expect((screen.getByRole('button',{name:'علاقه‌مند'}) as HTMLButtonElement).disabled).toBe(true));
 fireEvent.click(screen.getByRole('button',{name:'بدون علاقه'}));
 expect(posted.filter(p=>p.body.customer_interest==='NOT_INTERESTED')).toHaveLength(0);
 fireEvent.click(within(screen.getByRole('dialog',{name:'تأیید عدم علاقه'})).getByRole('button',{name:'انصراف'}));
 expect(screen.getByRole('button',{name:'بدون علاقه'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'بدون علاقه'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'تأیید عدم علاقه'})).getByRole('button',{name:'تأیید عدم علاقه'}));
 expect(await screen.findByText('بدون علاقه')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'بدون علاقه'})).toBeNull();
 fireEvent.click(screen.getByRole('tab',{name:'فایل‌های پیشنهادی'}));
 expect(await screen.findByRole('button',{name:'معرفی مجدد'})).toBeTruthy();
});
it('switches to introductions and refreshes the sidebar without a page reload even when inquiry version is unchanged',async()=>{
 mockApi(false);render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 fireEvent.click(await screen.findByRole('button',{name:'معرفی',exact:true}));
 const dialog=screen.getByRole('dialog');fireEvent.click(within(dialog).getByRole('checkbox'));fireEvent.click(within(dialog).getByRole('button',{name:'ثبت معرفی'}));
 await waitFor(()=>expect(screen.getByRole('tab',{name:'معرفی‌شده'}).getAttribute('aria-selected')).toBe('true'));
 const sidebar=screen.getByRole('complementary',{name:'ستون کارها و پیگیری‌های درخواست'});
 expect(await within(sidebar).findByText('معرفی آزمایشی تازه در خط زمانی')).toBeTruthy();
 expect(within(sidebar).getByText('۱ رویداد')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ثبت بازدید'})).toBeNull();
 fireEvent.click(await screen.findByRole('button',{name:'علاقه‌مند'}));
 expect(await screen.findByRole('button',{name:'ثبت بازدید'})).toBeTruthy();
});
it('registers viewing and follow-up on the same introduction using real request ids',async()=>{
 const posted=mockApi();render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 fireEvent.click(await screen.findByRole('button',{name:'ثبت بازدید'}));fireEvent.change(screen.getByLabelText('زمان بازدید'),{target:{value:'2026-11-04T09:00:00+03:30'}});fireEvent.click(screen.getByRole('button',{name:'ثبت زمان بازدید'}));
 await waitFor(()=>expect(posted.some(p=>p.path==='/crm/api/viewings/'&&p.body.introduction===81)).toBe(true));
 await waitFor(()=>expect(screen.getByRole('tab',{name:'بازدیدها'}).getAttribute('aria-selected')).toBe('true'));
 fireEvent.click(screen.getByRole('tab',{name:'معرفی‌شده'}));
 await screen.findByRole('button',{name:'بازدید ثبت شده'});
 await screen.findByText('بازدید ثبت شد.');await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());fireEvent.click(screen.getByRole('button',{name:'ثبت پیگیری'}));
 fireEvent.change(screen.getByRole('combobox',{name:'نوع پیگیری'}).parentElement!.querySelector('select.sr-only')!,{target:{value:'Meeting'}});
 expect(screen.queryByRole('textbox',{name:'موضوع پیگیری'})).toBeNull();expect(screen.getByText('پیگیری معرفی فایل فایل آزمایشی')).toBeTruthy();fireEvent.change(screen.getByLabelText('زمان پیگیری'),{target:{value:'2026-11-04T10:00:00+03:30'}});fireEvent.click(screen.getByRole('button',{name:'ثبت پیگیری معرفی'}));
 await waitFor(()=>expect(posted.some(p=>p.path==='/followups/api/followups/'&&p.body.inquiryId===61&&p.body.consultantId===7&&p.body.title==='پیگیری معرفی فایل فایل آزمایشی'&&p.body.type==='Meeting')).toBe(true));
 await screen.findByText('پیگیری ثبت شد.');await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());fireEvent.click(screen.getByRole('tab',{name:'پیگیری‌ها'}));expect(await screen.findByText(/پیگیری معرفی فایل فایل آزمایشی/)).toBeTruthy();
});
it('lets authorized users revisit and edit needs without advancing the workflow',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>json(String(input).includes('registration-options')?{restricted:false,ranges:[]}:String(input).split('?')[0]==='/crm/api/inquiries/61/'?{...inquiry,stage:'negotiation'}:{results:[],next:null})));
 render(<InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" recordId="61"/>);
 const previous=await screen.findByRole('button',{name:'مشاهده مرحله ثبت درخواست'});await waitFor(()=>expect((previous as HTMLButtonElement).disabled).toBe(false));fireEvent.click(previous);
 expect((screen.getByRole('button',{name:'ثبت نیاز و بودجه'}) as HTMLButtonElement).disabled).toBe(false);
 expect(screen.queryByRole('button',{name:'مشاهده مرحله قرارداد'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'بازگشت به مرحله جاری'}));expect(screen.getByRole('button',{name:'مشاهده مرحله مذاکره'}).getAttribute('aria-current')).toBe('step');
});
it('keeps a manually selected tab when introduction data arrives late',async()=>{
 const pending:Array<(response:Response)=>void>=[];
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  const path=String(input).split('?')[0];if (path.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(path==='/crm/api/inquiries/61/')return json(inquiry);
  if(path==='/crm/api/inquiries/')return json({results:[inquiry],next:null});
  if(path==='/crm/api/introductions/')return new Promise<Response>(resolve=>pending.push(resolve));
  return json({results:[],next:null});
 }));
 render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 await screen.findByRole('button',{name:'ورود به مرحله جاری درخواست'});
 fireEvent.click(screen.getByRole('tab',{name:'نیاز و بودجه'}));
 await waitFor(()=>expect(pending.length).toBeGreaterThan(0));
 await act(async()=>{pending.forEach(resolve=>resolve(json({results:[{id:81,inquiry:61,status:'OPEN'}],next:null})));});
 expect(screen.getByRole('tab',{name:'نیاز و بودجه'}).getAttribute('aria-selected')).toBe('true');
});
it('opens viewing and follow-up forms as dialogs that can be cancelled',async()=>{
 mockApi();render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 fireEvent.click(await screen.findByRole('button',{name:'ثبت بازدید'}));
 expect(screen.getByRole('dialog',{name:'ثبت بازدید'})).toBeTruthy();
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'انصراف'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ثبت پیگیری'}));
 expect(screen.getByRole('dialog',{name:'ثبت پیگیری معرفی'})).toBeTruthy();
});

it('returns to the list when the request menu clears the record id',async()=>{
 mockApi();const props={csrfToken:"",navigate:vi.fn(),role:"consultant" as const,currentUserId:"7"};
 const mounted=render(<Inquiries {...props} initialRecordId="61"/>);
 await screen.findByRole('button',{name:'بازگشت به فهرست درخواست‌ها'});
 mounted.rerender(<Inquiries {...props} initialRecordId={null}/>);
 await waitFor(()=>expect(screen.queryByRole('button',{name:'بازگشت به فهرست درخواست‌ها'})).toBeNull());
 expect(await screen.findByRole('button',{name:'باز کردن درخواست'})).toBeTruthy();
});
it('opens the viewings tab when entering a request whose real stage is viewings',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  const path=String(input).split('?')[0];if (path.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(path==='/crm/api/inquiries/61/')return json({...inquiry,stage:'viewings'});
  if(path==='/crm/api/inquiries/')return json({results:[{...inquiry,stage:'viewings'}],next:null});
  if(path==='/crm/api/introductions/')return json({results:[{id:81,inquiry:61,property_file:91,status:'OPEN'}],next:null});
  return json({results:[],next:null});
 }));
 render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 await waitFor(()=>expect(screen.getByRole('tab',{name:'بازدیدها'}).getAttribute('aria-selected')).toBe('true'));
 expect(screen.getByText('مرحله: بازدید')).toBeTruthy();
});

it('allows a fresh viewing after cancelled history on an older introduction',async()=>{
 mockApi(true,true);render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 const button=await screen.findByRole('button',{name:'ثبت بازدید'});
 expect((button as HTMLButtonElement).disabled).toBe(false);
 expect(screen.queryByRole('button',{name:'بازدید ثبت شده'})).toBeNull();
 fireEvent.click(button);
 expect(screen.getByRole('dialog',{name:'ثبت بازدید'})).toBeTruthy();
});
it('moves the wizard from suggestions to introductions and then to viewings',async()=>{
 mockApi(false);
 const navigate=vi.fn();
 render(<InquiryRegisterPage csrfToken="" navigate={navigate} role="consultant" currentUserId="7" recordId="61"/>);
 const suggestions=await screen.findByRole('button',{name:'مشاهده مرحله فایل‌های پیشنهادی'});
 await waitFor(()=>expect(suggestions.getAttribute('aria-current')).toBe('step'));
 fireEvent.click(await screen.findByRole('button',{name:'معرفی',exact:true}));
 const dialog=screen.getByRole('dialog');
 fireEvent.click(within(dialog).getByRole('checkbox'));
 fireEvent.click(within(dialog).getByRole('button',{name:'ثبت معرفی'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'مشاهده مرحله معرفی‌شده‌ها'}).getAttribute('aria-current')).toBe('step'));
 expect(navigate).not.toHaveBeenCalled();
 expect(screen.getByRole('heading',{name:'معرفی‌شده‌ها',level:3})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ثبت بازدید'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'علاقه‌مند'}));
 fireEvent.click(await screen.findByRole('button',{name:'ثبت بازدید'}));
 fireEvent.change(screen.getByLabelText('زمان بازدید'),{target:{value:'2026-11-07T09:00:00+03:30'}});
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'ثبت زمان بازدید'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'مشاهده مرحله بازدید'}).getAttribute('aria-current')).toBe('step'));
 expect(screen.getByRole('button',{name:'مشاهده مرحله معرفی‌شده‌ها'}).getAttribute('aria-current')).toBeNull();
});

it('opens contact details in a modal without leaving the applicant case',async()=>{
 mockApi();const navigate=vi.fn();render(<Inquiries csrfToken="" navigate={navigate} role="consultant" currentUserId="7" initialRecordId="61"/>);
 fireEvent.click(await screen.findByRole('button',{name:'مشاهدهٔ مخاطب'}));
 const dialog=await screen.findByRole('dialog',{name:'مشخصات مخاطب'});
 expect(await within(dialog).findByText('مخاطب آزمایشی مودال')).toBeTruthy();
 expect(within(dialog).getByText('09123456789')).toBeTruthy();
 expect(screen.queryByText('یادداشت غیرمجاز')).toBeNull();
 expect(navigate).not.toHaveBeenCalled();
 fireEvent.click(within(dialog).getByRole('button',{name:'بستن پنجره'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.getByRole('button',{name:'مشاهده مراحل درخواست'})).toBeTruthy();
});

it('keeps each viewing actionable when another file already has a negotiation',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>{
  const path=String(input).split('?')[0];if (path.includes("/scopes/registration-options/")) return json({restricted:false,ranges:[]});
  if(path==='/crm/api/inquiries/61/')return json({...inquiry,stage:'negotiation'});
  if(path==='/crm/api/introductions/')return json({results:[{id:81,inquiry:61,status:'OPEN',property_file:91},{id:82,inquiry:61,status:'OPEN',property_file:92}],next:null});
  if(path==='/crm/api/viewings/')return json({results:[{id:101,inquiry_id:61,introduction:81,property_file_title:'ملک یک',result:'INTERESTED',completed_at:'2026-11-03',scheduled_at:'2026-11-04',version:1},{id:102,inquiry_id:61,introduction:82,property_file_title:'ملک دو',result:'PENDING',scheduled_at:'2026-11-04',version:1}],next:null});
  if(path==='/crm/api/deals/')return json({results:[{id:201,inquiry:61,viewing:101,stage:'NEGOTIATION'}],next:null});
  return json({results:[],next:null});
 }));
 render(<InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" recordId="61"/>);
 const step=await screen.findByRole('button',{name:'مشاهده مرحله بازدید'});
 await waitFor(()=>expect((step as HTMLButtonElement).disabled).toBe(false));fireEvent.click(step);
 const filters=await screen.findByRole('group',{name:'فیلتر وضعیت بازدیدها'});fireEvent.click(within(filters).getByRole('button',{name:/در انتظار بازدید/}));
 await screen.findByText('ملک دو');
 const positive=screen.getByRole('button',{name:'مورد پسند'});
 expect(positive.closest('fieldset')?.disabled).toBe(false);
 fireEvent.click(positive);expect(screen.getByRole('dialog',{name:'ثبت نتیجه بازدید'})).toBeTruthy();
});

it('keeps inquiry work and follow-ups in their own sidebar',async()=>{
 mockApi();render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 const aside=await screen.findByRole('complementary',{name:'ستون کارها و پیگیری‌های درخواست'});
 expect(within(aside).getByRole('button',{name:'ثبت کار پرونده'})).toBeTruthy();
 expect(within(aside).getByRole('button',{name:'ثبت پیگیری پرونده'})).toBeTruthy();
});

it('keeps inquiry details accessible without contract permission and never fetches its contracts',async()=>{
 mockApi();render(<PermissionProvider permissions={["inquiry.view","inquiry.manage","introduction.manage","viewing.manage","introduction.view","viewing.view"]}><Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/></PermissionProvider>);
 const tab=await screen.findByRole('tab',{name:'قراردادها'});fireEvent.click(tab);
 expect(await screen.findByText('مشاهده قراردادها برای حساب شما مجاز نیست؛ سایر اطلاعات درخواست در دسترس است.')).toBeTruthy();
 expect((fetch as any).mock.calls.some(([path]:any[])=>String(path).startsWith('/crm/api/contracts/'))).toBe(false);
 fireEvent.click(screen.getByRole('tab',{name:'معرفی‌شده'}));
 expect(await screen.findByRole('button',{name:'علاقه‌مند'})).toBeTruthy();
});

it('uses the server introduction restriction and explains it in the inquiry details',async()=>{
 mockApi(false,false,true,{can_create_introduction:false,action_blocked_reasons:{can_create_introduction:'ابتدا ارجاع باید توسط مسئول پذیرفته شود.'}});
 render(<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>);
 const button=await screen.findByRole('button',{name:'معرفی',exact:true});
 expect((button as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getByText('ابتدا ارجاع باید توسط مسئول پذیرفته شود.')).toBeTruthy();
 fireEvent.click(button);
 expect(screen.queryByRole('dialog')).toBeNull();
});
it('explains the same server restriction in the staged inquiry workflow',async()=>{
 mockApi(false,false,true,{can_create_introduction:false,action_blocked_reasons:{can_create_introduction:'ابتدا نیاز و بودجه متقاضی را تکمیل کنید.'}});
 render(<InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" recordId="61"/>);
 const button=await screen.findByRole('button',{name:'معرفی',exact:true});
 expect((button as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getByText('ابتدا نیاز و بودجه متقاضی را تکمیل کنید.')).toBeTruthy();
});

it('keeps existing introduction feedback available to a participant who cannot create introductions',async()=>{
 mockApi(true,false,false,{can_create_introduction:false,can_schedule_viewing:true,action_blocked_reasons:{can_create_introduction:'این اقدام فقط برای مسئول درخواست است.'}});
 render(<InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="8" recordId="61"/>);
 const button=await screen.findByRole('button',{name:'علاقه‌مند'});
 expect(button.closest('fieldset')?.disabled).toBe(false);
 fireEvent.click(button);
 await waitFor(()=>expect((fetch as any).mock.calls.some(([url,init]:any[])=>String(url).endsWith('/feedback/')&&init?.method==='POST')).toBe(true));
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";


it.each(['list','wizard'])('shows a newly introduced unanswered file after filtering existing introductions by interest in %s',async(page)=>{
 mockApi(true,false,true,{},true);
 render(page==='list'?<Inquiries csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" initialRecordId="61"/>:<InquiryRegisterPage csrfToken="" navigate={vi.fn()} role="consultant" currentUserId="7" recordId="61"/>);
 await screen.findByRole('button',{name:/علاقه‌مندها/});
 fireEvent.click(screen.getByRole('button',{name:/علاقه‌مندها/}));
 fireEvent.click(page==='list'?screen.getByRole('tab',{name:'فایل‌های پیشنهادی'}):screen.getByRole('button',{name:'مشاهده مرحله فایل‌های پیشنهادی'}));
 fireEvent.click(await screen.findByRole('button',{name:'معرفی',exact:true}));
 const dialog=screen.getByRole('dialog');
 fireEvent.click(within(dialog).getByRole('checkbox'));
 fireEvent.click(within(dialog).getByRole('button',{name:'ثبت معرفی'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect((await screen.findByRole('button',{name:/همه.*۲/})).getAttribute('aria-pressed')).toBe('true');
 expect((await screen.findAllByText('فایل آزمایشی تازه')).length).toBeGreaterThan(0);
});
