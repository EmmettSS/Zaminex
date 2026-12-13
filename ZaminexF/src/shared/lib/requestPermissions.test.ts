import { afterEach, expect, it, vi } from 'vitest';
import { apiFetch } from './apiClient';
import { setRequestAccess, canRequestApi, RequestPermissionError } from './requestPermissions';
import { subscribeToToasts } from './utils';
afterEach(() => { setRequestAccess(null); vi.unstubAllGlobals(); });
const configure = (permissions: string[] | null, role = 'consultant') => setRequestAccess({ authenticated: true, role, permissions });
const protectedReads = [
 ['/common/api/numbering-settings/', 'numbering.manage'],
 ['/followups/api/followups/', 'followup.view'], ['/tasks/api/tasks/summary/', 'task.view'],
 ['/common/api/analytics/dashboard/', 'analytics.view'], ['/common/api/activity-log/?days=30', 'activity.view'],
 ['/crm/api/contacts/', 'contact.view'], ['/crm/api/inquiries/9/', 'inquiry.view'],
 ['/crm/api/property-cases/', 'case.view'], ['/crm/api/reviews/', 'property.review_decide'],
 ['/crm/api/deals/', 'deal.view'], ['/crm/api/contracts/', 'contract.view'],
 ['/crm/api/viewings/', 'viewing.view'], ['/crm/api/introductions/', 'introduction.view'],
 ['/crm/api/finance/overview/', 'finance.view'], ['/crm/api/pipelines/', 'pipeline.view'],
 ['/properties/api/properties/9/', 'property.view'], ['/listings/api/listings/', 'listing.view'],
 ['/accounts/staff/', 'staff.manage'], ['/accounts/role-permissions/', 'role.manage'],
 ['/tickets/api/unread-count/', 'ticket.view'],
];
it.each(protectedReads)('never sends denied read %s, including query strings', async (url, permission) => {
 configure([]); const fetch = vi.fn().mockResolvedValue(new Response('{}')); vi.stubGlobal('fetch', fetch);
 const listener = vi.fn(); const stop = subscribeToToasts(listener); listener.mockClear();
 try { await expect(apiFetch(url)).rejects.toBeInstanceOf(RequestPermissionError); expect(fetch).not.toHaveBeenCalled(); expect(listener).not.toHaveBeenCalled(); }
 finally { stop(); }
 configure([permission]); await apiFetch(url); expect(fetch).toHaveBeenCalledTimes(1);
});
it('fails closed while permissions are unknown and for unclassified private API routes', async () => {
 configure(null); vi.stubGlobal('fetch', vi.fn());
 await expect(apiFetch('/tasks/api/tasks/')).rejects.toBeInstanceOf(RequestPermissionError);
 configure(['task.view']); await expect(apiFetch('/crm/api/future-private-resource/')).rejects.toBeInstanceOf(RequestPermissionError);
 expect(fetch).not.toHaveBeenCalled();
});
it('keeps bootstrap, own profile, notifications and form catalogs available without unrelated grants', () => {
 configure([]);
 for (const url of ['/crm/api/me/', '/accounts/staff/me/', '/common/api/notifications/', '/basics/api/catalog/', '/crm/api/workflow-settings/policy/', '/crm/api/dashboard/actions/']) expect(canRequestApi(url)).toBe(true);
 expect(canRequestApi('/tasks/api/tasks/types/')).toBe(false);
 configure(['task.manage']); expect(canRequestApi('/tasks/api/tasks/types/')).toBe(true); expect(canRequestApi('/tasks/api/tasks/')).toBe(false);
});
it.each(['consultant','range_manager','general_manager','internal_manager','finance'])('honors grant/revoke for %s without role bypass', role => {
 configure(['followup.view'], role); expect(canRequestApi('/followups/api/followups/')).toBe(true);
 configure([], role); expect(canRequestApi('/followups/api/followups/')).toBe(false);
});
it('uses the server snapshot for system managers too', () => {
 configure([], 'admin'); expect(canRequestApi('/crm/api/contracts/')).toBe(false);
 configure(['contract.view'], 'admin'); expect(canRequestApi('/crm/api/contracts/')).toBe(true); expect(canRequestApi('/crm/api/unknown/')).toBe(false);
});
it('distinguishes delegated supply routing from inquiry assignment',()=>{
 configure(['property_file.assign']);expect(canRequestApi('/crm/api/property-files/1/referral/','POST',JSON.stringify({subject_type:'listing',assigned_to:4}))).toBe(true);
 expect(canRequestApi('/crm/api/inquiries/1/routing-setup/','POST',JSON.stringify({mode:'manage',decisions:[]}))).toBe(false);
});
it('checks method-specific create, edit, delete and action permissions before network', async () => {
 configure(['property.view']); vi.stubGlobal('fetch', vi.fn());
 for (const [url, method] of [['/properties/api/properties/','POST'], ['/properties/api/properties/1/','PATCH'], ['/properties/api/properties/1/','DELETE'], ['/properties/api/properties/1/archive/','POST']]) await expect(apiFetch(url,{method})).rejects.toBeInstanceOf(RequestPermissionError);
 expect(fetch).not.toHaveBeenCalled(); configure(['property.edit']); expect(canRequestApi('/properties/api/properties/1/','PATCH')).toBe(true); expect(canRequestApi('/properties/api/properties/1/','DELETE')).toBe(false);
});
it('uses operation permissions rather than requiring view for writes, and honors OR form options', () => {
 configure(['contact.manage']); expect(canRequestApi('/crm/api/contacts/','POST')).toBe(true); expect(canRequestApi('/crm/api/contacts/')).toBe(false);
 configure(['inquiry.view']); expect(canRequestApi('/crm/api/scopes/form-options/')).toBe(true); expect(canRequestApi('/crm/api/scopes/')).toBe(false);
});
it('still reports a real server rejection for a locally allowed request', async () => {
 configure(['task.view']); const listener = vi.fn(); const stop = subscribeToToasts(listener); listener.mockClear();
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({detail:'محدوده مجاز نیست'}),{status:403,headers:{'Content-Type':'application/json'}})));
 try { expect((await apiFetch('/tasks/api/tasks/')).status).toBe(403); expect(listener).toHaveBeenCalled(); } finally { stop(); }
});
it('covers additional operation-specific rules without blocking shared lookup endpoints', () => {
 configure(['system.status']); expect(canRequestApi('/crm/api/sms-settings/status/')).toBe(true); expect(canRequestApi('/crm/api/sms-settings/current/')).toBe(false);
 configure(['basics.manage']); expect(canRequestApi('/basics/api/districts/resolve/','POST')).toBe(true);
 configure(['inquiry.share','inquiry.view']); expect(canRequestApi('/crm/api/inquiries/1/share-link/','DELETE')).toBe(true);
 configure(['property.export','property.view','report.view']); expect(canRequestApi('/api/reports/properties/1/export/')).toBe(true);
});
it('requires compound grants and distinguishes status-only from profile edits', () => {
 configure(['property.export']); expect(canRequestApi('/api/reports/properties/1/export/')).toBe(false);
 configure(['staff.status']); expect(canRequestApi('/accounts/staff/1/','PATCH',JSON.stringify({is_active:false,version:2}))).toBe(true);
 expect(canRequestApi('/accounts/staff/1/','PATCH',JSON.stringify({full_name:'آزمایشی'}))).toBe(false);
 configure(['workflow.manage']); expect(canRequestApi('/crm/api/workflow-settings/current/','PATCH',JSON.stringify({automatic_tasks_enabled:true}))).toBe(false);
});
it('rechecks permission before a CSRF retry after a live revocation', async () => {
 configure(['task.manage']);
 const fetch=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({detail:'CSRF Failed: stale'}),{status:403,headers:{'Content-Type':'application/json'}})).mockImplementationOnce(async()=>{configure([]);return new Response('login');});
 vi.stubGlobal('fetch',fetch);
 await expect(apiFetch('/tasks/api/tasks/',{method:'POST',body:'{}'})).rejects.toBeInstanceOf(RequestPermissionError);
 expect(fetch).toHaveBeenCalledTimes(2); expect(fetch.mock.calls.filter(([url])=>url==='/tasks/api/tasks/')).toHaveLength(1);
});
it('does not treat a foreign origin as a shared local endpoint',()=>{
 configure([]); expect(canRequestApi('https://foreign.example/common/api/notifications/')).toBe(false);
});
it('drops access when the refreshed server snapshot revokes the operation',()=>{
 configure(['task.view'], 'admin'); expect(canRequestApi('/tasks/api/tasks/')).toBe(true);
 configure([], 'consultant'); expect(canRequestApi('/tasks/api/tasks/')).toBe(false);
});
it('preserves notes-only personal editing but denies protected fields and read-only roles',()=>{
 configure([], 'internal_manager'); expect(canRequestApi('/accounts/staff/me/','PATCH','{"notes":"آزمایشی"}')).toBe(true);
 expect(canRequestApi('/accounts/staff/me/','PATCH','{"full_name":"آزمایشی"}')).toBe(false);
 configure(['profile.edit'], 'consultant'); expect(canRequestApi('/accounts/staff/me/','PATCH','{"notes":"آزمایشی"}')).toBe(false);
});
it('requires the share grant before reading the private share-link status',()=>{
 configure(['inquiry.view']); expect(canRequestApi('/crm/api/inquiries/1/share-link/')).toBe(false);
 configure(['inquiry.view','inquiry.share']); expect(canRequestApi('/crm/api/inquiries/1/share-link/')).toBe(true);
});

