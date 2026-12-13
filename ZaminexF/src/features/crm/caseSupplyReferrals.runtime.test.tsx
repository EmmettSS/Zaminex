import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import React from 'react';
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {CaseSupplyReferralsPanel} from './components/CaseSupplyReferralsPanel';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const route={id:7,listing:8,listing_title:'فروش آپارتمان آزمایشی ۱۰۰ متری',assigned_to:11,deal_type_name:'فروش',assigned_to_name:'علی',sales_range_name:'رنج فروش',version:4,state_label:'ارجاع‌شده',can_choose_range:false,can_assign_agent:true,ranges:[],agents:[{id:11,name:'علی'},{id:12,name:'رضا'}]};
const available=[{id:2,name:'رهن و اجاره',ranges:[{id:3,name:'رنج اجاره',agents:[{id:20,name:'مریم'}]}]}];
function view(permissions=['listing.view','listing.create','property_file.assign']){return <PermissionProvider permissions={permissions} role="range_manager"><CaseSupplyReferralsPanel caseId={27} csrfToken="" onChanged={()=>undefined}/></PermissionProvider>;}
it('refers a new transaction from the same panel and auto-selects its sole range and agent',async()=>{
 const posts:unknown[]=[];
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{if(init?.method==='POST')posts.push(JSON.parse(init.body));return new Response(JSON.stringify({routes:[],available,message:''}));}));
 render(view());fireEvent.click(await screen.findByRole('button',{name:'افزودن نوع معامله عرضه'}));await screen.findByRole('heading',{name:'رهن و اجاره'});
 expect(screen.queryByText('ارجاع بر اساس محله')).toBeNull();
 expect(document.querySelector('select[aria-label="نوع معامله"]')).toBeNull();
 expect(screen.queryByLabelText('رنج مسئول عرضه')).toBeNull();
 expect((document.querySelector('select[aria-label="کارشناس رهن و اجاره"]') as HTMLSelectElement).value).toBe('20');
 fireEvent.click(screen.getByRole('button',{name:'ارجاع'}));
 await waitFor(()=>expect(posts).toEqual([{deal_type:2,sales_range:3,assigned_to:20}]));
 await screen.findByText('ارجاع رهن و اجاره ثبت شد.');
});
it('changes the responsible agent using the route version without creating another supply',async()=>{
 const posts:{url:string;body:unknown}[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url,init)=>{if(init?.method==='POST')posts.push({url:String(url),body:JSON.parse(init.body)});return new Response(JSON.stringify({routes:[route],available:[],message:''}));}));
 render(view());await waitFor(()=>expect(document.querySelector('select[aria-label="کارشناس فروش"]')).toBeTruthy());
 expect((document.querySelector('select[aria-label="کارشناس فروش"]') as HTMLSelectElement).value).toBe('11');
 expect(screen.queryByText('کارشناس مسئول: علی')).toBeNull();
 fireEvent.change(document.querySelector('select[aria-label="کارشناس فروش"]')!,{target:{value:'12'}});
 fireEvent.click(screen.getByRole('button',{name:'ویرایش'}));
 await waitFor(()=>expect(posts).toEqual([{url:'/crm/api/property-files/8/referral/',body:{version:4,subject_type:'listing',assigned_to:12}}]));
});
it('hides mutation controls without assignment permission even if a stale payload contains them',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[route],available,message:''}))));
 render(view(['listing.view']));await screen.findByText('کارشناس مسئول: علی');
 expect(screen.queryByRole('button',{name:'ویرایش'})).toBeNull();
 expect(screen.queryByLabelText('نوع معامله')).toBeNull();
});
it('shows fetch errors with retry and does not claim no referrals',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({detail:'خطای آزمایشی ارجاع'}),{status:500})));
 render(view());await screen.findAllByText('خطای آزمایشی ارجاع');
 expect(screen.queryByText('ارجاع قابل مشاهده‌ای برای این ملک ندارید.')).toBeNull();
 expect(screen.getByRole('button',{name:'تلاش دوباره'})).toBeTruthy();
});
it('keeps choices on a stale version conflict so the user can refresh explicitly',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>init?.method==='POST'?new Response(JSON.stringify({detail:'ارجاع تغییر کرده است.'}),{status:409}):new Response(JSON.stringify({routes:[route],available:[],message:''}))));
 render(view());await waitFor(()=>expect(document.querySelector('select[aria-label="کارشناس فروش"]')).toBeTruthy());
 expect((document.querySelector('select[aria-label="کارشناس فروش"]') as HTMLSelectElement).value).toBe('11');
 expect(screen.queryByText('کارشناس مسئول: علی')).toBeNull();
 fireEvent.change(document.querySelector('select[aria-label="کارشناس فروش"]')!,{target:{value:'12'}});
 fireEvent.click(screen.getByRole('button',{name:'ویرایش'}));
 await screen.findByText('ارجاع تغییر کرده است.');
 expect((document.querySelector('select[aria-label="کارشناس فروش"]')! as HTMLSelectElement).value).toBe('12');
});

