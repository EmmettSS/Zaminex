import { RuleHelp, RuleField } from "./RuleHelp";
import { useId } from "react";
import { Checkbox } from "../../../app/components/ui/checkbox";
import { FieldHint } from "../../../shared/components/ui/FieldHint";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { inputCls } from "./CrmUIKit";
import { ruleCheckboxClass } from "./PartyRoleRuleFields";
import type { DealBehaviorPolicy } from "../lib/dealBehavior";

const SUPPLY_HELP = {
  keep: "فایل‌های ملک همچنان در عرضه باقی می‌مانند.",
  stop_linked: "فقط فایل عرضه‌ای که به همین قرارداد وصل است متوقف می‌شود؛ فایل‌های دیگر همین ملک تغییری نمی‌کنند.",
  stop_all: "همهٔ فایل‌های عرضهٔ همین ملک متوقف می‌شوند؛ نه فقط فایل متصل به این قرارداد.",
  end_period: "دورهٔ فعلی عرضهٔ ملک بسته می‌شود. برای عرضهٔ دوباره، باید فایل تازه ثبت شود. هنگام انتقال مالکیت، این نتیجه الزامی است.",
};
const PARALLEL_HELP = {
  keep: "مذاکره‌های دیگر همین ملک باز می‌مانند.",
  same_behavior: "پس از نهایی‌شدن این قرارداد، مذاکره‌های دیگرِ همین ملک که از همین پایه استفاده می‌کنند بسته می‌شوند.",
  incompatible: "مذاکره‌های دارای دستهٔ ناسازگارِ مشترک بسته می‌شوند. دسته‌ها را از دکمهٔ ناسازگاری روی کارت نوع پایه تنظیم کنید؛ قرارداد امضاشده خودکار بسته نمی‌شود.",
};

