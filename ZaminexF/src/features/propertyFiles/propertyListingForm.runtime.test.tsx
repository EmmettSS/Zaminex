import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, screen, waitFor} from '@testing-library/react';
import {PropertyListingForm} from './components/PropertyListingForm';
const catalog = [{id:3,name:'sale',display_name:'فروش',is_active:true,published_version:{id:7,version_number:1,terms_schema:{fields:[{key:'sale_price',label:'ثمن معامله',type:'integer',required:true}]}}}];
beforeEach(()=>{Element.prototype.scrollIntoView=vi.fn(); vi.stubGlobal('fetch',vi.fn(async (input,init)=>new Response(JSON.stringify(String(input).includes('registration-options')?{restricted:false,ranges:[]}:String(input).includes('marketing-channels')?[{id:1,kind:'publish',code:'WEBSITE',label:'وب‌سایت',is_active:true,retired:false},{id:2,kind:'publish',code:'CH_CUSTOM',label:'کانال سفارشی آزمایشی',is_active:true,retired:false}]:String(input).includes('deal-types')?catalog:String(init?.method||'GET')==='POST'?{id:8,status:'DRAFT'}:[]),{headers:{'Content-Type':'application/json'}})));});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('loads property-centred data without mounting or fetching a supply case',async()=>{
 render(<PropertyListingForm propertyId={88} csrfToken=""/>);
 await screen.findByRole('combobox',{name:'نوع معامله (نسخهٔ منتشرشده)'});
 const urls=vi.mocked(fetch).mock.calls.map(call=>String(call[0]));
 expect(urls.some(url=>url.includes('/crm/api/properties/88/listings/'))).toBe(true);
 expect(urls.some(url=>url.includes('property-cases'))).toBe(false);
 expect(screen.queryByText(/مرحلهٔ/)).toBeNull();
});
it('defaults to a draft and preserves values when saving fails',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>new Response(JSON.stringify(String(input).includes('registration-options')?{restricted:false,ranges:[]}:String(input).includes('marketing-channels')?[{id:1,kind:'publish',code:'WEBSITE',label:'وب‌سایت',is_active:true,retired:false},{id:2,kind:'publish',code:'CH_CUSTOM',label:'کانال سفارشی آزمایشی',is_active:true,retired:false}]:String(input).includes('deal-types')?catalog:String(init?.method||'GET')==='POST'?{detail:'خطای ذخیرهٔ آزمایشی'}:[]),{status:String(init?.method||'GET')==='POST'?400:200,headers:{'Content-Type':'application/json'}})));
 render(<PropertyListingForm propertyId={88} csrfToken=""/>);
 const combo=await screen.findByRole('combobox',{name:'نوع معامله (نسخهٔ منتشرشده)'});
 fireEvent.keyDown(combo,{key:'Enter'}); const option=await screen.findByRole('option',{name:'فروش',exact:true}); fireEvent.pointerUp(option,{pointerType:'touch'});fireEvent.click(option);
 const money=await screen.findByLabelText(/ثمن معامله/);fireEvent.change(money,{target:{value:'100000'}});
 fireEvent.change(screen.getByLabelText('توضیحات عمومی فایل عرضه'),{target:{value:'ورودی آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره پیش‌نویس'}));
 await screen.findByText('خطای ذخیرهٔ آزمایشی');
 expect((screen.getByLabelText('توضیحات عمومی فایل عرضه') as HTMLTextAreaElement).value).toBe('ورودی آزمایشی');
 await waitFor(()=>expect(vi.mocked(fetch).mock.calls.some(call=>String(call[1]?.method)==='POST'&&JSON.parse(String(call[1]?.body)).status==='DRAFT')).toBe(true));
});
it('keeps unsaved terms until navigation discard is explicitly confirmed',async()=>{
 const {requestAppNavigation}=await import('../../shared/lib/appNavigationGuard');
 render(<PropertyListingForm propertyId={88} csrfToken=""/>);
 await screen.findByRole('combobox',{name:'نوع معامله (نسخهٔ منتشرشده)'});
 fireEvent.change(screen.getByLabelText('توضیحات عمومی فایل عرضه'),{target:{value:'ذخیره نشده'}});
 const proceed=vi.fn();
 expect(requestAppNavigation(proceed)).toBe(false);
 fireEvent.click(await screen.findByRole('button',{name:'ادامه ویرایش'}));
 expect(proceed).not.toHaveBeenCalled();
 expect((screen.getByLabelText('توضیحات عمومی فایل عرضه') as HTMLTextAreaElement).value).toBe('ذخیره نشده');
 expect(requestAppNavigation(proceed)).toBe(false);
 fireEvent.click(await screen.findByRole('button',{name:'کنارگذاشتن و خروج'}));
 expect(proceed).toHaveBeenCalledTimes(1);
});

