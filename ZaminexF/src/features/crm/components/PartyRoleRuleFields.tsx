import { RuleHelp, RuleField } from "./RuleHelp";
import { useId } from "react";
import { Checkbox } from "../../../app/components/ui/checkbox";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { FieldHint } from "../../../shared/components/ui/FieldHint";
import { inputCls } from "./CrmUIKit";
import type { PartyRoleDefinition } from "../lib/dealBehavior";

export const ruleCheckboxClass = "size-5 border-muted-foreground bg-input-background disabled:opacity-100 disabled:border-muted-foreground disabled:data-[state=checked]:bg-primary disabled:data-[state=checked]:text-primary-foreground";

export function PartyRoleRuleFields({ role, disabled = false, onChange }: {
  role: PartyRoleDefinition;
  disabled?: boolean;
  onChange: (change: Partial<PartyRoleDefinition>) => void;
}) {
  const conflictHintId = useId();
  return <div className="space-y-5">
    <div className="grid gap-4 sm:grid-cols-2">
      <RuleField label="جایگاه در معامله"><UnifiedSelect disabled={disabled} className={inputCls} value={role.group} onChange={event => onChange({ group: event.target.value as PartyRoleDefinition["group"] })}>
        <option value="supplier">عرضه‌کننده</option><option value="applicant">متقاضی</option><option value="independent">همراه مستقل</option>
      </UnifiedSelect><span className="mt-1 block text-xs font-normal leading-6 text-muted-foreground">عرضه‌کننده ملک را ارائه می‌کند؛ متقاضی طرف دریافت‌کننده است؛ همراه مستقل مثل شاهد است.</span></RuleField>
      <RuleField label="انتخاب اولیه افراد از"><UnifiedSelect disabled={disabled} className={inputCls} value={role.source} onChange={event => onChange({ source: event.target.value as PartyRoleDefinition["source"] })}>
        <option value="owners">مالکان جاری ملک</option><option value="inquiry">متقاضی پرونده</option><option value="manual">انتخاب دستی</option>
      </UnifiedSelect><span className="mt-1 block text-xs font-normal leading-6 text-muted-foreground">مشخص می‌کند ابتدا چه کسانی پیشنهاد شوند؛ از مالکان ملک، متقاضی پرونده یا انتخاب دستی.</span></RuleField>
      <RuleField label="حداقل تعداد افراد"><input disabled={disabled} type="number" min="0" max="100" className={inputCls} value={role.minimum} onChange={event => onChange({ minimum: Number(event.target.value) })} /></RuleField>
      <RuleField label="حداکثر تعداد افراد؛ خالی یعنی بدون سقف"><input disabled={disabled} type="number" min="0" max="100" className={inputCls} value={role.maximum ?? ""} onChange={event => onChange({ maximum: event.target.value === "" ? null : Number(event.target.value) })} /></RuleField>
    </div>
    <p className="text-xs leading-6 text-muted-foreground">حداقل صفر یعنی حضور این نقش اختیاری است؛ حداکثر خالی یعنی محدودیتی در تعداد افراد ندارد.</p>
    <div className="flex items-center gap-1"><label className="inline-flex items-center gap-2 text-sm"><Checkbox disabled={disabled} className={ruleCheckboxClass} checked={role.signature} onCheckedChange={checked => onChange({ signature: checked === true })} />نیاز به امضا</label><RuleHelp title="نیاز به امضا" /></div>
    <details className="rounded-xl border border-border p-3">
      <summary className="cursor-pointer text-sm font-semibold">تنظیمات بیشتر</summary>
      <div className="space-y-4 pt-4">
        <RuleField label="زمان تکمیل اطلاعات این نقش"><UnifiedSelect disabled={disabled} className={inputCls} value={role.required_at} onChange={event => onChange({ required_at: event.target.value as PartyRoleDefinition["required_at"] })}>
          <option value="negotiation">شروع مذاکره</option><option value="contract">ساخت قرارداد</option><option value="signature">پیش از اولین امضا</option>
        </UnifiedSelect></RuleField>
        <RuleField label="مشخصات الزامی"><UnifiedSelect disabled={disabled} multiple className={inputCls} value={role.required_fields} onChange={event => onChange({ required_fields: Array.from(event.target.selectedOptions, option => option.value) })}>
          {[["full_name", "نام کامل"], ["national_code", "کد ملی"], ["phone", "تلفن"], ["address", "نشانی"], ["representation_document", "مدرک نمایندگی"]].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </UnifiedSelect></RuleField>
        <div className="flex items-center gap-1"><label className="flex items-center gap-2 text-sm"><Checkbox disabled={disabled} className={ruleCheckboxClass} checked={role.locked} onCheckedChange={checked => onChange({ locked: checked === true })} />جلوگیری از تغییر فرد انتخاب‌شده</label><RuleHelp title="جلوگیری از تغییر فرد انتخاب‌شده" /></div>
        <div className="flex items-center gap-1"><label className="flex items-center gap-2 text-sm"><Checkbox disabled={disabled} className={ruleCheckboxClass} aria-describedby={conflictHintId} checked={role.allow_multiple_groups} onCheckedChange={checked => onChange({ allow_multiple_groups: checked === true })} />اجازه حضور یک فرد در گروه‌های متضاد</label><RuleHelp title="اجازه حضور یک فرد در گروه‌های متضاد" /></div>
        <FieldHint id={conflictHintId}>روشن‌بودن این گزینه اجازه می‌دهد یک شخص در دو طرف مخالف معامله قرار بگیرد؛ مثلاً هم فروشنده باشد و هم خریدار. اگر خاموش باشد، سامانه جلوی این وضعیت را می‌گیرد.</FieldHint>
        <FieldHint>این گزینه‌ها محدودیت انتخاب افراد در پرونده و قرارداد را تعیین می‌کنند؛ تعریف اصلی نقش تغییر نمی‌کند.</FieldHint>
      </div>
    </details>
  </div>;
}
