import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, screen, waitFor, within} from '@testing-library/react';
import {ListingIntroductionButton} from './components/ListingIntroductionButton';
import {PropertyFilesPage} from './pages/PropertyFilesPage';
import {PropertyFileDetailPage} from './pages/PropertyFileDetailPage';
import type {PropertyFile} from '../../shared/lib/types';
import {PropertyFileExplorer} from './components/PropertyFileExplorer';
import {PropertyFileDetailModal} from './components/PropertyFileDetailModal';
import {PermissionProvider} from '../../shared/lib/permissions';
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const inquiry=(id:number,extra={})=>({id,code:`IN-${id}`,contact_name:`مشتری آزمایشی ${id}`,status:'ACTIVE',can_create_introduction:true,preferences:[],...extra});
const match=(extra={})=>({property_file_id:91,title:'عرضه آزمایشی',area:100,deal_type_name:'فروش',match_percent:100,matched:true,blockers:[],snapshot:{sale_price:'2000000000'},already_introduced:false,...extra});
function setup(rows=[inquiry(1),inquiry(2)],override?:(url:string,init?:RequestInit)=>Response|Promise<Response>|undefined){
 const fetcher=vi.fn(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=String(input);const custom=await override?.(url,init);if(custom)return custom;
  if(url.includes('/available-listings/'))return json({results:[match()],count:1});
  if(url.endsWith('/introduce/'))return json({id:81},201);
  return json({results:rows,count:rows.length});
 });vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider permissions={['inquiry.view','introduction.manage']}><ListingIntroductionButton propertyFileId={91} title="عرضه آزمایشی"/></PermissionProvider>);
 fireEvent.click(screen.getByRole('button',{name:'معرفی به متقاضی'}));return fetcher;
}
async function choose(id:number){fireEvent.click(await screen.findByRole('checkbox',{name:`انتخاب IN-${id} برای مشتری آزمایشی ${id}`}));}
function confirm(){fireEvent.click(screen.getByRole('checkbox',{name:'شرایط و تفاوت‌های فایل را برای پرونده‌های انتخاب‌شده بررسی کردم.'}));}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('registers independent introductions for multiple selected open cases after explicit confirmation',async()=>{
 const fetcher=setup();await choose(1);await choose(2);
 expect(screen.getAllByText(/مبلغ کل ۲ میلیارد تومان/).length).toBeGreaterThan(0);
 const submit=screen.getByRole('button',{name:'ثبت معرفی برای ۲ پرونده'});expect((submit as HTMLButtonElement).disabled).toBe(true);
 confirm();fireEvent.click(submit);expect(await screen.findByText('معرفی برای ۲ پرونده ثبت شد.')).toBeTruthy();
 const writes=fetcher.mock.calls.filter(([,init])=>init?.method==='POST');expect(writes.map(([url])=>url)).toEqual(['/crm/api/inquiries/1/introduce/','/crm/api/inquiries/2/introduce/']);
 expect(writes.every(([,init])=>JSON.parse(String(init?.body)).listing_id===91 && Boolean((init?.headers as Record<string,string>)['Idempotency-Key']))).toBe(true);expect(screen.getAllByText('ثبت شد').length).toBe(2);
});
it('disables duplicates, closed cases and denied actions and shows differences',async()=>{
 setup([inquiry(1),inquiry(2,{can_create_introduction:false,action_blocked_reasons:{can_create_introduction:'مسئول پرونده نیستید'}}),inquiry(3,{status:'CLOSED'}),inquiry(4)],url=>url.includes('/1/available-listings/')?json({results:[match({already_introduced:true})]}):url.includes('/4/available-listings/')?json({results:[match({matched:false,match_percent:50,blockers:['خارج از بودجه']})]}):undefined);
 await screen.findByText('قبلاً معرفی شده');expect((screen.getByRole('checkbox',{name:/انتخاب IN-1 /}) as HTMLInputElement).disabled).toBe(true);expect((screen.getByRole('checkbox',{name:/انتخاب IN-2 /}) as HTMLInputElement).disabled).toBe(true);expect(screen.queryByText('IN-3')).toBeNull();
 expect(await screen.findByText('خارج از بودجه')).toBeTruthy();await choose(4);expect(screen.getAllByText(/۵۰/).length).toBeGreaterThan(0);
});
it('retains failed selections and retries only those cases after partial success',async()=>{
 let attempts=0;const fetcher=setup(undefined,(url,init)=>url.includes('/2/introduce/')&&init?.method==='POST'&&attempts++===0?json({detail:'پرونده تغییر کرده است'},409):undefined);
 await choose(1);await choose(2);confirm();fireEvent.click(screen.getByRole('button',{name:'ثبت معرفی برای ۲ پرونده'}));await screen.findByText('پرونده تغییر کرده است');expect(await screen.findByText('معرفی برای ۱ پرونده ثبت شد.')).toBeTruthy();
 confirm();fireEvent.click(screen.getByRole('button',{name:'ثبت معرفی برای ۱ پرونده'}));await waitFor(()=>expect(screen.getAllByText('ثبت شد').length).toBe(2));expect(fetcher.mock.calls.filter(([url,init])=>String(url).includes('/1/introduce/')&&init?.method==='POST').length).toBe(1);
});
it('guards double activation and closing while a mutation is pending',async()=>{
 let resolve!:(response:Response)=>void;const fetcher=setup([inquiry(1)],(url,init)=>url.endsWith('/introduce/')&&init?.method==='POST'?new Promise<Response>(r=>{resolve=r;}):undefined);
 await choose(1);confirm();const button=screen.getByRole('button',{name:'ثبت معرفی برای ۱ پرونده'});fireEvent.click(button);fireEvent.click(button);fireEvent.keyDown(document,{key:'Escape'});fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));expect(screen.getByRole('dialog')).toBeTruthy();
 await waitFor(()=>expect(resolve).toBeTypeOf('function'));resolve(json({id:82},201));await screen.findByText('معرفی برای ۱ پرونده ثبت شد.');expect(fetcher.mock.calls.filter(([,init])=>init?.method==='POST').length).toBe(1);fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));expect(screen.queryByRole('dialog')).toBeNull();
});
it('recovers list failure and explains empty results without allowing a write',async()=>{
 let fail=true;setup([],url=>url.includes('/inquiries/?')&&fail?json({detail:'فهرست در دسترس نیست'},503):undefined);await screen.findByText('فهرست در دسترس نیست');fail=false;fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));expect(await screen.findByText('پرونده باز قابل نمایشی پیدا نشد.')).toBeTruthy();expect((screen.getByRole('button',{name:'ثبت معرفی برای ۰ پرونده'}) as HTMLButtonElement).disabled).toBe(true);
});
it('does not expose the action without both permissions',()=>{
 render(<PermissionProvider permissions={['inquiry.view']}><ListingIntroductionButton propertyFileId={91} title="عرضه"/></PermissionProvider>);expect(screen.queryByRole('button',{name:'معرفی به متقاضی'})).toBeNull();
});
it('searches on the server and preserves selection across pages',async()=>{
 const fetcher=setup([inquiry(1)],url=>url.includes('page=2')?json({count:11,results:[inquiry(2)]}):url.includes('/inquiries/?')?json({count:11,results:[inquiry(1)]}):undefined);
 await choose(1);fireEvent.click(screen.getByRole('button',{name:'صفحه بعد'}));await choose(2);expect(screen.getByRole('button',{name:'ثبت معرفی برای ۲ پرونده'})).toBeTruthy();fireEvent.change(screen.getByRole('textbox',{name:'جست‌وجوی پرونده‌های باز'}),{target:{value:'آزمایشی'}});fireEvent.click(screen.getByRole('button',{name:'جست‌وجو'}));
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).includes('search=')&&new URL(String(url),'http://localhost').searchParams.get('search')==='آزمایشی')).toBe(true));expect(fetcher.mock.calls.filter(([url])=>String(url).includes('/inquiries/?')).every(([url])=>new URL(String(url),'http://localhost').searchParams.get('status')==='ACTIVE')).toBe(true);
});

