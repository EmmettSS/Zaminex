// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {cleanup,screen,fireEvent,within,waitFor} from '@testing-library/react';
import {Viewings} from './pages/ViewingsPage';
import {PermissionProvider} from '../../shared/lib/permissions';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.useRealTimers();});
function api(failIntros=false,future=false){
 vi.setSystemTime(new Date('2026-11-04T06:00:00Z'));
 let viewing:any={id:3,introduction:1,property_file_title:'ملک بازدید آزمایشی',scheduled_at:future?'2026-11-06T07:00:00Z':'2026-11-04T07:00:00Z',result:'PENDING',version:2};
 const fetch=vi.fn(async(input:any,init?:any)=>{
  const path=String(input).split('?')[0];
  if(init?.method==='POST'){
   if(path.endsWith('/complete/'))viewing={...viewing,...JSON.parse(init.body),completed_at:'2026-11-04T08:00:00Z',scheduled_at:'2026-11-04T08:00:00Z'};
   return json(path==='/crm/api/deals/'?{id:7}:viewing);
  }
  if(path==='/crm/api/viewings/')return json({results:[viewing],next:null});
  if(path==='/crm/api/introductions/')return failIntros?json({detail:'خطا'},500):json({results:[{id:1,customer_interest:'INTERESTED'},{id:2,customer_interest:'UNKNOWN'},{id:4,customer_interest:'INTERESTED',property_file_title:'معرفی مجاز'}],next:null});
  return json({results:[],next:null});
 });vi.stubGlobal('fetch',fetch);return fetch;
}
it('keeps the loaded calendar visible when introduction loading fails',async()=>{
 api(true);render(<Viewings csrfToken=""/>);
 expect(await screen.findByRole('button',{name:'مورد پسند'})).toBeTruthy();
 fireEvent.click(await screen.findByRole('button',{name:'ثبت بازدید'}));
 expect(await screen.findByText('معرفی‌ها دریافت نشدند؛ نمایش بازدیدهای تقویم مستقل است.')).toBeTruthy();
});
it('completes via a confirmation and then starts the exact negotiation',async()=>{
 const fetch=api();const navigate=vi.fn();render(<Viewings csrfToken="" navigate={navigate}/>);
 fireEvent.click(await screen.findByRole('button',{name:'مورد پسند'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'ثبت نتیجه بازدید'}));
 await screen.findByRole('button',{name:'شروع مذاکره'});
 expect(screen.queryByRole('button',{name:'مورد پسند'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'شروع مذاکره'}));
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2030-02-01T09:00:00+03:30'}});
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'تأیید شروع مذاکره'}));
 await waitFor(()=>expect(navigate).toHaveBeenCalledWith('crm-deals',7));
 expect(fetch.mock.calls.some(([path,init])=>String(path).endsWith('/3/complete/') && JSON.parse(init.body).version===2)).toBe(true);
});
it('offers only interested introductions without an existing viewing',async()=>{
 api();render(<Viewings csrfToken=""/>);
 fireEvent.click(await screen.findByRole('button',{name:'ثبت بازدید'}));
 const select=await screen.findByRole('combobox',{name:'معرفی برای بازدید'});
 Element.prototype.scrollIntoView = vi.fn();
 fireEvent.keyDown(select,{key:'Enter'});
 const listbox=await screen.findByRole('listbox');
 await waitFor(()=>expect(within(listbox).getAllByRole('option')).toHaveLength(2));
 expect(within(listbox).getByRole('option',{name:/معرفی مجاز/})).toBeTruthy();
});
it('hides scheduling and mutation actions without management permission',async()=>{
 api();render(<PermissionProvider permissions={['viewing.view']}><Viewings csrfToken=""/></PermissionProvider>);
 await screen.findByText('بازدیدهای ۱۳ آبان ۱۴۰۵');
 expect(screen.queryByText('زمان‌بندی بازدید')).toBeNull();expect(screen.queryByRole('button',{name:'مورد پسند'})).toBeNull();
});

it('keeps result entry available without negotiation permission',async()=>{
 api();render(<PermissionProvider permissions={['viewing.manage',"viewing.view"]}><Viewings csrfToken=""/></PermissionProvider>);
 expect(await screen.findByRole('button',{name:'مورد پسند'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'شروع مذاکره'})).toBeNull();
});

it('opens scheduling only from the button and cancels without submitting',async()=>{
 const fetch=api();render(<Viewings csrfToken=""/>);
 expect(screen.queryByRole('combobox',{name:'معرفی برای بازدید'})).toBeNull();
 fireEvent.click(await screen.findByRole('button',{name:'ثبت بازدید'}));
 const dialog=screen.getByRole('dialog',{name:'ثبت بازدید'});
 expect(within(dialog).getByRole('combobox',{name:'معرفی برای بازدید'})).toBeTruthy();
 fireEvent.click(within(dialog).getByRole('button',{name:'انصراف'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(fetch.mock.calls.some(([,init])=>init?.method==='POST')).toBe(false);
});

it('returns the calendar to the actual completion day for an early future visit',async()=>{
 api(false,true);render(<Viewings csrfToken=""/>);
 fireEvent.click(await screen.findByRole('gridcell',{name:'روز 15'}));
 fireEvent.click(await screen.findByRole('button',{name:'مورد پسند'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'ثبت نتیجه بازدید'}));
 expect(await screen.findByText('بازدیدهای ۱۳ آبان ۱۴۰۵')).toBeTruthy();
 await waitFor(()=>expect(screen.queryByRole('button',{name:'مورد پسند'})).toBeNull());
});

it('shows only the linked viewing until the user returns to the day list', async () => {
 const fetch = api();
 const original = fetch.getMockImplementation()!;
 const target = { id: 3, property_file_title: 'بازدید مقصد', scheduled_at: '2026-11-04T07:00:00Z', result: 'PENDING' };
 const neighbor = { ...target, id: 4, property_file_title: 'بازدید دیگر همان روز' };
 fetch.mockImplementation(async (input, init) => {
  const path = String(input).split('?')[0];
  if (path === '/crm/api/viewings/3/') return json(target);
  if (path === '/crm/api/viewings/') return json({ results: [target, neighbor], next: null });
  return original(input, init);
 });
 window.history.replaceState(null, '', '/app/crm/viewings/?viewing=3');
 try {
  render(<Viewings csrfToken=""/>);
  expect(await screen.findByRole('heading', { name: 'بازدید مقصد' })).toBeTruthy();
  expect(screen.queryByText(/بازدید دیگر همان روز/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'همهٔ بازدیدهای این روز' }));
  expect(await screen.findByRole('heading', { name: 'بازدید دیگر همان روز' })).toBeTruthy();
 } finally {
  window.history.replaceState(null, '', '/');
 }
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