it('shows separate transaction cards and creates a draft without assigning it to the manager',async()=>{
 const posts:unknown[]=[];
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{if(init?.method==='POST')posts.push(JSON.parse(init.body));return new Response(JSON.stringify({routes:[route],available,message:''}));}));
 render(view());await screen.findByRole('heading',{name:'فروش'});
 expect(screen.queryByRole('heading',{name:'رهن و اجاره'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'افزودن نوع معامله عرضه'}));
 expect(screen.getByRole('dialog',{name:'افزودن نوع معامله عرضه'})).toBeTruthy();
 expect(screen.getByRole('heading',{name:'رهن و اجاره'})).toBeTruthy();
 expect(document.querySelector('select[aria-label="نوع معامله"]')).toBeNull();
 expect(document.querySelector('select[aria-label="کارشناس فروش"]')).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ارجاع رهن و اجاره به مدیر رنج'}));
 await waitFor(()=>expect(posts).toEqual([{deal_type:2,sales_range:3}]));
});
it('opens the existing supply without assigning it to the current user',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[route],available:[],message:''}))));
 const navigate=vi.fn();
 render(<PermissionProvider permissions={['listing.view','listing.edit']} role="range_manager"><CaseSupplyReferralsPanel caseId={27} csrfToken="" onChanged={()=>undefined} navigate={navigate}/></PermissionProvider>);
 await screen.findByText('کارشناس مسئول: علی');
 fireEvent.click(screen.getByRole('link',{name:'مشاهده فایل'}));
 expect(navigate).toHaveBeenCalledWith('property-file-detail',8);
});

it.each(['consultant','range_manager','internal_manager','general_manager'] as const)('shows a view link opposite the transaction title for %s without assignment permission',async(role)=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[route],available:[],message:''}))));
 render(<PermissionProvider permissions={['listing.view']} role={role}><CaseSupplyReferralsPanel caseId={27} csrfToken="" onChanged={()=>undefined}/></PermissionProvider>);
 const title=await screen.findByRole('heading',{name:'فروش'});
 const link=screen.getByRole('link',{name:'مشاهده فایل'});
 expect(link.getAttribute('href')).toBe('/app/property-files/8/');
 expect(link.parentElement?.parentElement).toBe(title.parentElement?.parentElement);
 expect(title.parentElement?.textContent).toContain('فروش آپارتمان آزمایشی ۱۰۰ متری');
 expect(screen.queryByRole('button',{name:'تغییر کارشناس فروش'})).toBeNull();
});