vi.mock('../../shared/lib/useAttributeSchema',()=>({useBasicsCatalog:()=>({catalog:{dealTypes:[{id:1,name:'sale',displayName:'فروش'}],propertyTypes:[]}})}));
it('offers direct introduction on owned explorer files without changing the case-selection action',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(input)=>json(String(input).includes('/explore/?')?{count:1,results:[{id:91,title:'عرضه خودم',isMine:true,area:100}]}:{count:0,results:[]})));
 const permissions=['inquiry.view','introduction.manage'];
 const {rerender}=render(<PermissionProvider permissions={permissions}><PropertyFileExplorer navigate={vi.fn()}/></PermissionProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'معرفی به متقاضی'}));expect(await screen.findByRole('dialog',{name:'معرفی به متقاضی'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));
 const select=vi.fn();rerender(<PermissionProvider permissions={permissions}><PropertyFileExplorer navigate={vi.fn()} inquiryId={4} onSelectForInquiry={select}/></PermissionProvider>);
 expect(screen.queryByRole('button',{name:'معرفی به متقاضی'})).toBeNull();fireEvent.click(await screen.findByRole('button',{name:'معرفی به این متقاضی'}));expect(select).toHaveBeenCalledWith(91);
});
it('offers direct introduction in a file detail, with Escape closing only the inner dialog',async()=>{
 const close=vi.fn();vi.stubGlobal('fetch',vi.fn(async(input)=>json(String(input).includes('/explore/91/')?{id:91,title:'عرضه خودم',isMine:true,status:'ACTIVE',attributeDetails:[]}:{count:0,results:[]})));
 render(<PermissionProvider permissions={['inquiry.view','introduction.manage']}><PropertyFileDetailModal propertyFileId={91} navigate={vi.fn()} onClose={close}/></PermissionProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'معرفی به متقاضی'}));expect(screen.getAllByRole('dialog').length).toBe(2);fireEvent.keyDown(document,{key:'Escape'});expect(screen.getAllByRole('dialog').length).toBe(1);expect(close).not.toHaveBeenCalled();
});

