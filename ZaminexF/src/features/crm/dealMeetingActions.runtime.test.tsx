// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {DealMeetingActions} from './components/DealMeetingActions';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('schedules a real meeting with editable end and version then refreshes',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({id:9})));vi.stubGlobal('fetch',fetch);const reload=vi.fn(async()=>undefined);
 render(<DealMeetingActions deal={{id:9,stage:'NEGOTIATION',version:2}} csrfToken="" onChanged={reload}/>);
 fireEvent.click(screen.getByRole('button',{name:'تعیین زمان جلسه مذاکره'}));
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2026-11-10T09:00:00+03:30'}});
 expect((screen.getByLabelText('پایان جلسه') as HTMLInputElement).value).toBe('2026-11-10T06:30:00.000Z');
 fireEvent.change(screen.getByLabelText('پایان جلسه'),{target:{value:'2026-11-10T10:30:00+03:30'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت زمان جلسه'}));
 await waitFor(()=>expect(reload).toHaveBeenCalledOnce());
 expect(fetch.mock.calls[0][0]).toBe('/crm/api/deals/9/schedule_meeting/');expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({version:2,meeting_ends_at:'2026-11-10T10:30:00+03:30'});
});
it('keeps a server collision visible and permits cancelling a meeting without closing the deal',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({meeting_at:['تداخل جلسه']}),{status:400}));vi.stubGlobal('fetch',fetch);
 render(<DealMeetingActions deal={{id:9,stage:'NEGOTIATION',version:2,meeting_at:'2026-11-10T09:00:00+03:30',meeting_ends_at:'2026-11-10T10:00:00+03:30'}} csrfToken="" onChanged={vi.fn(async()=>undefined)}/>);
 fireEvent.click(screen.getByRole('button',{name:'تغییر یا لغو جلسه'}));fireEvent.click(screen.getByRole('button',{name:'ثبت زمان جلسه'}));
 expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.getByRole('dialog')).toBeTruthy();
 fetch.mockImplementation(async()=>new Response(JSON.stringify({id:9})));fireEvent.click(screen.getByRole('button',{name:'لغو جلسه'}));
 await waitFor(()=>expect(fetch).toHaveBeenCalledTimes(2));expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({version:2,cancel:true});
});

it('moves the suggested end when the start is moved to a later date',async()=>{
 vi.stubGlobal('fetch',vi.fn());
 render(<DealMeetingActions deal={{id:9,stage:'NEGOTIATION',version:2}} csrfToken="" onChanged={vi.fn(async()=>undefined)}/>);
 fireEvent.click(screen.getByRole('button',{name:'تعیین زمان جلسه مذاکره'}));
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2026-12-01T09:00:00+03:30'}});
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2026-12-03T09:00:00+03:30'}});
 expect((screen.getByLabelText('پایان جلسه') as HTMLInputElement).value).toBe('2026-12-03T06:30:00.000Z');
 expect((screen.getByRole('button',{name:'ثبت زمان جلسه'}) as HTMLButtonElement).disabled).toBe(false);
});
it('explains an invalid end rather than leaving an unexplained disabled save',async()=>{
 render(<DealMeetingActions deal={{id:9,stage:'NEGOTIATION',version:2}} csrfToken="" onChanged={vi.fn(async()=>undefined)}/>);
 fireEvent.click(screen.getByRole('button',{name:'تعیین زمان جلسه مذاکره'}));
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2026-12-01T09:00:00+03:30'}});
 fireEvent.change(screen.getByLabelText('پایان جلسه'),{target:{value:'2026-12-01T08:00:00+03:30'}});
 expect(screen.getByText('پایان جلسه باید بعد از شروع آن باشد.')).toBeTruthy();
});

it('shows saved server dates immediately even if the parent has not refreshed yet',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({id:9,stage:'NEGOTIATION',version:3,meeting_at:'2026-12-01T05:30:00Z',meeting_ends_at:'2026-12-01T06:30:00Z'}))));
 render(<DealMeetingActions deal={{id:9,stage:'NEGOTIATION',version:2}} csrfToken="" onChanged={vi.fn(async()=>undefined)}/>);
 fireEvent.click(screen.getByRole('button',{name:'تعیین زمان جلسه مذاکره'}));
 fireEvent.change(screen.getByLabelText('شروع جلسه'),{target:{value:'2026-12-01T09:00:00+03:30'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت زمان جلسه'}));
 await screen.findByText('زمان جلسه مذاکره ثبت شد.');
 expect(await screen.findByRole('button',{name:'تغییر یا لغو جلسه'})).toBeTruthy();
 expect(screen.queryByText('زمان جلسه مذاکره تعیین نشده است.')).toBeNull();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
