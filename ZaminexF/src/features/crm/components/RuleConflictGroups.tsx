import { useErrorState } from '../../../shared/lib/useErrorState';
import { RuleHelp, RuleField } from "./RuleHelp";
import { useId, useState } from "react";
import { Checkbox } from "../../../app/components/ui/checkbox";
import { FieldHint } from "../../../shared/components/ui/FieldHint";
import { Btn, inputCls } from "./CrmUIKit";
import { ruleCheckboxClass } from "./PartyRoleRuleFields";
import type { BehaviorBase, BehaviorRevision } from "../lib/dealBehavior";

export function RuleConflictGroups({ value, initialValue, bases, currentBaseId, disabled, onChange }: {
  value: string[];
  initialValue: string[];
  bases: BehaviorBase[];
  revisions: BehaviorRevision[];
  currentBaseId: number;
  disabled: boolean;
  onChange: (groups: string[]) => void;
}) {
  const helpId = useId();
  const [name, setName] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [error, setError] = useErrorState("");
  const keys = [...new Set(["property_transfer", ...initialValue, ...value, ...bases.flatMap(base => base.conflict_groups ?? []), ...added])];
  const options = keys.map((key, index) => {
    const related = bases.filter(base => (base.conflict_groups ?? []).includes(key)).map(base => base.display_name);
    const label = key === "property_transfer" ? "انتقال مالکیت" : /[آ-ی]/.test(key) ? key : `دستهٔ سفارشی ${index.toLocaleString("fa-IR")}`;
    return { key, label, related };
  });
  const conflicts = bases.filter(base => base.id !== currentBaseId && (base.conflict_groups ?? []).some(group => value.includes(group))).map(base => base.display_name);

  function addGroup() {
    if (disabled) return;
    const title = name.trim().replace(/\s+/g, " ");
    if (!/[آ-ی]/.test(title) || /[,،]/.test(title)) {
      setError("یک نام فارسی برای یک دسته بنویسید؛ مثلاً فروش و پیش‌فروش. نام‌ها را با ویرگول جدا نکنید.");
      return;
    }
    const key = options.find(option => option.label === title)?.key ?? title;
    if (!keys.includes(key)) setAdded(previous => [...previous, key]);
    if (!value.includes(key)) onChange([...value, key]);
    setName("");
    setError("");
  }

  return <section aria-label="دسته‌های معاملهٔ ناسازگار" className="space-y-3 border-t border-border pt-4">
    <div className="flex items-center gap-1"><h4 className="text-sm font-semibold">کدام معامله‌ها مذاکره‌های یکدیگر را ببندند؟</h4><RuleHelp title="دسته‌های معاملهٔ ناسازگار" /></div>
    <FieldHint id={helpId}>برای مرتبط‌کردن دو پایه، در تنظیم ناسازگاری هر دو همان دسته را انتخاب کنید. مثلاً در «فروش» و «پیش‌فروش»، تیک «انتقال مالکیت» را بزنید؛ نیازی به ساخت دستهٔ جدید نیست.</FieldHint>
    <ol className="list-inside list-decimal space-y-2 rounded-xl bg-secondary/40 p-4 text-sm leading-7">
      <li>در هر دو پایه، دستهٔ مشترک را انتخاب کنید.</li>
      <li>در گزینهٔ «مذاکره‌های دیگر همین ملک»، «بستن مذاکره‌های ناسازگار» را انتخاب کنید.</li>
      <li>ناسازگاری هر پایه را ذخیره کنید؛ ساخت یا انتشار نسخهٔ جدید لازم نیست.</li>
    </ol>
    <p className="text-xs leading-6 text-muted-foreground">نتیجه: نهایی‌شدن قرارداد، مذاکره‌های ناسازگارِ همان ملک را می‌بندد. قرارداد امضاشده خودکار بسته نمی‌شود؛ انتخاب دسته به‌تنهایی کافی نیست.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {options.map(option => <div key={option.key} className="flex items-center gap-1"><label className="flex min-w-0 flex-1 items-start gap-3 rounded-xl border border-border bg-card p-3 text-sm">
        <Checkbox disabled={disabled} className={ruleCheckboxClass} checked={value.includes(option.key)} aria-label={option.label} aria-describedby={helpId} onCheckedChange={checked => onChange(checked === true ? [...value, option.key] : value.filter(group => group !== option.key))} />
        <span><span className="block font-semibold">{option.label}</span><span className="mt-1 block text-xs leading-6 text-muted-foreground">{option.related.length ? `پایه‌های دارای این دسته: ${option.related.join("، ")}` : "هنوز پایه‌ای با این دسته ثبت نشده است."}</span></span>
      </label><RuleHelp title={option.label}>با انتخاب این دسته، این پایه با پایه‌های دارای همین دسته مشترک ناسازگار شناخته می‌شود. این انتخاب به‌تنهایی مذاکره‌ای را نمی‌بندد.</RuleHelp></div>)}
    </div>
    {!disabled ? <details>
      <summary className="cursor-pointer text-sm font-medium">تنظیمات پیشرفته: ساخت دستهٔ جدید</summary>
      <p className="mt-3 text-xs leading-6 text-muted-foreground">فقط وقتی دسته‌های موجود مناسب نیستند، یک دسته بسازید. پس از ذخیرهٔ ناسازگاری این پایه، همان دسته در پایهٔ دوم هم قابل انتخاب است؛ نام تازه و جداگانه نسازید.</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1"><RuleField label="نام فارسی دستهٔ جدید"><input className={inputCls} value={name} onChange={event => { setName(event.target.value); setError(""); }} placeholder="مثلاً فروش و پیش‌فروش" aria-invalid={Boolean(error)} aria-describedby={error ? `${helpId}-error` : undefined} /></RuleField></div>
        <Btn color="light" onClick={addGroup}>افزودن دسته به فرم</Btn>
      </div>
      {error ? <p id={`${helpId}-error`} role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
    </details> : null}
    <p className="text-xs leading-6 text-muted-foreground">پایه‌های مرتبط با انتخاب فعلی: {conflicts.join("، ") || "فعلاً پایهٔ دیگری دیده نمی‌شود."}</p>
  </section>;
}
