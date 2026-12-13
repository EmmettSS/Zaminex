// @vitest-environment jsdom
import React from 'react';
import {afterEach, expect, it, vi} from 'vitest';
import {render, cleanup, screen, fireEvent} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {CreatePropertyFileWizard} from './components/CreatePropertyFileWizard';
import {PropertyFileDetailPage} from './pages/PropertyFileDetailPage';
vi.mock('../../shared/lib/useAttributeSchema',()=>({useAttributeSchema:()=>({schema:{fields:[],facilities:[]},loading:false}),useBasicsCatalog:()=>({catalog:{dealTypes:[],propertyTypes:[]}})}));
vi.mock('./components/PropertyListingForm',()=>({PropertyListingForm:({children,onSubmit,prepareDraft,allowedDealTypeIds,propertyDistrictId}:any)=><div>{children}<span>{prepareDraft?'آماده‌سازی ارجاع':'تکمیل عرضه'}</span><span>انواع مجاز: {allowedDealTypeIds?.join(',')}</span><span>محله: {propertyDistrictId}</span><button onClick={()=>void onSubmit({deal_type:1,deal_type_version:2,terms:{},status:'DRAFT',description:''})}>ثبت آزمایشی</button></div>}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const base={channels:[],score:0,views:0,created_at:'2026-11-23',updated_at:'2026-11-23',priority:2,is_featured:false,description:'',id:7,property:9,title:'عرضه آزمایشی',status:'DRAFT',assigned_to:4,can_edit_supply:false,can_change_supply_status:false,can_delete_supply:false} as any;
function wizard({editing,allowed=false,grants=['listing.create','listing.edit','property_file.assign']}:any={}){
 const submit=vi.fn(async(_payload:Record<string,unknown>)=>({ok:true}));
 render(<PermissionProvider permissions={grants}><CreatePropertyFileWizard navigate={vi.fn()} role="consultant" currentConsultantId="4" preselectedPropertyId="9" consultants={[]} properties={[{id:9,title:'ملک آزمایشی',can_manage_listings:allowed,supply_deal_type_ids:[1]} as any]} editingPropertyFile={editing} onSubmit={submit} isSubmitting={false} submitError={null}/></PermissionProvider>);
 return submit;
}
it('does not turn create permission or appraisal identity into supply access',()=>{
 wizard(); expect(screen.queryByRole('button',{name:'ثبت آزمایشی'})).toBeNull();
 expect(screen.getByText(/ایجاد عرضه به مجوز و محدودهٔ ارجاع/)).toBeTruthy();
});
it('requires explicit server capability on direct edit routes',()=>{
 wizard({editing:base});expect(screen.queryByRole('button',{name:'ثبت آزمایشی'})).toBeNull();
});
it('shows authorized draft preparation without inheriting the current user as assignee',async()=>{
 const submit=wizard({allowed:true});
 expect(screen.getByText('آماده‌سازی ارجاع')).toBeTruthy();expect(screen.getByText('انواع مجاز: 1')).toBeTruthy();
 expect(screen.queryByRole('combobox',{name:'مسئول عرضه'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ثبت آزمایشی'}));
 await vi.waitFor(()=>expect(submit).toHaveBeenCalled());expect(submit.mock.calls[0][0]).not.toHaveProperty('assigned_to');
});
it('permits assigned supply editing without permission to create another supply',()=>{
 wizard({editing:{...base,can_edit_supply:true},grants:['listing.edit']});expect(screen.getByText('تکمیل عرضه')).toBeTruthy();
});
it('removes controls when the server revokes responsibility despite operation grants',()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 render(<PermissionProvider permissions={['listing.edit','listing.status']}><PropertyFileDetailPage role="consultant" navigate={vi.fn()} propertyFile={base} onAction={vi.fn()}/></PermissionProvider>);
 expect(screen.queryByRole('button',{name:'ویرایش',exact:true})).toBeNull();
 expect(screen.queryByRole('button',{name:'انتشار فایل',exact:true})).toBeNull();
 expect(screen.queryByRole('button',{name:'حذف',exact:true})).toBeNull();
});

it('shows each supply current assignee and history without using the property appraiser',async()=>{
 const {PropertySupplyResponsibilities}=await import('./components/PropertySupplyResponsibilities');
 const navigate=vi.fn();
 render(<PropertySupplyResponsibilities navigate={navigate} property={{id:9,consultantName:'کارشناس فیزیکی آزمایشی',supply_responsibilities:[{listing_id:7,deal_type_name:'فروش',status:'DRAFT',assigned_to_name:'مسئول فروش آزمایشی',sales_range_name:'فروش معلم',state_label:'ارجاع‌شده',history:[{at:'2026-11-23T10:00:00Z',actor_name:'ارجاع‌دهنده آزمایشی',from_name:'مسئول قبلی آزمایشی',to_name:'مسئول فروش آزمایشی',reason:'تغییر مسئول'}]}]} as any}/>);
 expect(screen.getByText(/مسئول فعلی: مسئول فروش آزمایشی/)).toBeTruthy();
 expect(screen.queryByText('کارشناس فیزیکی آزمایشی')).toBeNull();
 expect(screen.getByText(/مسئول قبلی آزمایشی/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'مشاهده و ارجاع عرضه'}));
 expect(navigate).toHaveBeenCalledWith('property-file-detail',7);
});

it('uses effective server grants for admin controls as well',()=>{
 wizard({editing:{...base,can_edit_supply:true},grants:[]});
 expect(screen.queryByRole('button',{name:'ثبت آزمایشی'})).toBeNull();
});

it('closes an already-open status operation after the effective grant is revoked',()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));const action=vi.fn();
 const file={...base,status:'ACTIVE',can_change_supply_status:true};
 const view=(grants:string[])=><PermissionProvider permissions={grants}><PropertyFileDetailPage role="consultant" navigate={vi.fn()} propertyFile={file} onAction={action}/></PermissionProvider>;
 const {rerender}=render(view(['listing.status']));fireEvent.click(screen.getByRole('button',{name:'تغییر وضعیت',exact:true}));
 expect(screen.getByRole('button',{name:'اعمال',exact:true})).toBeTruthy();
 rerender(view([]));expect(screen.queryByRole('button',{name:'اعمال',exact:true})).toBeNull();expect(action).not.toHaveBeenCalled();
});

