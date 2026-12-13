// @vitest-environment jsdom
import { cleanup, fireEvent,  screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DealTypes } from './pages/DealTypesPage';
import { DealVersionBuilder } from './components/DealVersionBuilder';
import { emptyBehavior } from './lib/dealBehavior';
import { fieldSelections, type BuilderVersion } from './lib/dealFormBuilder';
const version: BuilderVersion = {id:1,deal_type:1,deal_type_name:'فروش',version_number:1,status:'PUBLISHED',updated_at:'t1',behavior_revision:1,behavior_snapshot:emptyBehavior(),required_roles:[],terms_schema:{fields:[{key:'amount',label:'مبلغ',type:'integer',required:false,definition_id:1}]}};
const usage={id:1,updated_at:'t1',has_been_used:false,can_edit_in_place:true,usage_counts:{property_files:0,history:0,inquiry_preferences:0,deals:0,contracts:0}};
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('edits an unused published version with a single save and a frozen timestamp',async()=>{
 const save=vi.fn().mockResolvedValue({...version,updated_at:'t2'});
 render(<DealVersionBuilder version={version} usage={usage} catalog={[]} canManage busy={false} onSave={save} onDirty={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش فرم'}));
 fireEvent.change(screen.getByRole('textbox',{name:'عنوان مبلغ'}),{target:{value:'مبلغ نهایی'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({expected_updated_at:'t1',create_new_version:false,fields:[expect.objectContaining({label:'مبلغ نهایی',definition_id:1})]})));
 expect(screen.queryByRole('button',{name:'اعتبارسنجی و انتشار'})).toBeNull();
});
it('creates a local field and discards it without saving',async()=>{
 const save=vi.fn();
 render(<DealVersionBuilder version={version} usage={{...usage,has_been_used:true,can_edit_in_place:false}} catalog={[]} canManage busy={false} onSave={save} onDirty={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'ساخت نسخهٔ جدید'}));
 fireEvent.click(screen.getByRole('button',{name:'تعریف فیلد جدید'}));
 fireEvent.change(screen.getByRole('textbox',{name:'عنوان فارسی فیلد'}),{target:{value:'آزمایشی'}});
 fireEvent.click(screen.getByRole('button',{name:'افزودن به فرم'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'تنظیم آزمایشی'})).toBeTruthy());
 fireEvent.click(screen.getByRole('button',{name:'انصراف از ویرایش'}));
 fireEvent.click(screen.getByRole('button',{name:'کنارگذاشتن تغییرها'}));
 expect(save).not.toHaveBeenCalled();
 expect(screen.queryByRole('button',{name:'تنظیم آزمایشی'})).toBeNull();
});
it('keeps dirty data on used conflict and requires explicit new-version recovery',async()=>{
 const save=vi.fn().mockRejectedValue(Object.assign(new Error('نسخه استفاده شده'),{code:'version_used'}));
 render(<DealVersionBuilder version={version} usage={usage} catalog={[]} canManage busy={false} onSave={save} onDirty={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش فرم'}));
 fireEvent.change(screen.getByRole('textbox',{name:'عنوان مبلغ'}),{target:{value:'حفظ مقدار'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await screen.findByRole('alert');
 expect((screen.getByRole('textbox',{name:'عنوان حفظ مقدار'}) as HTMLInputElement).value).toBe('حفظ مقدار');
 fireEvent.click(screen.getByRole('button',{name:'ساخت نسخه جدید با این تغییرها'}));
 expect(save).toHaveBeenCalledTimes(1);
 fireEvent.click(screen.getByRole('button',{name:'ذخیره و فعال‌سازی نسخهٔ جدید'}));
 await waitFor(()=>expect(save).toHaveBeenLastCalledWith(expect.objectContaining({create_new_version:true})));
});
it('rejects missing or mismatched usage metadata',()=>{
 render(<DealVersionBuilder version={version} usage={{...usage,updated_at:'old'}} catalog={[]} canManage busy={false} onSave={vi.fn()} onDirty={()=>{}}/>);
 expect(screen.queryByRole('button',{name:'ویرایش فرم'})).toBeNull();
});
it('serializes local definitions and version labels without preview-only option ids',()=>{
 const definition={key:'choice',label:'انتخاب',type:'select' as const,options:[{label:'یک'}],usage:'both' as const,is_active:true};
 expect(fieldSelections([{key:'choice',label:'عنوان نسخه',type:'select',required:false,new_definition:definition,options:[{value:'local_1',label:'یک'}]}])).toEqual([{new_definition:definition,label:'عنوان نسخه',required:false,unit:'',usage:'both',help_text:''}]);
});
it('preserves dirty values and original timestamp through a source refresh',async()=>{
 const save=vi.fn().mockResolvedValue(undefined);
 const props={catalog:[],canManage:true,busy:false,onSave:save,onDirty:()=>{}};
 const view=render(<DealVersionBuilder {...props} version={version} usage={usage}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش فرم'}));
 fireEvent.change(screen.getByRole('textbox',{name:'راهنمای مبلغ'}),{target:{value:'حفظ راهنما'}});
 view.rerender(<DealVersionBuilder {...props} version={{...version,updated_at:'t2'}} usage={{...usage,updated_at:'t2'}}/>);
 expect((screen.getByRole('textbox',{name:'راهنمای مبلغ'}) as HTMLTextAreaElement).value).toBe('حفظ راهنما');
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await waitFor(()=>expect(save).toHaveBeenCalledWith(expect.objectContaining({expected_updated_at:'t1'})));
});
it('distinguishes stale conflicts from a first-use conflict without enabling a silent fork',async()=>{
 const save=vi.fn().mockRejectedValue(Object.assign(new Error('نسخه تغییر کرده است'),{code:'version_stale'}));
 render(<DealVersionBuilder version={version} usage={usage} catalog={[]} canManage busy={false} onSave={save} onDirty={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش فرم'}));
 fireEvent.change(screen.getByRole('textbox',{name:'راهنمای مبلغ'}),{target:{value:'حفظ'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await screen.findByRole('alert');
 expect(screen.queryByRole('button',{name:'ساخت نسخه جدید با این تغییرها'})).toBeNull();
 expect((screen.getByRole('textbox',{name:'راهنمای مبلغ'}) as HTMLTextAreaElement).value).toBe('حفظ');
});
it('refreshes authority on edit entry and refuses a newly used source',async()=>{
 const request=vi.fn().mockResolvedValue({version,usage:{...usage,has_been_used:true,can_edit_in_place:false}});
 render(<DealVersionBuilder version={version} usage={usage} onRequestEdit={request} catalog={[]} canManage busy={false} onSave={vi.fn()} onDirty={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش فرم'}));
 await screen.findByRole('alert');
 expect(request).toHaveBeenCalledTimes(1);
 expect(screen.queryByRole('button',{name:'ذخیره تغییرات'})).toBeNull();
});
it('adopts the saved response even without a refreshed parent version',async()=>{
 const saved={...version,updated_at:'t2',terms_schema:{fields:[{...version.terms_schema.fields[0],label:'عنوان ذخیره‌شده'}]}};
 render(<DealVersionBuilder version={version} usage={usage} catalog={[]} canManage busy={false} onSave={vi.fn().mockResolvedValue(saved)} onDirty={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش فرم'}));
 fireEvent.change(screen.getByRole('textbox',{name:'عنوان مبلغ'}),{target:{value:'عنوان ذخیره‌شده'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await screen.findByRole('status');
 expect(screen.getByRole('button',{name:'تنظیم عنوان ذخیره‌شده'})).toBeTruthy();
});
it('keeps authoritative successful save data visible when both background refreshes fail',async()=>{
 let saved=false;const posts:string[]=[];
 vi.stubGlobal('fetch',vi.fn(async(input:string,init?:RequestInit)=>{
  const url=String(input);let body:unknown=[];let status=200;
  if(init?.method==='POST'){posts.push(url);saved=true;body={...version,updated_at:'t2',terms_schema:{fields:[{...version.terms_schema.fields[0],label:'ذخیره موفق'}]}};}
  else if(saved){status=503;body={detail:'خطای تازه‌سازی'};}
  else if(url.includes('/usage/'))body=[usage];
  else if(url.includes('/deal-type-versions/1/'))body=version;
  else if(url.includes('deal-type-versions'))body=[version];
  else if(url.includes('/deal-types/'))body=[{id:1,displayName:'فروش آزمایشی',isActive:true}];
  return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
 }));
 render(<DealTypes csrfToken=""/>);
 fireEvent.click(await screen.findByRole('button',{name:'مدیریت فروش آزمایشی'}));
 fireEvent.click(await screen.findByRole('button',{name:'ویرایش فرم'}));
 fireEvent.change(await screen.findByRole('textbox',{name:'عنوان مبلغ'}),{target:{value:'ذخیره موفق'}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await screen.findByRole('button',{name:'تنظیم ذخیره موفق'});
 await waitFor(()=>expect(screen.queryByRole('button',{name:'ویرایش فرم'})).toBeNull());
 expect(posts).toEqual(['/crm/api/deal-type-versions/1/save_form/']);
 expect(screen.getByRole('button',{name:'تنظیم ذخیره موفق'})).toBeTruthy();
});
it('clears old usage permission after a failed explicit refresh',async()=>{
 let fail=false;
 vi.stubGlobal('fetch',vi.fn(async(input:string)=>{
  const url=String(input);let body:unknown=[];let status=200;
  if(url.includes('/usage/')){body=fail?{detail:'ارتباط قطع است'}:[usage];if(fail)status=503;}
  else if(url.includes('deal-type-versions'))body=[version];
  else if(url.includes('/deal-types/'))body=[{id:1,displayName:'فروش آزمایشی',isActive:true}];
  return new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
 }));
 render(<DealTypes csrfToken=""/>);
 fireEvent.click(await screen.findByRole('button',{name:'مدیریت فروش آزمایشی'}));
 await screen.findByRole('button',{name:'ویرایش فرم'});
 fail=true;fireEvent.click(screen.getByRole('button',{name:'تازه‌سازی'}));
 await screen.findByText('ارتباط قطع است');
 expect(screen.queryByRole('button',{name:'ویرایش فرم'})).toBeNull();
});
it('keeps central and local unit settings coherent and local fields active',async()=>{
 render(<DealVersionBuilder version={version} usage={usage} catalog={[]} canManage busy={false} onSave={vi.fn()} onDirty={()=>{}}/>);
 fireEvent.click(screen.getByRole('button',{name:'ویرایش فرم'}));
 expect((screen.getByRole('textbox',{name:'واحد مبلغ'}) as HTMLInputElement).disabled).toBe(true);
 fireEvent.click(screen.getByRole('button',{name:'تعریف فیلد جدید'}));
 expect(screen.queryByRole('checkbox',{name:'قابل انتخاب برای نسخه‌های تازه باشد'})).toBeNull();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
