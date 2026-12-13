export type FinancialRangeField = {
  target: "sale_price" | "deposit" | "monthly_rent";
  key: string;
  label: string;
  unit: string;
};
export type FinancialRange = {
  prefix: "sale" | "deposit" | "rent";
  label: string;
};
const defaults: FinancialRange[] = [
  { prefix: "sale", label: "مبلغ کل" },
  { prefix: "deposit", label: "ودیعه" },
  { prefix: "rent", label: "اجاره ماهانه" },
];
export function dealFinancialRanges(type?: {
  financialFields?: FinancialRangeField[];
}): FinancialRange[] {
  if (!type) return defaults;
  const targets = {
    sale: "sale_price",
    deposit: "deposit",
    rent: "monthly_rent",
  };
  return defaults.flatMap((range) => {
    const fields = (type.financialFields || []).filter(
      (field) => field.target === targets[range.prefix],
    );
    return fields.length
      ? [
          {
            ...range,
            label: fields.length === 1 ? fields[0].label : range.label,
          },
        ]
      : [];
  });
}
export function clearUnavailableFinancialRanges<T extends { dealType: string }>(
  filters: T,
  type?: { financialFields?: FinancialRangeField[] },
): T {
  const allowed = new Set(
    dealFinancialRanges(type).map((field) => field.prefix),
  );
  const next = { ...filters } as T & Record<string, string>;
  for (const prefix of ["sale", "deposit", "rent"] as const)
    if (!allowed.has(prefix)) {
      Object.assign(next, { [`${prefix}Min`]: "", [`${prefix}Max`]: "" });
    }
  return next;
}

export function selectionFinancialType(
  selection: string,
  types: { id: string | number; financialFields?: FinancialRangeField[] }[],
) {
  const ids = selection.split(",").filter(Boolean);
  if (!ids.length) return undefined;
  return {
    financialFields: types
      .filter((type) => ids.includes(String(type.id)))
      .flatMap((type) => type.financialFields || []),
  };
}
