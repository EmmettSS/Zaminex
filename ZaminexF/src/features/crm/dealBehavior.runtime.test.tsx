import {renderWithToast as render} from '../../shared/testing/renderWithToast';
// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,screen,waitFor,within} from '@testing-library/react';
import {DealBehaviorManager} from './components/DealBehaviorManager';
import {DealVersionBuilder} from './components/DealVersionBuilder';
import {emptyBehavior,type DealBehaviorPolicy} from './lib/dealBehavior';
const policy:DealBehaviorPolicy={...emptyBehavior(),roles:['آورنده','پذیرنده','ناظر'].map((label,i)=>({code:`r_${i}`,label,group:i===0?'supplier':i===1?'applicant':'independent',source:'manual',minimum:i===2?0:1,maximum:null,required_at:'signature',signature:i!==2,locked:false,allow_multiple_groups:false,required_fields:[]}))};
function rulesTab(name:string){fireEvent.mouseDown(screen.getByRole('tab',{name}),{button:0,ctrlKey:false});}
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('saves a Persian named base and generated role without requiring technical identifiers',async()=>{
 const calls:{url:string;body:any}[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{const body=options?.body?JSON.parse(String(options.body)):null;if(body)calls.push({url,body});const value=body?{id:7,version_number:1,status:"DRAFT",revision:1,...body}:[];return {ok:true,status:200,json:async()=>value,text:async()=>JSON.stringify(value)};}));
 render(<DealBehaviorManager csrfToken="test" canManage onPublished={()=>{}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'نقش طرف قرارداد جدید'}));
 await screen.findByRole('textbox',{name:'نام فارسی نقش تازه'});
 expect((screen.getByRole('textbox',{name:'نام انگلیسی نقش تازه'}) as HTMLInputElement).value).toMatch(/^role_/);
 fireEvent.change(screen.getByRole('textbox',{name:'نام انگلیسی نقش تازه'}),{target:{value:'custom_observer'}});
 fireEvent.change(screen.getByRole('textbox',{name:'نام فارسی نقش تازه'}),{target:{value:'آزمایشی ناظر'}});
 fireEvent.click(screen.getByRole('button',{name:'ساخت نقش طرف قرارداد'}));
 await waitFor(()=>expect(calls.some(c=>c.url.endsWith('/deal-party-roles/')&&c.body.display_name==='آزمایشی ناظر'&&c.body.code==='custom_observer')).toBe(true));
 await waitFor(()=>expect(screen.queryByRole('dialog',{name:'نقش طرف قرارداد جدید'})).toBeNull());
 fireEvent.click(screen.getByRole('button',{name:'نوع پایه جدید'}));
 fireEvent.change(screen.getByRole('textbox',{name:'نام فارسی نوع پایه تازه'}),{target:{value:'آزمایشی تعاون'}});
 fireEvent.click(screen.getByRole('button',{name:'ساخت پایه و پیش‌نویس قواعد'}));
 await waitFor(()=>expect(calls.some(c=>c.url.endsWith('/deal-behaviors/')&&c.body.display_name==='آزمایشی تعاون'&&!('family' in c.body))).toBe(true));
});
it('activates a field-free new version in one save and shows optional unsigned snapshot witness', async()=>{
 const save=vi.fn().mockResolvedValue(undefined);
 const usage={id:1,updated_at:'t1',has_been_used:true,can_edit_in_place:false,usage_counts:{property_files:1,history:0,inquiry_preferences:0,deals:0,contracts:0}};
 render(<DealVersionBuilder version={{id:1,deal_type:1,deal_type_name:'آزمایشی تعاون',version_number:1,status:'PUBLISHED',updated_at:'t1',behavior_revision:7,behavior_snapshot:policy,terms_schema:{fields:[]},required_roles:['r_0','r_1']}} usage={usage} catalog={[]} canManage busy={false} onDirty={()=>{}} onSave={save}/>);
 fireEvent.click(screen.getByRole('button',{name:'ساخت نسخهٔ جدید'}));
 fireEvent.mouseDown(screen.getByRole('tab',{name:'قواعد و طرفین'}),{button:0,ctrlKey:false});
 expect(screen.getByText(/ناظر · حداقل ۰ مخاطب · بدون الزام امضا/)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'ذخیره و فعال‌سازی نسخهٔ جدید'}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith({fields:[],expected_updated_at:'t1',create_new_version:true}));
});
it('refreshes financial field choices from the parent catalog without remounting an edited behavior', async () => {
 vi.stubGlobal('fetch', vi.fn(async (url: string) => {
  const value = url.includes('deal-behavior-revisions') ? [{ id: 8, behavior: 3, version_number: 1, status: 'DRAFT', revision: 1, policy }]
   : url.includes('deal-behaviors') ? [{ id: 3, display_name: 'پایه آزمایشی', revision: 1, is_active: true }] : [];
  return new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } });
 }));
 const props = { csrfToken: '', canManage: true, onPublished: () => {} };
 const view = render(<DealBehaviorManager {...props} catalog={[]} />);
 fireEvent.click(await screen.findByRole('button', { name: 'قواعد معامله پایه آزمایشی' }));
 rulesTab('نتیجهٔ معامله');
 fireEvent.click(screen.getByRole('checkbox', { name: 'انتقال درصدی مالکیت' }));
 const field = { id: 13, key: 'fresh_amount', label: 'مبلغ تازه آزمایشی', type: 'integer' as const, unit: 'تومان', is_active: true };
 view.rerender(<DealBehaviorManager {...props} catalog={[field]} />);
 rulesTab('مبالغ و مدت');
 const select = screen.getByText('مبلغ کل معامله').closest('label')!.querySelector('select')!;
 expect(Array.from(select.options).some(option => option.value === 'fresh_amount')).toBe(true);
 rulesTab('نتیجهٔ معامله');
 expect(screen.getByRole('checkbox', { name: 'انتقال درصدی مالکیت' }).getAttribute('aria-checked')).toBe('true');
});

