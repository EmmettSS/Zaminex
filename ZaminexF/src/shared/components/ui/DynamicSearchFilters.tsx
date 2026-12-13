import React, { useEffect, useState } from "react";
import { RangeFilter } from "../search/RangeFilter";
import { FilterField } from "../search/FilterField";
import { SelectField } from "./SelectField";
import { Input } from "./Input";
import { JalaliDateInput } from "./JalaliDateInput";
import { apiFetch } from "../../lib/apiClient";
import { selectedOptions } from "../../lib/searchFilters";
export type SearchFilterDef = {
  id: number;
  name: string;
  displayName: string;
  dataType: string;
  filterType: string;
  unit?: string;
  isCore: boolean;
  coreField?: string;
  sortOrder: string | number;
  category?: string;
  isFacility?: boolean;
  inputType?: string;
  options: { value: string; displayName: string }[];
};
export function useSearchSchemaState(
  propertyTypeId?: string | number | null,
  dealTypeId?: string | number | null,
  csrfToken?: string,
) {
  const [revision, retry] = useState(0);
  const [state, setState] = useState<{
    propertyFilters: SearchFilterDef[];
    dealFilters: SearchFilterDef[];
    loading: boolean;
    error: string;
  }>({ propertyFilters: [], dealFilters: [], loading: false, error: "" });
  useEffect(() => {
    if (!propertyTypeId && !dealTypeId) {
      setState({
        propertyFilters: [],
        dealFilters: [],
        loading: false,
        error: "",
      });
      return;
    }
    const controller = new AbortController();
    setState({
      propertyFilters: [],
      dealFilters: [],
      loading: true,
      error: "",
    });
    const ids = String(dealTypeId || "")
      .split(",")
      .filter(Boolean);
    const requests = ids.length ? ids : [""];
    Promise.all(
      requests.map(async (id) => {
        const query = new URLSearchParams();
        if (propertyTypeId) query.set("propertyType", String(propertyTypeId));
        if (id) query.set("dealType", id);
        const res = await apiFetch(
          `/basics/api/schema/search/?${query}`,
          { method: "GET", signal: controller.signal },
          csrfToken,
        );
        if (!res.ok) throw Error();
        return res.json();
      }),
    )
      .then((data) => {
        const unique = (defs: SearchFilterDef[]) =>
          Array.from(new Map(defs.map((def) => [def.name, def])).values());
        if (!controller.signal.aborted)
          setState({
            propertyFilters: unique(
              data.flatMap((d) => d.propertyFilters || []),
            ),
            dealFilters: unique(data.flatMap((d) => d.dealFilters || [])),
            loading: false,
            error: "",
          });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setState({
            propertyFilters: [],
            dealFilters: [],
            loading: false,
            error: "دریافت ویژگی‌های جست‌وجو انجام نشد.",
          });
      });
    return () => controller.abort();
  }, [propertyTypeId, dealTypeId, csrfToken, revision]);
  return { ...state, retry: () => retry((n) => n + 1) };
}
export function useSearchSchema(
  type: string | number | null | undefined,
  csrfToken?: string,
) {
  return useSearchSchemaState(type, null, csrfToken).propertyFilters;
}
export function buildAttributeParams(values: Record<string, string>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(values))
    if (v !== "" && v != null) params.set("attr_" + k, v);
  return params.toString();
}
const inputClass =
  "w-full rounded-xl border border-input bg-input-background px-3 py-2.5 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring";
export function DynamicSearchFilters({
  filters,
  values,
  onChange,
  errors = {},
}: {
  filters: SearchFilterDef[];
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  errors?: Record<string, string>;
}) {
  const errorPrefix = React.useId();
  return (
    <>
      {filters.map((f) => {
        const label = f.displayName + (f.unit ? ` (${f.unit})` : "");
        let control: React.ReactNode;
        if (f.dataType === "boolean" || f.filterType === "exists")
          control = (
            <SelectField
              label={label}
              hideLabel
              placeholder="همه"
              value={values[f.name] || ""}
              onChange={(v) => onChange(f.name, v)}
              options={[
                { label: "دارد", value: "true" },
                { label: "ندارد", value: "false" },
              ]}
            />
          );
        else if (f.dataType === "select")
          control = (
            <SelectField
              label={label}
              hideLabel
              placeholder="همه"
              value={values[f.name] || ""}
              onChange={(v) => onChange(f.name, v)}
              options={f.options.map((o) => ({
                label: o.displayName,
                value: o.value,
              }))}
            />
          );
        else if (f.dataType === "multiselect")
          control = (
            <fieldset className="space-y-2">
              <legend className="sr-only">{label}</legend>
              <div className="flex flex-wrap gap-2">
                {f.options.map((o) => (
                  <label
                    key={o.value}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-border px-2.5 py-2 text-xs hover:bg-secondary focus-within:ring-2 focus-within:ring-ring"
                  >
                    <input
                      type="checkbox"
                      checked={selectedOptions(values[f.name]).includes(
                        o.value,
                      )}
                      onChange={(e) => {
                        const next = e.target.checked
                          ? [...selectedOptions(values[f.name]), o.value]
                          : selectedOptions(values[f.name]).filter(
                              (v) => v !== o.value,
                            );
                        onChange(
                          f.name,
                          next.length ? JSON.stringify(next) : "",
                        );
                      }}
                    />
                    {o.displayName}
                  </label>
                ))}
              </div>
            </fieldset>
          );
        else {
          const range = ["range", "range_fast"].includes(f.filterType);
          const keys = range ? [`${f.name}_min`, `${f.name}_max`] : [f.name];
          control = range ? (
            <RangeFilter
              label={f.displayName}
              unit={f.unit}
              dataType={f.dataType}
              isPrice={f.inputType === "price"}
              value={{
                min: values[`${f.name}_min`] || "",
                max: values[`${f.name}_max`] || "",
              }}
              onChange={(next) => {
                onChange(`${f.name}_min`, next.min);
                onChange(`${f.name}_max`, next.max);
              }}
            />
          ) : (
            <fieldset className="min-w-0">
              <legend className="sr-only">{label}</legend>
              {keys.map((key) =>
                f.dataType === "date" ? (
                  <JalaliDateInput
                    key={key}
                    label={label}
                    value={values[key] || ""}
                    onChange={(v) => onChange(key, v)}
                  />
                ) : (
                  <Input
                    key={key}
                    ariaLabel={label}
                    isPrice={f.inputType === "price"}
                    value={values[key] || ""}
                    onChange={(v) => onChange(key, v)}
                    className={inputClass}
                  />
                ),
              )}
            </fieldset>
          );
        }
        return (
          <div
            key={f.name}
            className="min-w-0"
            role="group"
            aria-label={`فیلتر ${f.displayName}`}
            aria-invalid={Boolean(errors[f.name])}
            aria-describedby={
              errors[f.name] ? `${errorPrefix}-${f.id}` : undefined
            }
          >
            <FilterField
              label={label}
              active={[f.name, `${f.name}_min`, `${f.name}_max`].some((key) =>
                Boolean(values[key]),
              )}
              onClear={() => {
                for (const key of [f.name, `${f.name}_min`, `${f.name}_max`])
                  onChange(key, "");
              }}
            >
              {control}
            </FilterField>
            {errors[f.name] && (
              <p
                id={`${errorPrefix}-${f.id}`}
                role="alert"
                className="mt-2 text-xs text-destructive"
              >
                {f.displayName}: {errors[f.name]}
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}