it('fails closed when a case match cannot be checked and can retry it',async()=>{
 let fail=true;setup([inquiry(1)],url=>url.includes('/available-listings/')&&fail?json({detail:'بررسی فایل انجام نشد'},503):undefined);
 await screen.findByText('بررسی فایل انجام نشد');expect((screen.getByRole('checkbox',{name:/انتخاب IN-1 /}) as HTMLInputElement).disabled).toBe(true);
 fail=false;fireEvent.click(screen.getByRole('button',{name:'تلاش دوباره'}));await waitFor(()=>expect((screen.getByRole('checkbox',{name:/انتخاب IN-1 /}) as HTMLInputElement).disabled).toBe(false));
});
it('ignores an old page response after a search has completed',async()=>{
 let resolve!:(response:Response)=>void;setup([],url=>url.includes('/inquiries/?')?url.includes('search=')?json({count:1,results:[inquiry(2)]}):new Promise<Response>(r=>{resolve=r;}):undefined);
 await waitFor(()=>expect(resolve).toBeTypeOf('function'));fireEvent.change(screen.getByRole('textbox',{name:'جست‌وجوی پرونده‌های باز'}),{target:{value:'جدید'}});fireEvent.click(screen.getByRole('button',{name:'جست‌وجو'}));
 await screen.findByRole('checkbox',{name:/انتخاب IN-2 /});resolve(json({count:1,results:[inquiry(1)]}));await new Promise(r=>setTimeout(r,10));expect(screen.queryByRole('checkbox',{name:/انتخاب IN-1 /})).toBeNull();
});

