// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {Introductions} from './pages/IntroductionsPage';
import {PermissionProvider} from '../../shared/lib/permissions';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function setup(){
 window.history.replaceState({},'', '/crm/introductions/');
 const introduction={id:11,inquiry:21,inquiry_code:'آزمایشی',property_file:31,property_file_title:'ملک آزمایشی',status:'OPEN',customer_interest:'INTERESTED'};
 const viewing={id:41,introduction:11,result:'INTERESTED',completed_at:'2026-11-17T10:00:00Z',property_file_title:'ملک آزمایشی'};
 vi.stubGlobal('fetch',vi.fn(async(input:unknown)=>{
  const path=String(input).split('?')[0];
  const rows=path.includes('/introductions/')?[introduction]:path.includes('/viewings/')?[viewing]:path.includes('/deals/')?[{id:99,introduction:88,viewing:77,stage:'NEGOTIATION'},{id:51,introduction:11,viewing:41,stage:'NEGOTIATION'}]:[];
  return new Response(JSON.stringify({results:rows,next:null}),{status:200});
 }));
 const navigate=vi.fn();
 render(<PermissionProvider permissions={['introduction.manage','viewing.manage','deal.manage',"introduction.view","viewing.view","deal.view"]}><Introductions csrfToken="" role="admin" navigate={navigate}/></PermissionProvider>);
 return navigate;
}
for(const label of ['مشاهده مذاکره','صفحهٔ مذاکره'])it(`${label} opens the exact negotiation and closes introduction details`,async()=>{
 const navigate=setup();
 await screen.findByRole("combobox",{name:"وضعیت معرفی"});
 fireEvent.change(document.querySelector('select[aria-label="وضعیت معرفی"]')!,{target:{value:""}});
 fireEvent.click(await screen.findByRole('button',{name:/مشاهده معرفی آزمایشی/}));
 fireEvent.click(await screen.findByRole('button',{name:label}));
 expect(navigate).toHaveBeenCalledWith('crm-deals',51);
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'جزئیات معرفی'})).toBeNull());
 expect(screen.queryByText('مذاکره در بخش مذاکره همین صفحه در دسترس است.')).toBeNull();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