it.each(['consultant','range_manager','internal_manager','general_manager'] as const)('opens and saves supply prices in a separate modal for %s',async(role)=>{
 const requests:{url:string;body:Record<string,unknown>}[]=[];
 const detail={id:8,version:3,status:'DRAFT',can_edit_supply:true,can_change_supply_status:false,terms:{sale_price:1000},termsSchema:{fields:[{key:'sale_price',label:'قیمت فروش',type:'integer',unit:'تومان',required:true}]}};
 vi.stubGlobal('fetch',vi.fn(async(url,init)=>{
  if(init?.method==='PATCH'){requests.push({url:String(url),body:JSON.parse(init.body)});return new Response(JSON.stringify({...detail,version:4}));}
  return new Response(JSON.stringify(String(url).includes('/crm/api/listings/8/')?detail:{routes:[{...route,can_edit_supply:true}],available:[],message:''}));
 }));
 render(<PermissionProvider permissions={['listing.view','listing.edit']} role={role}><CaseSupplyReferralsPanel caseId={27} csrfToken="" onChanged={()=>undefined}/></PermissionProvider>);
 expect(await screen.findByText('فروش آپارتمان آزمایشی ۱۰۰ متری')).toBeTruthy();
 const start=await screen.findByRole('button',{name:'ثبت فروش'});
 expect(start.parentElement).toBe(screen.getByRole('link',{name:'مشاهده فایل'}).parentElement);
 expect(requests).toEqual([]);
 fireEvent.click(start);
 expect(screen.getByRole('dialog',{name:'ثبت فروش'})).toBeTruthy();
 const price=await screen.findByLabelText('قیمت فروش (تومان)');
 expect(price.closest('form')?.querySelector('.grid')?.classList.contains('sm:grid-cols-2')).toBe(false);
 fireEvent.change(price,{target:{value:'2500000'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت اطلاعات عرضه'}));
 await waitFor(()=>expect(requests).toEqual([{url:'/crm/api/listings/8/',body:{version:3,terms:{sale_price:2500000},description:'',status:'DRAFT'}}]));
 await screen.findByText('اطلاعات عرضه ثبت شد.');
 expect(screen.queryByRole('dialog',{name:'ثبت فروش'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ثبت و انتشار عرضه'})).toBeNull();
});
it('does not fetch or open a supply editor without its effective edit capability',async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({routes:[{...route,can_edit_supply:false}],available:[],message:''})));
 vi.stubGlobal('fetch',fetcher);
 render(view(['listing.view','listing.edit']));await screen.findByRole('heading',{name:'فروش'});
 expect(screen.queryByRole('button',{name:'ثبت فروش'})).toBeNull();
 expect(fetcher.mock.calls.every(call=>!String(call[0]).includes('/crm/api/listings/8/'))).toBe(true);
});

it('keeps entered terms on a version conflict and does not change publication implicitly',async()=>{
 const detail={id:8,version:3,status:'ACTIVE',can_edit_supply:true,terms:{deposit:1000},termsSchema:{fields:[{key:'deposit',label:'رهن آزمایشی',type:'integer',unit:'تومان',required:true}]}};
 vi.stubGlobal('fetch',vi.fn(async(url,init)=>init?.method==='PATCH'?new Response(JSON.stringify({detail:'نسخه عرضه تغییر کرده؛ دوباره بررسی کنید.'}),{status:409}):new Response(JSON.stringify(String(url).includes('/crm/api/listings/8/')?detail:{routes:[{...route,can_edit_supply:true}],available:[],message:''}))));
 render(view(['listing.view','listing.edit']));fireEvent.click(await screen.findByRole('button',{name:'ثبت فروش'}));
 fireEvent.change(await screen.findByLabelText('رهن آزمایشی (تومان)'),{target:{value:'500000'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت اطلاعات عرضه'}));
 await screen.findByText('نسخه عرضه تغییر کرده؛ دوباره بررسی کنید.');
 expect((screen.getByLabelText('رهن آزمایشی (تومان)') as HTMLInputElement).value.replace(/[^0-9]/g,'')).toBe('500000');
});
it('offers explicit publication only with both the grant and server capability',async()=>{
 const posts:unknown[]=[];
 const detail={id:8,version:3,status:'DRAFT',can_edit_supply:true,can_change_supply_status:true,terms:{},termsSchema:{fields:[]}};
 vi.stubGlobal('fetch',vi.fn(async(url,init)=>{if(init?.method==='PATCH'){posts.push(JSON.parse(init.body));return new Response(JSON.stringify(detail));}return new Response(JSON.stringify(String(url).includes('/crm/api/listings/8/')?detail:{routes:[{...route,can_edit_supply:true}],available:[],message:''}));}));
 render(view(['listing.view','listing.edit','listing.status']));fireEvent.click(await screen.findByRole('button',{name:'ثبت فروش'}));
 await screen.findByRole('button',{name:'ثبت و انتشار عرضه'});
 expect((document.querySelector('select[aria-label="وضعیت فایل عرضه"]') as HTMLSelectElement).value).toBe('ACTIVE');
 fireEvent.click(screen.getByRole('button',{name:'ثبت و انتشار عرضه'}));
 await waitFor(()=>expect(posts).toEqual([{version:3,terms:{},description:'',status:'ACTIVE'}]));
});

it.each([[true,true],[true,false],[false,true]])('edits supply status only with grant=%s and capability=%s',async(grant,capability)=>{
 const posts:Record<string,unknown>[]=[];
 const detail={id:8,version:3,status:'ACTIVE',can_edit_supply:true,can_change_supply_status:capability,terms:{},termsSchema:{fields:[]}};
 vi.stubGlobal('fetch',vi.fn(async(url,init)=>{if(init?.method==='PATCH'){posts.push(JSON.parse(init.body));return new Response(JSON.stringify(detail));}return new Response(JSON.stringify(String(url).includes('/crm/api/listings/8/')?detail:{routes:[{...route,can_edit_supply:true}],available:[],message:''}));}));
 render(view(['listing.view','listing.edit',...(grant?['listing.status']:[])]));
 fireEvent.click(await screen.findByRole('button',{name:'ثبت فروش'}));
 await screen.findByRole('button',{name:'ثبت اطلاعات عرضه'});
 const select=document.querySelector('select[aria-label="وضعیت فایل عرضه"]') as HTMLSelectElement|null;
 if(grant&&capability){
  expect(select?.value).toBe('ACTIVE');
  expect(Array.from(select!.options).map(option=>option.value)).toEqual(['DRAFT','ACTIVE','PAUSED']);
  fireEvent.change(select!,{target:{value:'PAUSED'}});
 }else expect(select).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'ثبت اطلاعات عرضه'}));
 await waitFor(()=>expect(posts[0]?.status).toBe(grant&&capability?'PAUSED':'ACTIVE'));
});

it('shows property image and transfers via a modal listing only other ranges and their agents',async()=>{
 const posts:Record<string,unknown>[]=[];let moved=false;
 const current={...route,sales_range:3,can_choose_range:true,ranges:[{id:3,name:'فروش معلم'},{id:4,name:'معلم اجاره و فروش'}],transfer_ranges:[{id:4,name:'معلم اجاره و فروش',agents:[{id:21,name:'کارشناس جدید'}]},{id:5,name:'رنج سوم آزمایشی',agents:[]}]};
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{if(init?.method==='POST'){posts.push(JSON.parse(init.body));moved=true;}return new Response(JSON.stringify({property:{id:9,title:'ملک آزمایشی معلم',image_url:'/media/properties/images/test.jpg'},routes:[moved?{...current,sales_range:4,sales_range_name:'معلم اجاره و فروش',assigned_to:21,assigned_to_name:'کارشناس جدید',agents:[{id:21,name:'کارشناس جدید'}],transfer_ranges:[]}:current],available:[],message:''}));}));
 render(view());
 expect((await screen.findByAltText('تصویر ملک آزمایشی معلم')).getAttribute('src')).toBe('/media/properties/images/test.jpg');
 expect(document.querySelector('select[aria-label="رنج جدید"]')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'تغییر رنج'}));
 expect(screen.getByRole('dialog',{name:'تغییر رنج فروش'})).toBeTruthy();
 const ranges=document.querySelector('select[aria-label="رنج جدید"]') as HTMLSelectElement;
 expect(Array.from(ranges.options).map(option=>option.value)).toEqual(['','4','5']);
 expect(document.querySelector('select[aria-label="کارشناس رنج جدید"]')).toBeNull();
 fireEvent.change(ranges,{target:{value:'4'}});
 const agents=document.querySelector('select[aria-label="کارشناس رنج جدید"]') as HTMLSelectElement;
 expect(Array.from(agents.options).map(option=>option.value)).toEqual(['','21']);
 expect(posts).toEqual([]);
 fireEvent.change(agents,{target:{value:'21'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت تغییر رنج'}));
 await waitFor(()=>expect(posts).toEqual([{version:4,subject_type:'listing',sales_range:4,assigned_to:21}]));
 await screen.findByText('معلم اجاره و فروش');
 expect(screen.queryByRole('dialog',{name:'تغییر رنج فروش'})).toBeNull();
 fireEvent.error(screen.getByAltText('تصویر ملک آزمایشی معلم'));
 expect(screen.getByText('بدون تصویر')).toBeTruthy();
});
it('creates a missing transaction for the selected range manager without selecting an agent',async()=>{
 const posts:Record<string,unknown>[]=[];
 const ranges=[{id:3,name:'فقط اجاره',agents:[{id:20,name:'مریم'}]},{id:4,name:'فروش و اجاره',agents:[{id:30,name:'رضا'}]}];
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{if(init?.method==='POST')posts.push(JSON.parse(init.body));return new Response(JSON.stringify({routes:[],available:[{id:2,name:'رهن و اجاره',ranges}],message:''}));}));
 render(view());fireEvent.click(await screen.findByRole('button',{name:'افزودن نوع معامله عرضه'}));await screen.findByRole('heading',{name:'رهن و اجاره'});
 expect(document.querySelector('select[aria-label="کارشناس رهن و اجاره"]')).toBeNull();
 fireEvent.change(document.querySelector('select[aria-label="رنج رهن و اجاره"]')!,{target:{value:'4'}});
 const agents=document.querySelector('select[aria-label="کارشناس رهن و اجاره"]') as HTMLSelectElement;
 expect(Array.from(agents.options).map(option=>option.value)).toEqual(['','30']);
 fireEvent.click(screen.getByRole('button',{name:'ارجاع رهن و اجاره به مدیر رنج'}));
 await waitFor(()=>expect(posts).toEqual([{deal_type:2,sales_range:4}]));
});

