// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {renderWithToast as render} from '../../shared/testing/renderWithToast';
import {PropertyRegisterPage} from './pages/PropertyRegisterPage';
import {InlineSupplyEditor} from './components/InlineSupplyEditor';

vi.mock('../../shared/components/ui/PropertyMapPicker',()=>({PropertyMapPicker:()=>null}));
const json=(value:unknown)=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
beforeEach(()=>{
 window.localStorage.clear();window.sessionStorage.clear();window.history.replaceState({},'','/app/property-register/');
 Object.defineProperty(HTMLElement.prototype,'scrollIntoView',{configurable:true,value:vi.fn()});
});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});
function registrationApi(){
 const record={id:101,code:'آزمایشی',contact:11,contact_name:'مالک آزمایشی',contact_phone:'09121112233',sales_range:1,scope:1,lead_status:'ACCEPTED',status:'ACTIVE',stage:'appraisal',assigned_to:9,version:3,resulting_property:22,can_finalize:true,can_edit_appraisal:true,can_view_property:true,appraisal:{report_text:'گزارش آزمایشی',is_complete:true}};
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(url.includes('/marketing-channels/'))return json([{id:1,code:'OWNER_REFERRAL',label:'معرفی مالک',kind:'incoming',is_active:true,retired:false}]);
  if(url.includes('/workflow-settings/policy/'))return json({auto_accept_property_leads:false,auto_accept_inquiries:false});
  if(url.includes('/save_workspace/'))return json({...record,version:4});
  if(url.includes('/finalize-appraisal/'))return json({version:5,completion:{status:'COMPLETED',property_id:22,supply_flow:false,supplies:[]}});
  if(url.includes('/property-cases/101/'))return json(record);
  if(url.includes('/scopes/form-options/'))return json([{id:1,name:'رنج آزمایشی',is_active:true}]);
  if(url.includes('/assignable-staff/'))return json([{id:9,full_name:'کارشناس آزمایشی',role:'INTERNAL_MANAGER'}]);
  if(url.includes('/registration-options/'))return json({restricted:false,ranges:[]});
  if(url.includes('/properties/api/properties/22/'))return json({id:22,area:100,address:'نشانی آزمایشی',districtId:1,type:'APARTMENT',ownershipVersion:0});
  if(url.includes('/basics/api/catalog/'))return json({usages:[],propertyTypes:[],dealTypes:[]});
  if(url.includes('/basics/api/locations/'))return json([{id:1,name:'استان آزمایشی',displayName:'استان آزمایشی',cities:[{id:1,name:'شهر آزمایشی',displayName:'شهر آزمایشی',districts:[{id:1,name:'محله آزمایشی',displayName:'محله آزمایشی'}]}]}]);
  if(url.includes('/property-form/'))return json({fields:[],facilities:[]});
  return json([]);
 });
 vi.stubGlobal('fetch',fetcher);return fetcher;
}
it.each(['internal_manager','range_manager'].flatMap(role=>[[],['case.accept_lead','case.appraise'],['case.assign']].map(grants=>({role,grants}))))('does not give $role intake assignment controls with incomplete grants $grants',async({role,grants})=>{
 const fetcher=registrationApi();
 render(<PermissionProvider permissions={['case.create',...grants]}><PropertyRegisterPage csrfToken="" role={role} currentUserId="9" navigate={()=>undefined}/></PermissionProvider>);
 await screen.findByText('ثبت اطلاعات اولیه و مالک');
 expect(screen.queryByRole('group',{name:/مسئول پرونده و مهلت/})).toBeNull();
 expect(screen.queryByRole('button',{name:/مسئول پرونده انتخاب/})).toBeNull();
 expect(screen.queryByLabelText('مهلت کارشناسی')).toBeNull();
 expect(screen.getByRole('button',{name:'مشاهده مرحله تأیید و تعیین مسئول'})).toBeTruthy();
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('/assignable-staff/'))).toBe(false);
});
it('shows assignment controls to a permitted consultant without a manager role label',async()=>{
 registrationApi();
 render(<PermissionProvider permissions={['case.create','case.assign','case.accept_lead']}><PropertyRegisterPage csrfToken="" role="consultant" currentUserId="9" navigate={()=>undefined}/></PermissionProvider>);
 expect(await screen.findByRole('group',{name:/مسئول پرونده و مهلت/})).toBeTruthy();
});
it.each(['case.assign','case.accept_lead'])('removes intake assignment controls when %s is revoked',async revoked=>{
 const fetcher=registrationApi();
 const full=['case.create','case.assign','case.accept_lead'];
 const page=<PropertyRegisterPage csrfToken="" role="internal_manager" currentUserId="9" navigate={()=>undefined}/>;
 const view=render(<PermissionProvider permissions={full}>{page}</PermissionProvider>);
 await screen.findByRole('group',{name:/مسئول پرونده و مهلت/});
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).includes('/assignable-staff/'))).toBe(true));
 const before=fetcher.mock.calls.filter(([url])=>String(url).includes('/assignable-staff/')).length;
 view.rerender(<PermissionProvider permissions={full.filter(code=>code!==revoked)}>{page}</PermissionProvider>);
 expect(screen.queryByRole('group',{name:/مسئول پرونده و مهلت/})).toBeNull();
 expect(screen.queryByLabelText('مهلت کارشناسی')).toBeNull();
 expect(fetcher.mock.calls.filter(([url])=>String(url).includes('/assignable-staff/'))).toHaveLength(before);
});
it.each(['internal_manager','range_manager'] as const)('lets an assigned %s appraise and complete with effective capabilities only',async role=>{
 const fetcher=registrationApi();
 render(<PermissionProvider permissions={['case.view','case.appraise','property.view','property.edit']}><PropertyRegisterPage csrfToken="" role={role} currentUserId="9" recordId="101" navigate={()=>undefined}/></PermissionProvider>);
 await screen.findByDisplayValue('گزارش آزمایشی');
 fireEvent.click(await screen.findByRole('button',{name:'تکمیل کارشناسی و بستن پرونده'}));
 await waitFor(()=>expect(fetcher.mock.calls.filter(([url])=>String(url).includes('/finalize-appraisal/'))).toHaveLength(1));
 expect(fetcher.mock.calls.filter(([url])=>String(url).includes('/save_workspace/'))).toHaveLength(1);
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('/assignable-staff/'))).toBe(false);
 expect(fetcher.mock.calls.some(([url,init])=>init?.method==='POST'&&String(url).includes('/supply-referrals/'))).toBe(false);
});

