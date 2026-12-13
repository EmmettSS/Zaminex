// @vitest-environment jsdom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor} from '@testing-library/react';
import {renderWithToast as render} from '../../shared/testing/renderWithToast';
import {PermissionProvider} from '../../shared/lib/permissions';
import {PropertyRegisterPage} from './pages/PropertyRegisterPage';
import {readSupplyDraft,writeSupplyDraft} from './lib/supplyDomain';
vi.mock('../../shared/components/ui/PropertyMapPicker',()=>({PropertyMapPicker:()=>null}));
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});
const person={id:7,full_name:'شخص محرمانه آزمایشی',national_code:'123',phones:[{phone:'09121112233'}]};
beforeEach(()=>{window.localStorage.clear();window.sessionStorage.clear();window.history.replaceState({},'','/app/property-register/');Object.defineProperty(HTMLElement.prototype,'scrollIntoView',{configurable:true,value:vi.fn()});});
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});
function api(){
 const posted:Array<Record<string,unknown>>=[];
 const fetcher=vi.fn(async(input:unknown,init?:RequestInit)=>{
  const url=String(input);
  if(url.includes('/property-cases/')&&init?.method==='POST'){posted.push(JSON.parse(String(init.body)));return json({id:102,code:'آزمایشی',stage:'reception',version:1},201);}
  if(url.includes('/property-cases/101/'))return json({id:101,code:'آزمایشی۱۰۱',contact:11,contact_name:'شخص پرونده مجاز',contact_phone:'09125556666',sales_range:1,lead_status:'ACCEPTED',status:'ACTIVE',stage:'appraisal',assigned_to:9,version:3,resulting_property:null,can_finalize:false,can_edit_appraisal:false});
  if(url.includes('/marketing-channels/'))return json([{id:1,code:'OWNER_REFERRAL',label:'معرفی مالک',kind:'incoming',is_active:true,retired:false}]);
  if(url.includes('/workflow-settings/policy/'))return json({auto_accept_property_leads:false,auto_accept_inquiries:false});
  if(url.includes('/scopes/form-options/'))return json([{id:1,name:'رنج آزمایشی',is_active:true}]);
  if(url.includes('/contacts/phone_matches/'))return json([]);
  if(url.includes('/contacts/'))return json({results:[person],next:null});
  if(url.includes('/registration-options/'))return json({restricted:false,ranges:[]});
  if(url.includes('/basics/api/catalog/'))return json({usages:[],propertyTypes:[],dealTypes:[]});
  return json([]);
 });vi.stubGlobal('fetch',fetcher);return {posted,fetcher};
}
const page=(grants:string[])=><PermissionProvider permissions={grants}><PropertyRegisterPage csrfToken="" role="consultant" currentUserId="9" navigate={()=>undefined}/></PermissionProvider>;
const contactsReads=(fetcher:ReturnType<typeof api>['fetcher'])=>fetcher.mock.calls.filter(([url,init])=>String(url).includes('/contacts/')&&(!init?.method||init.method==='GET'));
it('allows explicit typed-new registration with case.create but does not request directory or phone matches',async()=>{
 const {posted,fetcher}=api();render(page(['case.create']));
 fireEvent.click(await screen.findByRole('button',{name:'ثبت شخص جدید'}));
 expect(screen.queryByRole('button',{name:'انتخاب از اشخاص موجود'})).toBeNull();
 fireEvent.change(screen.getByLabelText('نام کامل مالک / معرف (الزامی)'),{target:{value:'مالک تازه آزمایشی'}});
 fireEvent.change(screen.getByLabelText('شماره تماس (الزامی)'),{target:{value:'09123334444'}});
 fireEvent.change(screen.getByLabelText('خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)'),{target:{value:'سرنخ آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'ثبت سرنخ و ایجاد پرونده'}));
 await waitFor(()=>expect(posted).toHaveLength(1));
 expect(posted[0]).toMatchObject({contact_full_name:'مالک تازه آزمایشی',contact_phone:'09123334444'});
 expect(posted[0]).not.toHaveProperty('contact');
 expect(contactsReads(fetcher)).toHaveLength(0);
});
it('clears selected person and blocks submission after contact.view is revoked without creating a duplicate',async()=>{
 const {posted,fetcher}=api();const view=render(page(['case.create','contact.view']));
 fireEvent.click(await screen.findByRole('button',{name:'انتخاب از اشخاص موجود'}));
 fireEvent.click(await screen.findByRole('button',{name:/شخص محرمانه آزمایشی.*کد ملی/}));
 expect(screen.getByText('شخص محرمانه آزمایشی')).toBeTruthy();
 fireEvent.change(screen.getByLabelText('خلاصهٔ اولیهٔ ملک و توضیحات سرنخ (الزامی)'),{target:{value:'سرنخ حفظ‌شده'}});
 const count=contactsReads(fetcher).length;
 view.rerender(page(['case.create']));
 expect(screen.queryByText('شخص محرمانه آزمایشی')).toBeNull();
 expect(screen.queryByRole('button',{name:'انتخاب از اشخاص موجود'})).toBeNull();
 fireEvent.click(await screen.findByRole('button',{name:'ثبت سرنخ و ایجاد پرونده'}));
 expect(posted).toEqual([]);
 expect(contactsReads(fetcher)).toHaveLength(count);
 const fields=readSupplyDraft<Record<string,unknown>>('consultant:9',null)?.fields;
 expect(fields).toMatchObject({contactMode:'existing',existingContactId:'',contactFullName:'',contactPhone:'',leadSummary:'سرنخ حفظ‌شده'});
 fireEvent.click(screen.getByRole('button',{name:'ثبت شخص جدید'}));
 expect((screen.getByLabelText('نام کامل مالک / معرف (الزامی)') as HTMLInputElement).value).toBe('');
 expect(posted).toEqual([]);
});
it('sanitizes an old existing-person new-case draft without directory permission',async()=>{
 writeSupplyDraft('consultant:9',null,{contactMode:'existing',existingContactId:'7',contactFullName:'شخص محرمانه آزمایشی',contactPhone:'09121112233',leadSummary:'سرنخ حفظ‌شده'},null);
 const {posted,fetcher}=api();render(page(['case.create']));
 await screen.findByText('ثبت اطلاعات اولیه و مالک');
 fireEvent.click(screen.getByRole('button',{name:'ثبت سرنخ و ایجاد پرونده'}));
 expect(posted).toEqual([]);expect(contactsReads(fetcher)).toHaveLength(0);
 expect(JSON.stringify(readSupplyDraft('consultant:9',null)?.fields)).not.toContain('شخص محرمانه آزمایشی');
 expect(readSupplyDraft<Record<string,unknown>>('consultant:9',null)?.fields).toMatchObject({contactMode:'existing',existingContactId:'',contactFullName:'',contactPhone:''});
});

it('keeps already-authorized case-contact details under case.view without directory access',async()=>{
 const {fetcher}=api();
 render(<PermissionProvider permissions={['case.view']}><PropertyRegisterPage csrfToken="" role="consultant" currentUserId="9" recordId="101" navigate={()=>undefined}/></PermissionProvider>);
 expect(await screen.findByText('شخص پرونده مجاز')).toBeTruthy();
 expect(screen.getByText('09125556666')).toBeTruthy();
 expect(contactsReads(fetcher)).toHaveLength(0);
 expect(screen.queryByRole('button',{name:'انتخاب از اشخاص موجود'})).toBeNull();
});