function setupBases({ published = false, manage = true, fail = false, noVersion = false, linkedRole = false, publishedEditable = false } = {}) {
 const calls: { url: string; body: any }[] = [];
 let base = { id: 3, display_name: 'پایه آزمایشی', description: 'شرح آزمایشی', revision: 4, is_active: true };
 const initialPolicy=structuredClone(policy);
 if(linkedRole){initialPolicy.ownership={...initialPolicy.ownership,from_roles:['r_0'],to_roles:['r_0'],positive_roles:['r_0']};initialPolicy.commission={enabled:true,debtors:[{role:'r_0',percent:'100',split:'equal'}]};}
 let revision = { id: 8, behavior: 3, version_number: 1, status: published ? 'PUBLISHED' : 'DRAFT', is_editable: publishedEditable || !published, usage_count: published && !publishedEditable ? 1 : 0, revision: 2, policy: initialPolicy };
 vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
  if (init?.body) {
   const body = JSON.parse(String(init.body)); calls.push({ url, body });
   if (fail) return new Response(JSON.stringify({detail:'خطای آزمایشی ذخیره'}), { status: 400 });
   if (url.includes('deal-behaviors')) { base = { ...base, ...body }; return new Response(JSON.stringify(base)); }
   revision = { ...revision, ...body, ...(url.includes('/copy/') ? { id: 9, status: 'DRAFT', version_number: 2 } : {}) };
   return new Response(JSON.stringify(revision));
  }
  const value = url.includes('deal-behavior-revisions') ? noVersion ? [] : [revision] : url.includes('deal-behaviors') ? [base] : url.includes('deal-party-roles') ? [{id:30,code:'extra_role',display_name:'ناظر تازه آزمایشی',is_active:true,revision:1}] : [];
  return new Response(JSON.stringify(value));
 }));
 render(<DealBehaviorManager csrfToken="" canManage={manage} onPublished={()=>{}} view="bases" />);
 return calls;
}
it('edits the named base in a modal and confirms a status change with the current revision', async () => {
 const calls=setupBases();
 fireEvent.click(await screen.findByRole('button',{name:'ویرایش نام پایه آزمایشی'}));
 const edit=screen.getByRole('dialog',{name:'ویرایش نام و شرح پایه آزمایشی'});
 fireEvent.change(within(edit).getByRole('textbox',{name:'نام فارسی پایه'}),{target:{value:'نام تازه آزمایشی'}});
 fireEvent.click(within(edit).getByRole('button',{name:'ذخیره نام و شرح پایه'}));
 await waitFor(()=>expect(screen.queryByRole('dialog')).toBeNull());
 expect(calls[0].body).toEqual({display_name:'نام تازه آزمایشی',description:'شرح آزمایشی',revision:4});
 fireEvent.click(screen.getByRole('button',{name:'غیرفعال‌کردن نام تازه آزمایشی'}));
 expect(calls).toHaveLength(1);
 const status=screen.getByRole('dialog',{name:'غیرفعال‌کردن نام تازه آزمایشی'});
 fireEvent.click(within(status).getByRole('button',{name:'غیرفعال‌کردن پایه'}));
 await waitFor(()=>expect(calls).toHaveLength(2));
 expect(calls[1].body).toEqual({revision:4,is_active:false});
});
it('keeps unsaved behavior on Escape and discards it only after explicit confirmation', async () => {
 setupBases();
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 const dialog=screen.getByRole('dialog',{name:'قواعد معامله پایه آزمایشی'});
 rulesTab('نتیجهٔ معامله');
 fireEvent.click(within(dialog).getByRole('checkbox',{name:'انتقال درصدی مالکیت'}));
 fireEvent.keyDown(document,{key:'Escape'});
 const warning=screen.getByRole('dialog',{name:'تغییرهای ذخیره‌نشده'});
 fireEvent.click(within(warning).getByRole('button',{name:'ادامه ویرایش'}));
 expect(within(dialog).getByRole('checkbox',{name:'انتقال درصدی مالکیت'}).getAttribute('aria-checked')).toBe('true');
 fireEvent.click(within(dialog).getByRole('button',{name:'بستن پنجره'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'تغییرهای ذخیره‌نشده'})).getByRole('button',{name:'کنارگذاشتن تغییرها و بستن'}));
 expect(screen.queryByRole('dialog')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 rulesTab('نتیجهٔ معامله');
 expect(screen.getByRole('checkbox',{name:'انتقال درصدی مالکیت'}).getAttribute('aria-checked')).toBe('false');
});
it('preserves base name input and inline server errors after a failed save', async () => {
 setupBases({fail:true});
 fireEvent.click(await screen.findByRole('button',{name:'ویرایش نام پایه آزمایشی'}));
 const dialog=screen.getByRole('dialog',{name:'ویرایش نام و شرح پایه آزمایشی'});
 fireEvent.change(within(dialog).getByRole('textbox',{name:'نام فارسی پایه'}),{target:{value:'حفظ شود'}});
 fireEvent.click(within(dialog).getByRole('button',{name:'ذخیره نام و شرح پایه'}));
 expect(await within(dialog).findByRole('alert')).toBeTruthy();
 expect((within(dialog).getByRole('textbox',{name:'نام فارسی پایه'}) as HTMLInputElement).value).toBe('حفظ شود');
});
it('keeps published behavior read only until an explicit copy and allows read-only viewing', async () => {
 const calls=setupBases({published:true});
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 rulesTab('نتیجهٔ معامله');
 expect((screen.getByRole('checkbox',{name:'انتقال درصدی مالکیت'}) as HTMLButtonElement).disabled).toBe(true);
 const help=screen.getByRole('button',{name:'راهنمای انتقال درصدی مالکیت'});
 expect(help.closest('[disabled], [aria-disabled="true"]')).toBeNull();
 fireEvent.click(help);
 expect(screen.getByRole('dialog',{name:'راهنمای انتقال درصدی مالکیت'})).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:'متوجه شدم'}));
 expect(calls).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'ساخت نسخهٔ جدید قواعد'}));
 expect(calls).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'ذخیره نسخهٔ جدید قواعد'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'ذخیره قواعد'})).toBeTruthy());
 expect(calls[0].url).toContain('/8/copy/');
 rulesTab('نتیجهٔ معامله');
 expect((screen.getByRole('checkbox',{name:'انتقال درصدی مالکیت'}) as HTMLButtonElement).disabled).toBe(false);
});
it('opens a base without versions without creating data until requested', async () => {
 const calls=setupBases({noVersion:true});
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 expect(calls).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'ساخت پیش‌نویس قواعد'}));
 await waitFor(()=>expect(calls).toHaveLength(1));
 expect(calls[0].body).toEqual({behavior:3,policy:emptyBehavior()});
});
it('offers viewing but no mutation actions without management permission', async () => {
 setupBases({manage:false,published:true});
 fireEvent.click(await screen.findByRole('button',{name:'مشاهده قواعد معامله پایه آزمایشی'}));
 expect(screen.queryByRole('button',{name:'ساخت نسخهٔ جدید قواعد'})).toBeNull();
 expect(screen.queryByRole('button',{name:'ذخیره قواعد'})).toBeNull();
});

