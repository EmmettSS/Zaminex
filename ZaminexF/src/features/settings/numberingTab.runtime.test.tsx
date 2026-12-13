// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import {SettingsPage} from './pages/SettingsPage';
import {PermissionProvider} from '../../shared/lib/permissions';
import {getSettingsEntries} from '../../shared/lib/navigation';
import {buildAppPath,parseAppLocation} from '../../shared/lib/appRouting';
import {pageIsAllowed} from '../../shared/lib/permissions';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('has a dedicated permission-controlled tab and URL',()=>{
 expect(getSettingsEntries('general_manager',['numbering.manage']).some(e=>e.page==='settings-numbering')).toBe(true);
 expect(getSettingsEntries('admin',[]).some(e=>e.page==='settings-numbering')).toBe(false);
 expect(pageIsAllowed('settings-numbering','admin',[])).toBe(false);
 expect(buildAppPath('settings-numbering')).toBe('/app/settings/numbering/');
 expect(parseAppLocation('/app/settings/numbering/','','settings-workspace').page).toBe('settings-numbering');
});
it('loads numbering in its own tab without loading company settings',async()=>{
 const fetch=vi.fn(async()=>new Response(JSON.stringify({prefix:'ZF',nextNumber:'ZF-3334'})));vi.stubGlobal('fetch',fetch);
 render(<PermissionProvider permissions={['numbering.manage']}><SettingsPage page="settings-numbering" role="general_manager" navigate={vi.fn()} csrfToken=""/></PermissionProvider>);
 await screen.findByDisplayValue('ZF');
 expect(screen.getByRole('tab',{name:'شماره‌گذاری'}).getAttribute('aria-selected')).toBe('true');
 expect(screen.queryByRole('heading',{name:'اطلاعات شرکت'})).toBeNull();
 expect(fetch.mock.calls.some(call=>String(call[0]).includes('company-settings'))).toBe(false);
});
it('does not load numbering in workspace',async()=>{
 const fetch=vi.fn(async()=>new Response('{}'));vi.stubGlobal('fetch',fetch);
 render(<PermissionProvider permissions={['numbering.manage']}><SettingsPage page="settings-workspace" role="general_manager" navigate={vi.fn()} csrfToken=""/></PermissionProvider>);
 await screen.findByText('اطلاعات شرکت');
 expect(screen.queryByRole('heading',{name:'شماره‌گذاری پرونده‌ها و اسناد'})).toBeNull();
 expect(fetch.mock.calls.some(call=>String(call[0]).includes('numbering-settings'))).toBe(false);
});