vi.mock('../properties/pages/PropertyDetail',()=>({PropertyDetail:({property}:{property:{title:string}})=><p>جزئیات آزمایشی: {property.title}</p>}));
it('opens property details on demand and restores focus after closing the nested modal',async()=>{
 const fetcher=vi.fn(async(url)=>new Response(JSON.stringify(String(url).includes('/properties/api/properties/9/')?{id:9,title:'ملک آزمایشی جزئیات'}:{property:{id:9,title:'ملک آزمایشی جزئیات',image_url:null,can_view_property:true},routes:[],available:[],message:''})));
 vi.stubGlobal('fetch',fetcher);render(view(['listing.view','property.view']));
 const button=await screen.findByRole('button',{name:'جزئیات ملک'});
 expect(fetcher.mock.calls.some(call=>String(call[0]).includes('/properties/api/properties/9/'))).toBe(false);
 button.focus();fireEvent.click(button);expect(screen.getByRole('dialog',{name:'جزئیات ملک'})).toBeTruthy();
 await screen.findByText('جزئیات آزمایشی: ملک آزمایشی جزئیات');
 fireEvent.keyDown(document,{key:'Escape'});
 expect(screen.queryByRole('dialog',{name:'جزئیات ملک'})).toBeNull();expect(document.activeElement).toBe(button);
});
it.each([[false,true],[true,false]])('does not request property details without grant=%s and scope=%s',async(grant,scope)=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({property:{id:9,title:'ملک آزمایشی',image_url:null,can_view_property:scope},routes:[],available:[],message:''})));
 vi.stubGlobal('fetch',fetcher);render(view(['listing.view',...(grant?['property.view']:[])]));await screen.findByText('ملک آزمایشی');
 expect(screen.queryByRole('button',{name:'جزئیات ملک'})).toBeNull();expect(fetcher.mock.calls.some(call=>String(call[0]).includes('/properties/api/properties/'))).toBe(false);
});
it('pauses an active supply with its listing version and separate status grant',async()=>{
 const posts:{url:string;body:unknown}[]=[];let paused=false;
 vi.stubGlobal('fetch',vi.fn(async(url,init)=>{if(init?.method==='POST'){posts.push({url:String(url),body:JSON.parse(init.body)});paused=true;}return new Response(JSON.stringify({routes:[{...route,listing_status:paused?'PAUSED':'ACTIVE',listing_version:9,can_pause_supply:!paused}],available:[],message:''}));}));
 render(view(['listing.view','listing.status']));fireEvent.click(await screen.findByRole('button',{name:'توقف عرضه'}));
 await waitFor(()=>expect(posts).toEqual([{url:'/crm/api/property-files/8/pause-supply/',body:{version:9}}]));
 await screen.findByText('عرضه متوقف است');expect(screen.queryByRole('button',{name:'توقف عرضه'})).toBeNull();
});
it('keeps the transfer modal open and shows errors without losing the selected range',async()=>{
 const data={routes:[{...route,sales_range:3,can_choose_range:true,transfer_ranges:[{id:4,name:'رنج جدید آزمایشی',agents:[]},{id:5,name:'رنج سوم آزمایشی',agents:[]}]}],available:[],message:''};
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>init?.method==='POST'?new Response(JSON.stringify({detail:'نسخه ارجاع تغییر کرده است.'}),{status:409}):new Response(JSON.stringify(data))));
 render(view());fireEvent.click(await screen.findByRole('button',{name:'تغییر رنج'}));
 fireEvent.change(document.querySelector('select[aria-label="رنج جدید"]')!,{target:{value:'4'}});fireEvent.click(screen.getByRole('button',{name:'ثبت تغییر رنج'}));
 await waitFor(()=>expect(screen.getAllByText('نسخه ارجاع تغییر کرده است.').length).toBeGreaterThan(0));
 expect(screen.getByRole('dialog',{name:'تغییر رنج فروش'})).toBeTruthy();expect((document.querySelector('select[aria-label="رنج جدید"]') as HTMLSelectElement).value).toBe('4');
});