it('saves behavior inside its modal with the selected revision and preserves failed changes', async () => {
 const calls=setupBases({fail:true});
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 const dialog=screen.getByRole('dialog',{name:'قواعد معامله پایه آزمایشی'});
 rulesTab('نتیجهٔ معامله');
 fireEvent.click(within(dialog).getByRole('checkbox',{name:'انتقال درصدی مالکیت'}));
 fireEvent.click(within(dialog).getByRole('button',{name:'ذخیره قواعد'}));
 expect(await within(dialog).findByRole('alert')).toBeTruthy();
 expect(calls[0].url).toContain('/deal-behavior-revisions/8/');
 expect(calls[0].body.revision).toBe(2);
 expect(calls[0].body.policy.ownership.enabled).toBe(true);
 expect(within(dialog).getByRole('checkbox',{name:'انتقال درصدی مالکیت'}).getAttribute('aria-checked')).toBe('true');
});
it('guards closing an edited base name and can keep editing without losing input', async () => {
 setupBases();
 fireEvent.click(await screen.findByRole('button',{name:'ویرایش نام پایه آزمایشی'}));
 const dialog=screen.getByRole('dialog',{name:'ویرایش نام و شرح پایه آزمایشی'});
 fireEvent.change(within(dialog).getByRole('textbox',{name:'نام فارسی پایه'}),{target:{value:'حفظ نام آزمایشی'}});
 fireEvent.keyDown(document,{key:'Escape'});
 fireEvent.click(within(screen.getByRole('dialog',{name:'تغییرهای ذخیره‌نشده'})).getByRole('button',{name:'ادامه ویرایش'}));
 expect((within(dialog).getByRole('textbox',{name:'نام فارسی پایه'}) as HTMLInputElement).value).toBe('حفظ نام آزمایشی');
});

