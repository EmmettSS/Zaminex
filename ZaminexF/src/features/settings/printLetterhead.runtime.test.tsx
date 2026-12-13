// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import ContractTemplatesPage from '../crm/pages/ContractTemplatesPage';
import {SettingsPage} from './pages/SettingsPage';
afterEach(()=>{cleanup();vi.unstubAllGlobals();vi.restoreAllMocks();});
it('lets the general manager submit a logo and description as multipart settings',async()=>{
 vi.stubGlobal('URL',class extends URL {static createObjectURL(){return 'blob:test';}static revokeObjectURL(){}});
 const fetch=vi.fn(async(input:any,init?:any)=>new Response(JSON.stringify(String(input).includes('company-settings')?{companyName:'مجموعه آزمایشی',printLogo:'',printDescription:'توضیح موجود'}:[])));vi.stubGlobal('fetch',fetch);
 render(<SettingsPage page="settings-workspace" navigate={vi.fn()} role="admin" csrfToken=""/>);
 const upload=await screen.findByLabelText('لوگوی مجموعه');
 const file=new File(['logo'],'logo.png',{type:'image/png'});
 fireEvent.change(upload,{target:{files:[file]}});
 fireEvent.click(screen.getByRole('button',{name:'ذخیره تغییرات'}));
 await waitFor(()=>expect(fetch.mock.calls.some(([,init])=>init?.method==='PATCH')).toBe(true));
 const body=fetch.mock.calls.find(([,init])=>init?.method==='PATCH')![1].body as FormData;
 expect(body.get('printLogo')).toBe(file);expect(body.get('printDescription')).toBe('توضیح موجود');
});

it('renders contract configuration independently without settings tabs',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>new Response(JSON.stringify([]))));
 render(<ContractTemplatesPage csrfToken=""/>);
 expect(screen.getByRole('heading', {name:'تنظیمات قراردادها', level:1})).toBeTruthy();
 expect(screen.queryByRole('tablist', {name:'بخش‌های تنظیمات'})).toBeNull();
 expect(screen.getByRole('combobox',{name:'نوع معامله تنظیمات قرارداد'})).toBeTruthy();
 expect(screen.queryByRole('dialog')).toBeNull();
 expect(screen.queryByText('اطلاعات شرکت')).toBeNull();
});

import { renderWithPermissions as render } from "../../shared/testing/renderWithPermissions";
