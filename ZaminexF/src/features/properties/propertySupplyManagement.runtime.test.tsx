// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {PropertyDetail} from './pages/PropertyDetail';
vi.mock('../../shared/lib/useAttributeSchema',()=>({useAttributeSchema:()=>({schema:{fields:[],facilities:[]}})}));
vi.mock('../crm/components/CaseSupplyReferralsPanel',()=>({CaseSupplyReferralsPanel:({caseId,title,hidePropertySummary}:any)=><section aria-label={title} data-case={caseId} data-hide-property={String(hidePropertySummary)}>پنل مشترک عرضه آزمایشی</section>}));
vi.mock('./components/PropertyLocationMap',()=>({PropertyLocationMap:()=>null}));
vi.mock('./components/PropertyAISummary',()=>({PropertyAISummary:()=>null}));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const property={id:9,propertyCaseId:27,title:'ملک آزمایشی',propertyStatus:'Available',type:'apartment',area:100,images:[],attributes:{},facilities:[],can_manage_listings:true,supply_deal_type_ids:[1]} as any;
function view(grants:string[]|null){return <PermissionProvider permissions={grants}><PropertyDetail property={property} role="range_manager" csrfToken="" navigate={vi.fn()}/></PermissionProvider>;}
it('embeds all supply management in the property files tab without a management modal or duplicate property summary',()=>{
 const fetcher=vi.fn(async()=>new Response('[]'));vi.stubGlobal('fetch',fetcher);
 render(view(['property.view','case.view','listing.view','listing.create','property_file.assign']));
 expect(screen.queryByText('پنل مشترک عرضه آزمایشی')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'فایل‌ها',exact:true}));
 const panel=screen.getByRole('region',{name:'مدیریت فایل‌های عرضه'});
 expect(panel.getAttribute('data-case')).toBe('27');expect(panel.getAttribute('data-hide-property')).toBe('true');
 expect(screen.queryByRole('dialog')).toBeNull();expect(screen.queryByRole('button',{name:'افزودن فایل عرضه'})).toBeNull();
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('/property-files/api/property-files/'))).toBe(false);
});
it('does not mount supply management or request supplies without known grants',()=>{
 const fetcher=vi.fn(async()=>new Response('[]'));vi.stubGlobal('fetch',fetcher);
 const page=render(view(null));fireEvent.click(screen.getByRole('button',{name:'فایل‌ها',exact:true}));
 expect(screen.queryByText('پنل مشترک عرضه آزمایشی')).toBeNull();expect(fetcher.mock.calls.some(([url])=>String(url).includes('property-files')||String(url).includes('supply-referrals'))).toBe(false);
 page.rerender(view([]));expect(screen.queryByText('پنل مشترک عرضه آزمایشی')).toBeNull();
});

it('moves supply responsibility history out of overview into its own tab with the standard content width',()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 const navigate=vi.fn();
 const detail={...property,supply_responsibilities:[{listing_id:7,deal_type_name:'فروش آزمایشی',assigned_to_name:'مسئول آزمایشی',sales_range_name:'رنج آزمایشی',state_label:'ارجاع‌شده',history:[]}]};
 const page=render(<PermissionProvider permissions={['property.view','listing.view']}><PropertyDetail property={detail} role="range_manager" csrfToken="" navigate={navigate}/></PermissionProvider>);
 expect(screen.queryByRole('region',{name:'مسئولیت و سابقهٔ ارجاع عرضه‌ها'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مسئولیت عرضه‌ها',exact:true}));
 const section=screen.getByRole('region',{name:'مسئولیت عرضه‌ها'});
 expect(section.classList.contains('w-full')).toBe(true);
 expect(screen.getByRole('heading',{name:'مسئولیت و سابقهٔ ارجاع عرضه‌ها'}).classList.contains('text-sm')).toBe(true);
 expect(screen.getByText(/مسئول فعلی: مسئول آزمایشی/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'مشاهده و ارجاع عرضه'}));expect(navigate).toHaveBeenCalledWith('property-file-detail',7);
 page.rerender(<PermissionProvider permissions={[]}><PropertyDetail property={detail} role="range_manager" csrfToken="" navigate={navigate}/></PermissionProvider>);
 expect(screen.queryByRole('button',{name:'مسئولیت عرضه‌ها',exact:true})).toBeNull();
 expect(screen.queryByText(/مسئول فعلی: مسئول آزمایشی/)).toBeNull();
});
it('shows an honest empty state in the responsibility tab when the property has no supplies',()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 render(view(['property.view','listing.view']));
 fireEvent.click(screen.getByRole('button',{name:'مسئولیت عرضه‌ها',exact:true}));
 expect(screen.getByText('هنوز عرضه‌ای برای نمایش مسئولیت و سابقه وجود ندارد.')).toBeTruthy();
});

it('opens the supplies tab directly from a supply work URL',()=>{
 window.history.replaceState({},'', '/app/properties/9/?tab=supplies&listing=43');
 vi.stubGlobal('fetch',vi.fn(async()=>new Response('[]')));
 render(view(['property.view','case.view','listing.view']));
 expect(screen.getByRole('region',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
 window.history.replaceState({},'', '/');
});