it('does not reinsert a historical internal manager excluded from the server candidate list',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[{...route,assigned_to:99,assigned_to_name:'مدیر داخلی آزمایشی'}],available:[],message:''}))));
 render(view());await screen.findByRole('heading',{name:'فروش'});
 const select=document.querySelector('select[aria-label="کارشناس فروش"]') as HTMLSelectElement;
 expect(select.value).toBe('');expect(Array.from(select.options).some(option=>option.value==='99')).toBe(false);
 expect(screen.queryByText('مدیر داخلی آزمایشی')).toBeNull();
});

it('hides the duplicate property summary when embedded inside that property',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({property:{id:9,title:'ملک آزمایشی تکراری',image_url:null,can_view_property:true},routes:[route],available:[],message:''}))));
 render(<PermissionProvider permissions={['case.view','listing.view','property.view']}><CaseSupplyReferralsPanel caseId={27} title="مدیریت فایل‌های عرضه" hidePropertySummary csrfToken="" onChanged={()=>undefined}/></PermissionProvider>);
 await screen.findByRole('heading',{name:'فروش'});
 expect(screen.getByRole('heading',{name:'مدیریت فایل‌های عرضه'})).toBeTruthy();
 expect(screen.queryByText('ملک آزمایشی تکراری')).toBeNull();
 expect(screen.queryByRole('button',{name:'جزئیات ملک'})).toBeNull();
 expect(screen.queryByRole('dialog')).toBeNull();
});


