// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {cleanup,screen,fireEvent,waitFor} from '@testing-library/react';
import {Contracts} from './pages/ContractsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function setup({role='admin',allowed=true,status='DRAFT',fail=false}={}){
 const contract={id:1,deal:2,contract_number:'C-TEST',version:4,status,cancellation_reason:'بازگشت آزمایشی',can_cancel_draft:allowed,parties:[],terms_schema:{fields:[]}};
 const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=String(input);
  if(url.endsWith('/cancel_draft/'))return new Response(JSON.stringify(fail?{reason:['دلیل نامعتبر است']}:{...contract,status:'CANCELLED',can_cancel_draft:false}),{status:fail?400:200});
  return new Response(JSON.stringify(url.includes('/contracts/1/')?contract:{results:[],next:null}));
 });vi.stubGlobal('fetch',fetcher);
 const navigate=vi.fn();render(<Contracts csrfToken="" role={role} recordId="1" navigate={navigate}/>);return {fetcher,navigate};
}
it('requires confirmation and a reason then returns to the exact negotiation',async()=>{
 const {fetcher,navigate}=setup();
 fireEvent.click(await screen.findByRole('button',{name:'لغو پیش‌نویس و بازگشت به مذاکره'}));
 expect(fetcher.mock.calls.some(([url])=>String(url).endsWith('/cancel_draft/'))).toBe(false);
 const submit=screen.getByRole('button',{name:'تأیید لغو و بازگشت به مذاکره'});
 expect((submit as HTMLButtonElement).disabled).toBe(true);
 fireEvent.change(screen.getByLabelText('دلیل لغو پیش‌نویس'),{target:{value:'اصلاح توافق آزمایشی'}});
 fireEvent.click(submit);
 await waitFor(()=>expect(navigate).toHaveBeenCalledWith('crm-deals',2));
 const call=fetcher.mock.calls.find(([url])=>String(url).endsWith('/cancel_draft/'))!;
 expect(JSON.parse(String(call[1]?.body))).toEqual({reason:'اصلاح توافق آزمایشی',version:4});
});
it('lets the range manager act and preserves reason on failure',async()=>{
 const {navigate}=setup({role:'range_manager',fail:true});
 fireEvent.click(await screen.findByRole('button',{name:'لغو پیش‌نویس و بازگشت به مذاکره'}));
 fireEvent.change(screen.getByLabelText('دلیل لغو پیش‌نویس'),{target:{value:'دلیل آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'تأیید لغو و بازگشت به مذاکره'}));
 expect(await screen.findByText(/دلیل نامعتبر است/)).toBeTruthy();
 expect((screen.getByLabelText('دلیل لغو پیش‌نویس') as HTMLTextAreaElement).value).toBe('دلیل آزمایشی');
 expect(navigate).not.toHaveBeenCalled();
});
it('hides cancellation when the server denies it',async()=>{
 setup({allowed:false,status:'SIGNING'});await screen.findByText('C-TEST');
 expect(screen.queryByRole('button',{name:'لغو پیش‌نویس و بازگشت به مذاکره'})).toBeNull();
});

it('shows cancelled history read-only without edit or sign controls',async()=>{
 setup({allowed:false,status:'CANCELLED'});
 expect(await screen.findByText('این پیش‌نویس لغو شده و فقط قابل مشاهده است.')).toBeTruthy();
 expect(screen.getByText('لغوشده — این پیش‌نویس اعتبار اجرایی ندارد.')).toBeTruthy();
 expect(screen.queryByRole('button',{name:'ذخیرهٔ شرایط مالی'})).toBeNull();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
