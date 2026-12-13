import { Checkbox } from '../../../app/components/ui/checkbox';
import { UnifiedSelect } from '../../../shared/components/ui/UnifiedSelect';
import { FieldHint } from '../../../shared/components/ui/FieldHint';
import { inputCls } from './CrmUIKit';
import { RuleField, RuleHelp } from './RuleHelp';
import { ruleCheckboxClass } from './PartyRoleRuleFields';
import type { DealBehaviorPolicy, PartyRoleDefinition } from '../lib/dealBehavior';
export type CommissionPolicyOption = {id:number;name?:string;deal_type:number;version_number:number;status:string;calculation_method?:string;parameters?:{percent?:string|number;flat_amount?:string|number}};
export function DealCommissionSettings({value,roles,policies,types,disabled,onChange}:{
 value:DealBehaviorPolicy['commission'];roles:PartyRoleDefinition[];policies:CommissionPolicyOption[];
 types:{id:number;display_name?:string;name?:string}[];disabled:boolean;onChange:(value:DealBehaviorPolicy['commission'])=>void;
}) {
 const change=(next:DealBehaviorPolicy['commission'])=>onChange({...next,allocation_mode:'per_role',debtors:next.debtors.map(({role,split})=>({role,split}))});
 const selected=policies.find(policy=>policy.id===value.policy_version);
 return <div className="space-y-4">
  <FieldHint>نرخ از سیاست انتخاب‌شده می‌آید و برای هر نقش پرداخت‌کننده جدا اعمال می‌شود؛ مثلاً خریدار ۱٪ و فروشنده هم ۱٪ مبلغ معامله. سهم دریافت‌کنندگان پول در خود سیاست کمیسیون تنظیم می‌شود.</FieldHint>
  {value.enabled&&value.allocation_mode!=='per_role'?<p className="rounded-xl border border-border p-3 text-sm leading-7">این تنظیم قدیمی، کمیسیون کل را بین نقش‌ها تقسیم می‌کند. با ذخیرهٔ تغییر در این بخش، مدل جدیدِ پرداخت کامل سیاست توسط هر نقش اعمال می‌شود؛ سوابق امضاشده تغییر نمی‌کنند.</p>:null}
  <div className="flex items-center gap-2"><label className="flex items-center gap-2 text-sm"><Checkbox className={ruleCheckboxClass} disabled={disabled} checked={value.enabled} onCheckedChange={checked=>change({...value,enabled:checked===true})}/>ایجاد خودکار بدهی کمیسیون</label><RuleHelp title="ایجاد خودکار بدهی کمیسیون"/></div>
  {value.enabled?<>
   <RuleField label="سیاست منتشرشده کمیسیون"><UnifiedSelect disabled={disabled} className={inputCls} value={value.policy_version||''} onChange={e=>change({...value,policy_version:Number(e.target.value)})}><option value="">انتخاب سیاست</option>{policies.filter(p=>p.status==='PUBLISHED').map(p=><option key={p.id} value={p.id}>{p.name||'سیاست کمیسیون'} · {types.find(t=>t.id===p.deal_type)?.display_name||types.find(t=>t.id===p.deal_type)?.name||`نوع معامله با شناسهٔ ${p.deal_type}`} · نسخهٔ {p.version_number.toLocaleString('fa-IR')}</option>)}</UnifiedSelect></RuleField>
   {selected?<p className="text-sm leading-7 text-muted-foreground">مبلغ سیاست برای هر نقش: {selected.calculation_method==='PERCENT'?`${Number(selected.parameters?.percent||0).toLocaleString('fa-IR')}٪ مبلغ قرارداد`:selected.calculation_method==='FLAT'?`${Number(selected.parameters?.flat_amount||0).toLocaleString('fa-IR')} تومان`:'طبق سیاست انتخاب‌شده'}</p>:null}
   <div className="space-y-3">{roles.map(role=>{const debtor=value.debtors.find(d=>d.role===role.code);return <div key={role.code} className="space-y-3 rounded-xl border border-border p-4"><label className="flex items-center gap-2 text-sm font-medium"><Checkbox className={ruleCheckboxClass} disabled={disabled} checked={!!debtor} onCheckedChange={checked=>change({...value,debtors:checked===true?[...value.debtors,{role:role.code,split:'equal'}]:value.debtors.filter(d=>d.role!==role.code)})}/>بدهکار: {role.label}</label>{debtor?<><RuleField label="تقسیم بین مخاطبان نقش"><UnifiedSelect disabled={disabled} className={inputCls} value={debtor.split} onChange={e=>change({...value,debtors:value.debtors.map(d=>d.role===role.code?{...d,split:e.target.value as 'equal'|'full'|'explicit'}:d)})}><option value="equal">تقسیم مساوی بین افراد این نقش</option><option value="full">مبلغ کامل سیاست برای هر فرد</option>{debtor.split==='explicit'?<option value="explicit">درصدهای ثبت‌شدهٔ افراد در قرارداد (قدیمی)</option>:null}</UnifiedSelect></RuleField><p className="text-xs leading-6 text-muted-foreground">{debtor.split==='full'?'هر فرد جداگانه کل مبلغ سیاست را می‌پردازد؛ با افزایش افراد، جمع بدهی افزایش می‌یابد.':'مبلغ سیاست برای این نقش، بین افراد آن تقسیم می‌شود؛ تعداد افراد مبلغ کل نقش را افزایش نمی‌دهد.'}</p></>:null}</div>;})}</div>
   <RuleHelp title="تقسیم بدهی کمیسیون">مثال: اگر سیاست برای هر طرف ۱۰ میلیون تومان محاسبه کند و دو خریدار باشند، «مساوی» یعنی هر خریدار ۵ میلیون تومان و «مبلغ کامل برای هر فرد» یعنی هر خریدار ۱۰ میلیون تومان. فروشندگان جداگانه طبق انتخاب خود محاسبه می‌شوند. این گزینه‌ها سهم کارکنان از دریافتی را تغییر نمی‌دهند.</RuleHelp>
  </>:null}
 </div>;
}
