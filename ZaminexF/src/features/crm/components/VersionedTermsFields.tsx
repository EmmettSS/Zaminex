import { Input } from "../../../shared/components/ui/Input";
import { JalaliDateInput } from "../../../shared/components/ui/JalaliDateInput";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import type { DealTermField } from "../lib/supplyDomain";

export type TermValue = string | number | boolean | string[];
export function isMoneyField(field: DealTermField) {
  return field.type === "integer" && field.unit === "تومان";
}
export function serializeTermValues(fields: DealTermField[], values: Record<string, unknown>): Record<string, TermValue> {
  const result = {...values} as Record<string, TermValue>;
  for (const field of fields) {
    const value = result[field.key];
    if (field.type === "boolean" && value == null) result[field.key] = false;
    if (isMoneyField(field) && value != null && value !== "") {
      const digits = String(value).replace(/[,٬]/g, "").replace(/[٠-٩۰-۹]/g, digit=>String("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹".indexOf(digit)%10));
      result[field.key] = Number.isSafeInteger(Number(digits)) ? Number(digits) : digits;
    }
  }
  return result;
}
export function displayTermValue(field: Pick<DealTermField,"type"|"options"|"unit">, value: unknown): string {
  if (value == null || value === "") return "ثبت نشده";
  if (field.type === "boolean") return value ? "بله" : "خیر";
  if (field.type === "select") return field.options?.find(option=>option.value === value)?.label || String(value);
  if (field.type === "multiselect" && Array.isArray(value)) return value.map(item=>field.options?.find(option=>option.value === item)?.label || item).join("، ");
  if (field.type === "integer" || field.type === "decimal") {
    const raw = String(value);
    const [integer,fraction] = raw.split(".");
    const formatted = integer.replace(/\B(?=(\d{3})+(?!\d))/g,"٬") + (fraction != null ? `٫${fraction}` : "");
    return `${formatted.replace(/[0-9]/g,digit=>"۰۱۲۳۴۵۶۷۸۹"[Number(digit)])}${field.unit ? ` ${field.unit}` : ""}`;
  }
  if (field.type === "date") { const date = new Date(String(value)); return Number.isNaN(date.valueOf()) ? String(value) : date.toLocaleDateString("fa-IR"); }
  return String(value);
}
export function VersionedTermsFields({fields, values, onChange, errors = {}, context = "supply", columns = 2}: {
  fields: DealTermField[]; values: Record<string, unknown>; onChange:(key:string,value:TermValue)=>void; errors?:Record<string,string>; context?:"supply"|"contract"; columns?:1|2;
}) {
  return <div className={columns===1?"grid gap-3":"grid gap-3 sm:grid-cols-2"}>{fields.map(field=> {
    const label = `${field.label}${field.unit ? ` (${field.unit})` : ""}`;
    const accessibleName = context === "contract" ? field.label : `${label}${field.required && !isMoneyField(field) ? " *" : ""}`;
    let control;
    if (field.type === "date") control = <JalaliDateInput label={label} value={String(values[field.key] ?? "")} onChange={value=>onChange(field.key,value)} required={field.required} error={errors[field.key]}/>;
    else if (field.type === "boolean") control = <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={values[field.key] === true} onChange={event=>onChange(field.key,event.target.checked)}/><span>{label}{field.required ? " *" : ""}</span></label>;
    else if (field.type === "select" || field.type === "multiselect") control = <label className="block space-y-1 text-sm"><span>{label}{field.required ? " *" : ""}</span><UnifiedSelect aria-label={label} multiple={field.type === "multiselect"} value={field.type === "multiselect" ? (Array.isArray(values[field.key]) ? values[field.key] as string[] : []) : String(values[field.key] ?? "")} onChange={event=>onChange(field.key, field.type === "multiselect" ? Array.from(event.target.selectedOptions,option=>option.value) : event.target.value)} className="w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm" aria-invalid={Boolean(errors[field.key])}>{field.type === "select" ? <option value="">انتخاب کنید</option> : null}{(field.options || []).map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</UnifiedSelect>{errors[field.key] ? <span className="text-xs text-destructive">{errors[field.key]}</span> : null}</label>;
    else if (context === "supply" && (field.type === "integer" || field.type === "decimal") && !isMoneyField(field)) control = <label className="block space-y-1 text-sm"><span>{label}{field.required ? " *" : ""}</span><input type="number" step={field.type === "decimal" ? "any" : "1"} aria-label={accessibleName} value={String(values[field.key] ?? "")} onChange={event=>onChange(field.key,event.target.value)} className="w-full rounded-xl border border-input bg-input-background px-3 py-2 text-sm" aria-invalid={Boolean(errors[field.key])}/>{errors[field.key] ? <span className="text-xs text-destructive">{errors[field.key]}</span> : null}</label>;
    else control = <Input label={label} ariaLabel={accessibleName} placeholder={isMoneyField(field) ? "مبلغ به تومان" : undefined} isPrice={isMoneyField(field)} type={context === "contract" ? "text" : field.type === "integer" || field.type === "decimal" ? "number" : "text"} value={String(values[field.key] ?? "")} onChange={value=>onChange(field.key, value)} required={field.required} error={errors[field.key]}/>;
    return <div key={field.key} className="block space-y-1 text-sm">{control}{field.help_text ? <p className="text-xs leading-6 text-muted-foreground">{field.help_text}</p> : null}</div>;
  })}</div>;
}