it.each(['internal_manager','range_manager'] as const)('removes appraisal mutations when case.appraise is revoked for %s despite stale capabilities',async role=>{
 const fetcher=registrationApi();
 const full=['case.view','case.appraise','property.view','property.edit'];
 const page=<PropertyRegisterPage csrfToken="" role={role} currentUserId="9" recordId="101" navigate={()=>undefined}/>;
 const view=render(<PermissionProvider permissions={full}>{page}</PermissionProvider>);
 await screen.findByRole('button',{name:'تکمیل کارشناسی و بستن پرونده'});
 view.rerender(<PermissionProvider permissions={full.filter(code=>code!=='case.appraise')}>{page}</PermissionProvider>);
 expect(screen.queryByRole('button',{name:'تکمیل کارشناسی و بستن پرونده'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیره پیش‌نویس کارشناسی'})).toBeNull();
 expect(fetcher.mock.calls.some(([,init])=>init?.method==='POST')).toBe(false);
});

it('ignores a completed finalization response after the registration page unmounts',async()=>{
 const fallback=registrationApi();let finish:((response:Response)=>void)|undefined;
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>String(input).includes('/finalize-appraisal/')?new Promise<Response>(resolve=>{finish=resolve;}):fallback(input,init));
 vi.stubGlobal('fetch',fetcher);
 const view=render(<PermissionProvider permissions={['case.view','case.appraise','property.view','property.edit']}><PropertyRegisterPage csrfToken="" role="internal_manager" currentUserId="9" recordId="101" navigate={()=>undefined}/></PermissionProvider>);
 await screen.findByDisplayValue('گزارش آزمایشی');
 fireEvent.click(await screen.findByRole('button',{name:'تکمیل کارشناسی و بستن پرونده'}));
 await waitFor(()=>expect(finish).toBeTruthy());
 view.unmount();window.history.replaceState({},'','/app/dashboard/');
 await act(async()=>{finish!(json({version:5,completion:{status:'COMPLETED',property_id:22,supply_flow:false,supplies:[]}}));});
 expect(window.location.pathname).toBe('/app/dashboard/');
 expect(window.location.search).toBe('');
 expect(screen.queryByRole('dialog',{name:'کارشناسی تکمیل و پرونده بسته شد'})).toBeNull();
});
it('does not finalize an old case when a saved-workspace response arrives after switching records',async()=>{
 const fallback=registrationApi();let finish:((response:Response)=>void)|undefined;
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(url.includes('/save_workspace/'))return new Promise<Response>(resolve=>{finish=resolve;});
  if(url.includes('/property-cases/102/')){const old=await(await fallback(url.replace('/102/','/101/'),init)).json();return json({...old,id:102,code:'آزمایشی۲'});}
  return fallback(input,init);
 });
 vi.stubGlobal('fetch',fetcher);
 const permissions=['case.view','case.appraise','property.view','property.edit'];
 const page=(id:string)=><PermissionProvider permissions={permissions}><PropertyRegisterPage csrfToken="" role="range_manager" currentUserId="9" recordId={id} navigate={()=>undefined}/></PermissionProvider>;
 const view=render(page('101'));
 await screen.findByDisplayValue('گزارش آزمایشی');
 fireEvent.click(await screen.findByRole('button',{name:'تکمیل کارشناسی و بستن پرونده'}));
 await waitFor(()=>expect(finish).toBeTruthy());
 expect((screen.getByRole('button',{name:'شروع پروندهٔ جدید'}) as HTMLButtonElement).disabled).toBe(true);
 view.rerender(page('102'));window.history.replaceState({},'','/app/property-register/?id=102');
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).includes('/property-cases/102/'))).toBe(true));
 await act(async()=>{finish!(json({id:101,version:4,property_id:22}));});
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('/finalize-appraisal/'))).toBe(false);
 expect(window.location.search).toBe('?id=102');
 expect(screen.queryByRole('dialog',{name:'کارشناسی تکمیل و پرونده بسته شد'})).toBeNull();
});
it('ignores a created-case response after leaving the new registration page',async()=>{
 const fallback=registrationApi();let finish:((response:Response)=>void)|undefined;
 vi.stubGlobal('fetch',vi.fn(async(input:unknown,init?:RequestInit)=>String(input).split('?')[0]==='/crm/api/property-cases/'&&init?.method==='POST'?new Promise<Response>(resolve=>{finish=resolve;}):fallback(input,init)));
 const view=render(<PermissionProvider permissions={['case.create']}><PropertyRegisterPage csrfToken="" role="range_manager" currentUserId="9" navigate={()=>undefined}/></PermissionProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'ثبت شخص جدید'}));
 fireEvent.change(screen.getByLabelText('نام کامل مالک / معرف (الزامی)'),{target:{value:'مالک آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس (الزامی)'),{target:{value:'09121112233'}});
 fireEvent.change(screen.getByLabelText('خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)'),{target:{value:'سرنخ آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت سرنخ و ایجاد پرونده'}));
 await waitFor(()=>expect(finish).toBeTruthy());
 view.unmount();window.history.replaceState({},'','/app/dashboard/');
 await act(async()=>{finish!(json({id:102,code:'آزمایشی۲',stage:'reception',version:1}));});
 expect(window.location.pathname).toBe('/app/dashboard/');
 expect(window.location.search).toBe('');
});

