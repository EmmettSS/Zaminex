export type NewFieldDefinition = { key: string; label: string; type: BuilderField["type"]; unit?: string; help_text?: string; usage?: FieldUsage; is_active?: boolean; options?: { value?: string; label: string }[] };
export type VersionUsage = { id: number; updated_at?: string; has_been_used: boolean; can_edit_in_place: boolean; usage_counts: { property_files: number; history: number; inquiry_preferences: number; deals: number; contracts: number } };
export type FieldUsage = "listing" | "final" | "both";
export type BuilderField = {
  key: string; label: string; type: "integer" | "decimal" | "text" | "boolean" | "date" | "select" | "multiselect";
  unit?: string; required: boolean; help_text?: string; usage?: FieldUsage; definition_id?: number;
  options?: { value: string; label: string }[]; semantic?: string; new_definition?: NewFieldDefinition;
};
export type CentralField = Omit<BuilderField, "required" | "definition_id"> & { id: number; is_active: boolean; identifier_editable?: boolean };
export type RoleOption = { code: string; label: string; required: boolean };
export type BuilderVersion = {
  id: number; deal_type: number; deal_type_name: string; version_number: number; behavior_revision: number; behavior_snapshot: import("./dealBehavior").DealBehaviorPolicy;
  terms_schema: { fields: BuilderField[] }; required_roles: string[]; role_options?: RoleOption[];
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED"; updated_at?: string;
};
export const TYPE_LABELS: Record<BuilderField["type"], string> = { integer: "عدد صحیح", decimal: "عدد اعشاری", text: "متن", boolean: "بله / خیر", date: "تاریخ", select: "انتخاب یکی", multiselect: "انتخاب چندتایی" };
export const USAGE_LABELS: Record<FieldUsage, string> = { listing: "فقط شرایط پیشنهادی عرضه", final: "فقط شرایط نهایی معامله", both: "عرضه و شرایط نهایی؛ با مقدارهای مستقل" };
export function scopedFields(fields: BuilderField[], usage: "listing" | "final") {
  return fields.filter(field => !field.usage || field.usage === "both" || field.usage === usage);
}
export function moveField(fields: BuilderField[], index: number, direction: -1 | 1) {
  const copy = [...fields]; const next = index + direction;
  if (next >= 0 && next < fields.length) [copy[index], copy[next]] = [copy[next], copy[index]];
  return copy;
}
export function fieldSelections(fields: BuilderField[]) {
  return fields.map(field => {
    if (!field.definition_id && !field.new_definition) throw new Error(`تعریف مرکزی «${field.label}» پیدا نشد؛ فهرست را تازه‌سازی کنید.`);
    return { ...(field.new_definition ? {new_definition: field.new_definition} : {definition_id: field.definition_id}), label: field.label, required: field.required, unit: field.unit || "", help_text: field.help_text || "", usage: field.usage || "both" };
  });
}