it('uses the existing custom checkbox for base rules and prevents editing published rules', async () => {
 setupBases({published:true});
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 rulesTab('نتیجهٔ معامله');
 const checkbox=screen.getByRole('checkbox',{name:'انتقال درصدی مالکیت'});
 expect(checkbox.tagName).toBe('BUTTON');
 expect(checkbox.getAttribute('data-slot')).toBe('checkbox');
 expect((checkbox as HTMLButtonElement).disabled).toBe(true);
 expect(checkbox.getAttribute('aria-checked')).toBe('false');
 fireEvent.click(checkbox);
 expect(checkbox.getAttribute('aria-checked')).toBe('false');
});

it('saves signature rules while commission is read-only and edited separately', async () => {
 const calls=setupBases();
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 const dialog=screen.getByRole('dialog',{name:'قواعد معامله پایه آزمایشی'});
 fireEvent.click(within(dialog).getByRole('button',{name:'ویرایش نقش آورنده'}));
 const roleDialog=screen.getByRole('dialog',{name:'ویرایش نقش آورنده'});
 fireEvent.click(within(roleDialog).getByRole('checkbox',{name:'نیاز به امضا'}));
 fireEvent.click(within(roleDialog).getByRole('button',{name:'اعمال تغییرات در فرم'}));
 rulesTab('نتیجهٔ معامله');
 fireEvent.click(within(dialog).getByRole('checkbox',{name:'انتقال درصدی مالکیت'}));
 rulesTab('کمیسیون');
 expect(within(dialog).getByRole('checkbox',{name:'ایجاد خودکار بدهی کمیسیون'}).hasAttribute('disabled')).toBe(true);
 expect(within(dialog).getAllByRole('checkbox').every(element=>element.getAttribute('data-slot')==='checkbox')).toBe(true);
 fireEvent.click(within(dialog).getByRole('button',{name:'ذخیره قواعد'}));
 await waitFor(()=>expect(calls).toHaveLength(1));
 expect(calls[0].body.policy.roles[0].signature).toBe(false);
 expect(calls[0].body.policy.commission.enabled).toBe(false);
});

