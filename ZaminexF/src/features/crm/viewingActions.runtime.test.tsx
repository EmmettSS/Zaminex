// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {ViewingActions} from './components/ViewingActions';
import {IntroductionActions} from './components/IntroductionActions';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const viewing={id:51,version:2,result:'PENDING',scheduled_at:'2026-11-05T09:00:00+03:30',completed_at:null};
it('reschedules the existing viewing in a modal with its version',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({...viewing,version:3})));vi.stubGlobal('fetch',fetch);const reload=vi.fn(async()=>undefined);
 render(<ViewingActions viewing={viewing} csrfToken="" onChanged={reload}/>);
 fireEvent.click(screen.getByRole('button',{name:'تغییر زمان بازدید'}));const dialog=screen.getByRole('dialog',{name:'تغییر زمان بازدید'});
 fireEvent.change(within(dialog).getByLabelText('زمان جدید بازدید'),{target:{value:'2026-11-06T10:00:00+03:30'}});fireEvent.click(within(dialog).getByRole('button',{name:'ثبت زمان جدید'}));
 await waitFor(()=>expect(reload).toHaveBeenCalledOnce());expect(fetch.mock.calls[0][0]).toBe('/crm/api/viewings/51/reschedule/');expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({version:2,scheduled_at:'2026-11-06T10:00:00+03:30'});
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
});
it('cancels a pending viewing through the existing record endpoint',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({...viewing,result:'CANCELLED'})));vi.stubGlobal('fetch',fetch);
 render(<ViewingActions viewing={viewing} csrfToken="" onChanged={vi.fn(async()=>undefined)}/>);
 fireEvent.click(screen.getByRole('button',{name:'لغو بازدید'}));fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'تأیید لغو بازدید'}));
 await waitFor(()=>expect(fetch).toHaveBeenCalled());expect(fetch.mock.calls[0][0]).toBe('/crm/api/viewings/51/cancel/');
});
it('offers no viewing mutation for cancelled or completed visits',()=>{
 const mounted=render(<ViewingActions viewing={{...viewing,result:'CANCELLED',cancellation_reason:'متقاضی پشیمان شد'}} csrfToken="" onChanged={vi.fn()}/>);
 expect(screen.getByText('لغوشده: متقاضی پشیمان شد')).toBeTruthy();expect(screen.queryByRole('button')).toBeNull();
 mounted.rerender(<ViewingActions viewing={{...viewing,result:'INTERESTED',completed_at:'2026-11-03'}} csrfToken="" onChanged={vi.fn()}/>);expect(screen.queryByRole('button')).toBeNull();
});
it('hides follow-up on a rejected introduction',()=>{
 render(<IntroductionActions introduction={{id:81,status:'CLOSED',customer_interest:'NOT_INTERESTED',property_file_title:'فروش آپارتمان'}} csrfToken="" currentUserId="7" onChanged={vi.fn()}/>);
 expect(screen.queryByRole('button',{name:'ثبت پیگیری'})).toBeNull();expect(screen.queryByRole('button',{name:'ثبت بازدید'})).toBeNull();
});

it('allows follow-up before feedback and reveals viewing after interest',()=>{
 const introduction={id:81,status:'OPEN',customer_interest:'UNKNOWN',property_file_title:'فروش آپارتمان'};
 const mounted=render(<IntroductionActions introduction={introduction} csrfToken="" currentUserId="7" onChanged={vi.fn()}/>);
 expect(screen.getByRole('button',{name:'ثبت پیگیری'})).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ثبت بازدید'})).toBeNull();
 mounted.rerender(<IntroductionActions introduction={{...introduction,customer_interest:'INTERESTED'}} csrfToken="" currentUserId="7" onChanged={vi.fn()}/>);
 expect(screen.getByRole('button',{name:'ثبت پیگیری'})).toBeTruthy();
 expect(screen.getByRole('button',{name:'ثبت بازدید'})).toBeTruthy();
});

it('records a positive result then starts a real negotiation and opens its destination',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({id:91})));vi.stubGlobal('fetch',fetch);
 const reload=vi.fn(async()=>undefined);const next=vi.fn();
 const mounted=render(<ViewingActions viewing={viewing} csrfToken="" onChanged={reload} onNegotiation={next}/>);
 expect(screen.queryByRole('button',{name:'شروع مذاکره'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مورد پسند'}));
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'ثبت نتیجه بازدید'}));
 await waitFor(()=>expect(reload).toHaveBeenCalledOnce());
 expect(fetch.mock.calls[0][0]).toBe('/crm/api/viewings/51/complete/');
 expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({version:2,result:'INTERESTED'});
 mounted.rerender(<ViewingActions viewing={{...viewing,completed_at:'2026-11-03',result:'INTERESTED'}} csrfToken="" onChanged={reload} onNegotiation={next}/>);
 fireEvent.click(screen.getByRole('button',{name:'شروع مذاکره'}));
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2030-02-01T09:00:00+03:30'}});
 fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'تأیید شروع مذاکره'}));
 await waitFor(()=>expect(next).toHaveBeenCalledOnce());
 expect(fetch.mock.calls[1][0]).toBe('/crm/api/deals/');expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toMatchObject({viewing:51,meeting_at:'2030-02-01T09:00:00+03:30'});
});
it('opens an existing negotiation without creating another and blocks negative results',()=>{
 const next=vi.fn();const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 const mounted=render(<ViewingActions viewing={{...viewing,completed_at:'2026-11-03',result:'INTERESTED'}} existingDeal csrfToken="" onChanged={vi.fn()} onNegotiation={next}/>);
 fireEvent.click(screen.getByRole('button',{name:'مشاهده مذاکره'}));expect(next).toHaveBeenCalledOnce();expect(fetch).not.toHaveBeenCalled();
 mounted.rerender(<ViewingActions viewing={{...viewing,completed_at:'2026-11-03',result:'NOT_INTERESTED'}} csrfToken="" onChanged={vi.fn()} onNegotiation={next}/>);
 expect(screen.queryByRole('button')).toBeNull();
});

it('keeps rejection confirmation open on failure and sends nothing on cancel',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({detail:'ثبت انجام نشد'}),{status:400}));vi.stubGlobal('fetch',fetch);
 const changed=vi.fn();render(<IntroductionActions introduction={{id:81,status:'OPEN',customer_interest:'INTERESTED',property_file_title:'ملک آزمایشی',version:3}} csrfToken="" onChanged={changed}/>);
 fireEvent.click(screen.getByRole('button',{name:'بدون علاقه'}));
 expect(fetch).not.toHaveBeenCalled();
 fireEvent.click(within(screen.getByRole('dialog',{name:'تأیید عدم علاقه'})).getByRole('button',{name:'انصراف'}));
 expect(fetch).not.toHaveBeenCalled();expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'بدون علاقه'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'تأیید عدم علاقه'})).getByRole('button',{name:'تأیید عدم علاقه'}));
 expect(await screen.findAllByText('ثبت انجام نشد')).not.toHaveLength(0);
 expect(screen.getByRole('dialog',{name:'تأیید عدم علاقه'})).toBeTruthy();
 expect(changed).not.toHaveBeenCalled();expect(fetch).toHaveBeenCalledOnce();
 expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({customer_interest:'NOT_INTERESTED',version:3});
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
