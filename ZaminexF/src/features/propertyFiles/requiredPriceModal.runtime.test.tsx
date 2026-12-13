// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render,cleanup,screen,fireEvent,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {PropertyFileDetailPage} from './pages/PropertyFileDetailPage';
vi.mock('../crm/components/InlineSupplyEditor',()=>({InlineSupplyEditor:({listingId,onSaved}:any)=><section aria-label="فرم قیمت همین عرضه" data-listing={listingId}><button onClick={onSaved}>ثبت قیمت آزمایشی</button></section>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const base={id:53,title:'عرضه آزمایشی',status:'DRAFT',can_edit_supply:true,can_change_supply_status:true,channels:[],score:0,views:0,terms:{},termsSchema:{fields:[{key:'deposit',label:'ودیعه',type:'integer',unit:'تومان',required:true,usage:'listing'}]}} as any;
function view(file=base,grants=['listing.view','listing.edit','listing.status'],action=vi.fn()){
 return <PermissionProvider permissions={grants}><PropertyFileDetailPage role="consultant" propertyFile={file} navigate={vi.fn()} onAction={action}/></PermissionProvider>;
}
it('opens this listing price form on entry and redirects incomplete publication to it',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 const action=vi.fn();render(view(base,undefined,action));
 expect(await screen.findByRole('region',{name:'فرم قیمت همین عرضه'})).toHaveProperty('dataset.listing','53');
 expect(screen.queryByRole('button',{name:'ویرایش',exact:true})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));
 fireEvent.click(screen.getByRole('button',{name:'انتشار فایل'}));
 expect(screen.getByRole('region',{name:'فرم قیمت همین عرضه'})).toBeTruthy();
 expect(action).not.toHaveBeenCalled();
});
it('refreshes after saving and does not reopen for completed prices',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input:unknown)=>new Response(JSON.stringify(String(input).startsWith('/property-files/api/property-files/53/')?{...base,status:'ACTIVE',terms:{deposit:100}}:[]))));
 render(view());await screen.findByRole('region',{name:'فرم قیمت همین عرضه'});
 fireEvent.click(screen.getByRole('button',{name:'ثبت قیمت آزمایشی'}));
 await waitFor(()=>expect(screen.queryByRole('region',{name:'فرم قیمت همین عرضه'})).toBeNull());
 await waitFor(()=>expect(screen.queryByRole('button',{name:'انتشار فایل'})).toBeNull());
});
it('does not open the editor without edit permission or server capability',()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 const page=render(view(base,['listing.view','listing.status']));
 expect(screen.queryByRole('region',{name:'فرم قیمت همین عرضه'})).toBeNull();
 expect((screen.getByRole('button',{name:'انتشار فایل'}) as HTMLButtonElement).disabled).toBe(true);
 page.rerender(view({...base,can_edit_supply:false}));
 expect(screen.queryByRole('region',{name:'فرم قیمت همین عرضه'})).toBeNull();
});
it('preserves direct publication when required values are complete, including zero',()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 const action=vi.fn();render(view({...base,terms:{deposit:0}},undefined,action));
 expect(screen.queryByRole('region',{name:'فرم قیمت همین عرضه'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'انتشار فایل'}));
 expect(action).toHaveBeenCalledWith('approve',53);
});
