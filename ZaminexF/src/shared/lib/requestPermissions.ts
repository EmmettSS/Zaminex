/** Client preflight only. The server remains authoritative for object scope and races. */
export type RequestAccess = { authenticated: boolean; role?: string | null; permissions: readonly string[] | null };
type Requirement = readonly string[]; // Any one grant; [] means an explicitly shared endpoint.
let access: RequestAccess | null = null;
const listeners = new Set<() => void>();
export const getRequestAccess = () => access;
export function subscribeRequestAccess(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function setRequestAccess(value: RequestAccess | null) {
  if (JSON.stringify(access) === JSON.stringify(value)) return;
  access = value ? { ...value, permissions: value.permissions ? [...value.permissions] : null } : null;
  listeners.forEach(listener => listener());
}
export class RequestPermissionError extends Error {
  readonly code = 'client_permission_denied';
  constructor() { super('این عملیات برای حساب شما مجاز نیست.'); this.name = 'RequestPermissionError'; }
}
const readMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
const caseActions: Record<string, Requirement> = {
  accept_lead: ['case.accept_lead'], assign: ['case.assign'], assign_case: ['case.assign'],
  change_assignee: ['case.assign_appraiser', 'case.assign'], change_owner: ['case.assign_owner', 'case.assign'],
  change_appraiser: ['case.assign_appraiser', 'case.assign'], reopen_appraisal: ['case.reopen'],
  reopen_for_correction: ['case.reopen'], review: ['property.review_decide'], review_property: ['property.review_decide'],
  review_legacy: ['case.assign'], save_workspace: ['case.appraise'], submit_review: ['case.appraise'],
  submit_property_for_review: ['case.appraise'], finalize_appraisal: ['case.appraise'],
  decide_withdrawal: ['case.assign'], change_deadline: ['case.assign'], decide_extension: ['case.assign'],
  transfer_scope: ['case.assign'], mark_duplicate: ['case.assign'], change_status: ['case.assign'],
  change_case_status: ['case.assign'], set_property_title: ['case.view'], set_title: ['case.view'],
};
const crmReads: Record<string, Requirement> = {
  contacts: ['contact.view'], scopes: ['scope.view'], 'scope-memberships': ['scope.view'],
  'property-cases': ['case.view'], inquiries: ['inquiry.view'], properties: ['property.view'],
  listings: ['listing.view'], 'property-files': ['listing.view'], 'crm-listings': ['listing.view'], explore: ['listing.view'],
  reviews: ['property.review_decide'], introductions: ['introduction.view'], viewings: ['viewing.view'], deals: ['deal.view'],
  contracts: ['contract.view'], 'contract-templates': ['contract_template.manage'],
  commissions: ['finance.view'], payments: ['finance.view'], finance: ['finance.view'],
  'commission-policies': ['finance.view','finance.policy'], pipelines: ['pipeline.view'],
  reports: ['report.view','analytics.view','finance.view'], staff: ['staff.manage'],
  'deal-types': [], 'deal-type-versions': [], 'deal-behaviors': [], 'deal-behavior-revisions': [], 'deal-party-roles': [],
  'sms-settings': ['sms.manage'], 'sms-archive': ['sms.archive'],
  withdrawals: [], reschedules: [],
};
const crmWrites: Record<string, Requirement> = {
  contacts: ['contact.manage'], introductions: ['introduction.manage'], viewings: ['viewing.manage'], deals: ['deal.manage'],
  contracts: ['contract.manage'], 'contract-templates': ['contract_template.manage'],
  'commission-policies': ['finance.policy'], commissions: ['finance.manage'], payments: ['finance.manage'],
  reviews: ['property.review_decide'], 'deal-types': ['dealtype.manage'], 'deal-type-versions': ['dealtype.manage'],
  'deal-behaviors': ['dealtype.manage'], 'deal-behavior-revisions': ['dealtype.manage'], 'deal-party-roles': ['dealtype.manage'],
  'sms-settings': ['sms.manage'], withdrawals: ['case.assign'], reschedules: ['case.assign'],
};

/** null is deliberately unclassified: new private APIs cannot silently bypass preflight. */
export function requestPermissionRequirement(url: string, method = 'GET', body?: RequestInit['body']): Requirement | null {
  const path = new URL(url, 'http://request.local').pathname;
  const read = readMethods.has(method.toUpperCase());
  const parts = path.split('/').filter(Boolean);
  const action = (parts.at(-1) || '').replaceAll('-', '_');
  const payload = requestPayload(body);
  if (/^\/accounts\/(login|logout|sms-login)(\/|$)/.test(path)) return [];
  if (path === '/accounts/me/permissions/' || path === '/crm/api/me/') return read ? [] : null;
  if (/^\/accounts\/(staff|consultants|admins)\/(?:me\/)?change-password\/$/.test(path)) return [];
  if (/^\/accounts\/(staff|consultants|admins)\/me\//.test(path)) {
    return read || action === 'change_password' || Object.keys(payload).every(key => key === 'notes') ? [] : ['profile.edit'];
  }
  if (/^\/accounts\/(staff|consultants|admins)\//.test(path) || /^\/crm\/api\/staff\//.test(path)) {
    if (read) return ['staff.manage'];
    if (action === 'set_username') return ['staff.username'];
    if (action === 'set_password') return ['consultant.password_reset'];
    if (method === 'DELETE') return ['staff.delete'];
    return method === 'POST' && parts.length <= (parts[0] === 'crm' ? 3 : 2) ? ['staff.create'] : ('is_active' in payload && Object.keys(payload).every(key => ['is_active','version'].includes(key)) ? ['staff.status'] : ['consultant.manage']);
  }
  if (path.startsWith('/accounts/role-permissions/')) return ['role.manage'];
  if (path.startsWith('/accounts/range-users/')) return ['scope.create','scope.edit'];
  if (path.startsWith('/accounts/ranges/')) return [read ? 'scope.view' : method === 'DELETE' ? 'scope.delete' : method === 'POST' ? 'scope.create' : 'scope.edit'];
  if (/^\/accounts\/(login-options|crm-entry-settings)\//.test(path)) return read && parts[1] === 'login-options' ? ['login.settings','system.status'] : ['login.settings'];
  if (/^\/api\/reports\/properties\//.test(path)) return [action === 'export' || action === 'export_pdf' ? 'property.export' : 'property.view'];
  if (parts[0] === 'crm' && parts[1] === 'api') {
    const resource = parts[2];
    if (['dashboard','crm-dashboard'].includes(resource)) {
      if (read && action === 'actions') return [];
      return read ? (action === 'reports' ? ['report.view','analytics.view','finance.view'] : ['analytics.view']) : null;
    }
    if (resource === 'workflow-settings') {
      if (read && action === 'policy') return [];
      return action === 'notifications' ? ['notification.manage', 'automation.manage'] : ['workflow.manage'];
    }
    if (resource === 'scopes' && read) {
      if (action === 'registration_options') return ['case.create','case.appraise','property.create','property.edit','inquiry.manage','listing.create','listing.edit'];
      if (action === 'form_options') return ['case.view','case.create','inquiry.view','inquiry.manage','case.assign','pipeline.view'];
      if (action === 'assignable_staff') return ['case.assign'];
    }
    if (resource === 'scope-memberships' && read && action === 'form_options') return ['inquiry.view'];
    if (['property-cases','inquiries'].includes(resource)) {
      if (resource === 'property-cases' && action === 'supply_referrals') return read ? ['listing.view'] : ['listing.create'];
      if (read && resource === 'property-cases' && action === 'owner_options') return ['case.assign_owner','case.assign'];
      if (read) return resource === "inquiries" && action === "share_link" ? ["inquiry.share"] : crmReads[resource];
      if (['accept_assignment','reject_assignment'].includes(action)) return crmReads[resource];
      if (action === 'request_extension') return ['case.assign','case.assign_owner','case.assign_appraiser'];
      if (action === 'personal_name') return crmReads[resource];
      if (resource === 'inquiries') {
        if (action === 'intake_options' && method === 'POST') return ['case.create'];
        if (action === 'routing_setup') return payload.mode === 'manage' ? ['case.assign'] : ['inquiry.manage','case.assign'];
        if (action === 'save_needs' || ['PATCH','PUT'].includes(method)) return ['inquiry.manage'];
        if (action === 'introduce') return ['introduction.manage'];
        if (action === 'share_link') return ['inquiry.share'];
      }
      if (method === 'POST' && parts.length === 3) return ['case.create'];
      return caseActions[action] ?? null;
    }
    if (resource === 'sms-settings' && action === 'status') return ['system.status'];
    if (resource === 'deal-type-versions' && action === 'usage') return ['dealtype.manage'];
    if (resource === 'properties' && action === 'listings') return [read ? 'listing.view' : 'listing.create'];
    if (['listings','property-files','crm-listings'].includes(resource) && ['referral','pause_supply'].includes(action)) return [read ? 'listing.view' : action === 'pause_supply' ? 'listing.status' : 'property_file.assign'];
    if (['listings','property-files','crm-listings'].includes(resource) && !read) return [(method === 'POST' && parts.length === 3) || ['save_property_file','save_listing'].includes(action) ? 'listing.create' : 'listing.edit'];
    if (resource === 'scopes' || resource === 'scope-memberships') return read ? crmReads[resource] : null;
    return (read ? crmReads[resource] : crmWrites[resource]) ?? null;
  }
  if (parts[0] === 'common' && parts[1] === 'api') {
    const resource = parts[2];
    if (['notifications','navigation-usage'].includes(resource)) return [];
    if (['login-stats','document-search','geocode','districts','company-settings'].includes(resource) && read && !path.includes('/manage/')) return [];
    if (resource === 'districts') return ['basics.manage'];
    if (resource === 'ai-settings') return ['ai.manage'];
    if (resource === 'ai-availability' && read) return ['property.view', 'consultant.analytics'];
    if (resource === 'numbering-settings') return ['numbering.manage'];
    if (resource === 'company-settings') return ['company.edit'];
    if (resource === 'password-reset-request') return [];
    if (resource === 'admin-password-change') return ['consultant.password_reset'];
    if (resource === 'activity-log') return [read ? 'activity.view' : 'activity.delete'];
    if (resource === 'analytics') {
      if (['staff','consultants'].includes(parts[3])) return ['consultant.analytics'];
      return [{ dashboard:'analytics.view', properties:'property.view', listings:'listing.view' }[parts[3]] || 'analytics.view'];
    }
    if (resource === 'ai') return parts[3] === 'property' ? ['property.view'] : ['consultant.analytics'];
    return null;
  }
  if (parts[0] === 'basics' && parts[1] === 'api') {
    const resource = parts[2];
    if (resource === 'districts' && action === 'range_options') return read ? ['scope.edit'] : null;
    if (resource === 'term-fields') return read ? ['dealtype.manage','listing.view','listing.create'] : ['dealtype.manage'];
    if (read && ['catalog','locations','schema','property-types','property-usages','deal-types','attributes','attribute-categories','property-type-attributes','deal-type-attributes','provinces','cities','districts','marketing-channels'].includes(resource)) return [];
    if (resource === 'districts' && action === 'resolve') return ['basics.manage'];
    if (['property-types','property-usages'].includes(resource)) return ['basics.property_types'];
    if (['attributes','attribute-categories','property-type-attributes','deal-type-attributes'].includes(resource)) return ['basics.attributes'];
    if (resource === 'deal-types' || resource === 'term-fields') return ['dealtype.manage'];
    if (resource === 'marketing-channels') return ['channels.publish','channels.incoming'];
    if (['provinces','cities','districts'].includes(resource)) return ['basics.manage'];
    return null;
  }
  if (parts[0] === 'tasks' && parts[1] === 'api' && parts[2] === 'tasks') return read ? (action === 'types' ? ['task.view','task.manage'] : ['task.view']) : ['task.manage'];
  if (parts[0] === 'followups' && parts[1] === 'api' && parts[2] === 'followups') return [read ? 'followup.view' : 'followup.manage'];
  if (parts[0] === 'tickets' && parts[1] === 'api') {
    if (action === 'export') return ['ticket.export'];
    if (parts[2] === 'property-file-inquiries') return [];
    if (['recipients','subjects','meta'].includes(parts[2])) return ['ticket.view','ticket.create'];
    return [!read && method === 'POST' && parts.length === 3 ? 'ticket.create' : 'ticket.view'];
  }
  if (parts[0] === 'property-files' && parts[1] === 'api' && parts[2] === 'public') return read ? [] : null;
  if (['properties','listings','property-files'].includes(parts[0]) && parts[1] === 'api') {
    const property = parts[0] === 'properties';
    if (read) return [property ? 'property.view' : 'listing.view'];
    if (property) {
      if (method === 'DELETE' && parts.length === 4) return ['property.delete'];
      if (['archive','unarchive'].includes(action)) return ['property.archive'];
      if (['approve','reject','review'].includes(action)) return ['property.review_decide'];
      if (method === 'POST' && parts.length === 5 && ['images', 'videos'].includes(action)) return ['property.create', 'case.appraise', 'property.edit'];
      if (action === 'appraisal_report') return ['property.appraisal'];
      return [(method === 'POST' && parts.length === 3) || action === 'draft' ? 'property.create' : 'property.edit'];
    }
    if (['transition','pause','archive','unarchive','sold','mark_sold','set_status','approve','reject'].includes(action)) return ['listing.status'];
    if (action === 'assign') return ['property_file.assign'];
    return [method === 'POST' && parts.length === 3 ? 'listing.create' : 'listing.edit'];
  }
  return null;
}
function requestPayload(body?: RequestInit['body']): Record<string, unknown> {
  if (typeof body === 'string') { try { const data = JSON.parse(body); return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; } catch { return {}; } }
  if (typeof FormData !== 'undefined' && body instanceof FormData) return Object.fromEntries(body.entries());
  return {};
}
export function canRequestApi(url: string, method = 'GET', body?: RequestInit['body']): boolean {
  // Standalone consumers/tests can omit configuration. The app configures before render.
  if (!access) return true;
  method = method.toUpperCase();
  const base = typeof window === 'undefined' ? 'http://request.local' : window.location.origin;
  if (new URL(url, base).origin !== base) return false;
  const required = requestPermissionRequirement(url, method, body);
  if (required === null) return false;
  const path = new URL(url, 'http://request.local').pathname;
  const allowed = (codes: readonly string[]) => !codes.length || Boolean(access?.authenticated && codes.some(code => access?.permissions?.includes(code)));
  if (!allowed(required)) return false;
  // Compound server contracts require every group, not an accidental OR of all grants.
  if (/^\/crm\/api\/property-cases\/[^/]+\/supply-referrals\/$/.test(path)) {
    const ownSupply = requestPayload(body).create_for_self === true;
    const codes = readMethods.has(method) ? ['case.view','listing.view'] : ownSupply
      ? ['case.view','case.appraise','property.view','listing.view','listing.create','listing.edit']
      : ['case.view','listing.view','listing.create','property_file.assign'];
    if (!codes.every(code => allowed([code]))) return false;
  }
  if (/^\/api\/reports\/properties\//.test(path) && (!allowed(['property.view']) || !allowed(['report.view','analytics.view']))) return false;
  if (/^\/crm\/api\/properties\/[^/]+\/listings\/$/.test(path) && readMethods.has(method) && !allowed(['property.view'])) return false;
  if (path.startsWith('/crm/api/inquiries/') && path.endsWith('/share-link/') && !allowed(['inquiry.view'])) return false;
  if (/^\/accounts\/(staff|consultants)\/[^/]+\/set-username\/$/.test(path) && access.role !== 'admin') return false;
  const payload = requestPayload(body);
  if (!readMethods.has(method) && path === '/crm/api/workflow-settings/current/' && ['listing_sms_title_template','notification_preferences'].some(key => key in payload) && !allowed(['notification.manage'])) return false;
  if (!readMethods.has(method) && ['/crm/api/workflow-settings/current/','/crm/api/workflow-settings/notifications/'].includes(path)) {
    if (['automation_preferences','automatic_followups_enabled','automatic_tasks_enabled'].some(key=>key in payload) && !allowed(['automation.manage'])) return false;
    if (['listing_sms_title_template','notification_preferences'].some(key=>key in payload) && !allowed(['notification.manage'])) return false;
  }
  if (path.endsWith('/accept_lead/') && payload.assigned_to && !allowed(['case.assign'])) return false;
  if (path.match(/^\/accounts\/(staff|consultants)\/me\/$/) && !readMethods.has(method) && ['consultant','range_manager'].includes(access.role || '')) return false;
  return true;
}
export function assertRequestPermission(url: string, method?: string, body?: RequestInit['body']) {
  if (!canRequestApi(url, method, body)) throw new RequestPermissionError();
}
