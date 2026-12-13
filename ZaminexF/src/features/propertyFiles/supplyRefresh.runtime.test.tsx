// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {act,render, cleanup, fireEvent, screen,waitFor} from '@testing-library/react';
import {subscribeToToasts} from '../../shared/lib/utils';
import {PermissionProvider} from '../../shared/lib/permissions';
import {PropertyFileDetailPage} from './pages/PropertyFileDetailPage';
let latestReferralChanged:(()=>void)|undefined;
vi.mock('../crm/components/CaseSupplyReferralsPanel',()=>({CaseSupplyReferralsPanel:({onChanged,listingId}:any)=>{latestReferralChanged=onChanged;return <section aria-label="پنل مدیریت عرضه آزمایشی" data-listing={listingId}><button onClick={onChanged}>ثبت تغییر آزمایشی عرضه</button></section>;}}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();subscribeToToasts(()=>{})();});
it('refreshes current assignment and capabilities after a successful referral',async()=>{
 const file={id:7,title:'عرضه آزمایشی',status:'DRAFT',can_edit_supply:true,can_change_supply_status:false,can_delete_supply:false,assigned_to_detail:{name:'مسئول قبلی آزمایشی'},channels:[],score:0,views:0} as any;
 vi.stubGlobal('fetch',vi.fn(async input=>new Response(JSON.stringify(String(input).startsWith('/property-files/api/property-files/7/')?{...file,can_edit_supply:false,assigned_to_detail:{name:'مسئول تازه آزمایشی'}}:[]))));
 render(<PermissionProvider permissions={['listing.view','listing.edit']}><PropertyFileDetailPage role="consultant" navigate={vi.fn()} propertyFile={file} onAction={vi.fn()}/></PermissionProvider>);
 expect(screen.queryByRole('button',{name:'ویرایش',exact:true})).toBeNull();
 expect(screen.queryByRole('region',{name:'ارجاع بر اساس محله'})).toBeNull();
 expect(screen.queryByRole('region',{name:'پنل مدیریت عرضه آزمایشی'})).toBeNull();
 expect(screen.queryByRole('dialog')).toBeNull();
 const button=screen.getByRole('button',{name:'مدیریت فایل عرضه',exact:true});
 expect(screen.getByRole('heading',{name:file.title}).parentElement?.parentElement?.contains(button)).toBe(true);
 fireEvent.click(button);
 expect(screen.getByRole('dialog',{name:'مدیریت فایل عرضه',exact:true})).toBeTruthy();
 const panel=screen.getByRole('region',{name:'پنل مدیریت عرضه آزمایشی'});expect(panel.getAttribute('data-listing')).toBe('7');
 fireEvent.click(screen.getByRole('button',{name:'ثبت تغییر آزمایشی عرضه'}));
 await screen.findAllByText('مسئول تازه آزمایشی');expect(screen.queryByRole('button',{name:'ویرایش',exact:true})).toBeNull();
});

it('does not expose supply management without known listing permission',()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 const file={id:7,title:'عرضه آزمایشی',status:'DRAFT',channels:[],score:0,views:0} as any;
 const view=(grants:string[]|null)=><PermissionProvider permissions={grants}><PropertyFileDetailPage role="range_manager" navigate={vi.fn()} propertyFile={file} onAction={vi.fn()}/></PermissionProvider>;
 const page=render(view([]));expect(screen.queryByRole('button',{name:'مدیریت فایل عرضه',exact:true})).toBeNull();
 page.rerender(view(null));expect(screen.queryByRole('button',{name:'مدیریت فایل عرضه',exact:true})).toBeNull();
});

