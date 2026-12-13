// @vitest-environment jsdom
import {act,cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import {PermissionProvider} from '../../shared/lib/permissions';
import {renderWithToast as render} from '../../shared/testing/renderWithToast';
import * as utils from '../../shared/lib/utils';
import {InlineSupplyEditor} from './components/InlineSupplyEditor';

const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const grants=['listing.view','listing.edit','listing.status'];
const supply=(id:number)=>({id,version:3,status:'DRAFT',can_edit_supply:true,can_change_supply_status:true,terms:{deposit:1000},termsSchema:{fields:[{key:'deposit',semantic:'deposit',label:'ودیعه آزمایشی',type:'integer',unit:'تومان',required:true}]}});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();utils.subscribeToToasts(()=>{})();});
function pendingSave(){
 let finish!:(response:Response)=>void;
 const response=new Promise<Response>(resolve=>{finish=resolve;});
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>init?.method==='PATCH'?response:json(supply(String(input).includes('/9/')?9:8)));
 vi.stubGlobal('fetch',fetcher);return {finish,fetcher};
}
const editor=(onSaved:()=>void,id=8,permissions=grants)=><PermissionProvider permissions={permissions}><InlineSupplyEditor listingId={id} dealName="رهن و اجاره" csrfToken="" onSaved={onSaved}/></PermissionProvider>;
async function submit(){fireEvent.click(await screen.findByRole('button',{name:'ثبت و انتشار عرضه'}));}
it.each(['unmount','listing','edit permission','status permission'] as const)('ignores a saved result after changing %s',async change=>{
 const {finish,fetcher}=pendingSave(),onSaved=vi.fn(),toast=vi.spyOn(utils,'toast');
 const view=render(editor(onSaved));await submit();
 await waitFor(()=>expect(fetcher.mock.calls.some(([,init])=>init?.method==='PATCH')).toBe(true));
 if(change==='unmount')view.unmount();
 else if(change==='listing'){view.rerender(editor(onSaved,9));await screen.findByRole('button',{name:'ثبت و انتشار عرضه'});}
 else view.rerender(editor(onSaved,8,grants.filter(code=>code!==(change==='edit permission'?'listing.edit':'listing.status'))));
 await act(async()=>{finish(json({...supply(8),version:4,status:'ACTIVE'}));});
 expect(onSaved).not.toHaveBeenCalled();
 expect(toast.mock.calls.some(([item])=>item.type==='success')).toBe(false);
 if(change==='listing')expect(screen.getByRole('button',{name:'ثبت و انتشار عرضه'})).toBeTruthy();
});
it('ignores a failed response after leaving the editor without an automatic API toast',async()=>{
 const {finish}=pendingSave(),onSaved=vi.fn(),toast=vi.spyOn(utils,'toast');
 const view=render(editor(onSaved));await submit();view.unmount();
 await act(async()=>{finish(json({detail:'خطای ذخیره قدیمی آزمایشی'},500));});
 expect(onSaved).not.toHaveBeenCalled();
 expect(toast.mock.calls.some(([item])=>item.type==='error')).toBe(false);
});
it('retains the current editor on failure and announces one current error',async()=>{
 const {finish}=pendingSave(),onSaved=vi.fn(),toast=vi.spyOn(utils,'toast');
 render(editor(onSaved));await submit();
 await act(async()=>{finish(json({detail:'خطای ذخیره جاری آزمایشی'},400));});
 expect(onSaved).not.toHaveBeenCalled();
 expect((screen.getByRole('button',{name:'ثبت و انتشار عرضه'}) as HTMLButtonElement).disabled).toBe(false);
 expect(toast.mock.calls.filter(([item])=>item.type==='error'&&item.message==='خطای ذخیره جاری آزمایشی')).toHaveLength(1);
});
it('announces and completes a current successful save exactly once',async()=>{
 const {finish}=pendingSave(),onSaved=vi.fn(),toast=vi.spyOn(utils,'toast');
 render(editor(onSaved));await submit();
 await act(async()=>{finish(json({...supply(8),version:4,status:'ACTIVE'}));});
 expect(onSaved).toHaveBeenCalledOnce();
 expect(toast.mock.calls.filter(([item])=>item.type==='success')).toHaveLength(1);
});
