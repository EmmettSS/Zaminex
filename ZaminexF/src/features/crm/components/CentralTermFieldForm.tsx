import { useErrorState } from '../../../shared/lib/useErrorState';
import { Checkbox } from "../../../app/components/ui/checkbox";
import { ruleCheckboxClass } from "./PartyRoleRuleFields";
import { RuleHelp } from "./RuleHelp";
import { useState } from "react";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { Btn, Field, inputCls } from "./CrmUIKit";
import { TYPE_LABELS, USAGE_LABELS, type BuilderField, type CentralField, type FieldUsage } from "../lib/dealFormBuilder";

export function CentralTermFieldForm({ field, busy, onSave, onCancel, variant = "central", embedded = false }: { embedded?: boolean; variant?: "central" | "local"; field?: CentralField; busy: boolean; onSave: (body: Record<string, unknown>) => Promise<void>; onCancel: () => void }) {
  const [key, setKey] = useState(() => field?.key || "field_" + crypto.randomUUID().replace(/-/g,""));
  const [label, setLabel] = useState(field?.label || "");
  const [type, setType] = useState<BuilderField["type"]>(field?.type || "text");
  const [unit, setUnit] = useState(field?.unit || "");
  const [guide, setGuide] = useState(field?.help_text || "");
  const [usage, setUsage] = useState<FieldUsage>(field?.usage || "both");
  const [active, setActive] = useState(field?.is_active ?? true);
  const [options, setOptions] = useState(field?.options || []);
  const [error, setError] = useErrorState("");
  async function submit() {
    setError("");
    if (!label.trim()) { setError("عنوان فارسی فیلد را وارد کنید."); return; }
    if (!/^[a-z][a-z0-9_]{0,63}$/i.test(key.trim())) { setError("نام انگلیسی باید با حرف شروع شود و فقط حرف انگلیسی، عدد و زیرخط، حداکثر ۶۴ نویسه داشته باشد."); return; }
    const isChoice = type === "select" || type === "multiselect";
    if (isChoice && (!options.length || options.some(option => !option.label.trim()))) { setError("برای فیلد انتخابی، عنوان همه گزینه‌ها را وارد کنید."); return; }
    try { await onSave({ key:key.trim().toLowerCase(), label: label.trim(), type, unit, help_text: guide, usage, is_active: variant === "local" ? true : active, options: isChoice ? options.map(option => option.value ? option : { label: option.label }) : [] }); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "ذخیره فیلد انجام نشد."); }
  }
  return <form noValidate className={embedded ? "space-y-5" : "space-y-3 rounded-xl border border-border bg-background p-4"} onSubmit={event => { event.preventDefault(); void submit(); }}>
    {!embedded ? <h3 className="font-semibold">{field ? `ویرایش تعریف مرکزی ${field.label}` : variant === "local" ? "تعریف فیلد جدید برای این فرم" : "تعریف فیلد مرکزی تازه"}</h3> : null}
    <div className="flex items-start gap-2"><RuleHelp title="تعریف فیلد مشترک">فیلد مشترک را یک‌بار تعریف و در فرم نوع‌های معامله انتخاب می‌کنید. عنوان فارسی به کاربر نمایش داده می‌شود؛ نام انگلیسی شناسهٔ اتصال است. نوع داده قالب پاسخ، واحد معنی عدد و دامنه استفاده محل نمایش را تعیین می‌کند. راهنمای پیش‌فرض هنگام تکمیل فیلد به کاربر کمک می‌کند.</RuleHelp><p className="text-xs leading-7 text-muted-foreground">{variant === "local" ? "این تعریف فقط با ذخیره نهایی فرم ثبت می‌شود. " : ""}نام انگلیسی پیش‌فرض دارد و تا پیش از استفاده در تعریف یا نسخه قابل تغییر است؛ عنوان فارسی مستقل است. برای جست‌وجوی مبلغ، کاربرد مالی فیلد را در قواعد نوع پایه انتخاب کنید.</p></div>
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    <fieldset disabled={busy} className="space-y-5"><div className="grid gap-4 sm:grid-cols-2">
      <Field label="عنوان فارسی فیلد"><input className={inputCls} autoFocus value={label} onChange={event => setLabel(event.target.value)} /></Field>
      <Field label="نام انگلیسی فیلد"><input dir="ltr" className={inputCls} disabled={field?.identifier_editable === false} value={key} onChange={event=>setKey(event.target.value)} /></Field>
      <Field label="نوع داده"><UnifiedSelect disabled={!!field?.semantic} className={inputCls} value={type} onChange={event => setType(event.target.value as BuilderField["type"])}>{Object.entries(TYPE_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</UnifiedSelect></Field>
      <Field label="واحد"><input disabled={!!field?.semantic} className={inputCls} value={unit} onChange={event => setUnit(event.target.value)} placeholder="مثلاً تومان یا درصد؛ در صورت نیاز" /></Field>
      <Field label="دامنه استفاده"><UnifiedSelect className={inputCls} value={usage} onChange={event => setUsage(event.target.value as FieldUsage)}>{Object.entries(USAGE_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</UnifiedSelect></Field>
    </div>
    {field?.semantic ? <p className="text-xs text-muted-foreground">نوع و واحد این فیلد معنای مالی ثابت دارد؛ برای مفهوم متفاوت، فیلد تازه تعریف کنید.</p> : null}
    <Field label="راهنمای پیش‌فرض فیلد"><textarea className={`${inputCls} resize-none`} rows={2} value={guide} onChange={event => setGuide(event.target.value)} /></Field>
    {type === "select" || type === "multiselect" ? <fieldset className="space-y-2"><legend className="text-sm">گزینه‌های قابل انتخاب</legend>{options.map((option, index) => <div key={option.value || index} className="flex gap-2"><input aria-label={`عنوان گزینه ${(index + 1).toLocaleString("fa-IR")}`} className={inputCls} value={option.label} onChange={event => setOptions(options.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} /><Btn color="light" aria-label={`برداشتن گزینه ${(index + 1).toLocaleString("fa-IR")}`} onClick={() => setOptions(options.filter((_, i) => i !== index))}>برداشتن</Btn></div>)}<Btn color="light" onClick={() => setOptions([...options, { value: "", label: "" }])}>افزودن گزینه</Btn></fieldset> : null}
    {variant === "central" ? <label className="flex items-center gap-2 text-sm"><Checkbox className={ruleCheckboxClass} disabled={busy} checked={active} onCheckedChange={checked => setActive(checked === true)} />قابل انتخاب برای نسخه‌های تازه باشد</label> : null}
    </fieldset><div className="flex flex-wrap gap-2 border-t border-border pt-4"><Btn type="submit" disabled={busy}>{variant === "local" ? "افزودن به فرم" : "ذخیره تعریف مرکزی"}</Btn><Btn color="light" disabled={busy} onClick={onCancel}>انصراف</Btn></div>
  </form>;
}