function supplyApi(terms:Record<string,number>){
 const supply={id:8,version:3,status:'DRAFT',can_edit_supply:true,can_change_supply_status:false,terms,termsSchema:{fields:[{key:'deposit',semantic:'deposit',label:'ودیعه آزمایشی',type:'integer',unit:'تومان',required:true},{key:'monthly_rent',semantic:'monthly_rent',label:'اجاره آزمایشی',type:'integer',unit:'تومان',required:true}]}};
 const fetcher=vi.fn(async(_input:unknown,init?:RequestInit)=>json(init?.method==='PATCH'?{...supply,version:4}:supply));
 vi.stubGlobal('fetch',fetcher);return fetcher;
}
it.each([{deposit:0,monthly_rent:1000},{deposit:1000,monthly_rent:0}])('saves explicit zero financial terms accepted by the versioned schema: %o',async terms=>{
 const fetcher=supplyApi(terms),onSaved=vi.fn();
 render(<PermissionProvider permissions={['listing.view','listing.edit']}><InlineSupplyEditor listingId={8} dealName="رهن و اجاره" csrfToken="" onSaved={onSaved}/></PermissionProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'ثبت اطلاعات عرضه'}));
 await waitFor(()=>expect(onSaved).toHaveBeenCalledOnce());
 const patch=fetcher.mock.calls.find(([,init])=>init?.method==='PATCH');
 expect(JSON.parse(String(patch?.[1]?.body))).toEqual({version:3,terms,description:'',status:'DRAFT'});
});
it.each([-1,Number.MAX_SAFE_INTEGER+1])('still rejects invalid financial values %s without a write',async amount=>{
 const fetcher=supplyApi({deposit:amount,monthly_rent:1000});
 render(<PermissionProvider permissions={['listing.view','listing.edit']}><InlineSupplyEditor listingId={8} dealName="رهن و اجاره" csrfToken="" onSaved={vi.fn()}/></PermissionProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'ثبت اطلاعات عرضه'}));
 expect(fetcher.mock.calls.some(([,init])=>init?.method==='PATCH')).toBe(false);
 expect(await screen.findByRole('alert')).toBeTruthy();
});
