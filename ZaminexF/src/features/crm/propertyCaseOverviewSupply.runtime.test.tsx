// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,fireEvent,screen,within,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {PropertyCasesPage} from './pages/PropertyCasesPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();localStorage.clear();});
const record={id:27,code:'ZF-آزمایشی',status:'COMPLETED',stage:'closed',version:2,contact:1,contact_name:'مالک آزمایشی',resulting_property:88,property_review_status:'APPROVED',can_view_property:false,created_at:'2026-12-03T08:00:00Z',description:'شرح آزمایشی',next_step:{key:'completed',headline:'کارشناسی پایان یافت',body:'ادامه عرضه',canAct:false,state:'done',owner:'',dueAt:null,target:null}};
function setup(){
 const fetcher=vi.fn(async(input:unknown)=>{
  const url=String(input);
  const body=url.includes('/supply-referrals/')?{routes:[],available:[],message:''}:url.includes('/property-cases/27/')&&!url.includes('/timeline/')?record:[];
  return new Response(JSON.stringify(body));
 });vi.stubGlobal('fetch',fetcher);return fetcher;
}
function view(permissions:string[]){return <PermissionProvider permissions={permissions} role="range_manager"><PropertyCasesPage recordId="27" csrfToken="" role="range_manager" currentUserId={9} navigate={vi.fn()}/></PermissionProvider>;}
it('opens the same supply management directly from the overview action',async()=>{
 setup();render(view(['case.view','listing.view']));
 const actions=await screen.findByRole('region',{name:'اقدام‌های عرضه در نمای کلی'});
 expect(within(screen.getByRole('region',{name:'قدم بعدی پرونده'})).getByRole('region',{name:'اقدام‌های عرضه در نمای کلی'})).toBe(actions);
 const existing=screen.queryByRole('dialog',{name:'مدیریت فایل‌های عرضه'});
 if(existing)fireEvent.click(within(existing).getByRole('button',{name:'بستن پنجره'}));
 fireEvent.click(within(actions).getByRole('button',{name:'مدیریت فایل‌های عرضه'}));
 expect(await screen.findByRole('dialog',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
 expect(screen.getByRole('region',{name:'اطلاعات پرونده'}).textContent).toContain('ZF-آزمایشی');
});
it('does not expose the overview supply action or request its data without permission',async()=>{
 const fetcher=setup();const page=render(view(['case.view']));
 await screen.findAllByText('شرح آزمایشی');
 expect(screen.queryByRole('region',{name:'اقدام‌های عرضه در نمای کلی'})).toBeNull();
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('supply-referrals'))).toBe(false);
 page.rerender(view(['case.view','listing.view']));
 await screen.findByRole('region',{name:'اقدام‌های عرضه در نمای کلی'});
 page.rerender(view(['case.view']));
 await waitFor(()=>expect(screen.queryByRole('region',{name:'اقدام‌های عرضه در نمای کلی'})).toBeNull());
});

it.each([['create_supply','در انتظار ساخت فایل عرضه','ساخت فایل عرضه'],['price_supply','در انتظار ثبت قیمت','ثبت قیمت']])('shows %s on cards and opens supply management',async(key,headline,label)=>{
 const pending={...record,next_step:{...record.next_step,key,headline,canAct:true,state:'action'}};
 vi.stubGlobal('fetch',vi.fn(async(input:unknown)=>new Response(JSON.stringify(String(input).includes('supply-referrals')?{routes:[],available:[],message:''}:[pending]))));
 render(<PermissionProvider permissions={['case.view','listing.view']} role="range_manager"><PropertyCasesPage csrfToken="" role="range_manager" currentUserId={9} navigate={vi.fn()}/></PermissionProvider>);
 expect(await screen.findByText(headline)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:label,exact:true}));
 expect(await screen.findByRole('dialog',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
});
