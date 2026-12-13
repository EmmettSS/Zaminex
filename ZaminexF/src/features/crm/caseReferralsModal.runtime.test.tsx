// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {CaseReferralsModal} from './components/CaseReferralsModal';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function view(permissions:string[]|null,closed=true,caseId=27){return <PermissionProvider permissions={permissions} role="range_manager"><CaseReferralsModal key={caseId} caseId={caseId} closed={closed} csrfToken="" onChanged={()=>undefined}/></PermissionProvider>;}
it('opens closed cases, closes, reopens by button and respects revoked permission',async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({routes:[],available:[],message:''})));vi.stubGlobal('fetch',fetcher);
 const page=render(view(['listing.view']));
 expect(screen.getByRole('dialog',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
 await screen.findByText('عرضه یا نوع معاملهٔ قابل مدیریتی در محدودهٔ شما وجود ندارد.');
 expect(String(fetcher.mock.calls[0][0])).toContain('property-cases/27/supply-referrals/');
 fireEvent.keyDown(document,{key:'Escape'});expect(screen.queryByRole('dialog')).toBeNull();
 page.rerender(view(['listing.view']));expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مدیریت فایل‌های عرضه'}));expect(screen.getByRole('dialog')).toBeTruthy();
 page.rerender(view([]));expect(screen.queryByRole('dialog')).toBeNull();expect(screen.queryByRole('button',{name:'مدیریت فایل‌های عرضه'})).toBeNull();
});
it('does not request without known permission even for a range manager',()=>{
 const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 const page=render(view(null));expect(screen.queryByRole('dialog')).toBeNull();
 page.rerender(view([]));expect(fetcher).not.toHaveBeenCalled();
});
it('keeps active cases manual and opens a newly entered closed case',()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[],available:[],message:''}))));
 const page=render(view(['listing.view'],false));expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مدیریت فایل‌های عرضه'}));expect(screen.getByRole('dialog')).toBeTruthy();
 fireEvent.keyDown(document,{key:'Escape'});
 page.rerender(view(['listing.view'],true,28));expect(screen.getByRole('dialog')).toBeTruthy();
});

it('shows the actual case status next to the modal heading',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[],available:[],message:''}))));
 render(<PermissionProvider permissions={['listing.view']} role="consultant"><CaseReferralsModal caseId={27} closed caseStatus="COMPLETED" csrfToken="" onChanged={()=>undefined}/></PermissionProvider>);
 const status=screen.getByText('وضعیت پرونده: تکمیل‌شده');
 expect(status.parentElement).toBe(screen.getByRole('heading',{name:'مدیریت فایل‌های عرضه'}).parentElement);
 await screen.findByText('عرضه یا نوع معاملهٔ قابل مدیریتی در محدودهٔ شما وجود ندارد.');
});

it('closes the supply modal with Escape while keeping referrals open and restoring focus',async()=>{
 const route={id:7,listing:8,deal_type_name:'فروش',assigned_to:11,assigned_to_name:'کارشناس آزمایشی',can_edit_supply:true,can_assign_agent:false,can_choose_range:false,ranges:[],agents:[]};
 const detail={id:8,version:1,status:'DRAFT',can_edit_supply:true,terms:{},termsSchema:{fields:[]}};
 vi.stubGlobal('fetch',vi.fn(async(url)=>new Response(JSON.stringify(String(url).includes('/crm/api/listings/8/')?detail:{routes:[route],available:[],message:''}))));
 render(view(['listing.view','listing.edit']));
 const start=await screen.findByRole('button',{name:'ثبت فروش'});
 start.focus();
 fireEvent.click(start);
 expect(screen.getByRole('dialog',{name:'ثبت فروش'})).toBeTruthy();
 await screen.findByRole('button',{name:'ثبت اطلاعات عرضه'});
 fireEvent.keyDown(document,{key:'Escape'});
 expect(screen.queryByRole('dialog',{name:'ثبت فروش'})).toBeNull();
 expect(screen.getByRole('dialog',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
 expect(document.activeElement).toBe(start);
});

it('manages only the selected listing without exposing sibling supplies or adding a deal type',async()=>{
 const route={id:7,listing:8,criteria_active:true,deal_type_name:'فروش آزمایشی',assigned_to:11,assigned_to_name:'کارشناس آزمایشی',can_edit_supply:false,can_assign_agent:false,can_choose_range:false,ranges:[],agents:[]};
 const fetcher=vi.fn(async()=>new Response(JSON.stringify([route,{...route,id:9,listing:10,deal_type_name:'اجاره آزمایشی'}])));vi.stubGlobal('fetch',fetcher);
 const page=render(<PermissionProvider permissions={['listing.view','listing.create','property_file.assign']}><CaseReferralsModal listingId={8} autoOpen={false} csrfToken="" onChanged={()=>undefined}/></PermissionProvider>);
 expect(fetcher).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'مدیریت فایل عرضه',exact:true}));
 expect(screen.getByRole('dialog',{name:'مدیریت فایل عرضه',exact:true})).toBeTruthy();
 await screen.findByRole('heading',{name:'فروش آزمایشی'});
 expect(String(fetcher.mock.calls[0][0])).toContain('/property-files/8/referral/');
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('property-cases'))).toBe(false);
 expect(screen.queryByText('اجاره آزمایشی')).toBeNull();
 expect(screen.queryByRole('button',{name:'افزودن نوع معامله عرضه'})).toBeNull();
 page.rerender(<PermissionProvider permissions={[]}><CaseReferralsModal listingId={8} autoOpen={false} csrfToken="" onChanged={()=>undefined}/></PermissionProvider>);
 expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps case information inside the same management layout on reopen and hides it without case permission',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[],available:[],message:''}))));
 const info={code:'ZF-آزمایشی',contact_name:'مالک آزمایشی',version:3};
 const ui=(permissions:string[]) => <PermissionProvider permissions={permissions}><CaseReferralsModal caseId={27} caseInfo={info} closed caseStatus="COMPLETED" csrfToken="" onChanged={()=>undefined}/></PermissionProvider>;
 const page=render(ui(['listing.view','case.view']));
 expect(screen.getByRole('dialog',{name:'مدیریت فایل‌های عرضه'}).className).toContain('max-w-3xl');
 expect(screen.getByRole('region',{name:'اطلاعات پرونده'}).textContent).toContain('ZF-آزمایشی');
 expect(screen.getByRole('region',{name:'اطلاعات پرونده'}).textContent).toContain('مالک آزمایشی');
 fireEvent.keyDown(document,{key:'Escape'});
 fireEvent.click(screen.getByRole('button',{name:'مدیریت فایل‌های عرضه'}));
 expect(screen.getByRole('region',{name:'اطلاعات پرونده'})).toBeTruthy();
 page.rerender(ui(['listing.view']));
 expect(screen.queryByRole('region',{name:'اطلاعات پرونده'})).toBeNull();
});