export function DealResultRules({ policy, disabled, onChange }: {
  policy: DealBehaviorPolicy;
  disabled: boolean;
  onChange: (policy: DealBehaviorPolicy) => void;
}) {
  const helpId = useId();
  const supply = policy.ownership.enabled ? "end_period" : policy.supply;
  const positiveRoles = policy.ownership.positive_roles ?? (policy.ownership.require_positive ? policy.ownership.to_roles : []);
  return <fieldset className="space-y-5">
    <legend className="font-semibold">پس از نهایی‌شدن معامله</legend>
    <FieldHint>اینجا مشخص می‌کنید بعد از نهایی‌شدن قرارداد، مالکیت، فایل‌های ملک، مذاکره‌های دیگر و درخواست متقاضی چه وضعیتی داشته باشند. تنظیم این فرم به‌تنهایی هیچ پرونده‌ای را تغییر نمی‌دهد.</FieldHint>
    <div className="space-y-3">
      <div className="flex items-center gap-1"><label className="inline-flex items-center gap-2 text-sm"><Checkbox className={ruleCheckboxClass} disabled={disabled} checked={policy.ownership.enabled} onCheckedChange={checked => onChange({ ...policy, ownership: { ...policy.ownership, enabled: checked === true } })} />انتقال درصدی مالکیت</label><RuleHelp title="انتقال درصدی مالکیت" /></div>
      <FieldHint>روشن: مالکیت بر اساس سهم‌های ثبت‌شده در قرارداد از یک طرف به طرف دیگر منتقل می‌شود؛ مثلاً از فروشنده به خریدار. با انتقال مالکیت، دورهٔ عرضهٔ قبلی هم بسته می‌شود.</FieldHint>
      {policy.ownership.enabled ? <>
        {(["from_roles", "to_roles"] as const).map(key => <div key={key} className="space-y-2">
          <div className="flex items-center gap-1"><p className="text-sm font-semibold">{key === "from_roles" ? "مالکیت از کدام نقش‌ها کم شود؟" : "مالکیت به کدام نقش‌ها اضافه شود؟"}</p><RuleHelp title={key === "from_roles" ? "مالکیت از کدام نقش‌ها کم شود؟" : "مالکیت به کدام نقش‌ها اضافه شود؟"} /></div>
          <div className="flex flex-wrap gap-4">{policy.roles.map(role => <div key={role.code} className="flex items-center gap-1"><label className="inline-flex items-center gap-2 text-sm"><Checkbox className={ruleCheckboxClass} disabled={disabled} checked={policy.ownership[key].includes(role.code)} onCheckedChange={checked => onChange({ ...policy, ownership: { ...policy.ownership, [key]: checked === true ? [...policy.ownership[key], role.code] : policy.ownership[key].filter(code => code !== role.code) } })} />{role.label}</label><RuleHelp title={`${role.label} در انتقال مالکیت`}>انتخاب این نقش فقط برای همین بخش انتقال مالکیت است؛ درصد سهم هر فرد در قرارداد مشخص می‌شود.</RuleHelp></div>)}</div>
        </div>)}
        <div className="space-y-2">
          <div className="flex items-center gap-1"><p className="text-sm font-semibold">کدام گیرنده حتماً باید سهم بگیرد؟</p><RuleHelp title="کدام گیرنده حتماً باید سهم بگیرد؟" /></div>
          <FieldHint>نقش انتخاب‌شده باید سهمی بیشتر از صفر دریافت کند؛ مثلاً خریدار با سهم صفر باقی نماند. شاهد یا ضامن خودکار گیرندهٔ مالکیت نیست.</FieldHint>
          <div className="flex flex-wrap gap-4">{policy.roles.filter(role => policy.ownership.to_roles.includes(role.code)).map(role => <div key={role.code} className="flex items-center gap-1"><label className="inline-flex items-center gap-2 text-sm"><Checkbox className={ruleCheckboxClass} disabled={disabled} checked={positiveRoles.includes(role.code)} onCheckedChange={checked => onChange({ ...policy, ownership: { ...policy.ownership, positive_roles: checked === true ? [...positiveRoles, role.code] : positiveRoles.filter(code => code !== role.code) } })} />{role.label}</label><RuleHelp title={`${role.label} در انتقال مالکیت`}>انتخاب این نقش فقط برای همین بخش انتقال مالکیت است؛ درصد سهم هر فرد در قرارداد مشخص می‌شود.</RuleHelp></div>)}</div>
        </div>
      </> : null}
    </div>
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-2"><RuleField label="فایل‌های عرضهٔ ملک بعد از قرارداد"><UnifiedSelect disabled={disabled || policy.ownership.enabled} aria-describedby={`${helpId}-supply`} className={inputCls} value={supply} onChange={event => onChange({ ...policy, supply: event.target.value as DealBehaviorPolicy["supply"] })}>
        <option value="keep">ادامهٔ عرضهٔ فایل‌ها</option><option value="stop_linked">توقف فقط فایلِ همین معامله</option><option value="stop_all">توقف همهٔ فایل‌های این ملک</option><option value="end_period">بستن دوره؛ عرضهٔ دوباره با فایل تازه</option>
      </UnifiedSelect></RuleField><FieldHint id={`${helpId}-supply`}>{SUPPLY_HELP[supply]}</FieldHint></div>
      <div className="space-y-2"><RuleField label="مذاکره‌های دیگر همین ملک"><UnifiedSelect disabled={disabled} aria-describedby={`${helpId}-parallel`} className={inputCls} value={policy.parallel} onChange={event => onChange({ ...policy, parallel: event.target.value as DealBehaviorPolicy["parallel"] })}>
        <option value="keep">باز بمانند</option><option value="same_behavior">بستن مذاکره‌های همین پایه</option><option value="incompatible">بستن مذاکره‌های ناسازگار</option>
      </UnifiedSelect></RuleField><FieldHint id={`${helpId}-parallel`}>{PARALLEL_HELP[policy.parallel]}</FieldHint></div>
      <div className="space-y-2"><RuleField label="درخواستِ همین متقاضی"><UnifiedSelect disabled={disabled} aria-describedby={`${helpId}-inquiry`} className={inputCls} value={policy.inquiry} onChange={event => onChange({ ...policy, inquiry: event.target.value as DealBehaviorPolicy["inquiry"] })}>
        <option value="keep">باز بماند</option><option value="complete">تکمیل شود</option>
      </UnifiedSelect></RuleField><FieldHint id={`${helpId}-inquiry`}>{policy.inquiry === "complete" ? "درخواست متقاضی با انجام این معامله تکمیل‌شده محسوب می‌شود." : "درخواست متقاضی باز می‌ماند تا بتواند پیشنهادهای دیگری هم دریافت کند."}</FieldHint></div>
    </div>
    <FieldHint>دسته‌های ناسازگار مستقل از نسخه‌اند؛ از دکمهٔ «ناسازگاری» روی کارت نوع پایه تنظیم کنید. تغییر آن‌ها هنگام نهایی‌شدن معامله بررسی می‌شود.</FieldHint>
  </fieldset>;
}
