export type PartyRoleDefinition = {code:string;label:string;group:'supplier'|'applicant'|'independent';source:'owners'|'inquiry'|'manual';minimum:number;maximum:number|null;required_at:'negotiation'|'contract'|'signature';signature:boolean;locked:boolean;allow_multiple_groups:boolean;required_fields:string[]};
export type DealBehaviorPolicy = {roles:PartyRoleDefinition[];ownership:{enabled:boolean;from_roles:string[];to_roles:string[];require_positive:boolean;positive_roles?:string[]};supply:'keep'|'stop_linked'|'stop_all'|'end_period';parallel:'keep'|'same_behavior'|'incompatible';conflict_groups:string[];inquiry:'keep'|'complete';commission:{allocation_mode?:'per_role'|'shared_total';enabled:boolean;policy_version?:number;due_days?:number;debtors:{role:string;percent?:string;split:'equal'|'explicit'|'full'}[]};financial_mapping:Record<string,string>;duration:Record<string,string>};
export type BehaviorBase = {id:number;display_name:string;description:string;is_active:boolean;conflict_groups?:string[];commission_config?:DealBehaviorPolicy['commission']|null;revision:number};
export type BehaviorRevision = {id:number;behavior:number;version_number:number;status:'DRAFT'|'PUBLISHED';is_editable?:boolean;usage_count?:number;revision:number;policy:DealBehaviorPolicy};
export type CentralPartyRole = {identifier_editable?:boolean;id:number;code:string;display_name:string;is_active:boolean;revision:number};
export const emptyBehavior = ():DealBehaviorPolicy => ({roles:[],ownership:{enabled:false,from_roles:[],to_roles:[],require_positive:true},supply:'keep',parallel:'keep',conflict_groups:[],inquiry:'keep',commission:{enabled:false,debtors:[]},financial_mapping:{},duration:{}});
export function behaviorSummary(policy:DealBehaviorPolicy, contentHistory?: Array<Record<string, unknown>>) {
 // Signing freezes the live commission policy independently of the original behavior snapshot.
 const frozenFinance = [...(contentHistory || [])].reverse().find(event => event.action === "frozen_finance" && typeof event.enabled === "boolean");
 const commissionEnabled = frozenFinance ? frozenFinance.enabled : policy.commission.enabled;
 const commissionSummary = contentHistory && !frozenFinance
   ? 'ایجاد بدهی کمیسیون تابع تنظیمات مستقل کمیسیون است.'
   : commissionEnabled ? 'بدهی کمیسیون طبق تقسیم انتخابی ایجاد می‌شود.' : 'کمیسیون خودکار ایجاد نمی‌شود.';
 const supply={keep:'عرضه حفظ می‌شود',stop_linked:'فایل مرتبط متوقف می‌شود',stop_all:'همه فایل‌های ملک متوقف می‌شوند',end_period:'دوره عرضه پایان می‌یابد و فایل تازه لازم است'};
 return `${policy.roles.map(r=>`${r.label}: حداقل ${r.minimum.toLocaleString('fa-IR')} مخاطب، ${r.signature?'با امضا':'بدون الزام امضا'}`).join('؛ ')}. ${policy.ownership.enabled?'مالکیت طبق درصدهای تأییدشده منتقل می‌شود؛ ':''}${supply[policy.ownership.enabled?'end_period':policy.supply]}. تقاضا ${policy.inquiry==='complete'?'تکمیل':'باز نگه داشته'} می‌شود. ${commissionSummary}`;
}

export function budgetMappingForType(type?: {published_version?: {behavior_snapshot?: {financial_mapping?: Record<string,string>}};published_versions?: {behavior_snapshot?: {financial_mapping?: Record<string,string>}}[]}) {
  return {...(type?.published_version?.behavior_snapshot?.financial_mapping || type?.published_versions?.[0]?.behavior_snapshot?.financial_mapping || {})} as Record<string,string>;
}