it('adds a role through a modal and writes only on the final save', async () => {
 const calls=setupBases();
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 const rules=screen.getByRole('dialog',{name:'قواعد معامله پایه آزمایشی'});
 expect(within(rules).queryByText('افزودن نقش به این قواعد')).toBeNull();
 fireEvent.click(within(rules).getByRole('button',{name:'افزودن نقش جدید'}));
 const dialog=screen.getByRole('dialog',{name:'افزودن نقش به قواعد'});
 fireEvent.click(within(dialog).getByRole('button',{name:'ناظر تازه آزمایشی'}));
 expect(within(rules).queryByRole('button',{name:'ویرایش نقش ناظر تازه آزمایشی'})).toBeNull();
 fireEvent.click(within(dialog).getByRole('button',{name:'افزودن نقش به فرم'}));
 expect(within(rules).getByRole('button',{name:'ویرایش نقش ناظر تازه آزمایشی'})).toBeTruthy();
 expect(calls).toHaveLength(0);
 fireEvent.click(within(rules).getByRole('button',{name:'ذخیره قواعد'}));
 await waitFor(()=>expect(calls).toHaveLength(1));
 expect(calls[0].body.policy.roles.some((role:any)=>role.code==='extra_role')).toBe(true);
});
it('removes a draft role and its references locally until the final save', async () => {
 const calls=setupBases({linkedRole:true});
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 fireEvent.click(screen.getByRole('button',{name:'حذف آورنده از این قواعد'}));
 expect(screen.queryByRole('button',{name:'ویرایش نقش آورنده'})).toBeNull();
 expect(calls).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'ذخیره قواعد'}));
 await waitFor(()=>expect(calls).toHaveLength(1));
 const saved=calls[0].body.policy;
 expect(saved.roles.some((role:any)=>role.code==='r_0')).toBe(false);
 expect(saved.ownership.from_roles).toEqual([]);
 expect(saved.ownership.to_roles).toEqual([]);
 expect(saved.ownership.positive_roles).toEqual([]);
 expect(saved.commission.debtors).toEqual([]);
});
it('shows why published role actions are locked instead of presenting an apparently working remove button', async () => {
 setupBases({published:true});
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 expect(screen.queryByRole('button',{name:'حذف آورنده از این قواعد'})).toBeNull();
 expect(screen.queryByRole('button',{name:'افزودن نقش جدید'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'مشاهده جزئیات نقش آورنده'}));
 expect((screen.getByRole('checkbox',{name:'نیاز به امضا'}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getByText(/این نسخه به فرم معامله وصل شده است/)).toBeTruthy();
});

it('cancels a pending added role without changing the form or writing data',async()=>{
 const calls=setupBases();
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 fireEvent.click(screen.getByRole('button',{name:'افزودن نقش جدید'}));
 const role=screen.getByRole('dialog',{name:'افزودن نقش به قواعد'});
 fireEvent.click(within(role).getByRole('button',{name:'ناظر تازه آزمایشی'}));
 fireEvent.click(within(role).getByRole('button',{name:'انصراف'}));
 fireEvent.click(within(screen.getByRole('dialog',{name:'تغییرهای ذخیره‌نشده'})).getByRole('button',{name:'کنارگذاشتن تغییرها و بستن'}));
 expect(screen.queryByRole('button',{name:'ویرایش نقش ناظر تازه آزمایشی'})).toBeNull();
 expect(calls).toHaveLength(0);
});
it('validates role counts before applying them to the local form',async()=>{
 const calls=setupBases();
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 fireEvent.click(screen.getByRole('button',{name:'افزودن نقش جدید'}));
 const role=screen.getByRole('dialog',{name:'افزودن نقش به قواعد'});
 fireEvent.click(within(role).getByRole('button',{name:'ناظر تازه آزمایشی'}));
 fireEvent.change(within(role).getByRole('spinbutton',{name:'حداقل تعداد افراد'}),{target:{value:'3'}});
 fireEvent.change(within(role).getByRole('spinbutton',{name:'حداکثر تعداد افراد؛ خالی یعنی بدون سقف'}),{target:{value:'1'}});
 fireEvent.click(within(role).getByRole('button',{name:'افزودن نقش به فرم'}));
 expect(within(role).getByRole('alert')).toBeTruthy();
 expect(calls).toHaveLength(0);
});

it('shows plain supply choices while preserving their API keys until save',async()=>{
 const calls=setupBases();
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 rulesTab('نتیجهٔ معامله');
 const supply=screen.getByText('فایل‌های عرضهٔ ملک بعد از قرارداد').closest('label')!.querySelector('select')!;
 fireEvent.change(supply,{target:{value:'stop_linked'}});
 expect(screen.getByText(/فقط فایل عرضه‌ای که به همین قرارداد وصل است متوقف می‌شود/)).toBeTruthy();
 expect(screen.queryByRole('checkbox',{name:'انتقال مالکیت'})).toBeNull();
 expect(calls).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'ذخیره قواعد'}));
 await waitFor(()=>expect(calls).toHaveLength(1));
 expect(calls[0].body.policy.supply).toBe('stop_linked');
 expect(calls[0].body.policy.conflict_groups).toEqual([]);
});