it.each([false,true])('labels the supply action according to saved data: %s',async(hasData)=>{
 vi.stubGlobal('fetch',vi.fn(async(url)=>new Response(JSON.stringify(String(url).includes('/crm/api/listings/8/')?{id:8,version:3,status:'DRAFT',can_edit_supply:true,terms:{},termsSchema:{fields:[]}}:{routes:[{...route,can_edit_supply:true,has_supply_data:hasData}],available:[],message:''}))));
 render(view(['listing.view','listing.edit']));
 const label=`${hasData?'ویرایش':'ثبت'} فروش`;
 fireEvent.click(await screen.findByRole('button',{name:label}));
 expect(screen.getByRole('dialog',{name:label})).toBeTruthy();
});
it('never creates supplies merely because the completion panel mounted',async()=>{
 const posts:unknown[]=[];
 vi.stubGlobal('fetch',vi.fn(async(_url,init)=>{
  if(init?.method==='POST'){posts.push(JSON.parse(init.body));return new Response(JSON.stringify({id:7,can_edit_supply:false}));}
  return new Response(JSON.stringify({completion_range_id:3,routes:[],available:[{...available[0],self_service:true}],message:''}));
 }));
 render(<PermissionProvider permissions={['case.view','case.appraise','property.view','listing.view','listing.create','listing.edit']} role="consultant"><CaseSupplyReferralsPanel caseId={27} csrfToken="" onChanged={()=>undefined}/></PermissionProvider>);
 await screen.findByRole('button',{name:'افزودن نوع معامله عرضه'});
 expect(posts).toEqual([]);
 expect(screen.queryByRole('dialog',{name:'افزودن نوع معامله عرضه'})).toBeNull();
});
it('does not automatically create a supply in a different range',async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({routes:[],available:[{...available[0],self_service:true}],message:''})));
 vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider permissions={['case.view','case.appraise','property.view','listing.view','listing.create','listing.edit']} role="consultant"><CaseSupplyReferralsPanel caseId={27} completionRangeId={99} csrfToken="" onChanged={()=>undefined}/></PermissionProvider>);
 await screen.findByRole('button',{name:'افزودن نوع معامله عرضه'});
 expect(fetcher.mock.calls.every(call=>(call as unknown[]).length<2||(call as unknown as [unknown,RequestInit])[1]?.method!=='POST')).toBe(true);
});
it('automatically opens the prepared completion supply in a separate price dialog',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url)=>new Response(JSON.stringify(String(url).includes('/crm/api/listings/8/')?{id:8,version:3,status:'DRAFT',can_edit_supply:true,terms:{},termsSchema:{fields:[]}}:{completion_range_id:3,routes:[{...route,sales_range:3,can_edit_supply:true,has_supply_data:false}],available:[],message:''}))));
 render(view(['case.view','listing.view','listing.edit']));
 const dialog=await screen.findByRole('dialog',{name:'ثبت فروش'});
 expect(dialog).toBeTruthy();
 fireEvent.mouseDown(dialog.parentElement!);
 expect(screen.getByRole('dialog',{name:'ثبت فروش'})).toBeTruthy();
 expect(screen.queryByRole('dialog',{name:'افزودن نوع معامله عرضه'})).toBeNull();
});

it('shows the supply range next to its caption as a compact badge',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify({routes:[{...route,sales_range_name:'رهن و اجاره'}],available:[],message:''}))));
 render(view(['listing.view']));
 const badge=await screen.findByText('رهن و اجاره',{selector:'span'});
 expect(badge.className).toContain('text-xs');
 expect(badge.className).toContain('bg-purple-');
 expect(badge.parentElement?.textContent).toContain('رنج');
});
