import React from "react";
import { UnifiedSelect } from "../ui/UnifiedSelect";
import { FilterField } from "./FilterField";
export function DealTypeMultiSelect({
  value,
  onChange,
  dealTypes,
}: {
  value: string;
  onChange: (value: string) => void;
  dealTypes: { id: string | number; displayName: string }[];
}) {
  const selected = value.split(",").filter(Boolean);
  return (
    <FilterField
      label="نوع معامله"
      active={selected.length > 0}
      onClear={() => onChange("")}
    >
      <UnifiedSelect
        multiple
        aria-label="نوع معامله"
        value={selected}
        onChange={(event) =>
          onChange(
            Array.from(
              event.currentTarget.selectedOptions,
              (option) => option.value,
            )
              .filter(Boolean)
              .join(","),
          )
        }
      >
        {dealTypes.map((type) => (
          <option key={type.id} value={String(type.id)}>
            {type.displayName}
          </option>
        ))}
      </UnifiedSelect>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {selected.length
            ? `${selected.length.toLocaleString("fa-IR")} نوع انتخاب شده`
            : "بدون انتخاب: همه انواع"}
        </span>
        <button
          type="button"
          onClick={() => onChange(dealTypes.map((t) => String(t.id)).join(","))}
          className="cursor-pointer rounded px-1 py-0.5 text-primary hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
        >
          انتخاب همه
        </button>
      </div>
    </FilterField>
  );
}
