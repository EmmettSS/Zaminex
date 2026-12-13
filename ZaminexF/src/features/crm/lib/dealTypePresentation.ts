import { FINANCIAL_TERM_LABELS } from "./commercialDomain";

type NamedField = { key?: unknown; name?: unknown; label?: unknown; display_name?: unknown };
const persianLabel = (value: unknown): string => typeof value === "string" && /[\u0600-\u06ff]/.test(value) ? value.trim() : "";
const asField = (value: unknown): NamedField => value && typeof value === "object" ? value as NamedField : {key: value};

export function dealFieldNames(values: unknown[], schema: Record<string, unknown>, empty = "تعریف نشده"): string {
  const fields = Array.isArray(schema.fields) ? schema.fields.map(asField) : [];
  const labels = values.map(value => {
    const field = asField(value);
    const key = String(field.key ?? field.name ?? "");
    const definition = fields.find(item => String(item.key ?? item.name ?? "") === key);
    return persianLabel(field.label ?? field.display_name) || persianLabel(definition?.label) || FINANCIAL_TERM_LABELS[key] || persianLabel(key) || "فیلد تعریف‌شده";
  });
  return labels.length ? labels.join("، ") : empty;
}

export function dealRoleNames(values: unknown[], roles: Record<string,string> = {}): string {
 return values.map(value=>{const item=asField(value);return persianLabel(item.label)||roles[String(item.key||item.name||value)]||'نقش تعریف‌شده';}).join('، ')||'تعریف نشده';
}

export function dealRuleNames(rules: Record<string, unknown>): string {
  const labels: Record<string, string> = {contract_layout: "چیدمان قرارداد"};
  return Object.keys(rules).map(key => labels[key] || persianLabel(key) || "قاعده سفارشی").join("، ") || "ندارد";
}

// API names are identifiers; only localized labels belong in the interface.
export function dealTypeLabel(type: { name?: unknown; displayName?: unknown; display_name?: unknown; id?: unknown }): string {
  const labels: Record<string, string> = {
    SALE: "فروش", RENT: "رهن و اجاره", PRE_SALE: "پیش‌فروش", PRESALE: "پیش‌فروش",
    OFF_PLAN: "پیش‌فروش", PARTNERSHIP: "مشارکت در ساخت", EXCHANGE: "معاوضه", OTHER: "سایر",
  };
  for (const value of [type.displayName, type.display_name, type.name]) {
    const localized = persianLabel(value);
    if (localized) return localized;
    const key = String(value ?? "").trim().toUpperCase().replace(/[- ]/g, "_");
    if (labels[key]) return labels[key];
  }
  const id = String(type.id ?? "");
  return /^\d+$/.test(id) ? `نوع معامله ${id.replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)])}` : "نوع معامله";
}