it('submits a custom publication channel from the shared catalog',async()=>{
 const onSubmit=vi.fn(async()=>{});
 render(<PropertyListingForm propertyId={88} csrfToken="" onSubmit={onSubmit}/>);
 const combo=await screen.findByRole('combobox',{name:'نوع معامله (نسخهٔ منتشرشده)'});
 fireEvent.keyDown(combo,{key:'Enter'});fireEvent.click(await screen.findByRole('option',{name:'فروش',exact:true}));
 fireEvent.change(await screen.findByLabelText(/ثمن معامله/),{target:{value:'100000'}});
 fireEvent.keyDown(screen.getByRole('combobox',{name:'کانال انتشار'}),{key:'Enter'});
 fireEvent.click(await screen.findByRole('option',{name:'کانال سفارشی آزمایشی'}));
 fireEvent.click(screen.getByRole('button',{name:'ذخیره پیش‌نویس'}));
 await waitFor(()=>expect(onSubmit).toHaveBeenCalled());
 expect(onSubmit.mock.calls[0][0].publish_channel).toBe('CH_CUSTOM');
});

it('offers a deal only when one own active range covers both its type and the property district',async()=>{
 const types=[...catalog,{...catalog[0],id:4,display_name:'اجاره'}];
 vi.stubGlobal('fetch',vi.fn(async input=>{
  const url=String(input);
  const body=url.includes('registration-options')?{restricted:true,ranges:[{id:1,name:'یک',deal_type_ids:[3],district_ids:[10]},{id:2,name:'دو',deal_type_ids:[4],district_ids:[20]}]}:url.includes('marketing-channels')?[{id:1,kind:'publish',code:'WEBSITE',label:'وب‌سایت',is_active:true}]:url.includes('deal-types')?types:[];
  return new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
 }));
 render(<PropertyListingForm propertyId={88} propertyDistrictId={10} csrfToken=""/>);
 const combo=await screen.findByRole('combobox',{name:'نوع معامله (نسخهٔ منتشرشده)'});
 fireEvent.keyDown(combo,{key:'Enter'});
 expect(await screen.findByRole('option',{name:'فروش',exact:true})).toBeTruthy();
 expect(screen.queryByRole('option',{name:'اجاره',exact:true})).toBeNull();
});

it('keeps the supply form closed when coverage fails to load',async()=>{
 const original=fetch;
 vi.stubGlobal('fetch',vi.fn(async (input,init)=>String(input).includes('registration-options')?new Response(JSON.stringify({detail:'دسترسی قابل دریافت نیست'}),{status:403,headers:{'Content-Type':'application/json'}}):original(input,init)));
 render(<PropertyListingForm propertyId={88} propertyDistrictId={10} csrfToken=""/>);
 await screen.findAllByText('دسترسی قابل دریافت نیست');
 expect(screen.queryByRole('combobox',{name:'نوع معامله (نسخهٔ منتشرشده)'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیره پیش‌نویس'})).toBeNull();
});

it('does not infer a district for a restricted consultant when the property location is missing',async()=>{
 const original=fetch;
 vi.stubGlobal('fetch',vi.fn(async (input,init)=>String(input).includes('registration-options')?new Response(JSON.stringify({restricted:true,ranges:[{id:1,name:'یک',deal_type_ids:[3],district_ids:[10]}]}),{headers:{'Content-Type':'application/json'}}):original(input,init)));
 render(<PropertyListingForm propertyId={88} csrfToken=""/>);
 await screen.findByText('برای محله این ملک، نوع معامله‌ای در پوشش رنج فعال شما وجود ندارد.');
 expect(screen.queryByRole('button',{name:'ذخیره پیش‌نویس'})).toBeNull();
});

it('never demotes an existing active supply when preparing an assignment draft',async()=>{
 const original=fetch;const submit=vi.fn();const open=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(input,init)=>String(input).includes('/properties/88/listings/') && String(init?.method||'GET')==='GET' ? new Response(JSON.stringify([{id:19,dealType:3,dealTypeVersion:7,status:'ACTIVE',terms:{sale_price:500},version:2}])):original(input,init)));
 render(<PropertyListingForm propertyId={88} prepareDraft allowedDealTypeIds={[3]} onSubmit={submit} onOpenExisting={open}/>);
 const combo=await screen.findByRole('combobox',{name:'نوع معامله (نسخهٔ منتشرشده)'});
 fireEvent.keyDown(combo,{key:'Enter'});fireEvent.click(await screen.findByRole('option',{name:'فروش',exact:true}));
 fireEvent.click(await screen.findByRole('button',{name:'مدیریت ارجاع عرضهٔ موجود'}));
 expect(open).toHaveBeenCalledWith(19);expect(submit).not.toHaveBeenCalled();
 expect((screen.getByRole('button',{name:'ایجاد پیش‌نویس برای ارجاع'}) as HTMLButtonElement).disabled).toBe(true);
});

it('allows an empty financial draft so the assigned consultant can complete it later',async()=>{
 const submit=vi.fn(async()=>{});
 render(<PropertyListingForm propertyId={88} prepareDraft allowedDealTypeIds={[3]} onSubmit={submit}/>);
 const combo=await screen.findByRole('combobox',{name:'نوع معامله (نسخهٔ منتشرشده)'});
 fireEvent.keyDown(combo,{key:'Enter'});fireEvent.click(await screen.findByRole('option',{name:'فروش',exact:true}));
 fireEvent.click(screen.getByRole('button',{name:'ایجاد پیش‌نویس برای ارجاع'}));
 await waitFor(()=>expect(submit).toHaveBeenCalled());expect(submit.mock.calls[0][0].status).toBe('DRAFT');
});
