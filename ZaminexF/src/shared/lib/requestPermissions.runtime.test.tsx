// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useLoad } from '../../features/crm/lib/useCrmLoad';
import { setRequestAccess } from './requestPermissions';
import { subscribeToToasts } from './utils';
afterEach(() => { cleanup(); setRequestAccess(null); vi.unstubAllGlobals(); });
it('skips denied CRM resources without a failed page, reacts to grant and clears data on revoke', async () => {
 const url='/followups/api/followups/';
 const fetch = vi.fn().mockImplementation(async () => new Response(JSON.stringify({results:[{id:1}]})));
 vi.stubGlobal('fetch',fetch); setRequestAccess({authenticated:true,role:'consultant',permissions:[]});
 const listener=vi.fn(); const stop=subscribeToToasts(listener); listener.mockClear();
 const hook=renderHook(()=>useLoad([url],''));
 await waitFor(()=>expect(hook.result.current.loading).toBe(false));
 expect(hook.result.current.error).toBe(''); expect(fetch).not.toHaveBeenCalled(); expect(listener).not.toHaveBeenCalled();
 act(()=>setRequestAccess({authenticated:true,role:'consultant',permissions:['followup.view']}));
 await waitFor(()=>expect(hook.result.current.data[url]).toEqual([{id:1}]));
 act(()=>setRequestAccess({authenticated:true,role:'consultant',permissions:[]}));
 await waitFor(()=>expect(hook.result.current.loading).toBe(false));
 expect(hook.result.current.data[url]).toBeUndefined(); expect(fetch).toHaveBeenCalledTimes(1); expect(listener).not.toHaveBeenCalled(); stop();
});
