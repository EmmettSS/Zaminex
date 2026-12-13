import { useState } from "react";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { JalaliDateInput } from "../../../shared/components/ui/JalaliDateInput";
import { Input } from "../../../shared/components/ui/Input";
import { Field, inputCls } from "./CrmUIKit";
import type { BuilderField } from "../lib/dealFormBuilder";

/** A local sample only: preview values are never submitted with a version. */
export function DealTermsPreview({ fields, title }: { fields: BuilderField[]; title: string }) {
  const [values, setValues] = useState<Record<string, string | string[] | boolean>>({});
  const set = (key: string, value: string | string[] | boolean) => setValues(current => ({ ...current, [key]: value }));
  return <section aria-label={title} className="space-y-3 rounded-xl border bg-background p-4">
    <h4 className="font-semibold">{title}</h4>
    <p className="text-xs text-muted-foreground">این پیش‌نمایش برای امتحان ورودی‌هاست؛ مقدارهای نمونه ذخیره نمی‌شوند.</p>
    {!fields.length ? <p className="text-sm text-muted-foreground">فیلدی برای این کاربرد انتخاب نشده است.</p> : fields.map(field => {
      const label = `${field.label}${field.unit ? ` (${field.unit})` : ""}${field.required ? " — الزامی" : ""}`;
      const value = values[field.key];
      return <div key={field.key} className="space-y-1">
        {field.type === "date" ? <JalaliDateInput label={label} value={String(value ?? "")} onChange={v => set(field.key, v)} /> :
          field.unit === "تومان" && (field.type === "integer" || field.type === "decimal") ? <Input isPrice label={label} ariaLabel={label} value={String(value ?? "")} onChange={v => set(field.key, v)} /> :
          <Field label={label}>
            {field.type === "boolean" ? <input type="checkbox" checked={value === true} onChange={event => set(field.key, event.target.checked)} /> :
              field.type === "select" || field.type === "multiselect" ? <UnifiedSelect multiple={field.type === "multiselect"} className={inputCls} value={field.type === "multiselect" ? (Array.isArray(value) ? value : []) : String(value ?? "")} onChange={event => set(field.key, field.type === "multiselect" ? Array.from(event.target.selectedOptions, option => option.value) : event.target.value)}>
                {field.type === "select" ? <option value="">انتخاب کنید</option> : null}
                {(field.options || []).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </UnifiedSelect> : <input className={inputCls} type={field.type === "integer" || field.type === "decimal" ? "number" : "text"} step={field.type === "decimal" ? "any" : "1"} value={String(value ?? "")} onChange={event => set(field.key, event.target.value)} />}
          </Field>}
        {field.help_text ? <p className="text-xs text-muted-foreground">{field.help_text}</p> : null}
      </div>;
    })}
  </section>;
}
