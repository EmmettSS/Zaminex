import {EXTRA_FINANCIAL_TARGETS, extraFinancialFields} from "../lib/financialLimits";
import { useRef, useState, type ReactNode } from "react";
import {registrationDistricts, registrableTypes, type RegistrationOptions} from '../lib/registrationCoverage';
import {budgetMappingForType} from "../lib/dealBehavior";
import { UnifiedSelect } from "../../../shared/components/ui/UnifiedSelect";
import { Input } from "../../../shared/components/ui/Input";
import type { Row } from "../types";
import { Btn, Field, inputCls } from "./CrmUIKit";
import {NeedsDistrictPicker} from './NeedsDistrictPicker';

export type NeedsRow = {
  id?: number;
  deal_type: string;
  deal_type_version?: number;
  deal_type_name?: string;
  budget_policy?: {financial_mapping:Record<string,string>;terms_schema?:Row} | null;
  financial_limits?: Record<string,{min:string;max:string}>;
  min_amount: string;
  max_amount: string;
  max_deposit: string;
  max_monthly_rent: string;
  min_area: string;
  max_area: string;
  min_rooms: string;
  districts: string[];
  property_types: string[];
  required_conditions: Array<{ label: string; field: string; operator: string; value: unknown; legacy?: boolean }>;
};

const CONDITION_FIELDS = [
  { value: "area", label: "متراژ" },
  { value: "rooms", label: "تعداد اتاق" },
  { value: "built_year", label: "سال ساخت" },
  { value: "floor", label: "طبقه" },
  { value: "sale_price", label: "مبلغ فروش" },
  { value: "deposit", label: "ودیعه" },
  { value: "monthly_rent", label: "اجاره ماهانه" },
];

const OPERATORS = [
  { value: "GTE", label: "بیشتر یا مساوی" },
  { value: "LTE", label: "کمتر یا مساوی" },
  { value: "EQ", label: "برابر" },
];

export function emptyNeedsRow(dealTypeId?: string | number | null): NeedsRow {
  return {
    deal_type: dealTypeId ? String(dealTypeId) : "",
    min_amount: "",
    max_amount: "",
    max_deposit: "",
    max_monthly_rent: "",
    min_area: "",
    max_area: "",
    min_rooms: "",
    districts: [],
    property_types: [],
    required_conditions: [],
  };
}

export function preferenceToNeedsRow(item: Row): NeedsRow {
  return {
    ...(item.id != null ? {id:Number(item.id)} : {}),
    deal_type: String(item.deal_type || ""),
    deal_type_version: item.deal_type_version ? Number(item.deal_type_version) : undefined,
    deal_type_name: item.deal_type_name,
    budget_policy: item.budget_policy,
    financial_limits: Object.fromEntries(Object.entries(item.criteria?.financial_limits || {}).map(([target,limit])=>{const bounds=limit as Row;return [target,{min:String(bounds.min ?? ""),max:String(bounds.max ?? "")}];})),
    min_amount: String(item.min_amount ?? ""),
    max_amount: String(item.max_amount ?? ""),
    max_deposit: String(item.max_deposit ?? ""),
    max_monthly_rent: String(item.max_monthly_rent ?? ""),
    min_area: String(item.min_area ?? ""),
    max_area: String(item.max_area ?? ""),
    min_rooms: String(item.criteria?.min_rooms ?? ""),
    districts: (item.districts || []).map(String),
    property_types: (item.property_types || []).map(String),
    required_conditions: (item.criteria?.required || []).map((condition: Row) => ({
      ...condition,
      legacy: true,
      label: String(condition.label ?? ""),
      field: String(condition.field ?? ""),
      operator: String(condition.operator ?? ""),
      value: condition.value,
    })),
  };
}

/** Numeric fields accept Persian/Arabic digits without silently removing invalid input. */
export function normalizeNeedsNumber(value: string): string {
  return value.trim().replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/٫/g, ".").replace(/[,٬]/g, "");
}

export function isBlankNeedsRow(row: NeedsRow): boolean {
  return ![row.deal_type, row.min_amount, row.max_amount, row.max_deposit, row.max_monthly_rent, row.min_area, row.max_area, row.min_rooms].some(value => String(value).trim())
    && !Object.values(row.financial_limits || {}).some(limit=>limit.min.trim() || limit.max.trim())
    && !row.districts.length && !row.property_types.length && !row.required_conditions.length;
}

