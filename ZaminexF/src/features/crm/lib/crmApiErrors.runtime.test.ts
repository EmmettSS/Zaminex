import {afterEach,expect,it,vi} from 'vitest';
import {post,CrmActionError} from './crmApi';
afterEach(()=>vi.unstubAllGlobals());
it('preserves version conflict metadata for explicit form recovery without retrying',async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({version:['نسخه قدیمی است']}),{status:400}));vi.stubGlobal('fetch',fetcher);
 try{await post('','/crm/api/deals/222/close/',{version:1});throw new Error('must reject');}catch(e){expect(e).toBeInstanceOf(CrmActionError);expect((e as CrmActionError).isVersionConflict).toBe(true);}
 expect(fetcher).toHaveBeenCalledTimes(1);
});
