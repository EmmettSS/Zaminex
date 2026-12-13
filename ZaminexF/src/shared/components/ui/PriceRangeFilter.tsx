import React from "react";
import { RangeFilter, type RangeValue } from "../search/RangeFilter";
import { FilterField } from "../search/FilterField";
function PriceRangeFilter({
  label = "مبلغ",
  placeholder,
  value,
  onChange,
}: {
  label?: string;
  placeholder?: string;
  value: RangeValue;
  onChange: (value: RangeValue) => void;
}) {
  return (
    <FilterField
      label={label}
      active={Boolean(value.min || value.max)}
      onClear={() => onChange({ min: "", max: "" })}
    >
      <RangeFilter
        label={label}
        placeholder={placeholder}
        unit="تومان"
        dataType="integer"
        isPrice
        value={value}
        onChange={onChange}
      />
    </FilterField>
  );
}
export { PriceRangeFilter };