it.each(['case.create','case.appraise','property.create','property.edit','inquiry.manage','listing.create','listing.edit'])('allows registration coverage only with an effective operation grant: %s', grant => {
 configure([]); expect(canRequestApi('/crm/api/scopes/registration-options/')).toBe(false);
 configure([grant]); expect(canRequestApi('/crm/api/scopes/registration-options/')).toBe(true);
 expect(canRequestApi('/crm/api/scopes/registration-options/', 'POST')).toBe(false);
 configure(['scope.view']); expect(canRequestApi('/crm/api/scopes/registration-options/')).toBe(false);
});

it('requires every grant before requesting case supply referrals', () => {
 const url='/crm/api/property-cases/27/supply-referrals/';
 const all=['case.view','listing.view','listing.create','property_file.assign'];
 configure(all,'range_manager');expect(canRequestApi(url,'POST')).toBe(true);
 for(const missing of all){configure(all.filter(code=>code!==missing),'range_manager');expect(canRequestApi(url,'POST')).toBe(false);}
 configure(['case.view','listing.view']);expect(canRequestApi(url)).toBe(true);
 configure(['listing.view']);expect(canRequestApi(url)).toBe(false);
 configure(['case.view']);expect(canRequestApi(url)).toBe(false);
});

it('permits explicit self supply creation with every operation grant while preserving manual assignment requirements',()=>{
 const url='/crm/api/property-cases/27/supply-referrals/';
 const grants=['case.view','case.appraise','property.view','listing.view','listing.create','listing.edit'];
 const body=JSON.stringify({create_for_self:true,deal_type:3,sales_range:1});
 configure(grants);expect(canRequestApi(url,'POST',body)).toBe(true);
 expect(canRequestApi(url,'POST',JSON.stringify({deal_type:3,sales_range:1}))).toBe(false);
 for(const code of grants){configure(grants.filter(grant=>grant!==code));expect(canRequestApi(url,'POST',body)).toBe(false);}
});

