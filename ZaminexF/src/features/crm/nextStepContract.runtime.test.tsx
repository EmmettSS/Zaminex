import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {cleanup,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {Contracts} from './pages/ContractsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.history.replaceState({},'','/');});
it('focuses contract preparation on the selected deal without creating it',async()=>{
 window.history.replaceState({},'','/app/crm/contracts/?deal=12');
 const fetcher=vi.fn(async(input:RequestInfo|URL,_options?:RequestInit)=>new Response(JSON.stringify(String(input).includes('/deals/') ? [
  {id:12,inquiry_code:'I-selected',property_file_title:'فایل انتخابی',stage:'AGREED'},
  {id:13,inquiry_code:'I-other',property_file_title:'فایل دیگر',stage:'AGREED'},
 ] : [])));
 vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider role="admin" permissions={["contract.view","contract.manage","deal.view"]}><Contracts csrfToken="" navigate={vi.fn()} role="admin"/></PermissionProvider>);
 expect(await screen.findByRole('button',{name:/I-selected/})).toBeTruthy();
 await waitFor(()=>expect(screen.queryByRole('button',{name:/I-other/})).toBeNull());
 expect(fetcher.mock.calls.every(([,options])=>!options?.method || options.method==='GET')).toBe(true);
});
