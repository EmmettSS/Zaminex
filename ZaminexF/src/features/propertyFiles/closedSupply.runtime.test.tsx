// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {render, cleanup,screen,fireEvent} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {PropertyFileDetailPage} from './pages/PropertyFileDetailPage';
import {PropertyFilesPage} from './pages/PropertyFilesPage';
import {StatusChangeModal} from './components/StatusChangeModal';
import type {PropertyFile} from '../../shared/lib/types';
vi.mock('../../shared/lib/useAttributeSchema',()=>({useBasicsCatalog:()=>({catalog:{dealTypes:[],propertyTypes:[]}})}));
const file:PropertyFile={can_edit_supply:true,can_change_supply_status:true,can_delete_supply:true,id:91,title:'عرضه آزمایشی',description:'',status:'ARCHIVED',publishChannel:'WEBSITE',start_date:null,end_date:null,assigned_to:7,created_by:7,priority:1,is_featured:false,created_at:'2026-11-20',updated_at:'2026-11-20',property:9,channels:[],score:0,views:0,supply_period_ended:true};
const permissions=['listing.status','listing.edit'];
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it.each([true,false])('detail distinguishes ended periods from ordinary archives (%s)',ended=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({results:[]}))));
 render(<PermissionProvider permissions={permissions}><PropertyFileDetailPage navigate={vi.fn()} role="general_manager" propertyFile={{...file,supply_period_ended:ended}} onAction={vi.fn()}/></PermissionProvider>);
 expect(Boolean(screen.queryByRole('button',{name:'فعال کردن فایل'}))).toBe(!ended);
 expect(Boolean(screen.queryByRole('button',{name:'تغییر وضعیت'}))).toBe(!ended);
 if(ended)expect(screen.getByText(/دورهٔ عرضهٔ این فایل پایان یافته/)).toBeTruthy();
});
it.each(['table','card'])('hides invalid reactivation and status actions in the %s list',async view=>{
 window.history.replaceState({},'',`/app/my-property-files/?view=${view}`);
 vi.stubGlobal('fetch',vi.fn(async(input)=>new Response(JSON.stringify(String(input).startsWith('/property-files/api/property-files/?')?{count:1,results:[file]}:{count:0,results:[]}))));
 render(<PermissionProvider permissions={permissions}><PropertyFilesPage navigate={vi.fn()} role="consultant" currentConsultantId="7" consultants={[]} properties={[]} propertyFiles={[]} loading={false} onAction={vi.fn()}/></PermissionProvider>);
 await screen.findByText(file.title);
 // Open the existing row/card action menu, which has an icon-only trigger.
 const menus=document.querySelectorAll('button');
 const trigger=Array.from(menus).find(b=>b.querySelector('.lucide-ellipsis-vertical'));
 expect(trigger).toBeTruthy();fireEvent.click(trigger!);
 expect(screen.queryByRole('button',{name:'فعال کردن'})).toBeNull();
 expect(screen.queryByRole('button',{name:'تغییر وضعیت'})).toBeNull();
 expect(screen.getByText(/دورهٔ عرضه پایان یافته/)).toBeTruthy();
});
it.each(['table','card'])('retains ordinary archive reactivation in the %s list',async view=>{
 window.history.replaceState({},'',`/app/my-property-files/?view=${view}`);
 const action=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(input)=>new Response(JSON.stringify(String(input).startsWith('/property-files/api/property-files/?')?{count:1,results:[{...file,supply_period_ended:false}]}:{count:0,results:[]}))));
 render(<PermissionProvider permissions={permissions}><PropertyFilesPage navigate={vi.fn()} role="consultant" currentConsultantId="7" consultants={[]} properties={[]} propertyFiles={[]} loading={false} onAction={action}/></PermissionProvider>);
 await screen.findByText(file.title);
 fireEvent.click(Array.from(document.querySelectorAll('button')).find(b=>b.querySelector('.lucide-ellipsis-vertical'))!);
 fireEvent.click(screen.getByRole('button',{name:'فعال کردن'}));
 expect(action).toHaveBeenCalledWith('unarchive',file.id,undefined,undefined);
});
it('a status dialog already open cannot submit after period closure',()=>{
 const apply=vi.fn();const {rerender}=render(<StatusChangeModal propertyFile={{...file,supply_period_ended:false}} onApply={apply} onClose={vi.fn()}/>);
 rerender(<StatusChangeModal propertyFile={file} onApply={apply} onClose={vi.fn()}/>);
 expect(screen.queryByRole('button',{name:'اعمال'})).toBeNull();expect(apply).not.toHaveBeenCalled();
 expect(screen.getByText(/دورهٔ عرضهٔ این فایل پایان یافته/)).toBeTruthy();
});