it('edits unused published rules in place without copy or republishing', async()=>{
 const calls=setupBases({published:true,publishedEditable:true});
 fireEvent.click(await screen.findByRole('button',{name:'قواعد معامله پایه آزمایشی'}));
 rulesTab('نتیجهٔ معامله');
 const checkbox=screen.getByRole('checkbox',{name:'انتقال درصدی مالکیت'}) as HTMLButtonElement;
 expect(checkbox.disabled).toBe(false);
 fireEvent.click(checkbox);
 expect(calls).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'ذخیره قواعد'}));
 await waitFor(()=>expect(calls).toHaveLength(1));
 expect(calls[0].url).toBe('/crm/api/deal-behavior-revisions/8/');
 expect(calls[0].body.policy.ownership.enabled).toBe(true);
 expect(screen.queryByRole('button',{name:'اعتبارسنجی و انتشار قواعد'})).toBeNull();
});

it('edits live incompatibility independently after published rules are referenced',async()=>{
 const calls=setupBases({published:true});
 fireEvent.click(await screen.findByRole('button',{name:'ناسازگاری پایه آزمایشی'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'انتقال مالکیت'}));
 expect(calls).toHaveLength(0);
 fireEvent.click(screen.getByRole('button',{name:'ذخیره ناسازگاری'}));
 await waitFor(()=>expect(calls).toHaveLength(1));
 expect(calls[0]).toEqual({url:'/crm/api/deal-behaviors/3/',body:{revision:4,conflict_groups:['property_transfer']}});
});


it('edits live commission after attachment without editing the rules revision or role percentages', async () => {
 const calls=setupBases({published:true});
 fireEvent.click(await screen.findByRole('button',{name:'کمیسیون پایه آزمایشی'}));
 const dialog=screen.getByRole('dialog',{name:'کمیسیون پایه آزمایشی'});
 fireEvent.click(within(dialog).getByRole('checkbox',{name:'ایجاد خودکار بدهی کمیسیون'}));
 fireEvent.click(within(dialog).getByRole('checkbox',{name:'بدهکار: آورنده'}));
 expect(within(dialog).queryByText('درصد از کل کمیسیون')).toBeNull();
 const select=within(dialog).getByText('تقسیم بین مخاطبان نقش').closest('label')!.querySelector('select')!;
 fireEvent.change(select,{target:{value:'full'}});
 expect(calls).toHaveLength(0);
 fireEvent.click(within(dialog).getByRole('button',{name:'ذخیره تنظیم کمیسیون'}));
 await waitFor(()=>expect(calls).toHaveLength(1));
 expect(calls[0].url).toContain('/deal-behaviors/3/');
 expect(calls[0].body.commission_config.allocation_mode).toBe('per_role');
 expect(calls[0].body.commission_config.debtors).toEqual([{role:'r_0',split:'full'}]);
 expect(calls[0].body).not.toHaveProperty('policy');
});
