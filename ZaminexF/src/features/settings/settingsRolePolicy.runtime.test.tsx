// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { pageIsAllowed, permissionIsAllowed, PermissionProvider } from '../../shared/lib/permissions';
import AppRouter from '../../app/App';
import { buildAppPath } from '../../shared/lib/appRouting';
import { SettingsPage } from './pages/SettingsPage';
import { SmsSettings } from './components/SmsSettings';
import { getSettingsEntries } from '../../shared/lib/navigation';
import type { Page, Role } from '../../shared/lib/types';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it.each<Role>(['consultant', 'range_manager', 'internal_manager', 'general_manager', 'admin'])('keeps personal security accessible without profile.edit for %s', role => {
 expect(pageIsAllowed('my-profile-security', role, [])).toBe(true);
 expect(pageIsAllowed('guide', role, [])).toBe(true);
});
it.each<Role>(['consultant','range_manager','internal_manager','general_manager'])('allows explicit technical grants and denies absent grants for %s', role => {
 expect(permissionIsAllowed('sms.manage', role)).toBe(true);
 expect(pageIsAllowed('settings-login-options', role, [])).toBe(false);
 expect(pageIsAllowed('settings-login-options', role, ['sms.manage'])).toBe(true);
 expect(permissionIsAllowed('login.settings', role)).toBe(true);
 expect(permissionIsAllowed('role.manage', role)).toBe(true);
});
it('separates archive menu from technical settings and supports revoke', () => {
 expect(getSettingsEntries('range_manager', ['sms.archive']).map(x => x.page)).toContain('settings-login-options');
 expect(getSettingsEntries('range_manager', []).map(x => x.page)).not.toContain('settings-login-options');
 expect(pageIsAllowed('settings-login-options','range_manager',['login.settings'])).toBe(true);
 expect(pageIsAllowed('settings-login-options','general_manager',['system.status'])).toBe(true);
});
it('archive-only rendering never fetches configuration or exposes keys', async () => {
 const fetcher = vi.fn(async (_url: unknown) => new Response(JSON.stringify({count:0, results:[]})));
 vi.stubGlobal('fetch', fetcher);
 render(<SmsSettings csrfToken="test-only" archiveOnly />);
 await waitFor(() => expect(fetcher).toHaveBeenCalled());
 expect(fetcher.mock.calls.every(args => String(args[0]).includes('sms-archive'))).toBe(true);
 expect(screen.queryByText('ذخیره تنظیمات پیامک')).toBeNull();
 expect(screen.queryByRole('tab', {name:'SMS.ir'})).toBeNull();
});

it('general manager sees only status and cannot change login method', async () => {
 const fetcher = vi.fn(async (url: unknown) => new Response(JSON.stringify(String(url).includes('login-options') ? {method:'password',smsConfigured:true} : {notification_enabled:true,smsir_configured:true,kavenegar_configured:false})));
 vi.stubGlobal('fetch', fetcher);
 render(<PermissionProvider role="general_manager" permissions={['system.status']}><SettingsPage page="settings-login-options" role="general_manager" navigate={vi.fn()} csrfToken="test-only" /></PermissionProvider>);
 await screen.findByText('تنظیم شده');
 expect((screen.getByRole('button', {name:/ذخیره گزینه ورود/}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.queryByRole('tab', {name:'پیامک'})).toBeNull();
 expect(fetcher.mock.calls.every(([url]) => !String(url).includes('/current/') && !String(url).includes('reveal-key'))).toBe(true);
});

it.each(['company.edit','login.settings','sms.manage','basics.manage','finance.manage','role.manage'])('makes formerly locked %s cells grantable and revocable', async code => {
 const roles=['GENERAL_MANAGER','INTERNAL_MANAGER','RANGE_MANAGER','AGENT','FINANCE'];
 const grants: Record<string, string[]> = Object.fromEntries(roles.map(role => [role, []]));
 const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => {
   if (init?.method === 'PATCH') { const body=JSON.parse(String(init.body)); grants[body.role]=body.permissions; }
   return new Response(JSON.stringify({permissions:[{code,label:code,group:'آزمایشی',groupOrder:1,order:1}], roles:roles.map(role => ({code:role,name:role,isLocked:false,permissions:grants[role]}))}));
 });
 vi.stubGlobal('fetch', fetcher);
 render(<PermissionProvider role="admin" permissions={['role.manage']}><SettingsPage page="settings-permissions" role="admin" navigate={vi.fn()} csrfToken="test-only" /></PermissionProvider>);
 for (const role of roles) {
   const checkbox=await screen.findByRole('checkbox',{name:`${code} برای ${role}`}) as HTMLInputElement;
   expect(checkbox.disabled).toBe(false);
   fireEvent.click(checkbox);
   await waitFor(() => expect(grants[role]).toContain(code));
   await waitFor(() => expect(checkbox.disabled).toBe(false));
   fireEvent.click(checkbox);
   await waitFor(() => expect(grants[role]).not.toContain(code));
 }
});

it('shows archive-only access inside login and SMS without a separate settings tab', async () => {
 const fetcher=vi.fn(async (_url:unknown) => new Response(JSON.stringify({count:0,results:[]})));
 vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider role="range_manager" permissions={['sms.archive']}><SettingsPage page="settings-login-options" role="range_manager" navigate={vi.fn()} csrfToken="test-only" /></PermissionProvider>);
 await waitFor(() => expect(fetcher).toHaveBeenCalled());
 expect(screen.getByRole('tab', {name:'پیامک'})).toBeTruthy();
 expect(screen.queryByRole('tab', {name:'آرشیو پیامک‌ها'})).toBeNull();
 expect(screen.queryByRole('tab',{name:'روش ورود'})).toBeNull();
 expect(screen.queryByText('ذخیره تنظیمات پیامک')).toBeNull();
 expect(fetcher.mock.calls.every(([url]) => String(url).includes('sms-archive'))).toBe(true);
});