export function needsRowsPayload(rows: NeedsRow[]) {
  const money = (value: string) => value.trim() === "" ? null : normalizeNeedsNumber(value);
  const numeric = (value: string) => value.trim() === "" ? null : Number(normalizeNeedsNumber(value));
  return rows.map(row => ({
    id:row.id ?? null,
    deal_type: Number(row.deal_type),
    ...(Object.values(row.financial_limits || {}).some(limit=>limit.min.trim() || limit.max.trim()) ? {
      financial_limits:Object.fromEntries(Object.entries(row.financial_limits || {}).filter(([,limit])=>limit.min.trim() || limit.max.trim()).map(([target,limit])=>[target,{min:money(limit.min),max:money(limit.max)}])),
    } : {}),
    min_amount: money(row.min_amount), max_amount: money(row.max_amount),
    max_deposit: money(row.max_deposit), max_monthly_rent: money(row.max_monthly_rent),
    min_area: numeric(row.min_area), max_area: numeric(row.max_area), min_rooms: numeric(row.min_rooms),
    districts: row.districts.map(Number), property_types: row.property_types.map(Number),
    required_conditions: row.required_conditions.map(({legacy, ...condition}) => ({
      ...condition, value: legacy ? condition.value : condition.value === "" ? null : condition.value,
    })),
  }));
}

export type NeedsPreparationOptions = { allowEmpty?: boolean };

export function needsRowErrors(rows: NeedsRow[], {allowEmpty = false}: NeedsPreparationOptions = {}): string[] {
  const errors: string[] = [];
  if (!rows.length && !allowEmpty) errors.push("حداقل یک نیاز با نوع معامله انتخاب کنید.");
  rows.forEach((row, index) => {
    if (allowEmpty && isBlankNeedsRow(row)) return;
    const prefix = `نیاز ${index + 1}: `;
    if (!row.deal_type) errors.push(prefix + "نوع معامله را انتخاب کنید.");
    const fields = [["min_amount", "حداقل مبلغ"], ["max_amount", "حداکثر مبلغ"], ["max_deposit", "ودیعه"], ["max_monthly_rent", "اجاره"], ["min_area", "حداقل متراژ"], ["max_area", "حداکثر متراژ"], ["min_rooms", "تعداد اتاق"]] as const;
    for (const [key, label] of fields) {
      const value = normalizeNeedsNumber(row[key]);
      if (row[key].trim() !== "" && (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value)) || (key === "min_rooms" && !Number.isInteger(Number(value))))) {
        errors.push(prefix + `${label} را به‌صورت عدد معتبر${key === "min_rooms" ? " و صحیح" : ""} وارد کنید.`);
      }
    }
    const minAmount = normalizeNeedsNumber(row.min_amount);
    const maxAmount = normalizeNeedsNumber(row.max_amount);
    const reversedAmount = /^\d+$/.test(minAmount) && /^\d+$/.test(maxAmount)
      ? BigInt(minAmount) > BigInt(maxAmount) : Number(minAmount) > Number(maxAmount);
    if (minAmount && maxAmount && reversedAmount) errors.push(prefix + "حداکثر بودجه نمی‌تواند از حداقل کمتر باشد.");
    if (row.min_area && row.max_area && Number(normalizeNeedsNumber(row.min_area)) > Number(normalizeNeedsNumber(row.max_area))) errors.push(prefix + "حداکثر متراژ نمی‌تواند از حداقل کمتر باشد.");
    for(const [target,limit] of Object.entries(row.financial_limits || {})){
      if(!limit.min.trim() && !limit.max.trim())continue;
      const percent=target==='owner_share';
      const label=extraFinancialFields(row.budget_policy?.financial_mapping || {[target]:target},row.budget_policy?.terms_schema).find(field=>field.target===target)?.label || 'شرط مالی';
      if(!(EXTRA_FINANCIAL_TARGETS as readonly string[]).includes(target))errors.push(prefix+'شرط مالی انتخاب‌شده معتبر نیست.');
      for(const bound of [limit.min,limit.max]){
        const value=normalizeNeedsNumber(bound);
        if(value && (!(percent?/^\d+(?:\.\d+)?$/:/^\d+$/).test(value) || !Number.isFinite(Number(value)) || percent && Number(value)>100))errors.push(prefix+`${label} را به‌صورت ${percent?'درصد معتبر از صفر تا صد':'عدد صحیح نامنفی'} وارد کنید.`);
      }
      const min=normalizeNeedsNumber(limit.min),max=normalizeNeedsNumber(limit.max);
      if(min && max && (percent?Number(min)>Number(max):/^\d+$/.test(min)&&/^\d+$/.test(max)&&BigInt(min)>BigInt(max)))errors.push(prefix+`حداکثر ${label} نمی‌تواند از حداقل کمتر باشد.`);
    }
    row.required_conditions.forEach((condition, conditionIndex) => {
      const value = condition.value;
      if (!condition.label.trim() || !condition.field || !condition.operator || value === null || value === undefined || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && !value.length)) {
        errors.push(prefix + `عنوان، فیلد، مقایسه و مقدار شرط ${conditionIndex + 1} را کامل کنید یا شرط را حذف کنید.`);
      }
    });
  });
  return errors;
}