it('never offers bulk mutations for readable supplies without operation capabilities',async()=>{
 const {PropertyFilesPage}=await import('./pages/PropertyFilesPage');
 window.history.replaceState({},'', '/app/my-property-files/?view=table');
 vi.stubGlobal('fetch',vi.fn(async(input)=>new Response(JSON.stringify(String(input).startsWith('/property-files/api/property-files/?')?{count:1,results:[{...base,status:'ACTIVE',publishChannel:'WEBSITE'}]}:{count:0,results:[]}))));
 render(<PermissionProvider permissions={['listing.view','listing.edit','listing.status']}><PropertyFilesPage navigate={vi.fn()} role="consultant" consultants={[]} properties={[]} propertyFiles={[]} loading={false} onAction={vi.fn()}/></PermissionProvider>);
 await screen.findByText('عرضه آزمایشی');fireEvent.click(screen.getAllByRole('checkbox')[0]);
 expect(screen.queryByRole('button',{name:'بایگانی',exact:true})).toBeNull();expect(screen.queryByRole('button',{name:'حذف',exact:true})).toBeNull();
});

it('edits an assigned supply using its authoritative district even when the property bootstrap page is empty',()=>{
 render(<PermissionProvider permissions={['listing.edit']}><CreatePropertyFileWizard role="consultant" navigate={vi.fn()} consultants={[]} properties={[]} editingPropertyFile={{...base,can_edit_supply:true,property_detail:{id:9,district_id:11}}} onSubmit={vi.fn()} isSubmitting={false} submitError={null}/></PermissionProvider>);
 expect(screen.getByText('محله: 11')).toBeTruthy();expect(screen.getByText('تکمیل عرضه')).toBeTruthy();
});