it.each([
 ['crm-settings','workflow.manage','/workflow-settings/current/'],
 ['settings-notifications','notification.manage','/workflow-settings/notifications/'],
 ['settings-permissions','role.manage','/accounts/role-permissions/'],
 ['settings-ranges','scope.view','/accounts/ranges/'],
 ['settings-login-options','sms.archive','/sms-archive/'],
 ['settings-login-options','sms.manage','/sms-settings/current/'],
 ['settings-login-options','login.settings','/accounts/login-options/'],
] as const)('connects %s to its endpoint with only %s and unmounts after revoke', async (page, code, endpoint) => {
 const fetcher = vi.fn(async (url: unknown) => new Response(JSON.stringify(
   String(url).includes('role-permissions') ? {permissions:[],roles:[]} :
   String(url).includes('/ranges/') ? [] :
   String(url).includes('sms-archive') ? {count:0,results:[]} :
   String(url).includes('notifications/') ? {notification_catalog:[],notification_preferences:{},automatic_tasks_enabled:true,automatic_followups_enabled:true} :
   {method:'password',smsConfigured:true,notification_enabled:false,notification_public_base_url:'',updated_at:'test-only'}
 )));
 vi.stubGlobal('fetch',fetcher);
 const props={page:page as Page,role:'consultant' as Role,navigate:vi.fn(),csrfToken:'test-only'};
 const view=render(<PermissionProvider role="consultant" permissions={[code]}><SettingsPage {...props}/></PermissionProvider>);
 expect(getSettingsEntries('consultant',[code]).some(item=>item.page===page)).toBe(true);
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).includes(endpoint))).toBe(true));
 view.rerender(<PermissionProvider role="consultant" permissions={[]}><SettingsPage {...props}/></PermissionProvider>);
 expect(screen.getByRole('alert').textContent).toContain('شما به این صفحه دسترسی ندارید');
});
it.each(['basics.property_types','dealtype.manage','contract_template.manage'])('keeps explicit base data grant %s reachable outside role defaults',code=>{
 const page=code==='basics.property_types'?'manage-property-types':code==='dealtype.manage'?'crm-deal-types':'settings-contract-templates';
 expect(getSettingsEntries('consultant',[code]).some(item=>item.page===page)).toBe(true);
 expect(pageIsAllowed(page,'consultant',[code])).toBe(true);
 expect(pageIsAllowed(page,'consultant',[])).toBe(false);
});

it.each([
 ['settings-notifications','notification.manage','/workflow-settings/notifications/'],
 ['crm-settings','workflow.manage','/workflow-settings/current/'],
 ['settings-login-options','sms.archive','/sms-archive/'],
 ['settings-permissions','role.manage','/accounts/role-permissions/'],
] as const)('opens the real application route %s after grant %s', async (page,code,endpoint) => {
 window.history.replaceState({},'',buildAppPath(page));
 const fetcher=vi.fn(async (url:unknown) => new Response(JSON.stringify(
   String(url).includes('/crm/api/me/') ? {permissions:[code]} :
   String(url).includes('role-permissions') ? {permissions:[],roles:[]} :
   String(url).includes('notifications/') && String(url).includes('workflow-settings') ? {notification_catalog:[],notification_preferences:{},automatic_tasks_enabled:true,automatic_followups_enabled:true} :
   String(url).includes('workflow-settings/current') ? {updated_at:'2026-11-17T00:00:00Z'} :
   String(url).includes('sms-archive') ? {count:0,results:[]} : []
 )));
 vi.stubGlobal('fetch',fetcher);
 render(<AppRouter initialData={{isAuthenticated:true,role:'consultant',permissions:[code],csrfToken:'test-only',userName:'آزمایشی',loginUrl:'/accounts/login/',logoutUrl:'/accounts/logout/',currentConsultantId:'1',initialPage:page,next:'/'}} />);
 await waitFor(()=>expect(fetcher.mock.calls.some(([url])=>String(url).includes(endpoint))).toBe(true));
 expect(screen.queryByText('شما به این صفحه دسترسی ندارید.')).toBeNull();
});
it('opens range creation without granting range list visibility',async()=>{
 const fetcher=vi.fn(async()=>new Response(JSON.stringify({managers:[],members:[]})));
 vi.stubGlobal('fetch',fetcher);
 render(<PermissionProvider role="consultant" permissions={['scope.create']}><SettingsPage page="settings-ranges" role="consultant" navigate={vi.fn()} csrfToken="test-only" /></PermissionProvider>);
 expect(await screen.findByRole('button',{name:/افزودن رنج/})).toBeTruthy();
 expect(screen.getByText('مجوز مشاهده فهرست رنج‌ها را ندارید.')).toBeTruthy();
});