it('requires the effective create grant for initial inquiry routing options',()=>{
 configure([], 'internal_manager');expect(canRequestApi('/crm/api/inquiries/intake-options/','POST')).toBe(false);
 configure(['case.create']);expect(canRequestApi('/crm/api/inquiries/intake-options/','POST')).toBe(true);
 configure(['inquiry.view']);expect(canRequestApi('/crm/api/inquiries/intake-options/','POST')).toBe(false);
});

it('allows post-save routing only with an effective operation grant',()=>{
 configure(['case.create'],'admin');expect(canRequestApi('/crm/api/inquiries/8/routing-setup/','POST')).toBe(false);
 for(const grant of ['case.assign','inquiry.manage']){configure([grant]);expect(canRequestApi('/crm/api/inquiries/8/routing-setup/','POST')).toBe(true);}
 configure([],'general_manager');expect(canRequestApi('/crm/api/inquiries/8/routing-setup/','POST')).toBe(false);
});

it('requires the independent username grant and system manager for sending changes',()=>{
 const url='/accounts/staff/7/set-username/';
 configure(['staff.username'],'admin');expect(canRequestApi(url,'POST')).toBe(true);
 configure(['consultant.manage'],'admin');expect(canRequestApi(url,'POST')).toBe(false);
 configure(['staff.username'],'general_manager');expect(canRequestApi(url,'POST')).toBe(false);
 configure(null,'admin');expect(canRequestApi(url,'POST')).toBe(false);
});

it('gates automation settings independently for reads and protected writes',()=>{
 const url='/crm/api/workflow-settings/notifications/';
 configure(['notification.manage']);
 expect(canRequestApi(url)).toBe(true);
 expect(canRequestApi(url,'PATCH',JSON.stringify({automation_preferences:{}}))).toBe(false);
 configure(['automation.manage']);
 expect(canRequestApi(url)).toBe(true);
 expect(canRequestApi(url,'PATCH',JSON.stringify({automatic_tasks_enabled:false}))).toBe(true);
 expect(canRequestApi(url,'PATCH',JSON.stringify({notification_preferences:{}}))).toBe(false);
 configure([]);
 expect(canRequestApi(url)).toBe(false);
});
it.each(['images', 'videos'])('allows initial %s with create/appraise but keeps deletion protected', (media) => {
 for (const permission of ['property.create', 'case.appraise']) {
  configure([permission]);
  expect(canRequestApi(`/properties/api/properties/9/${media}/`, 'POST')).toBe(true);
  expect(canRequestApi(`/properties/api/properties/9/${media}/1/`, 'DELETE')).toBe(false);
 }
 configure([]);
 expect(canRequestApi(`/properties/api/properties/9/${media}/`, 'POST')).toBe(false);
});
