import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {PermissionProvider} from '../../shared/lib/permissions';
import {InquiryRegisterPage} from './pages/InquiryRegisterPage';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const ranges=[{id:1,deal_type_ids:[1],district_ids:[10]},{id:2,deal_type_ids:[2],district_ids:[20]}];
function setup({coverage={restricted:true,ranges},status=200,permissions=['case.create'],role='consultant'}:{coverage?:unknown;status?:number;permissions?:string[];role?:'consultant'|'admin'}={}){
 const fetcher=vi.fn(async(input:unknown)=>{
  const url=String(input);
  if(url.includes('registration-options'))return json(coverage,status);
  if(url.includes('deal-types'))return json([{id:1,display_name:'فروش',is_active:true},{id:2,display_name:'اجاره',is_active:true},{id:3,display_name:'خارج پوشش',is_active:true}]);
  if(url.includes('locations'))return json([{id:1,displayName:'استان آزمایشی',cities:[{id:1,displayName:'شهر آزمایشی',districts:[{id:10,displayName:'محله فروش'},{id:20,displayName:'محله اجاره'},{id:30,displayName:'محله بدون رنج'}]}]}]);
  if(url.includes('districts'))return json([{id:10,displayName:'محله فروش',city:1},{id:20,displayName:'محله اجاره',city:1}]);
  return json([]);
 });
 vi.stubGlobal('fetch',fetcher);Element.prototype.scrollIntoView=vi.fn();
 render(<PermissionProvider permissions={permissions}><InquiryRegisterPage csrfToken="" role={role} currentUserId="7" navigate={vi.fn()}/></PermissionProvider>);
 return fetcher;
}
afterEach(()=>{cleanup();vi.unstubAllGlobals();localStorage.clear();});
it('restricts each selected deal to districts covered together by the same own range',async()=>{
 setup();
 fireEvent.keyDown(await screen.findByRole('combobox',{name:'نوع معامله'}),{key:'Enter'});
 expect(screen.queryByRole('option',{name:'خارج پوشش'})).toBeNull();
 fireEvent.click(await screen.findByRole('option',{name:'فروش',exact:true}));
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 expect(await screen.findByLabelText('محله فروش')).toBeTruthy();
 expect(screen.queryByLabelText('محله اجاره')).toBeNull();
});
it('shows a singleton allowed deal as selected text rather than a selector',async()=>{
 setup({coverage:{restricted:true,ranges:[ranges[0]]}});
 await screen.findByText('فروش',{exact:true});
 expect(screen.queryByRole('combobox',{name:'نوع معامله'})).toBeNull();
 expect(screen.queryByRole('button',{name:'افزودن نوع معامله'})).toBeNull();
});
it.each([{coverage:{restricted:true,ranges:[]},status:200},{coverage:{detail:'دریافت ناموفق'},status:500}])('blocks creation without usable coverage: $status',async(options)=>{
 setup(options);
 await screen.findByRole('heading',{name:'مرحلهٔ ۱: اطلاعات اولیهٔ متقاضی'});
 await waitFor(()=>expect(screen.queryByText('در حال بررسی محدودهٔ ثبت…')).toBeNull());
 expect((screen.getByRole('button',{name:'ثبت درخواست و ادامه'}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.queryByRole('option',{name:'فروش'})).toBeNull();
});
it('does not fetch registration options for a manager without an effective create grant',async()=>{
 const fetcher=setup({permissions:[],role:'admin'});
 await screen.findByRole('heading',{name:'مرحلهٔ ۱: اطلاعات اولیهٔ متقاضی'});
 expect(fetcher.mock.calls.some(([url])=>String(url).includes('registration-options'))).toBe(false);
 expect((screen.getByRole('button',{name:'ثبت درخواست و ادامه'}) as HTMLButtonElement).disabled).toBe(true);
});

it('only offers covered districts to managers, including when selecting all',async()=>{
 setup({coverage:{restricted:false,ranges},role:'admin'});
 fireEvent.keyDown(await screen.findByRole('combobox',{name:'نوع معامله'}),{key:'Enter'});
 fireEvent.click(await screen.findByRole('option',{name:'فروش',exact:true}));
 fireEvent.click(screen.getByRole('button',{name:'انتخاب مناطق مطلوب'}));
 const covered=await screen.findByLabelText('محله فروش') as HTMLInputElement;
 expect(screen.queryByLabelText('محله بدون رنج')).toBeNull();
 expect(screen.queryByLabelText('محله اجاره')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'انتخاب همه'}));
 expect(covered.checked).toBe(true);
 expect(screen.getByRole('button',{name:'تأیید انتخاب (۱)'})).toBeTruthy();
});
