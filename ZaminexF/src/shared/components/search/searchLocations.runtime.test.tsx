// @vitest-environment jsdom
import {renderHook,act,waitFor,cleanup} from '@testing-library/react';
import {it,expect,vi,afterEach} from 'vitest';
import {useLocationTree} from '../ui/LocationSelect';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('distinguishes location failure from an empty tree and retries',async()=>{
 let failed=true;vi.stubGlobal('fetch',vi.fn(async()=>failed?new Response('{}',{status:500}):new Response('[]')));
 const {result}=renderHook(()=>useLocationTree());
 await waitFor(()=>expect(result.current.error).toBeTruthy());
 failed=false;act(()=>result.current.retry());
 await waitFor(()=>expect(result.current.loading).toBe(false));expect(result.current.error).toBe('');expect(result.current.tree).toEqual([]);
});