it('shows distinct applicant budget and area needs next to each case',async()=>{
 setup([inquiry(1,{preferences:[{deal_type:1,min_area:80,max_area:100,max_amount:'3000000000'}]}),inquiry(2,{preferences:[{deal_type:1,min_area:150,max_area:200,max_amount:'5000000000'}]})]);
 const first=(await screen.findByRole('checkbox',{name:/انتخاب IN-1 /})).closest('div')!;
 const second=screen.getByRole('checkbox',{name:/انتخاب IN-2 /}).closest('div')!;
 expect(within(first).getByText(/نیاز متقاضی.*فروش.*۳٬۰۰۰٬۰۰۰٬۰۰۰ تومان/)).toBeTruthy();expect(within(first).getByText(/۸۰.*۱۰۰.*متر/)).toBeTruthy();
 expect(within(second).getByText(/نیاز متقاضی.*فروش.*۵٬۰۰۰٬۰۰۰٬۰۰۰ تومان/)).toBeTruthy();expect(within(second).getByText(/۱۵۰.*۲۰۰.*متر/)).toBeTruthy();
});
it('shows deposit and monthly rent from raw snapshots in the case and selected review',async()=>{
 setup([inquiry(1)],url=>url.includes('/available-listings/')?json({results:[match({snapshot:{deposit:'500000000',monthly_rent:'30000000',sale_price:null}})]}):undefined);
 await choose(1);expect(screen.getAllByText(/اجاره ماهانه ۳۰ میلیون تومان.*ودیعه ۵۰۰ میلیون تومان/).length).toBe(2);
});

const ownedFile: PropertyFile={id:91,title:'عرضه خودم',description:'',status:'ACTIVE',publishChannel:'WEBSITE',start_date:null,end_date:null,assigned_to:7,created_by:7,priority:1,is_featured:false,created_at:'2026-11-20',updated_at:'2026-11-20',property:9,channels:[],score:0,views:0};
it.each(['table','card'])('opens direct introduction from the owned %s list without navigating the card',async(view)=>{
 window.history.replaceState({},'',`/app/my-property-files/?view=${view}`);const navigate=vi.fn();
 vi.stubGlobal('fetch',vi.fn(async(input)=>json(String(input).startsWith('/property-files/api/property-files/?')?{count:1,results:[ownedFile]}:{count:0,results:[]})));
 render(<PermissionProvider permissions={['inquiry.view','introduction.manage']}><PropertyFilesPage navigate={navigate} role="consultant" currentConsultantId="7" consultants={[]} properties={[]} propertyFiles={[]} loading={false} onAction={vi.fn()} /></PermissionProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'معرفی به متقاضی'}));expect(screen.getByRole('dialog',{name:'معرفی به متقاضی'})).toBeTruthy();expect(navigate).not.toHaveBeenCalled();
});
it('offers direct introduction in full active detail and hides it on a paused file',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>json({count:0,results:[]})));
 const {rerender}=render(<PermissionProvider permissions={['inquiry.view','introduction.manage']}><PropertyFileDetailPage navigate={vi.fn()} role="consultant" propertyFile={ownedFile} onAction={vi.fn()}/></PermissionProvider>);
 fireEvent.click(screen.getByRole('button',{name:'معرفی به متقاضی'}));expect(screen.getByRole('dialog',{name:'معرفی به متقاضی'})).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'بستن پنجره'}));
 rerender(<PermissionProvider permissions={['inquiry.view','introduction.manage']}><PropertyFileDetailPage navigate={vi.fn()} role="consultant" propertyFile={{...ownedFile,status:'PAUSED'}} onAction={vi.fn()}/></PermissionProvider>);expect(screen.queryByRole('button',{name:'معرفی به متقاضی'})).toBeNull();
});