const refreshFile={id:7,title:'عرضه آزمایشی قبلی',status:'DRAFT',can_edit_supply:true,can_change_supply_status:false,can_delete_supply:false,assigned_to_detail:{name:'مسئول قبلی آزمایشی'},channels:[],score:0,views:0} as any;
const refreshedView=(file=refreshFile)=><PermissionProvider permissions={['listing.view','listing.edit']}><PropertyFileDetailPage role="consultant" navigate={vi.fn()} propertyFile={file} onAction={vi.fn()}/></PermissionProvider>;
async function openRefreshPanel(){fireEvent.click(await screen.findByRole('button',{name:'مدیریت فایل عرضه',exact:true}));}
it.each([200,500])('does not replace a newer same-listing prop with an old responsibility response (%s)',async status=>{
 let finish!:(response:Response)=>void;
 const pending=new Promise<Response>(resolve=>{finish=resolve;});
 vi.stubGlobal('fetch',vi.fn(async input=>String(input).startsWith('/property-files/api/property-files/7/')?pending:new Response('[]')));
 const view=render(refreshedView());await openRefreshPanel();
 fireEvent.click(screen.getByRole('button',{name:'ثبت تغییر آزمایشی عرضه'}));
 const newer={...refreshFile,title:'عرضه تازه آزمایشی',version:5,assigned_to_detail:{name:'مسئول تازه آزمایشی'}};
 view.rerender(refreshedView(newer));
 await screen.findByRole('heading',{name:'عرضه تازه آزمایشی'});
 await act(async()=>{finish(new Response(JSON.stringify(status===200?{...refreshFile,version:4}:{detail:'خطای قدیمی آزمایشی'}),{status}));});
 expect(screen.getByRole('heading',{name:'عرضه تازه آزمایشی'})).toBeTruthy();
 expect(screen.queryByText('مسئول قبلی آزمایشی')).toBeNull();
});
it('keeps the newest responsibility refresh when responses arrive out of order',async()=>{
 const pending:Array<(response:Response)=>void>=[];
 vi.stubGlobal('fetch',vi.fn(async input=>String(input).startsWith('/property-files/api/property-files/7/')?new Promise<Response>(resolve=>pending.push(resolve)):new Response('[]')));
 render(refreshedView());await openRefreshPanel();
 fireEvent.click(screen.getByRole('button',{name:'ثبت تغییر آزمایشی عرضه'}));
 fireEvent.click(screen.getByRole('button',{name:'ثبت تغییر آزمایشی عرضه'}));
 await waitFor(()=>expect(pending).toHaveLength(2));
 await act(async()=>{pending[1](new Response(JSON.stringify({...refreshFile,title:'عرضه تازه آزمایشی',version:5,assigned_to_detail:{name:'مسئول تازه آزمایشی'}})));});
 expect(screen.getByRole('heading',{name:'عرضه تازه آزمایشی'})).toBeTruthy();
 await act(async()=>{pending[0](new Response(JSON.stringify({...refreshFile,version:4})));});
 expect(screen.getByRole('heading',{name:'عرضه تازه آزمایشی'})).toBeTruthy();
});

it.each(['unmount','another listing','view permission'] as const)('does not start an old refresh callback after changing %s',async change=>{
 const fetcher=vi.fn(async input=>new Response(JSON.stringify(String(input).startsWith('/property-files/api/property-files/7/')?refreshFile:[])));
 vi.stubGlobal('fetch',fetcher);
 const view=render(refreshedView());await openRefreshPanel();
 const staleCallback=latestReferralChanged!;
 if(change==='unmount')view.unmount();
 else if(change==='another listing'){
  view.rerender(refreshedView({...refreshFile,id:8,title:'عرضه دیگر آزمایشی'}));
  await screen.findByRole('heading',{name:'عرضه دیگر آزمایشی'});
 }else view.rerender(<PermissionProvider permissions={[]}><PropertyFileDetailPage role="consultant" navigate={vi.fn()} propertyFile={refreshFile} onAction={vi.fn()}/></PermissionProvider>);
 await act(async()=>{staleCallback();});
 expect(fetcher.mock.calls.some(([url])=>String(url).startsWith('/property-files/api/property-files/7/'))).toBe(false);
});
