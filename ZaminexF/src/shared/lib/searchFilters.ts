import type { SearchFilterDef } from "../components/ui/DynamicSearchFilters";
export type SearchValues = Record<string, string>;
export type SearchChip = { label: string; keys: string[] };
export const numberToken = (raw: string) =>
  raw
    .replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
    .replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)))
    .replace(/[٬,\s]/g, "")
    .replace("٫", ".");
const present = (v?: string) => v !== undefined && v.trim() !== "";
export function validateSearchValues(
  defs: SearchFilterDef[],
  raw: SearchValues,
) {
  const values = { ...raw };
  const errors: Record<string, string> = {};
  for (const f of defs) {
    const range = ["range", "range_fast"].includes(f.filterType);
    const numeric =
      f.filterType !== "exists" && ["integer", "decimal"].includes(f.dataType);
    for (const key of range ? [`${f.name}_min`, `${f.name}_max`] : [f.name]) {
      if (!present(values[key])) continue;
      if (numeric) {
        const value = numberToken(values[key]);
        const n = Number(value);
        values[key] = value;
        if (
          !/^-?\d+(\.\d+)?$/.test(value) ||
          !Number.isFinite(n) ||
          Math.abs(n) >= 1e18 ||
          (f.dataType === "integer" && !Number.isInteger(n)) ||
          ((f.inputType === "price" || f.unit?.includes("تومان")) && n < 0)
        )
          errors[f.name] = "عدد معتبر وارد کنید.";
      }
      if (
        f.filterType !== "exists" &&
        f.dataType === "date" &&
        !/^\d{4}-\d{2}-\d{2}$/.test(values[key])
      )
        errors[f.name] = "تاریخ معتبر انتخاب کنید.";
    }
    const min = values[`${f.name}_min`],
      max = values[`${f.name}_max`];
    if (
      range &&
      present(min) &&
      present(max) &&
      (numeric ? Number(min) > Number(max) : min > max)
    )
      errors[f.name] = "حداکثر نباید کمتر از حداقل باشد.";
  }
  return { values, errors };
}
export function searchChips(
  defs: SearchFilterDef[],
  values: SearchValues,
): SearchChip[] {
  return defs.flatMap((f) => {
    const keys = ["range", "range_fast"].includes(f.filterType)
      ? [`${f.name}_min`, `${f.name}_max`]
      : [f.name];
    if (!keys.some((k) => present(values[k]))) return [];
    const label =
      keys.length === 2
        ? `${f.displayName}: ${values[keys[0]] || "بدون حداقل"} تا ${values[keys[1]] || "بدون حداکثر"}${f.unit ? " " + f.unit : ""}`
        : `${f.displayName}: ${
            f.dataType === "boolean" || f.filterType === "exists"
              ? values[f.name] === "true"
                ? "دارد"
                : "ندارد"
              : f.dataType === "multiselect"
                ? selectedOptions(values[f.name])
                    .map(
                      (v) =>
                        f.options.find((o) => o.value === v)?.displayName || v,
                    )
                    .join("، ")
                : f.options.find((o) => o.value === values[f.name])
                    ?.displayName || values[f.name]
          }`;
    return [{ keys, label }];
  });
}
export function selectedOptions(raw?: string): string[] {
  try {
    const x = JSON.parse(raw || "[]");
    return Array.isArray(x) ? x : [];
  } catch {
    return raw ? [raw] : [];
  }
}
export function appendSearchAttributes(
  params: URLSearchParams,
  properties: SearchValues,
  files: SearchValues = {},
) {
  for (const [prefix, values] of [
    ["attr_", properties],
    ["fileattr_", files],
  ] as const)
    for (const [key, value] of Object.entries(values))
      if (present(value)) params.set(prefix + key, value);
}
export function attributeValues(
  values: SearchValues,
  prefix = "attr_",
): SearchValues {
  return Object.fromEntries(
    Object.entries(values)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, v]) => [key.slice(prefix.length), v]),
  );
}
