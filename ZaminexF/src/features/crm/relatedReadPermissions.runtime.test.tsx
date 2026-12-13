import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {cleanup, waitFor} from '@testing-library/react';
import { PermissionProvider } from '../../shared/lib/permissions';
import { Introductions } from './pages/IntroductionsPage';
import { Contracts } from './pages/ContractsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
function requests(){const calls:string[]=[];vi.stubGlobal('fetch',vi.fn(async url=>{calls.push(String(url));return new Response(JSON.stringify({results:[],next:null}));}));return calls;}
it('reads related viewing and deal data with view grants alone',async()=>{
 const calls=requests();render(<PermissionProvider permissions={['introduction.view','viewing.view','deal.view']}><Introductions csrfToken="" role="consultant" navigate={vi.fn()}/></PermissionProvider>);
 await waitFor(()=>expect(calls.some(url=>url.startsWith('/crm/api/viewings/'))).toBe(true));
 await waitFor(()=>expect(calls.some(url=>url.startsWith('/crm/api/deals/'))).toBe(true));
});
it('does not request related reads merely because write grants exist',async()=>{
 const calls=requests();render(<PermissionProvider permissions={['introduction.view','viewing.manage','deal.manage']}><Introductions csrfToken="" role="consultant" navigate={vi.fn()}/></PermissionProvider>);
 await waitFor(()=>expect(calls.some(url=>url.startsWith('/crm/api/introductions/'))).toBe(true));
 expect(calls.some(url=>url.startsWith('/crm/api/viewings/'))).toBe(false);
 expect(calls.some(url=>url.startsWith('/crm/api/deals/'))).toBe(false);
});
it.each(['internal_manager','consultant','finance'] as const)('%s can load the contract queue with its read grant',async role=>{
 const calls=requests();render(<PermissionProvider permissions={['contract.view']}><Contracts csrfToken="" role={role} navigate={vi.fn()}/></PermissionProvider>);
 await waitFor(()=>expect(calls.some(url=>url.startsWith('/crm/api/contracts/'))).toBe(true));
});
