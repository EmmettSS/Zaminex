import {afterEach,expect,it,vi} from 'vitest';
import {patch} from './crmApi';
import * as utils from '../../../shared/lib/utils';
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();utils.subscribeToToasts(()=>{})();});
it.each([
 {silent:false,malformed:false},
 {silent:true,malformed:false},
 {silent:false,malformed:true},
 {silent:true,malformed:true},
])('preserves patch defaults and optional caller-owned feedback: %o',async({silent,malformed})=>{
 const toast=vi.spyOn(utils,'toast');
 const fetcher=vi.fn(async(_input:unknown,_init?:RequestInit)=>malformed?new Response('invalid json',{status:200}):new Response(JSON.stringify({detail:'خطای آزمایشی'}),{status:400}));
 vi.stubGlobal('fetch',fetcher);
 await expect(silent?patch('','/crm/api/listings/8/',{version:3},{notifyErrors:false}):patch('','/crm/api/listings/8/',{version:3})).rejects.toBeInstanceOf(Error);
 expect(fetcher).toHaveBeenCalledOnce();
 const init=fetcher.mock.calls[0][1] as RequestInit;
 expect(init.method).toBe('PATCH');
 expect(init.body).toBe(JSON.stringify({version:3}));
 expect((init.headers as Record<string,string>)['Idempotency-Key']).toEqual(expect.any(String));
 expect(toast.mock.calls.some(([item])=>item.type==='error')).toBe(!silent);
});