/** Use allowEmpty only for initial creation; partial rows always remain validation errors. */
export function prepareNeedsRows(rows: NeedsRow[], options: NeedsPreparationOptions = {}) {
  const errors = needsRowErrors(rows, options);
  const preparedRows = options.allowEmpty ? rows.filter(row => !isBlankNeedsRow(row)) : rows;
  return {errors, payload: errors.length ? [] : needsRowsPayload(preparedRows)};
}

function rawConditionLabel(value: unknown): string {
  if (Array.isArray(value)) return value.map(rawConditionLabel).join("، ");
  if (typeof value === "number") return value.toLocaleString("fa-IR");
  return typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "ثبت نشده");
}

function advancedSummary(row: NeedsRow) {
  const parts = [];
  if (row.min_amount) parts.push(`حداقل مبلغ ${Number(normalizeNeedsNumber(row.min_amount)).toLocaleString("fa-IR")} تومان`);
  if (row.min_area || row.max_area) parts.push(`متراژ ${row.min_area ? "از " + rawConditionLabel(Number(normalizeNeedsNumber(row.min_area))) : ""}${row.max_area ? " تا " + rawConditionLabel(Number(normalizeNeedsNumber(row.max_area))) : ""} متر`);
  if (row.min_rooms) parts.push(`حداقل ${rawConditionLabel(Number(normalizeNeedsNumber(row.min_rooms)))} اتاق`);
  if (row.required_conditions.length) parts.push(`${row.required_conditions.length.toLocaleString("fa-IR")} شرط`);
  return parts.join(" · ") || "حداقل مبلغ، متراژ، اتاق و شروط دلخواه";
}

function NeedsDetails({ row, children }: { row: NeedsRow; children: ReactNode }) {
  const [open, setOpen] = useState(() => Boolean(row.min_amount || row.min_area || row.max_area || row.min_rooms || row.required_conditions.length));
  return <details className="rounded-xl border border-border bg-card p-3" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span>جزئیات بیشتر (اختیاری)</span><span className="ms-2 text-xs font-normal text-muted-foreground">{advancedSummary(row)}</span>
    </summary>
    {children}
  </details>;
}

