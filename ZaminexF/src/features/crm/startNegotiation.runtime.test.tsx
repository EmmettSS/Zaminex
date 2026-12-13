import {renderWithPermissions as render} from '../../shared/testing/renderWithPermissions';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {StartNegotiationAction} from './components/StartNegotiationAction';
vi.mock('../../shared/components/ui/JalaliDateTimeInput',()=>({JalaliDateTimeInput:({label,value,onChange}:any)=><label>{label}<input aria-label={label} value={value} onChange={e=>onChange(e.target.value)}/></label>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('requires the meeting in the same start form and posts only once',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({id:12})));vi.stubGlobal('fetch',fetch);const changed=vi.fn(async()=>undefined);
 render(<StartNegotiationAction basis={{introduction:22}} csrfToken="" onChanged={changed}/>);
 fireEvent.click(screen.getByRole('button',{name:'شروع مذاکره'}));
 const dialog=screen.getByRole('dialog',{name:'شروع مذاکره'});
 const submit=within(dialog).getByRole('button',{name:'تأیید شروع مذاکره'});
 expect((submit as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(within(dialog).getByLabelText('شروع جلسه'),{target:{value:'2030-02-01T09:00:00+03:30'}});
 expect((within(dialog).getByLabelText('پایان جلسه') as HTMLInputElement).value).toBeTruthy();
 fireEvent.click(submit);
 await waitFor(()=>expect(changed).toHaveBeenCalledOnce());
 expect(fetch).toHaveBeenCalledTimes(1);
 expect(fetch.mock.calls[0][0]).toBe('/crm/api/deals/');
 expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({introduction:22,meeting_at:'2030-02-01T09:00:00+03:30'});
});
