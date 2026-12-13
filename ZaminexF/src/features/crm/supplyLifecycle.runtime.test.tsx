// @vitest-environment jsdom
import React from "react";
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input value={value} onChange={event=>onChange(event.target.value)}/></label>}));
import {renderWithToast} from '../../shared/testing/renderWithToast';
import {PermissionProvider} from '../../shared/lib/permissions';
const render = (ui: React.ReactNode) => renderWithToast(<PermissionProvider permissions={['case.view','case.assign','case.reopen','case.assign_owner']}>{ui}</PermissionProvider>);
import {PropertyCasesPage} from './pages/PropertyCasesPage';
const record={id:101,code:'PC-101',contact:1,contact_name:'مالک آزمایشی',scope:1,scope_name:'رنج آزمایشی',sales_range:1,sales_range_name:'رنج آزمایشی',lead_status:'ACCEPTED',acceptance_status:'ACCEPTED',status:'COMPLETED',stage:'completed',assigned_to:4,assigned_to_name:'کارشناس آزمایشی',case_owner:2,case_owner_name:'مسئول آزمایشی',property_title:'ملک آزمایشی',version:6,due_at:'2026-12-01T12:00:00Z',resulting_property:88,completed_at:'2026-11-14T07:00:00Z',can_reopen:true,can_change_owner:false,can_change_appraiser:false};
let futureDeadline = '';
const staff=[{id:2,full_name:'مسئول آزمایشی',role:'RANGE_MANAGER'},{id:4,full_name:'کارشناس آزمایشی',role:'AGENT'}];
function response(value:unknown,status=200){return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});}
function api(overrides={},postStatus=200){return vi.fn(async(input,init)=>{
 const url=String(input);
 if(init?.method==='POST')return response(postStatus===200?{...record,status:'ACTIVE',stage:'appraisal'}:{detail:'بازگشایی آزمایشی رد شد'},postStatus);
 if(url.includes('owner-options'))return response([{id:1,name:'رنج آزمایشی',staff}]);
 if(url.includes('assignable-staff'))return response(staff);
 if(url.includes('/property-cases/101/'))return response({...record,...overrides});
 return response([]);
});}
beforeEach(()=>{futureDeadline=new Date(Date.now()+86400000).toISOString().slice(0,16);window.history.replaceState({},'', '/app/property-cases/101/');Element.prototype.scrollIntoView=vi.fn();});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('reopens with one responsible person, explicit new deadline and current version',async()=>{
 const fetcher=api();vi.stubGlobal('fetch',fetcher);
 render(<PropertyCasesPage csrfToken="" role="range_manager" currentUserId="2" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click(await screen.findByRole('button',{name:'بازگشایی پرونده'}));
 expect(screen.getByRole('dialog',{name:'بازگشایی جهت اصلاح'})).toBeTruthy();
 expect(screen.queryByRole('combobox',{name:'کارشناس اصلاح'})).toBeNull();
 fireEvent.change(screen.getByLabelText('دلیل بازگشایی'),{target:{value:'اصلاح گزارش آزمایشی'}});
 fireEvent.change(screen.getByLabelText('موعد تازه اصلاح'),{target:{value:futureDeadline}});
 fireEvent.click(screen.getByRole('button',{name:'بازگشایی کارشناسی'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([input,init])=>String(input).includes('/reopen-for-correction/')&&init?.method==='POST')).toBe(true));
 const call=fetcher.mock.calls.find(([input,init])=>String(input).includes('/reopen-for-correction/')&&init?.method==='POST')!;
 expect(JSON.parse(String(call[1]?.body))).toMatchObject({case_owner:4,assigned_to:4,version:6,reason:'اصلاح گزارش آزمایشی'});
 expect(new Date(JSON.parse(String(call[1]?.body)).due_at).getTime()).toBe(new Date(futureDeadline).getTime());
});
it('keeps correction inputs after a rejected reopen and does not inline a listing form',async()=>{
 vi.stubGlobal('fetch',api({},400));render(<PropertyCasesPage csrfToken="" role="range_manager" currentUserId="2" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click(await screen.findByRole('button',{name:'بازگشایی پرونده'}));
 expect(screen.getByRole('dialog',{name:'بازگشایی جهت اصلاح'})).toBeTruthy();
 fireEvent.change(screen.getByLabelText('دلیل بازگشایی'),{target:{value:'ورودی حفظ‌شده'}});
 fireEvent.change(screen.getByLabelText('موعد تازه اصلاح'),{target:{value:futureDeadline}});
 fireEvent.click(screen.getByRole('button',{name:'بازگشایی کارشناسی'}));
 await screen.findByText('بازگشایی آزمایشی رد شد');
 expect((screen.getByLabelText('دلیل بازگشایی') as HTMLTextAreaElement).value).toBe('ورودی حفظ‌شده');
 expect(screen.queryByRole('button',{name:'ذخیره پیش‌نویس'})).toBeNull();
});
it('does not offer reopening merely because the viewer has a manager role',async()=>{
 vi.stubGlobal('fetch',api({can_reopen:false}));render(<PropertyCasesPage csrfToken="" role="range_manager" currentUserId="2" recordId="101" navigate={vi.fn()}/>);
 await screen.findByRole('heading',{name:'پرونده PC-101 (بسته‌شده)'});
 expect(screen.queryByRole('button',{name:'بازگشایی پرونده'})).toBeNull();
});
it('shows a single responsibility and primary phone in the active overview',async()=>{
 vi.stubGlobal('fetch',api({status:'ACTIVE',stage:'appraisal',contact_phone:'09123456789',can_change_owner:true,can_change_appraiser:true}));
 render(<PropertyCasesPage csrfToken="" role="range_manager" currentUserId="2" recordId="101" navigate={vi.fn()}/>);
 await screen.findByRole('heading',{name:'پرونده PC-101'});
 expect(await screen.findByText('09123456789')).toBeTruthy();
 expect(screen.getByText('کارشناس آزمایشی')).toBeTruthy();
 expect(screen.queryByText('کارشناس ملک')).toBeNull();
 expect(screen.queryByRole('button',{name:'تغییر کارشناس'})).toBeNull();
 expect(screen.queryByLabelText('دلیل تغییر مسئولیت')).toBeNull();
 fireEvent.click(screen.getAllByRole('button',{name:'ارجاع به مسئول دیگر'})[0]);
 expect(screen.getByRole('dialog',{name:'ارجاع به مسئول دیگر'})).toBeTruthy();
 expect(screen.getByLabelText('دلیل تغییر مسئولیت')).toBeTruthy();
});

it('changes the single responsible person without a separate appraiser action',async()=>{
 const fetcher=api({status:'ACTIVE',stage:'appraisal',can_change_owner:true,can_change_appraiser:true});
 vi.stubGlobal('fetch',fetcher);
 render(<PropertyCasesPage csrfToken="" role="range_manager" currentUserId="2" recordId="101" navigate={vi.fn()}/>);
 fireEvent.click((await screen.findAllByRole('button',{name:'ارجاع به مسئول دیگر'}))[0]);
 await screen.findByRole('button',{name:/مشاور مسئول پرونده/});
 fireEvent.change(screen.getByLabelText('دلیل تغییر مسئولیت'),{target:{value:'تغییر مسئول آزمایشی'}});
 fireEvent.change(screen.getByLabelText('مهلت پرونده'),{target:{value:new Date(Date.now()+86400000).toISOString()}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت ارجاع'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([url,init])=>String(url).includes('/change-owner/')&&init?.method==='POST')).toBe(true));
 const call=fetcher.mock.calls.find(([url,init])=>String(url).includes('/change-owner/')&&init?.method==='POST')!;
 expect(JSON.parse(String(call[1]?.body))).toMatchObject({case_owner:4,assigned_to:4,reason:'تغییر مسئول آزمایشی',version:6});
});

it('labels completed cases beside the code and returns successful reopening to appraisal wizard',async()=>{
 const navigate=vi.fn();vi.stubGlobal('fetch',api());
 render(<PropertyCasesPage csrfToken="" role="range_manager" currentUserId="2" recordId="101" navigate={navigate}/>);
 await screen.findByRole('heading',{name:'پرونده PC-101 (بسته‌شده)'});
 fireEvent.click(screen.getByRole('button',{name:'بازگشایی پرونده'}));
 fireEvent.change(screen.getByLabelText('دلیل بازگشایی'),{target:{value:'اصلاح آزمایشی'}});
 fireEvent.change(screen.getByLabelText('موعد تازه اصلاح'),{target:{value:futureDeadline}});
 fireEvent.click(screen.getByRole('button',{name:'بازگشایی کارشناسی'}));
 await waitFor(()=>expect(navigate).toHaveBeenCalledWith('crm-property-register',101));
});

it('keeps owner action available without redundant case tabs',async()=>{
 vi.stubGlobal('fetch',api({status:'ACTIVE',stage:'appraisal',can_change_owner:true}));
 render(<PropertyCasesPage csrfToken="" role="range_manager" currentUserId="2" recordId="101" navigate={vi.fn()}/>);
 await screen.findByRole('heading',{name:'پرونده PC-101'});
 expect(screen.queryByText('فایل‌های عرضه')).toBeNull();
 expect(screen.queryByText('اقدام مرحله جاری')).toBeNull();
 expect(screen.queryByText('اقدام‌های مرحله‌ای پرونده')).toBeNull();
 fireEvent.click(screen.getAllByRole('button',{name:'ارجاع به مسئول دیگر'})[0]);
 expect(screen.getByRole('dialog',{name:'ارجاع به مسئول دیگر'})).toBeTruthy();
});