export function NeedsEditor({
  rows,
  onChange,
  dealTypes,
  districts,
  propertyTypes,
  coverage,
}: {
  rows: NeedsRow[];
  onChange: (rows: NeedsRow[]) => void;
  dealTypes: Row[];
  districts: Row[];
  propertyTypes: Row[];
  coverage?: RegistrationOptions;
}) {
  const allowedTypes = coverage ? registrableTypes(dealTypes, coverage) : dealTypes;
  const identities = useRef({ keys: new WeakMap<NeedsRow, string | number>(), next: 0 });
  function rowKey(row: NeedsRow) {
    if(row.id != null)return `saved-${row.id}`;
    let key = identities.current.keys.get(row);
    if (key === undefined) {
      key = identities.current.next++;
      identities.current.keys.set(row, key);
    }
    return key;
  }

  function update(index: number, patch: Partial<NeedsRow>) {
    onChange(rows.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      const next = { ...row, ...patch };
      identities.current.keys.set(next, rowKey(row));
      return next;
    }));
  }

  function toggleList(index: number, key: "districts" | "property_types", value: string) {
    const current = rows[index][key];
    update(index, { [key]: current.includes(value) ? current.filter((item) => item !== value) : [...current, value] });
  }

  function updateCondition(index: number, conditionIndex: number, patch: Partial<NeedsRow["required_conditions"][number]>) {
    const next = rows[index].required_conditions.map((condition, itemIndex) => (itemIndex === conditionIndex ? { ...condition, ...patch } : condition));
    update(index, { required_conditions: next });
  }

  const unusedType = allowedTypes.find(type => type.is_active !== false);
  const addReason = rows.length >= 12 ? "سقف ۱۲ نیاز برای افزودن نیاز تازه پر شده است؛ نیازهای قبلی حفظ می‌شوند." : !unusedType ? "نوع معاملهٔ قابل انتخاب موجود نیست." : "";

  return (
    <div className="space-y-3">
      {rows.map((row, index) => {
        const selectedType = dealTypes.find(type => String(type.id) === row.deal_type);
        const savedVersion = row.deal_type_version ? selectedType?.published_versions?.find((version:Row)=>Number(version.id)===row.deal_type_version) : undefined;
        const mapping = row.budget_policy?.financial_mapping ?? budgetMappingForType(savedVersion ? {...selectedType,published_version:savedVersion} : selectedType);
        const extraFields=extraFinancialFields(mapping,row.budget_policy?.terms_schema ?? savedVersion?.terms_schema ?? selectedType?.published_version?.terms_schema);
        const districtIds = coverage ? registrationDistricts(coverage, row.deal_type) : null;
        const uncoveredDistricts = row.districts.filter(id => districtIds !== null && !districtIds.includes(Number(id)));
        const foreign = Boolean(coverage?.restricted && row.deal_type && (!allowedTypes.some(type=>String(type.id)===row.deal_type) || row.districts.some(id=>!districtIds?.includes(Number(id)))));
        const conditionFields = CONDITION_FIELDS.filter(field => !['sale_price','deposit','monthly_rent'].includes(field.value) || Boolean(mapping[field.value]));
        // Unavailable historical types still expose saved financial values for review.
        const showSale = Boolean(mapping.sale_price || row.max_amount);
        const showDeposit = Boolean(mapping.deposit || row.max_deposit);
        const showRent = Boolean(mapping.monthly_rent || row.max_monthly_rent);
        const rowErrors = needsRowErrors([row], {allowEmpty:true}).map(error => error.replace("نیاز 1: ", ""));


        return (
          <fieldset aria-label={`نیاز ${index+1}`} disabled={foreign} key={rowKey(row)} className="space-y-3 rounded-xl border p-3 bg-card">
            <legend className="px-1 text-sm font-bold">نیاز {(index+1).toLocaleString('fa-IR')}</legend>{foreign ? <p className="text-sm text-muted-foreground">این نیاز شامل محدوده‌ای خارج از رنج شماست؛ برای اصلاح آن از مدیر مسئول کمک بگیرید.</p> : null}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <Field label="نوع معامله">
                {foreign || (allowedTypes.length === 1 && String(allowedTypes[0].id) === row.deal_type) ? <p className="py-2 text-sm font-semibold">{selectedType?.inquiry_display_name || selectedType?.display_name || selectedType?.displayName || row.deal_type_name || "نیاز ثبت‌شده"}</p> : <UnifiedSelect value={row.deal_type} onChange={(event) => {
                  const nextType = dealTypes.find(type => String(type.id) === event.target.value);
                  const nextMapping = budgetMappingForType(nextType);
                  const nextDistricts = coverage ? registrationDistricts(coverage,event.target.value) : null;
                  update(index, {deal_type:event.target.value,deal_type_version:undefined,deal_type_name:undefined,budget_policy:undefined,
                    ...(!nextMapping.sale_price ? {min_amount:'',max_amount:''} : {}),
                    ...(!nextMapping.deposit ? {max_deposit:''} : {}),
                    ...(!nextMapping.monthly_rent ? {max_monthly_rent:''} : {}),
                    financial_limits:Object.fromEntries(Object.entries(row.financial_limits || {}).filter(([target])=>EXTRA_FINANCIAL_TARGETS.some(value=>value===target)&&Boolean(nextMapping[target]))),
                    districts: nextDistricts === null ? row.districts : row.districts.filter(id=>nextDistricts.includes(Number(id))),
                    required_conditions:row.required_conditions.filter(condition=>!['sale_price','deposit','monthly_rent'].includes(condition.field)||Boolean(nextMapping[condition.field])),
                  });
                }} className={inputCls}>
                  <option value="">انتخاب کنید</option>
                  {row.deal_type && !selectedType ? <option value={row.deal_type}>نوع معامله ثبت‌شده #{row.deal_type} (غیرفعال)</option> : null}
                  {allowedTypes.map((type) => (
                    <option key={type.id} value={type.id}>{type.inquiry_display_name || type.display_name || type.displayName || "عنوان نوع ثبت نشده"}</option>
                  ))}
                </UnifiedSelect>}
              </Field>
              {rows.length > 1 && !foreign ? (
                <Btn color="light" onClick={() => onChange(rows.filter((_, rowIndex) => rowIndex !== index))}>حذف این نیاز</Btn>
              ) : null}
            </div>
            {!row.deal_type ? <p className="text-sm text-muted-foreground">ابتدا نوع معامله را انتخاب کنید تا سقف‌های بودجهٔ مربوط به آن نمایش داده شوند.</p> : null}
            {showDeposit || showRent ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {showDeposit ? <Field label="حداکثر ودیعه (تومان)">
                  <Input isPrice ariaLabel="حداکثر ودیعه (تومان)" value={String(row.max_deposit)} onChange={(value) => update(index, { max_deposit: value })} className={inputCls} />
                </Field> : null}
                {showRent ? <Field label="حداکثر اجارهٔ ماهانه (تومان)">
                  <Input isPrice ariaLabel="حداکثر اجارهٔ ماهانه (تومان)" value={String(row.max_monthly_rent)} onChange={(value) => update(index, { max_monthly_rent: value })} className={inputCls} />
                </Field> : null}
              </div>
            ) : null}
            {showSale ? (
              <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2">
                <Field label="حداکثر مبلغ (تومان)">
                  <Input isPrice ariaLabel="حداکثر مبلغ (تومان)" value={String(row.max_amount)} onChange={(value) => update(index, { max_amount: value })} className={inputCls} />
                </Field>
              </div>
            ) : null}
            {extraFields.map(field=><div key={field.target} className="grid gap-x-4 gap-y-5 sm:grid-cols-2">{(['min','max'] as const).map(bound=>{
              const label=`${bound==='min'?'حداقل':'حداکثر'} ${field.label} (${field.unit})`;
              return <Field key={bound} label={label}><Input isPrice={!field.percent} ariaLabel={label} value={row.financial_limits?.[field.target]?.[bound] || ''} onChange={value=>update(index,{financial_limits:{...row.financial_limits,[field.target]:{min:row.financial_limits?.[field.target]?.min || '',max:row.financial_limits?.[field.target]?.max || '',[bound]:value}}})} className={inputCls}/></Field>;
            })}</div>)}
            {uncoveredDistricts.length && !foreign ? <p role="status" className="text-sm text-destructive">محله‌های بدون رنج را در بخش «انتخاب‌شده‌ها» حذف یا جایگزین کنید.</p> : null}
            <NeedsDistrictPicker value={row.districts} onChange={ids=>update(index,{districts:ids})} districts={districts} allowedDistrictIds={districtIds ?? undefined}/>
            <fieldset>
              <legend className="mb-1 text-sm text-muted-foreground">انواع ملک مطلوب</legend>
              <div className="flex flex-wrap gap-2">
                {propertyTypes.map((type) => (
                  <label key={`type-${type.id}`} className={`relative cursor-pointer rounded-full border px-3 py-1 text-xs focus-within:ring-2 focus-within:ring-ring ${row.property_types.includes(String(type.id)) ? "border-primary bg-primary/10 text-primary" : ""}`}>
                    <input type="checkbox" className="sr-only" checked={row.property_types.includes(String(type.id))} onChange={() => toggleList(index, "property_types", String(type.id))} />
                    {type.display_name || type.displayName || "عنوان نوع ثبت نشده"}
                  </label>
                ))}
                {!propertyTypes.length ? <span className="text-xs text-muted-foreground">نوع ملکی ثبت نشده است.</span> : null}
              </div>
            </fieldset>
            <NeedsDetails row={row}>
              <div className="mt-3 space-y-3">
              {mapping.sale_price || row.min_amount ? <Field label="حداقل مبلغ (تومان)">
                <Input isPrice ariaLabel="حداقل مبلغ (تومان)" value={row.min_amount} onChange={value => update(index, {min_amount:value})} className={inputCls}/>
              </Field> : null}
            <div className="grid gap-x-4 gap-y-5 sm:grid-cols-3">
              <Field label="حداقل متراژ">
                <input inputMode="numeric" value={row.min_area} onChange={(event) => update(index, { min_area: event.target.value })} className={inputCls} />
              </Field>
              <Field label="حداکثر متراژ">
                <input inputMode="numeric" value={row.max_area} onChange={(event) => update(index, { max_area: event.target.value })} className={inputCls} />
              </Field>
              <Field label="حداقل تعداد اتاق">
                <input inputMode="numeric" value={row.min_rooms} onChange={(event) => update(index, { min_rooms: event.target.value })} className={inputCls} />
              </Field>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">شروط پیشرفته</span>
                <Btn color="light" onClick={() => update(index, { required_conditions: [...row.required_conditions, { label: "", field: "area", operator: "GTE", value: "" }] })}>افزودن شرط</Btn>
              </div>
              <p className="text-xs text-muted-foreground">افزودن شرط اختیاری است؛ فایل پیشنهادی باید همهٔ شرط‌های ثبت‌شده را داشته باشد.</p>
              {row.required_conditions.map((condition, conditionIndex) => (
                <div key={`condition-${conditionIndex}`} className="rounded-lg border border-border p-2">
                  {(!CONDITION_FIELDS.some(field => field.value === condition.field) || !OPERATORS.some(operator => operator.value === condition.operator) || typeof condition.value !== "string") ? <div className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0 break-words"><p>{condition.label || "شرط ثبت‌شده"} · {condition.field} · {condition.operator} · {rawConditionLabel(condition.value)}</p><p className="text-xs text-muted-foreground">شرط قبلی با مقدار اصلی حفظ می‌شود؛ برای کنارگذاشتن آن، حذف را انتخاب کنید.</p></div>
                    <Btn color="light" aria-label={`حذف شرط ${conditionIndex + 1}`} onClick={() => update(index, { required_conditions: row.required_conditions.filter((_, itemIndex) => itemIndex !== conditionIndex) })}>حذف</Btn>
                  </div> : <div className="grid gap-2 sm:grid-cols-4">
                  <input aria-label={`عنوان شرط ${conditionIndex + 1}`} value={condition.label} placeholder="برچسب شرط" onChange={(event) => updateCondition(index, conditionIndex, { label: event.target.value })} className={inputCls} />
                  <UnifiedSelect aria-label={`فیلد شرط ${conditionIndex + 1}`} value={condition.field} onChange={(event) => updateCondition(index, conditionIndex, { field: event.target.value })} className={inputCls}>
                    {conditionFields.map((field) => <option key={field.value} value={field.value}>{field.label}</option>)}
                  </UnifiedSelect>
                  <UnifiedSelect aria-label={`مقایسه شرط ${conditionIndex + 1}`} value={condition.operator} onChange={(event) => updateCondition(index, conditionIndex, { operator: event.target.value })} className={inputCls}>
                    {OPERATORS.map((operator) => <option key={operator.value} value={operator.value}>{operator.label}</option>)}
                  </UnifiedSelect>
                  <div className="flex gap-2">
                    {["sale_price", "deposit", "monthly_rent"].includes(condition.field) ? (
                      <Input isPrice ariaLabel="مبلغ شرط (تومان)" value={String(condition.value ?? "")} placeholder="مبلغ به تومان" onChange={(value) => updateCondition(index, conditionIndex, { value })} className={inputCls} />
                    ) : (
                      <input aria-label={`مقدار شرط ${conditionIndex + 1}`} value={String(condition.value ?? "")} placeholder="مقدار" onChange={(event) => updateCondition(index, conditionIndex, { value: event.target.value })} className={inputCls} />
                    )}
                    <Btn color="light" aria-label={`حذف شرط ${conditionIndex + 1}`} onClick={() => update(index, { required_conditions: row.required_conditions.filter((_, itemIndex) => itemIndex !== conditionIndex) })}>حذف</Btn>
                  </div>
                </div>}
                </div>
              ))}
            </div>
              </div>
            </NeedsDetails>
            {rowErrors.length ? <ul className="space-y-1 text-sm text-destructive" aria-label={`خطاهای نیاز ${index + 1}`}>{rowErrors.map(error => <li key={error}>{error}</li>)}</ul> : null}
          </fieldset>
        );
      })}
      {allowedTypes.length > 0 ? <Btn color="light" disabled={Boolean(addReason)} onClick={() => { if (!addReason) onChange([...rows, emptyNeedsRow(unusedType?.id)]); }}>افزودن نیاز مستقل</Btn> : null}
      {addReason ? <p className="text-xs text-muted-foreground">{addReason}</p> : null}
    </div>
  );
}
